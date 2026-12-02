import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedUser } from '@/lib/server/auth';
import { getInstituteIdFromRequest } from '@/lib/server/getInstituteFromRequest';

export const dynamic = 'force-dynamic';

function serialize(obj) {
    return JSON.parse(
        JSON.stringify(obj, (key, value) => (typeof value === 'bigint' ? value.toString() : value))
    );
}

export async function GET(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const instituteId = await getInstituteIdFromRequest(request);
        const { searchParams } = new URL(request.url);
        const search = (searchParams.get('search') || '').trim().toLowerCase();
        const examFilter = (searchParams.get('exam') || '').trim();
        const selectedMemberId = searchParams.get('memberId') ? parseInt(searchParams.get('memberId'), 10) : null;

        // If a specific student is requested, return their full task history & goal
        if (selectedMemberId) {
            const member = await prisma.members.findFirst({
                where: { id: selectedMemberId, institute_id: instituteId },
                select: {
                    id: true,
                    first_name: true,
                    last_name: true,
                    display_name: true,
                    email: true,
                    phone_number: true,
                    photo_url: true,
                    created_at: true
                }
            });

            if (!member) {
                return NextResponse.json({ error: 'Member not found' }, { status: 404 });
            }

            const goals = await prisma.student_study_goals.findMany({
                where: {
                    OR: [
                        { member_id: selectedMemberId },
                        ...(member?.email ? [{ user_email: member.email }] : [])
                    ]
                },
                orderBy: { created_at: 'desc' }
            });

            const tasks = await prisma.student_study_tasks.findMany({
                where: {
                    OR: [
                        { member_id: selectedMemberId },
                        ...(member?.email ? [{ user_email: member.email }] : [])
                    ]
                },
                orderBy: [
                    { scheduled_date: 'desc' },
                    { id: 'desc' }
                ]
            });

            const telemetry = await prisma.study_planner_telemetry.findMany({
                where: {
                    OR: [
                        { member_id: selectedMemberId },
                        ...(member?.email ? [{ user_email: member.email }] : [])
                    ]
                },
                orderBy: { created_at: 'desc' },
                take: 50
            });

            return NextResponse.json({
                success: true,
                student: {
                    member: member ? serialize(member) : null,
                    activeGoal: goals.find(g => g.is_active) ? serialize(goals.find(g => g.is_active)) : null,
                    allGoals: serialize(goals),
                    tasks: serialize(tasks),
                    telemetry: serialize(telemetry)
                }
            });
        }

        // ==========================================
        // 1. Fetch Institute Members, Study Goals & Tasks
        // ==========================================
        const members = await prisma.members.findMany({
            where: { institute_id: instituteId },
            select: {
                id: true,
                first_name: true,
                last_name: true,
                display_name: true,
                email: true,
                phone_number: true,
                photo_url: true,
                is_active: true
            }
        });

        const memberIds = new Set(members.map(m => m.id));
        const emailSet = new Set(members.map(m => m.email?.toLowerCase()).filter(Boolean));
        const scopeOr = [
            ...(memberIds.size > 0 ? [{ member_id: { in: Array.from(memberIds) } }] : []),
            ...(emailSet.size > 0 ? [{ user_email: { in: Array.from(emailSet) } }] : [])
        ];

        const allGoals = scopeOr.length > 0
            ? await prisma.student_study_goals.findMany({
                where: { OR: scopeOr },
                orderBy: { updated_at: 'desc' }
            })
            : [];

        const allTasks = scopeOr.length > 0
            ? await prisma.student_study_tasks.findMany({
                where: { OR: scopeOr },
                orderBy: { scheduled_date: 'desc' }
            })
            : [];

        const memberById = new Map();
        const memberByEmail = new Map();
        members.forEach(m => {
            memberById.set(m.id, m);
            if (m.email) memberByEmail.set(m.email.toLowerCase(), m);
        });

        // ==========================================
        // 2. Aggregate Overall KPIs
        // ==========================================
        const totalTasksScheduled = allTasks.length;
        const totalTasksCompleted = allTasks.filter(t => t.status === 'completed').length;
        const totalTasksPending = totalTasksScheduled - totalTasksCompleted;
        const overallCompletionRate = totalTasksScheduled > 0
            ? Math.round((totalTasksCompleted / totalTasksScheduled) * 100)
            : 0;

        const totalMinutesScheduled = allTasks.reduce((sum, t) => sum + (t.duration_minutes || 0), 0);
        const totalMinutesCompleted = allTasks
            .filter(t => t.status === 'completed')
            .reduce((sum, t) => sum + (t.duration_minutes || 0), 0);

        // Top Target Exams
        const examCounts = {};
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let horizonImmediate = 0; // < 15 days
        let horizonNear = 0;      // 15 - 30 days
        let horizonMedium = 0;    // 30 - 60 days
        let horizonFar = 0;       // > 60 days
        let horizonUnset = 0;

        const activeGoalsMap = new Map();

        // Get latest active goal per student
        for (const goal of allGoals) {
            const key = goal.member_id || (goal.user_email ? goal.user_email.toLowerCase() : null);
            if (!key) continue;

            if (goal.is_active && !activeGoalsMap.has(key)) {
                activeGoalsMap.set(key, goal);

                const examName = goal.target_exam_name.trim();
                examCounts[examName] = (examCounts[examName] || 0) + 1;

                if (goal.target_exam_date) {
                    const targetD = new Date(goal.target_exam_date);
                    targetD.setHours(0, 0, 0, 0);
                    const diffDays = Math.ceil((targetD.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                    if (diffDays <= 15) horizonImmediate++;
                    else if (diffDays <= 30) horizonNear++;
                    else if (diffDays <= 60) horizonMedium++;
                    else horizonFar++;
                } else {
                    horizonUnset++;
                }
            }
        }

        const totalActiveStudentsWithPlans = activeGoalsMap.size;

        const topTargetExams = Object.entries(examCounts)
            .map(([name, count]) => ({
                name,
                count,
                percentage: totalActiveStudentsWithPlans > 0
                    ? Math.round((count / totalActiveStudentsWithPlans) * 100)
                    : 0
            }))
            .sort((a, b) => b.count - a.count);

        // ==========================================
        // 3. Build Per-Student Roster
        // ==========================================
        const studentMap = new Map();

        // Process all students who have either a goal or tasks
        const allStudentKeys = new Set([...Array.from(memberIds), ...Array.from(emailSet)]);

        for (const m of members) {
            const emailKey = m.email ? m.email.toLowerCase() : '';
            const activeGoal = activeGoalsMap.get(m.id) || (emailKey ? activeGoalsMap.get(emailKey) : null);

            // Filter student tasks
            const studentTasks = allTasks.filter(t => 
                (t.member_id && t.member_id === m.id) ||
                (emailKey && t.user_email && t.user_email.toLowerCase() === emailKey)
            );

            // If student has no goals and no tasks, skip
            if (!activeGoal && studentTasks.length === 0) continue;

            const completedTasks = studentTasks.filter(t => t.status === 'completed').length;
            const totalStudentTasks = studentTasks.length;
            const pendingTasks = totalStudentTasks - completedTasks;
            const completionRate = totalStudentTasks > 0
                ? Math.round((completedTasks / totalStudentTasks) * 100)
                : 0;

            let daysLeft = null;
            if (activeGoal?.target_exam_date) {
                const targetD = new Date(activeGoal.target_exam_date);
                targetD.setHours(0, 0, 0, 0);
                daysLeft = Math.ceil((targetD.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            }

            // Determine engagement health status
            let healthStatus = 'Just Started';
            let healthColor = 'amber';
            if (totalStudentTasks >= 3 && completionRate >= 70) {
                healthStatus = 'Disciplined & On Track';
                healthColor = 'emerald';
            } else if (completionRate >= 35) {
                healthStatus = 'In Progress';
                healthColor = 'blue';
            } else if (totalStudentTasks > 0 && completionRate < 35) {
                healthStatus = 'Needs Follow-up';
                healthColor = 'rose';
            }

            // Most recent scheduled tasks (up to 3)
            const recentTasks = studentTasks.slice(0, 3).map(t => ({
                id: t.id,
                title: t.title,
                status: t.status,
                scheduled_date: t.scheduled_date,
                duration_minutes: t.duration_minutes,
                task_type: t.task_type
            }));

            const fullName = m.display_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'Student';

            studentMap.set(m.id, {
                memberId: m.id,
                name: fullName,
                email: m.email,
                phone: m.phone_number,
                photoUrl: m.photo_url,
                targetExamName: activeGoal?.target_exam_name || 'No Target Exam Set',
                targetExamDate: activeGoal?.target_exam_date ? activeGoal.target_exam_date.toISOString().split('T')[0] : null,
                daysLeft,
                dailyTargetHours: activeGoal?.daily_target_hours ? parseFloat(activeGoal.daily_target_hours) : 3.0,
                hasActiveGoal: !!activeGoal,
                totalTasks: totalStudentTasks,
                completedTasks,
                pendingTasks,
                completionRate,
                healthStatus,
                healthColor,
                recentTasks,
                lastActivity: studentTasks[0]?.completed_at || studentTasks[0]?.created_at || activeGoal?.updated_at || null
            });
        }

        let studentList = Array.from(studentMap.values());

        // Apply Search Filter
        if (search) {
            studentList = studentList.filter(s =>
                s.name.toLowerCase().includes(search) ||
                (s.email && s.email.toLowerCase().includes(search)) ||
                (s.phone && s.phone.includes(search)) ||
                s.targetExamName.toLowerCase().includes(search)
            );
        }

        // Apply Exam Filter
        if (examFilter && examFilter !== 'all') {
            studentList = studentList.filter(s =>
                s.targetExamName.toLowerCase().includes(examFilter.toLowerCase())
            );
        }

        // Sort by most active / tasks count
        studentList.sort((a, b) => b.totalTasks - a.totalTasks || (b.completionRate - a.completionRate));

        return NextResponse.json({
            success: true,
            summary: {
                totalActiveStudentsWithPlans,
                totalTasksScheduled,
                totalTasksCompleted,
                totalTasksPending,
                overallCompletionRate,
                totalHoursScheduled: Math.round(totalMinutesScheduled / 60 * 10) / 10,
                totalHoursCompleted: Math.round(totalMinutesCompleted / 60 * 10) / 10,
                topTargetExams,
                deadlineHorizons: {
                    immediate: horizonImmediate,
                    near: horizonNear,
                    medium: horizonMedium,
                    far: horizonFar,
                    unset: horizonUnset
                }
            },
            students: serialize(studentList)
        });
    } catch (error) {
        console.error('[Admin Study Planner API Error]:', error);
        return NextResponse.json({ error: error.message || 'Failed to fetch study planner data' }, { status: 500 });
    }
}
