import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';

const POSITIONAL_REGEX = /\b(above|below|both\s+[a-d]|neither|all\s+of\s+the|none\s+of\s+the|either\s+[a-d]|statements?\s+\(?\d\)?)\b/i;
const LABELS = ['a', 'b', 'c', 'd'];

function computeRebalancePlan(questions) {
    const total = questions.length;
    if (total === 0) {
        return {
            targetCounts: { a: 0, b: 0, c: 0, d: 0 },
            currentCounts: { a: 0, b: 0, c: 0, d: 0 },
            lockedQuestions: [],
            swappableQuestions: [],
            rebalanceMap: {}
        };
    }

    const base = Math.floor(total / 4);
    const remainder = total % 4;
    const targetCounts = { a: base, b: base, c: base, d: base };
    for (let i = 0; i < remainder; i++) {
        targetCounts[LABELS[i]]++;
    }

    const currentCounts = { a: 0, b: 0, c: 0, d: 0, other: 0 };
    const locked = [];
    const swappable = { a: [], b: [], c: [], d: [] };
    const lockedCounts = { a: 0, b: 0, c: 0, d: 0 };

    questions.forEach((q) => {
        const opts = (q.question_options || []).slice().sort((x, y) => (x.option_order || 0) - (y.option_order || 0));
        const correctIdx = opts.findIndex(o => o.is_correct);
        const correctLabel = correctIdx >= 0 && correctIdx < 4 ? LABELS[correctIdx] : 'a';

        if (currentCounts[correctLabel] !== undefined) {
            currentCounts[correctLabel]++;
        } else {
            currentCounts.other++;
        }

        const hasPositional = opts.some(o => POSITIONAL_REGEX.test(o.option_text || ''));
        if (hasPositional) {
            locked.push({ q, opts, correctLabel });
            if (lockedCounts[correctLabel] !== undefined) lockedCounts[correctLabel]++;
        } else {
            swappable[correctLabel].push({ q, opts, correctIdx, currentLabel: correctLabel });
        }
    });

    const swappableTargets = {
        a: Math.max(0, targetCounts.a - lockedCounts.a),
        b: Math.max(0, targetCounts.b - lockedCounts.b),
        c: Math.max(0, targetCounts.c - lockedCounts.c),
        d: Math.max(0, targetCounts.d - lockedCounts.d)
    };

    // Mapping of question_id -> new options array with updated order and labels
    const rebalanceMap = {};

    // Transfer from surplus buckets to deficit buckets
    while (true) {
        const surplusKey = LABELS.find(l => swappable[l].length > swappableTargets[l]);
        const deficitKey = LABELS.find(l => swappable[l].length < swappableTargets[l]);
        if (!surplusKey || !deficitKey) break;

        const item = swappable[surplusKey].pop();
        const sourceIdx = LABELS.indexOf(surplusKey);
        const targetIdx = LABELS.indexOf(deficitKey);

        // Clone and swap options
        const newOpts = item.opts.map(o => ({ ...o }));
        const temp = newOpts[sourceIdx];
        newOpts[sourceIdx] = newOpts[targetIdx];
        newOpts[targetIdx] = temp;

        // Re-label to standard 'a', 'b', 'c', 'd'
        newOpts.forEach((opt, i) => {
            opt.option_label = LABELS[i];
            opt.option_order = i + 1;
        });

        item.opts = newOpts;
        item.currentLabel = deficitKey;
        swappable[deficitKey].push(item);

        rebalanceMap[item.q.id] = newOpts;
    }

    return {
        targetCounts,
        currentCounts,
        lockedCount: locked.length,
        swappableCount: questions.length - locked.length,
        rebalancedCount: Object.keys(rebalanceMap).length,
        rebalanceMap
    };
}

