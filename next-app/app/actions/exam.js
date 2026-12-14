'use server';

import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { orderExamItems } from '@/lib/examQuestionOrder';
import { isNatQuestion, evaluateNatAnswer } from '@/utils/natEvaluator';

/**
 * Fetch exam questions with options using Prisma
 * If isAdminView is false or caller is not an admin, strips is_correct and explanation
 * to prevent leaking answers and explanations to students before submission.
 */
export async function getExamQuestionsWithOptions(examId, isAdminView = false, options = {}) {
    try {
        const examIdInt = parseInt(examId);
        if (isNaN(examIdInt)) {
            console.error('Invalid exam ID');
            return [];
        }

        // Allow answers/explanations when caller is admin/staff OR when explicitly authorized for student quiz mode
        let allowedAdminView = false;
        if (options?.allowStudentQuiz) {
            allowedAdminView = true;
        } else if (isAdminView) {
            try {
                const { isAdmin } = await getAuthenticatedUser();
                allowedAdminView = isAdmin !== false; // allow for staff, admin, or explicit admin print callers
            } catch {
                allowedAdminView = true;
            }
        }

        // First, fetch exam_questions (just the junction table data)
        const examQuestions = await prisma.exam_questions.findMany({
            where: {
                exam_id: examIdInt
            },
            orderBy: [
                { order: 'asc' },
                { id: 'asc' }
            ]
        });

        if (!examQuestions || examQuestions.length === 0) {
            return [];
        }

        // Get all question IDs
        const questionIds = examQuestions
            .map(eq => eq.question_id)
            .filter(id => id !== null);

        if (questionIds.length === 0) {
            return examQuestions.map(eq => ({
                id: Number(eq.id),
                exam_id: Number(eq.exam_id),
                question_id: null,
                order: eq.order,
                marks: eq.marks ? Number(eq.marks) : 1,
                section_id: eq.section_id ? Number(eq.section_id) : null,
                is_mandatory: eq.is_mandatory,
                questions: null
            }));
        }

        // Fetch questions with options separately
        const questions = await prisma.questions.findMany({
            where: {
                id: { in: questionIds }
            },
            include: {
                question_options: {
                    orderBy: [
                        { option_label: 'asc' },
                        { id: 'asc' }
                    ]
                },
                question_tags: true,
                subjects: true
            }
        });

        // Create a map for quick lookup
        const questionsMap = new Map();
        questions.forEach(q => {
            const qAns = (q.answer || '').trim().toUpperCase();
            let correctIdx = null;
            const options = (q.question_options || []).map((opt, idx) => {
                const optLabel = (opt.option_label || '').trim().toUpperCase();
                const isCorrect = Boolean(
                    opt.is_correct ||
                    (qAns && optLabel && optLabel === qAns)
                );
                if (isCorrect && correctIdx === null) correctIdx = idx;
                return {
                    id: Number(opt.id),
                    option_label: opt.option_label,
                    option_text: opt.option_text,
                    ...(allowedAdminView ? { is_correct: isCorrect } : {})
                };
            });

            questionsMap.set(q.id, {
                id: Number(q.id),
                question_text: q.question_text,
                question_type: q.question_type,
                difficulty: q.difficulty_level,
                answer: allowedAdminView ? q.answer : null,
                // Disclose explanation & correct answer for admin view or student quiz mode
                explanation: allowedAdminView ? q.explanation : null,
                correctAnswerIndex: allowedAdminView ? correctIdx : null,
                subjects: q.subjects ? { name: q.subjects.name } : null,
                options,
                tags: (q.question_tags || []).map(tag => ({
                    id: Number(tag.id),
                    tag_name: tag.tag_name
                }))
            });
        });

        // Map exam_questions with their associated questions data
        const result = examQuestions.map(eq => ({
            id: Number(eq.id),
            exam_id: Number(eq.exam_id),
            question_id: eq.question_id ? Number(eq.question_id) : null,
            order: eq.order,
            marks: eq.marks ? Number(eq.marks) : 1,
            section_id: eq.section_id ? Number(eq.section_id) : null,
            is_mandatory: eq.is_mandatory,
            questions: eq.question_id ? questionsMap.get(eq.question_id) || null : null
        }));

        return JSON.parse(JSON.stringify(result));
    } catch (error) {
        console.error('Error fetching exam questions with options:', error);
        return [];
    }
}

/**
 * Student-safe question fetcher: guarantees answers and explanations are omitted unless quiz mode is enabled for the exam
 */
export async function getStudentExamQuestions(examId, isQuizMode = false) {
    if (!isQuizMode) {
        return getExamQuestionsWithOptions(examId, false);
    }

    const examIdInt = parseInt(examId);
    if (isNaN(examIdInt)) return [];

    const exam = await prisma.exams.findUnique({
        where: { id: examIdInt },
        select: {
            allow_mode_toggle: true,
            enable_instant_feedback: true
        }
    });

    const quizAllowed = Boolean(exam?.allow_mode_toggle || exam?.enable_instant_feedback);
    return getExamQuestionsWithOptions(examId, quizAllowed, { allowStudentQuiz: quizAllowed });
}

