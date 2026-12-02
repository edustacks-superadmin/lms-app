'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
    X, Check, Loader2, Bold, Italic, Strikethrough, Link as LinkIcon, 
    Heading1, Quote, Code, List, ListOrdered, AlignLeft, Undo, Redo 
} from 'lucide-react';

const DEFAULT_EMAIL_SUBJECT = '[{{institute_name}}] {{ content_name }} has been added to the course {{course_name}}';

const DEFAULT_EMAIL_BODY = `Hello {{user_name}},
A new content {{content_name}} has been added to the course {{course_name}}.
Click here to take the content.

Cheers
{{institute_name}}`;

const DEFAULT_PUSH_TITLE = '{{content_name}} available';
const DEFAULT_PUSH_SUMMARY = '{{content_path}}';

export default function SendNotificationModal({
    isOpen = true,
    onClose,
    contentId,
    contentName = '',
    chapterName = '',
    chapterId,
    courseId,
    courseName = '',
    onSuccess,
    isPage = false
}) {
    const [sendEmail, setSendEmail] = useState(true);
    const [sendPush, setSendPush] = useState(true);
    const [targetAudience, setTargetAudience] = useState('mobile_only'); // 'mobile_only' | 'all_members'
    const [emailSubject, setEmailSubject] = useState(DEFAULT_EMAIL_SUBJECT);
    const [emailBody, setEmailBody] = useState(DEFAULT_EMAIL_BODY);
    const [pushTitle, setPushTitle] = useState(DEFAULT_PUSH_TITLE);
    const [pushSummary, setPushSummary] = useState(DEFAULT_PUSH_SUMMARY);
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState(null);

    const bodyTextareaRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setEmailSubject(DEFAULT_EMAIL_SUBJECT);
            setEmailBody(DEFAULT_EMAIL_BODY);
            setPushTitle(DEFAULT_PUSH_TITLE);
            setPushSummary(DEFAULT_PUSH_SUMMARY);
            setTargetAudience('mobile_only');
            setResult(null);
        }
    }, [isOpen, contentId]);

    if (!isOpen && !isPage) return null;

    // Formatting toolbar helper for textarea
    const insertFormatting = (prefix, suffix = '') => {
        const textarea = bodyTextareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const previousValue = emailBody;
        const selectedText = previousValue.substring(start, end);
        const replacement = prefix + (selectedText || 'text') + suffix;

        const newValue = previousValue.substring(0, start) + replacement + previousValue.substring(end);
        setEmailBody(newValue);

        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selectedText ? selectedText.length : 4));
        }, 50);
    };

    const handleSend = async () => {
        if (sending) return;
        if (!sendEmail && !sendPush) {
            alert('Please select at least one notification method (Email or Push Notification).');
            return;
        }

        setSending(true);
        setResult(null);

        const contentPath = [courseName, chapterName, contentName].filter(Boolean).join(' > ');

        try {
            const response = await fetch('/api/notifications/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    content_id: contentId,
                    course_id: courseId,
                    chapter_id: chapterId,
                    content_name: contentName,
                    chapter_name: chapterName,
                    course_name: courseName,
                    content_path: contentPath,
                    send_email: sendEmail,
                    send_push: sendPush,
                    target_audience: targetAudience,
                    email_subject: emailSubject,
                    email_body: emailBody,
                    push_title: pushTitle,
                    push_summary: pushSummary
                })
            });

            const data = await response.json();

            if (data.success) {
                setResult({
                    type: 'success',
                    message: `Notifications sent successfully! Email: ${data.email_sent || 0}, Push: ${data.push_sent || 0} of ${data.total_recipients || 0} eligible students`
                });
                if (onSuccess) onSuccess(data);
                setTimeout(() => {
                    if (onClose) onClose();
                }, 2000);
            } else {
                setResult({
                    type: 'error',
                    message: data.error || 'Failed to send notifications'
                });
            }
        } catch (error) {
            setResult({
                type: 'error',
                message: error.message || 'An unexpected error occurred'
            });
        } finally {
            setSending(false);
        }
    };

    const contentForm = (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col max-w-4xl w-full">
            {/* Header info */}
            <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100">
                <div className="md:w-1/3 pr-4">
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                        Notify Students
                    </h2>
                    <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                        When enabled, all students who have access to this content will receive a notification, except those who have already accessed the content.
                    </p>
                    {contentName && (
                        <div className="mt-3 inline-block px-3 py-1 bg-slate-100 text-slate-700 text-xs font-semibold rounded-md border border-slate-200">
                            Target: {contentName}
                        </div>
                    )}

                    {/* Target Audience Selector */}
                    <div className="mt-5 pt-4 border-t border-slate-200">
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                            Target Audience
                        </label>
                        <div className="space-y-2.5">
                            <label className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-all ${
                                targetAudience === 'mobile_only' 
                                    ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400' 
                                    : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}>
                                <input
                                    type="radio"
                                    name="targetAudience"
                                    value="mobile_only"
                                    checked={targetAudience === 'mobile_only'}
                                    onChange={() => setTargetAudience('mobile_only')}
                                    className="mt-0.5 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                                />
                                <div>
                                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                        <span>📱 Mobile App Users</span>
                                        <span className="text-[10px] bg-emerald-100 text-emerald-700 font-semibold px-1.5 py-0.5 rounded">Default</span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                        Students who logged into the mobile app (fast & targeted)
                                    </p>
                                </div>
                            </label>

                            <label className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-all ${
                                targetAudience === 'all_members' 
                                    ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400' 
                                    : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}>
                                <input
                                    type="radio"
                                    name="targetAudience"
                                    value="all_members"
                                    checked={targetAudience === 'all_members'}
                                    onChange={() => setTargetAudience('all_members')}
                                    className="mt-0.5 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                                />
                                <div>
                                    <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                        <span>👥 All Registered Members</span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                        Every registered member in the database
                                    </p>
                                </div>
                            </label>
                        </div>
                    </div>
                </div>

                <div className="md:w-2/3 flex flex-col gap-6">
                    {/* By Email Section */}
                    <div>
                        <label className="flex items-center gap-2.5 cursor-pointer select-none mb-3">
                            <input
                                type="checkbox"
                                checked={sendEmail}
                                onChange={(e) => setSendEmail(e.target.checked)}
                                className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                            />
                            <span className="text-sm font-semibold text-slate-900">By Email</span>
                        </label>

                        {sendEmail && (
                            <div className="pl-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Subject
                                    </label>
                                    <input
                                        type="text"
                                        value={emailSubject}
                                        onChange={(e) => setEmailSubject(e.target.value)}
                                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-sm transition-all"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Body
                                    </label>

                                    {/* Rich Text Toolbar */}
                                    <div className="border border-slate-200 rounded-lg overflow-hidden shadow-sm focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
                                        <div className="flex items-center flex-wrap gap-1 p-1.5 bg-slate-50 border-b border-slate-200 text-slate-600">
                                            <button type="button" onClick={() => insertFormatting('**', '**')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Bold"><Bold size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('*', '*')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Italic"><Italic size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('~~', '~~')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Strikethrough"><Strikethrough size={14} /></button>
                                            <div className="w-px h-4 bg-slate-300 mx-0.5" />
                                            <button type="button" onClick={() => insertFormatting('[', '](https://)')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Link"><LinkIcon size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('# ', '')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Heading"><Heading1 size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('> ', '')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Quote"><Quote size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('`', '`')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Code"><Code size={14} /></button>
                                            <div className="w-px h-4 bg-slate-300 mx-0.5" />
                                            <button type="button" onClick={() => insertFormatting('- ', '')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Bullet List"><List size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('1. ', '')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Numbered List"><ListOrdered size={14} /></button>
                                            <button type="button" onClick={() => insertFormatting('', '')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Align"><AlignLeft size={14} /></button>
                                            <div className="w-px h-4 bg-slate-300 mx-0.5" />
                                            <button type="button" onClick={() => document.execCommand('undo')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Undo"><Undo size={14} /></button>
                                            <button type="button" onClick={() => document.execCommand('redo')} className="p-1 hover:bg-slate-200 rounded text-slate-700" title="Redo"><Redo size={14} /></button>
                                        </div>

                                        <textarea
                                            ref={bodyTextareaRef}
                                            value={emailBody}
                                            onChange={(e) => setEmailBody(e.target.value)}
                                            rows={6}
                                            className="w-full p-3 text-sm text-slate-800 outline-none resize-y font-sans leading-relaxed"
                                        />
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1.5">
                                        Email can use the following placeholders: <span className="font-mono text-slate-600">user_name, institute_name, content_name, course_name, content_url</span>
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="border-t border-slate-200 my-1" />

                    {/* By Push Notification Section */}
                    <div>
                        <label className="flex items-center gap-2.5 cursor-pointer select-none mb-3">
                            <input
                                type="checkbox"
                                checked={sendPush}
                                onChange={(e) => setSendPush(e.target.checked)}
                                className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                            />
                            <span className="text-sm font-semibold text-slate-900">By Push Notification</span>
                        </label>

                        {sendPush && (
                            <div className="pl-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Title
                                    </label>
                                    <input
                                        type="text"
                                        value={pushTitle}
                                        onChange={(e) => setPushTitle(e.target.value)}
                                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-sm transition-all"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Summary
                                    </label>
                                    <textarea
                                        value={pushSummary}
                                        onChange={(e) => setPushSummary(e.target.value)}
                                        rows={3}
                                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-sm transition-all resize-y font-sans"
                                    />
                                    <p className="text-xs text-slate-400 mt-1.5">
                                        Push notification can use the following placeholders: <span className="font-mono text-slate-600">content_name, course_name, content_path</span>
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Bottom Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                {result ? (
                    <div className={`text-xs font-medium px-3 py-1.5 rounded-md ${result.type === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                        {result.message}
                    </div>
                ) : <div />}

                <div className="flex items-center gap-3">
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg shadow-sm transition-colors"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleSend}
                        disabled={sending || (!sendEmail && !sendPush)}
                        className="px-6 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg shadow-sm transition-all flex items-center gap-2"
                    >
                        {sending ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                Sending...
                            </>
                        ) : (
                            'Send'
                        )}
                    </button>
                </div>
            </div>
        </div>
    );

    if (isPage) {
        return (
            <div className="min-h-screen bg-slate-50/50 p-6 md:p-10 flex justify-center items-start">
                {contentForm}
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="relative w-full max-w-4xl my-8">
                {contentForm}
            </div>
        </div>
    );
}
