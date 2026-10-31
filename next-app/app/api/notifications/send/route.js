import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendEmail } from '@/lib/emailHelper';

// Admin Supabase client for bypassing RLS
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Send notifications to enrolled students about new content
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
            sent_by
        } = await req.json();

        if (!course_id) {
            return NextResponse.json({ success: false, error: 'Course ID is required' }, { status: 400 });
        }

        // Get institute settings
        const { data: settings } = await supabaseAdmin
            .from('institute_settings')
            .select('name, logo_url')
            .single();

        const instituteName = settings?.name || 'Mahesh IES Academy';
        const logoUrl = settings?.logo_url || '';
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://maheshiesacademy.edustacks.co.in';
        
        // Universal web and mobile link
        const contentUrl = content_id 
            ? `${baseUrl}/course/content/${content_id}`
            : `${baseUrl}/student/course/${course_id}`;
        const mobileContentUrl = content_id 
            ? `maheshiesacademy://course/content/${content_id}`
            : `maheshiesacademy://course/${course_id}`;

        const resolvedContentPath = content_path || [course_name, chapter_name, content_name].filter(Boolean).join(' > ');

        // Step 1: Get active enrollments for this course
        const { data: enrollments, error: enrollError } = await supabaseAdmin
            .from('enrollments')
            .select('student_id, status')
            .eq('course_id', course_id)
            .in('status', ['active', 'completed']);

        if (enrollError) {
            console.error('Error fetching enrollments:', enrollError);
            return NextResponse.json({ success: false, error: 'Failed to fetch enrolled students: ' + enrollError.message }, { status: 500 });
        }

        if (!enrollments || enrollments.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No enrolled students found',
                email_sent: 0,
                push_sent: 0,
                total_recipients: 0
            });
        }

        // Step 2: Get member details
        let studentIds = enrollments.map(e => e.student_id);

        // Step 3: Filter out students who have ALREADY accessed this content
        if (content_id) {
            const accessedStudentIds = new Set();

            // Check content progress
            const { data: progressRecords } = await supabaseAdmin
                .from('content_progress')
                .select('member_id')
                .eq('content_id', content_id);

            (progressRecords || []).forEach(p => accessedStudentIds.add(p.member_id));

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

                (attemptRecords || []).forEach(a => accessedStudentIds.add(a.member_id));
            }

            if (accessedStudentIds.size > 0) {
                studentIds = studentIds.filter(id => !accessedStudentIds.has(id));
            }
        }

        if (studentIds.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'All enrolled students have already accessed this content.',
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
        if (send_email && email_subject && email_body) {
            for (const member of members) {
                if (!member?.email) continue;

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

                // Convert simple newlines to HTML paragraphs/breaks if plain text
                const formattedBody = personalizedBody.includes('<p>') 
                    ? personalizedBody 
                    : personalizedBody.split('\n\n').map(p => `<p>${p.replace(/\n/g, '<br/>')}</p>`).join('');

                try {
                    const result = await sendEmail({
                        to: member.email,
                        instituteId: 10,
                        subject: personalizedSubject,
                        html: formattedBody
                    });

                    if (result.success) {
                        emailSentCount++;
                    } else {
                        errors.push(`Email to ${member.email}: ${result.error}`);
                    }
                } catch (err) {
                    errors.push(`Email to ${member.email}: ${err.message}`);
                }
            }
        }

        // Send push notifications (Mobile App)
        if (send_push && push_title) {
            const memberIds = members.map(m => m.id);

            const { data: pushTokens, error: tokenError } = await supabaseAdmin
                .from('push_tokens')
                .select('expo_push_token, member_id')
                .in('member_id', memberIds)
                .eq('is_active', true);

            if (!tokenError && pushTokens && pushTokens.length > 0) {
                // Deep link destination in the mobile app:
                const deepLinkUrl = content_id ? `/course/content/${content_id}` : `/course/${course_id}`;

                const messages = pushTokens.map(token => {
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
                            course_id,
                            chapter_id,
                            url: deepLinkUrl
                        }
                    };
                });

                // Send to Expo Push API in chunks of 100
                const CHUNK_SIZE = 100;
                for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
                    const chunk = messages.slice(i, i + CHUNK_SIZE);
                    try {
                        const response = await fetch('https://exp.host/--/api/v2/push/send', {
                            method: 'POST',
                            headers: {
                                'Accept': 'application/json',
                                'Accept-Encoding': 'gzip, deflate',
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify(chunk)
                        });

                        const result = await response.json();
                        if (result.data) {
                            pushSentCount += result.data.filter(r => r.status === 'ok').length;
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
                    course_id,
                    sent_by: sent_by || null,
                    notification_type: send_email && send_push ? 'both' : (send_email ? 'email' : 'push'),
                    subject: email_subject || push_title,
                    body: email_body || push_summary,
                    recipients_count: members.length,
                    email_sent_count: emailSentCount,
                    push_sent_count: pushSentCount
                });
        } catch (logError) {
            console.error('Error logging notification:', logError);
        }

        return NextResponse.json({
            success: true,
            message: 'Notifications sent successfully',
            email_sent: emailSentCount,
            push_sent: pushSentCount,
            total_recipients: members.length,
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
        // Handle both {{key}} and {{ key }}
        const placeholder = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
        result = result.replace(placeholder, value !== undefined && value !== null ? String(value) : '');
    }
    return result;
}