// GET: Check attempts count and preview rebalance plan
export async function GET(request, { params }) {
    try {
        const resolvedParams = await params;
        const examId = parseInt(resolvedParams.id, 10);
        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const exam = await prisma.exams.findUnique({
            where: { id: examId },
            select: { id: true, title: true, total_marks: true, number_of_questions: true }
        });

        if (!exam) {
            return NextResponse.json({ error: 'Exam not found' }, { status: 404 });
        }

        const attemptsCount = await prisma.exam_attempts.count({
            where: { exam_id: examId }
        });

        const eqList = await prisma.exam_questions.findMany({
            where: { exam_id: examId },
            orderBy: { order: 'asc' }
        });

        const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
        const questions = qIds.length > 0 ? await prisma.questions.findMany({
            where: { id: { in: qIds } },
            include: { question_options: true }
        }) : [];

        // Order questions according to eqList
        const orderedQuestions = eqList.map(eq => questions.find(q => q.id === eq.question_id)).filter(Boolean);

        const plan = computeRebalancePlan(orderedQuestions);

        const isAlreadyBalanced = (
            plan.currentCounts.a === plan.targetCounts.a &&
            plan.currentCounts.b === plan.targetCounts.b &&
            plan.currentCounts.c === plan.targetCounts.c &&
            plan.currentCounts.d === plan.targetCounts.d
        );

        return NextResponse.json({
            examId,
            title: exam.title,
            attemptsCount,
            totalQuestions: orderedQuestions.length,
            currentCounts: plan.currentCounts,
            targetCounts: plan.targetCounts,
            lockedCount: plan.lockedCount,
            swappableCount: plan.swappableCount,
            rebalancedCount: plan.rebalancedCount,
            isAlreadyBalanced,
            recommendedMode: attemptsCount > 0 ? 'plan_a' : 'in_place'
        });
    } catch (error) {
        console.error('Error fetching rebalance preview:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// POST: Execute rebalance
export async function POST(request, { params }) {
    try {
        const resolvedParams = await params;
        const examId = parseInt(resolvedParams.id, 10);
        if (isNaN(examId)) {
            return NextResponse.json({ error: 'Invalid exam ID' }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const mode = body.mode || 'plan_a'; // default to Plan A

        const sourceExam = await prisma.exams.findUnique({
            where: { id: examId }
        });

        if (!sourceExam) {
            return NextResponse.json({ error: 'Source exam not found' }, { status: 404 });
        }

        const attemptsCount = await prisma.exam_attempts.count({
            where: { exam_id: examId }
        });

        // Enforce Plan A if attempts exist
        const executePlanA = attemptsCount > 0 || mode === 'plan_a';

        const eqList = await prisma.exam_questions.findMany({
            where: { exam_id: examId },
            orderBy: { order: 'asc' }
        });

        const qIds = eqList.map(eq => eq.question_id).filter(Boolean);
        const questions = qIds.length > 0 ? await prisma.questions.findMany({
            where: { id: { in: qIds } },
            include: { question_options: true, question_tags: true }
        }) : [];

        // Order questions according to eqList
        const orderedQuestions = eqList.map(eq => questions.find(q => q.id === eq.question_id)).filter(Boolean);
        const plan = computeRebalancePlan(orderedQuestions);

        if (executePlanA) {
            // PLAN A: Create cloned exam and cloned questions with rebalanced options
            // eslint-disable-next-line no-unused-vars
            const { id: _eId, testpress_id: _tp, slug: _slug, created_at: _ca, updated_at: _ua, ...examData } = sourceExam;

            const newTitle = body.newTitle || `${sourceExam.title} (Balanced)`;
            const newSlug = sourceExam.slug ? `${sourceExam.slug}-balanced-${Date.now()}` : null;

            const newExam = await prisma.exams.create({
                data: {
                    ...examData,
                    title: newTitle,
                    slug: newSlug,
                    testpress_id: null,
                    is_active: false, // Inactive by default so admin can review
                    created_at: new Date(),
                    updated_at: new Date()
                }
            });

            // Clone sections if any
            const sourceSections = await prisma.exam_sections.findMany({
                where: { exam_id: examId },
                orderBy: { section_order: 'asc' }
            });

            const sectionIdMap = {};
            for (const sec of sourceSections) {
                // eslint-disable-next-line no-unused-vars
                const { id: _sId, exam_id: _e, created_at: _sc, ...secData } = sec;
                const newSection = await prisma.exam_sections.create({
                    data: {
                        ...secData,
                        exam_id: newExam.id,
                        created_at: new Date()
                    }
                });
                sectionIdMap[sec.id] = newSection.id;
            }

            // Clone exam tags if any
            const sourceTags = await prisma.exam_tags.findMany({
                where: { exam_id: examId }
            });
            if (sourceTags.length > 0) {
                await prisma.exam_tags.createMany({
                    data: sourceTags.map(t => ({
                        exam_id: newExam.id,
                        tag_id: t.tag_id,
                        institute_id: t.institute_id || 10
                    }))
                });
            }

            // Clone each question and apply rebalanced options where applicable
            for (const eq of eqList) {
                const origQ = questions.find(q => q.id === eq.question_id);
                if (!origQ) continue;

                // eslint-disable-next-line no-unused-vars
                const { id: _qId, testpress_id: _qTp, created_at: _qCa, updated_at: _qUa, question_options: _qo, question_tags: origTags, ...qData } = origQ;

                const newQuestion = await prisma.questions.create({
                    data: {
                        ...qData,
                        testpress_id: null,
                        created_at: new Date(),
                        updated_at: new Date()
                    }
                });

                // Determine options to insert (rebalanced if changed, otherwise original)
                const optionsToUse = plan.rebalanceMap[origQ.id] || (origQ.question_options || []).slice().sort((a, b) => (a.option_order || 0) - (b.option_order || 0));

                if (optionsToUse.length > 0) {
                    await prisma.question_options.createMany({
                        data: optionsToUse.map((opt, i) => ({
                            question_id: newQuestion.id,
                            option_label: opt.option_label || LABELS[i] || 'a',
                            option_text: opt.option_text || '',
                            is_correct: Boolean(opt.is_correct),
                            option_order: opt.option_order || (i + 1),
                            institute_id: opt.institute_id || 10
                        }))
                    });
                }

                // Copy tags
                if (origTags && origTags.length > 0) {
                    await prisma.question_tags.createMany({
                        data: origTags.map(t => ({
                            question_id: newQuestion.id,
                            tag_name: t.tag_name,
                            institute_id: t.institute_id || 10
                        }))
                    });
                }

                // Link to new exam
                await prisma.exam_questions.create({
                    data: {
                        exam_id: newExam.id,
                        question_id: newQuestion.id,
                        marks: eq.marks,
                        order: eq.order,
                        section_id: eq.section_id ? (sectionIdMap[eq.section_id] || null) : null,
                        section_order: eq.section_order,
                        is_mandatory: eq.is_mandatory,
                        institute_id: eq.institute_id || 10
                    }
                });
            }

            // Automatically mirror chapter_contents so the new balanced exam is in the same chapter
            const sourceChapterContents = await prisma.chapter_contents.findMany({
                where: { exam_id: examId }
            });
            for (const scc of sourceChapterContents) {
                // eslint-disable-next-line no-unused-vars
                const { id: _ccId, exam_id: _oldEid, created_at: _ccCa, ...sccData } = scc;
                await prisma.chapter_contents.create({
                    data: {
                        ...sccData,
                        title: newTitle,
                        exam_id: newExam.id,
                        order: (scc.order || 0) + 1,
                        created_at: new Date()
                    }
                });
            }

            // Mirror course_exams if any
            const sourceCourseExams = await prisma.course_exams.findMany({
                where: { exam_id: examId }
            });
            for (const sce of sourceCourseExams) {
                await prisma.course_exams.create({
                    data: {
                        course_id: sce.course_id,
                        exam_id: newExam.id,
                        institute_id: sce.institute_id || 10,
                        created_at: new Date()
                    }
                });
            }

            return NextResponse.json({
                success: true,
                cloned: true,
                newExamId: newExam.id,
                newTitle,
                rebalancedCount: plan.rebalancedCount,
                message: `Plan A executed: Created balanced exam "${newTitle}" with ${plan.rebalancedCount} questions safely rebalanced.`
            });
        } else {
            // IN-PLACE REBALANCE (Only allowed when attemptsCount === 0)
            for (const [qIdStr, newOpts] of Object.entries(plan.rebalanceMap)) {
                const qId = parseInt(qIdStr, 10);
                for (const opt of newOpts) {
                    if (opt.id) {
                        await prisma.question_options.update({
                            where: { id: opt.id },
                            data: {
                                option_label: opt.option_label,
                                option_order: opt.option_order
                            }
                        });
                    }
                }
            }

            return NextResponse.json({
                success: true,
                cloned: false,
                examId: sourceExam.id,
                rebalancedCount: plan.rebalancedCount,
                message: `In-place rebalance complete: ${plan.rebalancedCount} questions safely rebalanced.`
            });
        }
    } catch (error) {
        console.error('Error executing rebalance:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