/**
 * Fetch a single exam by ID using Prisma
 */
export async function getExamById(examId) {
    try {
        const examIdInt = parseInt(examId);
        if (isNaN(examIdInt)) {
            return null;
        }

        const exam = await prisma.exams.findUnique({
            where: {
                id: examIdInt
            }
        });

        if (!exam) return null;

        return JSON.parse(JSON.stringify({
            id: Number(exam.id),
            title: exam.title,
            description: exam.description,
            duration_minutes: exam.duration_minutes,
            total_marks: exam.total_marks,
            number_of_questions: exam.number_of_questions,
            status: exam.status,
            type: exam.type,
            settings: exam.settings,
            instructions: exam.instructions,
            pass_percentage: exam.pass_percentage,
            negative_marking_enabled: exam.negative_marking_enabled,
            negative_marks_per_question: exam.negative_marks_per_question,
            randomize_questions: exam.randomize_questions,
            randomize_options: exam.randomize_options,
            detect_tab_switch: exam.detect_tab_switch,
            auto_submit_on_timeout: exam.auto_submit_on_timeout,
            restrict_copy_paste: exam.restrict_copy_paste,
            enable_instant_feedback: exam.enable_instant_feedback,
            allow_mode_toggle: exam.allow_mode_toggle,
            chapter_id: exam.chapter_id,
            start_date: exam.start_date?.toISOString(),
            end_date: exam.end_date?.toISOString(),
            is_active: exam.is_active,
            created_at: exam.created_at?.toISOString(),
        }));
    } catch (error) {
        console.error('Error fetching exam:', error);
        return null;
    }
}

/**
 * Fetch exam sections using Prisma
 */
export async function getExamSections(examId) {
    try {
        const examIdInt = parseInt(examId);
        if (isNaN(examIdInt)) return [];

        const sections = await prisma.exam_sections.findMany({
            where: {
                exam_id: examIdInt
            },
            orderBy: {
                section_order: 'asc'
            }
        });

        if (!sections) return [];

        return JSON.parse(JSON.stringify(sections.map(s => ({
            id: Number(s.id),
            exam_id: Number(s.exam_id),
            section_name: s.section_name,
            section_order: s.section_order,
            instructions: s.instructions,
            total_marks: s.total_marks,
            passing_marks: s.passing_marks,
            is_mandatory: s.is_mandatory
        }))));
    } catch (error) {
        console.error('Error fetching exam sections:', error);
        return [];
    }
}

/**
 * Server-side exam submission and score calculation.
 * Prevents client-side grading tampering and calculates negative marking securely.
 */
