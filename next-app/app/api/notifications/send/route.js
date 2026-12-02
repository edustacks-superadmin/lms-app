import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendEmail, createPooledEmailTransporter } from '@/lib/emailHelper';

// Admin Supabase client for bypassing RLS
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Send notifications to enrolled/public students about new content
 * POST /api/notifications/send
 */
export async function POST(req) {
    try {
        const {
            content_id,
            course_id,
            chapter_id,
            content_name,
            chapter_name,
            course_name,
            content_path,
            send_email,
            send_push,
            email_subject,
            email_body,
            push_title,
            push_summary,
            sent_by,
            target_audience = 'mobile_only'
        } = await req.json();

        const courseId = parseInt(course_id);
        if (!courseId || isNaN(courseId)) {
            return NextResponse.json({ success: false, error: 'Valid Course ID is required' }, { status: 400 });
        }

        // Check course access control (Public vs Private)
        const { data: courseData } = await supabaseAdmin
            .from('courses')
            .select('id, title, is_public, allowed_products, institute_id')
            .eq('id', courseId)
            .maybeSingle();

        const courseInstituteId = courseData?.institute_id || 10;

        // Get institute settings
        const { data: settings } = await supabaseAdmin
            .from('institute_settings')
            .select('name, logo_url')
            .eq('id', courseInstituteId)
            .maybeSingle();

        const instituteName = settings?.name || 'Mahesh IES Academy';
        const logoUrl = settings?.logo_url || '';
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://maheshiesacademy.edustacks.co.in';
        
        // Universal web and mobile link
        const contentUrl = content_id 
            ? `${baseUrl}/course/content/${content_id}`
            : `${baseUrl}/student/course/${courseId}`;
        const mobileContentUrl = content_id 
            ? `maheshiesacademy://course/content/${content_id}`
            : `maheshiesacademy://course/${courseId}`;

        const resolvedContentPath = content_path || [course_name, chapter_name, content_name].filter(Boolean).join(' > ');

        const isPublicCourse = Boolean(courseData?.is_public);
        const eligibleMemberIds = new Set();

        // Query active mobile users who logged in on the mobile app (scoped to course institute)
        const { data: allPushTokens } = await supabaseAdmin
            .from('push_tokens')
            .select('member_id, members!inner(institute_id)')
            .eq('is_active', true)
            .eq('members.institute_id', courseInstituteId);

        const mobileMemberIds = new Set((allPushTokens || []).map(pt => pt.member_id).filter(Boolean));

        if (isPublicCourse) {
            // PUBLIC COURSE: Accessible by all members
            if (target_audience === 'mobile_only') {
                // Only students who have logged into the mobile app
                mobileMemberIds.forEach(id => eligibleMemberIds.add(id));
            } else {
                // All members: mobile users + enrollments + all institute members (if email enabled)
                mobileMemberIds.forEach(id => eligibleMemberIds.add(id));

                const { data: directEnrollments } = await supabaseAdmin
                    .from('enrollments')
                    .select('member_id')
                    .eq('course_id', courseId);

                (directEnrollments || []).forEach(e => {
                    if (e.member_id) eligibleMemberIds.add(e.member_id);
                });

                if (send_email) {
                    const { data: instituteMembers } = await supabaseAdmin
                        .from('members')
                        .select('id')
                        .eq('institute_id', courseData?.institute_id || 10)
                        .not('email', 'is', null)
                        .limit(1000);

                    (instituteMembers || []).forEach(m => {
                        if (m.id) eligibleMemberIds.add(m.id);
                    });
                }
            }
        } else {
            // PRIVATE COURSE: Accessible only by enrolled/purchased/batch members
            const courseAccessMemberIds = new Set();

            // 1. Direct enrollments
            const { data: enrollments, error: enrollError } = await supabaseAdmin
                .from('enrollments')
                .select('member_id, status')
                .eq('course_id', courseId);

            if (!enrollError && enrollments) {
                enrollments.forEach(e => {
                    if (e.member_id && (!e.status || e.status === 'active' || e.status === 'completed')) {
                        courseAccessMemberIds.add(e.member_id);
                    }
                });
            }

            // 2. Product orders (bundle courses)
            if (courseData?.allowed_products && Array.isArray(courseData.allowed_products) && courseData.allowed_products.length > 0) {
                const productIds = courseData.allowed_products.map(Number).filter(Boolean);
                if (productIds.length > 0) {
                    const { data: productOrders } = await supabaseAdmin
                        .from('orders')
                        .select('member_id')
                        .in('product_id', productIds)
                        .in('status', ['COMPLETED', 'completed', 'PAID', 'paid']);

                    (productOrders || []).forEach(o => {
                        if (o.member_id) courseAccessMemberIds.add(o.member_id);
                    });
                }
            }

            // 3. Batch members
            const { data: batchCourses } = await supabaseAdmin
                .from('batch_courses')
                .select('batch_id')
                .eq('course_id', courseId);

            if (batchCourses && batchCourses.length > 0) {
                const batchIds = batchCourses.map(b => b.batch_id).filter(Boolean);
                if (batchIds.length > 0) {
                    const { data: batchMembers } = await supabaseAdmin
                        .from('batch_members')
                        .select('member_id')
                        .in('batch_id', batchIds);

                    (batchMembers || []).forEach(b => {
                        if (b.member_id) courseAccessMemberIds.add(b.member_id);
                    });
                }
            }

            // Filter by target audience
            if (target_audience === 'mobile_only') {
                courseAccessMemberIds.forEach(id => {
                    if (mobileMemberIds.has(id)) {
                        eligibleMemberIds.add(id);
                    }
                });
            } else {
                courseAccessMemberIds.forEach(id => eligibleMemberIds.add(id));
            }
        }

        let studentIds = Array.from(eligibleMemberIds);

        if (studentIds.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No eligible recipients found for this course.',
                email_sent: 0,
                push_sent: 0,
                total_recipients: 0
            });
        }

        // Filter out students who have ALREADY accessed this content
        if (content_id) {
            const accessedStudentIds = new Set();

            // Check content progress
            const { data: progressRecords } = await supabaseAdmin
                .from('content_progress')
                .select('member_id')
                .eq('content_id', content_id);

            (progressRecords || []).forEach(p => {
                if (p.member_id) accessedStudentIds.add(p.member_id);
            });

            // If this content is an exam, also check exam_attempts
            const { data: contentData } = await supabaseAdmin
                .from('chapter_contents')
                .select('type, exam_id')
                .eq('id', content_id)
                .maybeSingle();

            if (contentData?.exam_id) {
                const { data: attemptRecords } = await supabaseAdmin
                    .from('exam_attempts')
                    .select('member_id')
                    .eq('exam_id', contentData.exam_id);

                (attemptRecords || []).forEach(a => {
                    if (a.member_id) accessedStudentIds.add(a.member_id);
                });
            }

            if (accessedStudentIds.size > 0) {
                studentIds = studentIds.filter(id => !accessedStudentIds.has(id));
            }
        }

        if (studentIds.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'All students with access have already accessed this content.',
                email_sent: 0,
                push_sent: 0,
                total_recipients: 0
            });
        }

        const { data: members, error: memberError } = await supabaseAdmin
            .from('members')
            .select('id, email, display_name, first_name, last_name')
            .in('id', studentIds);

        if (memberError) {
            console.error('Error fetching members:', memberError);
            return NextResponse.json({ success: false, error: 'Failed to fetch member details: ' + memberError.message }, { status: 500 });
        }

        let emailSentCount = 0;
        let pushSentCount = 0;
        const errors = [];

        // Send email notifications
        if (send_email && email_subject && email_body && members && members.length > 0) {
            const validMembers = members.filter(m => Boolean(m?.email));
            const pooledInfo = await createPooledEmailTransporter(courseData?.institute_id || 10);

            const sendSingleMemberEmail = async (member) => {
                const studentName = member.display_name ||
                    `${member.first_name || ''} ${member.last_name || ''}`.trim() ||
                    'Student';

                const vars = {
                    user_name: studentName,
                    student_name: studentName,
                    content_name: content_name || 'New Content',
                    chapter_name: chapter_name || '',
                    course_name: course_name || 'Course',
                    institute_name: instituteName,
                    logo_url: logoUrl,
                    content_url: contentUrl,
                    mobile_content_url: mobileContentUrl,
                    login_link: baseUrl,
                    username: member.email
                };

                const personalizedSubject = replacePlaceholders(email_subject, vars);
                const personalizedBody = replacePlaceholders(email_body, vars);

                const formattedBody = personalizedBody.includes('<p>') 
                    ? personalizedBody 
                    : personalizedBody.split('\n\n').map(p => `<p>${p.replace(/\n/g, '<br/>')}</p>`).join('');

                try {
                    if (pooledInfo?.transporter) {
                        await pooledInfo.transporter.sendMail({
                            from: pooledInfo.fromEmail,
                            to: member.email,
                            subject: personalizedSubject,
                            html: formattedBody
                        });
                        emailSentCount++;
                    } else {
                        const result = await sendEmail({
                            to: member.email,
                            instituteId: courseData?.institute_id || 10,
                            subject: personalizedSubject,
                            html: formattedBody
                        });

                        if (result.success) {
                            emailSentCount++;
                        } else {
                            errors.push(`Email to ${member.email}: ${result.error}`);
                        }
                    }
                } catch (err) {
                    errors.push(`Email to ${member.email}: ${err.message}`);
                }
            };

            // Send in parallel batches of 8 for high throughput without SMTP socket exhaustion
            const EMAIL_BATCH_SIZE = 8;
            for (let i = 0; i < validMembers.length; i += EMAIL_BATCH_SIZE) {
                const batch = validMembers.slice(i, i + EMAIL_BATCH_SIZE);
                await Promise.all(batch.map(member => sendSingleMemberEmail(member)));
            }
        }

        // Send push notifications (Mobile App)
        if (send_push && push_title && members && members.length > 0) {
            const memberIds = members.map(m => m.id);

            const { data: pushTokens, error: tokenError } = await supabaseAdmin
                .from('push_tokens')
                .select('expo_push_token, member_id')
                .in('member_id', memberIds)
                .eq('is_active', true);

            if (!tokenError && pushTokens && pushTokens.length > 0) {
                const deepLinkUrl = content_id ? `/course/content/${content_id}` : `/course/${courseId}`;

                // Deduplicate by expo_push_token so a device never receives duplicate pushes
                const seenTokens = new Set();
                const uniquePushTokens = [];
                for (const t of pushTokens) {
                    if (t?.expo_push_token && !seenTokens.has(t.expo_push_token)) {
                        seenTokens.add(t.expo_push_token);
                        uniquePushTokens.push(t);
                    }
                }

                const messages = uniquePushTokens.map(token => {
                    const member = members.find(m => m.id === token.member_id);
                    const studentName = member?.display_name ||
                        `${member?.first_name || ''} ${member?.last_name || ''}`.trim() ||
                        'Student';

                    const vars = {
                        user_name: studentName,
                        student_name: studentName,
                        content_name: content_name || 'New Content',
                        course_name: course_name || 'Course',
                        chapter_name: chapter_name || '',
                        content_path: resolvedContentPath
                    };

                    return {
                        to: token.expo_push_token,
                        sound: 'default',
                        title: replacePlaceholders(push_title, vars),
                        body: replacePlaceholders(push_summary || resolvedContentPath, vars),
                        data: {
                            content_id,
                            course_id: courseId,
                            chapter_id,
                            url: deepLinkUrl
                        }
                    };
                });

                // Helper to send a single chunk to Expo API
                const sendChunk = async (chunk) => {
                    const response = await fetch('https://exp.host/--/api/v2/push/send', {
                        method: 'POST',
                        headers: {
                            'Accept': 'application/json',
                            'Accept-Encoding': 'gzip, deflate',
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify(chunk)
                    });
                    const resJson = await response.json();
                    return { status: response.status, data: resJson };
                };

                const msgMap = new Map();
                messages.forEach(m => msgMap.set(m.to, m));

                const CHUNK_SIZE = 100;
                for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
                    const chunk = messages.slice(i, i + CHUNK_SIZE);
                    try {
                        const { status, data } = await sendChunk(chunk);

                        if (status === 200 && data.data) {
                            pushSentCount += data.data.filter(r => r.status === 'ok').length;
                            
                            // Check for invalid credentials in ticket responses
                            const credErrors = data.data.filter(r => r.details?.error === 'InvalidCredentials');
                            if (credErrors.length > 0) {
                                errors.push(`${credErrors.length} tokens failed: FCM credentials missing in Expo project. Please set up FCM V1 server key in EAS.`);
                            }
                        } else if (data.errors?.[0]?.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS') {
                            // Multiple Expo projects detected in the same batch -> Partition by experienceId
                            const details = data.errors[0].details || {};
                            for (const [expId, tokens] of Object.entries(details)) {
                                const subMessages = tokens.map(t => msgMap.get(t)).filter(Boolean);
                                for (let j = 0; j < subMessages.length; j += CHUNK_SIZE) {
                                    const subChunk = subMessages.slice(j, j + CHUNK_SIZE);
                                    try {
                                        const subRes = await sendChunk(subChunk);
                                        if (subRes.status === 200 && subRes.data.data) {
                                            pushSentCount += subRes.data.data.filter(r => r.status === 'ok').length;
                                            const credErrors = subRes.data.data.filter(r => r.details?.error === 'InvalidCredentials');
                                            if (credErrors.length > 0) {
                                                errors.push(`${expId}: FCM server key not uploaded to EAS for this project.`);
                                            }
                                        } else {
                                            errors.push(`${expId}: ${subRes.data.message || 'Push delivery failed'}`);
                                        }
                                    } catch (subErr) {
                                        errors.push(`${expId}: ${subErr.message}`);
                                    }
                                }
                            }
                        } else {
                            errors.push(`Expo Push: ${data.message || 'Unknown error'}`);
                        }
                    } catch (err) {
                        console.error('Push notification error chunk:', err);
                        errors.push(`Push notifications: ${err.message}`);
                    }
                }
            }
        }

        // Log the notification
        try {
            await supabaseAdmin
                .from('notification_logs')
                .insert({
                    content_id: content_id || null,
                    course_id: courseId,
                    sent_by: sent_by || null,
                    notification_type: send_email && send_push ? 'both' : (send_email ? 'email' : 'push'),
                    subject: email_subject || push_title,
                    body: email_body || push_summary,
                    recipients_count: members?.length || 0,
                    email_sent_count: emailSentCount,
                    push_sent_count: pushSentCount
                });
        } catch (logError) {
            console.error('Error logging notification:', logError);
        }

        return NextResponse.json({
            success: true,
            message: `Processed: ${pushSentCount} push delivered, ${emailSentCount} emails sent`,
            email_sent: emailSentCount,
            push_sent: pushSentCount,
            total_recipients: members?.length || 0,
            errors: errors.length > 0 ? errors : undefined
        });

    } catch (error) {
        console.error('Error sending notifications:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}

/**
 * Replace placeholder variables in text
 */
function replacePlaceholders(text, variables) {
    if (!text) return '';

    let result = text;
    for (const [key, value] of Object.entries(variables)) {
        const placeholder = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
        result = result.replace(placeholder, value !== undefined && value !== null ? String(value) : '');
    }
    return result;
}