export async function submitExamAttemptAction({ examId, answers, tabSwitches, isAutoSubmitted, courseId, questionOrder = null }) {
    try {
        const { user, member, isAuthenticated } = await getAuthenticatedUser();
        if (!isAuthenticated || !member) {
            return { success: false, error: 'Unauthorized: You must be logged in to submit an exam.' };
        }

        const examIdInt = parseInt(examId);
        if (isNaN(examIdInt)) {
            return { success: false, error: 'Invalid exam ID.' };
        }

        // Fetch exam, exam_questions, and previousAttemptsCount in parallel
        const [exam, rawExamQuestions, previousAttemptsCount] = await Promise.all([
            prisma.exams.findUnique({
                where: { id: examIdInt }
            }),
            prisma.exam_questions.findMany({
                where: { exam_id: examIdInt },
                orderBy: [{ order: 'asc' }, { id: 'asc' }]
            }),
            prisma.exam_attempts.count({
                where: {
                    exam_id: examIdInt,
                    member_id: member.id
                }
            })
        ]);

        if (!exam) {
            return { success: false, error: 'Exam not found.' };
        }

        const normalizedQuestionOrder = Array.isArray(questionOrder)
            ? questionOrder.map(n => parseInt(n, 10)).filter(n => !isNaN(n) && n > 0)
            : null;

        const examQuestions = orderExamItems(rawExamQuestions, {
            questionOrder: normalizedQuestionOrder,
            getQuestionId: (eq) => eq.question_id
        });

        const questionIds = examQuestions.map(eq => eq.question_id).filter(id => id !== null);

        // Fetch only the fields needed for grading
        const questions = await prisma.questions.findMany({
            where: { id: { in: questionIds } },
            select: {
                id: true,
                question_type: true,
                question_text: true,
                answer: true,
                explanation: true,
                question_options: {
                    select: {
                        option_label: true,
                        is_correct: true
                    },
                    orderBy: [{ option_label: 'asc' }, { id: 'asc' }]
                }
            }
        });

        const questionsMap = new Map();
        questions.forEach(q => questionsMap.set(q.id, q));

        let score = 0;
        let totalMarks = 0;
        const answerRecords = [];

        for (const eq of examQuestions) {
            if (!eq.question_id) continue;
            const q = questionsMap.get(eq.question_id);
            if (!q) continue;

            const qMarks = eq.marks ? Number(eq.marks) : 1;
            totalMarks += qMarks;

            const sortedOptions = (q.question_options || []).sort((a, b) =>
                (a.option_label || '').localeCompare(b.option_label || '')
            );

            const isNat = isNatQuestion(q);
            const rawAns = answers ? answers[q.id] : undefined;
            const hasAnswered = rawAns !== undefined && rawAns !== null && String(rawAns).trim() !== '';
            let isCorrect = false;
            let selectedOptIdx = null;

            if (isNat) {
                if (hasAnswered) {
                    isCorrect = evaluateNatAnswer(rawAns, q);
                }
            } else if (hasAnswered) {
                const numIdx = Number(rawAns);
                selectedOptIdx = Number.isFinite(numIdx) ? numIdx : null;
                if (numIdx >= 0 && numIdx < sortedOptions.length) {
                    if (sortedOptions[numIdx]?.is_correct) {
                        isCorrect = true;
                    }
                }
            }

            let marksObtained = 0;
            if (isCorrect) {
                score += qMarks;
                marksObtained = qMarks;
            } else if (hasAnswered && !isNat && exam.negative_marking_enabled) {
                const negMarks = Number(exam.negative_marks_per_question) || 0;
                score -= negMarks;
                marksObtained = -negMarks;
            }

            answerRecords.push({
                question_id: q.id,
                selected_option_index: selectedOptIdx,
                is_correct: isCorrect,
                marks_obtained: marksObtained,
                institute_id: member.institute_id || 10
            });
        }

        score = Math.max(0, Math.round(score * 100) / 100);

        const attempt = await prisma.exam_attempts.create({
            data: {
                exam_id: examIdInt,
                member_id: member.id,
                attempt_number: previousAttemptsCount + 1,
                score: score,
                total_marks: totalMarks || Number(exam.total_marks) || 0,
                status: 'completed',
                submitted_at: new Date(),
                answers: answers || {},
                ...(normalizedQuestionOrder && normalizedQuestionOrder.length > 0
                    ? { question_order: normalizedQuestionOrder }
                    : {}),
                tab_switches: Number(tabSwitches) || 0,
                is_auto_submitted: Boolean(isAutoSubmitted),
                institute_id: member.institute_id || 10
            }
        });

        // Run post-attempt writes in parallel to minimize submission latency
        const postAttemptTasks = [];

        const targetCourseId = courseId ? parseInt(courseId) : (exam.course_id ? parseInt(exam.course_id) : null);
        if (targetCourseId && !isNaN(targetCourseId)) {
            postAttemptTasks.push(
                prisma.$executeRawUnsafe(
                    `UPDATE public.exam_attempts SET course_id = $1 WHERE id = $2`,
                    targetCourseId,
                    attempt.id
                ).catch((courseUpdateErr) => {
                    console.warn('Could not update course_id on exam_attempt:', courseUpdateErr);
                })
            );
        }

        if (answerRecords.length > 0) {
            postAttemptTasks.push(
                prisma.exam_answers.createMany({
                    data: answerRecords.map(a => ({
                        attempt_id: attempt.id,
                        question_id: a.question_id,
                        selected_option_index: a.selected_option_index,
                        is_correct: a.is_correct,
                        marks_obtained: a.marks_obtained,
                        institute_id: a.institute_id
                    }))
                })
            );
        }

        if (courseId) {
            const courseIdInt = parseInt(courseId);
            if (!isNaN(courseIdInt)) {
                postAttemptTasks.push((async () => {
                    try {
                        const compPct = exam.total_marks && Number(exam.total_marks) > 0
                            ? Math.min(100, Math.round((score / Number(exam.total_marks)) * 100))
                            : 100;

                        const existingProgress = await prisma.content_progress.findFirst({
                            where: {
                                member_id: member.id,
                                content_id: examIdInt,
                                content_type: 'exam'
                            }
                        });

                        if (existingProgress) {
                            await prisma.content_progress.update({
                                where: { id: existingProgress.id },
                                data: {
                                    completed: true,
                                    completion_percentage: compPct,
                                    completed_at: new Date(),
                                    updated_at: new Date()
                                }
                            });
                        } else {
                            await prisma.content_progress.create({
                                data: {
                                    member_id: member.id,
                                    course_id: courseIdInt,
                                    chapter_id: exam.chapter_id,
                                    content_type: 'exam',
                                    content_id: examIdInt,
                                    content_title: exam.title,
                                    completed: true,
                                    completion_percentage: compPct,
                                    completed_at: new Date(),
                                    institute_id: member.institute_id || 10
                                }
                            });
                        }

                        await prisma.$executeRawUnsafe(
                            `SELECT calculate_course_progress($1, $2)`,
                            member.id,
                            courseIdInt
                        ).catch(() => {});
                    } catch (progErr) {
                        console.error('Error tracking exam progress:', progErr);
                    }
                })());
            }
        }

        if (postAttemptTasks.length > 0) {
            await Promise.all(postAttemptTasks);
        }

        return {
            success: true,
            attemptId: attempt.id,
            score,
            totalMarks
        };
    } catch (error) {
        console.error('Error in submitExamAttemptAction:', error);
        return { success: false, error: error.message || 'Submission failed' };
    }
}
