import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export async function runSeoGuideBuilder({ agentId, branchLabel, topics, storeFilterUrl }) {
    const start = Date.now();
    if (!(await isAgentEnabled(agentId))) {
        return { success: true, skipped: true, reason: 'Agent is paused' };
    }

    try {
        const apiKey = (process.env.GEMINI_API_KEYS || '').split(',').map(s => s.trim()).find(Boolean) || process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

        const { data: prevRuns } = await supabaseAdmin
            .from('ai_agent_runs')
            .select('meta')
            .eq('agent_id', agentId)
            .eq('status', 'ok')
            .order('created_at', { ascending: false })
            .limit(20);

        const usedTopics = new Set((prevRuns || []).map(r => r?.meta?.topicKey).filter(Boolean));
        const picked = topics.find(t => !usedTopics.has(t.key)) || topics[0];

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

        const prompt = `Write a structured, high-converting SEO guide article in clean HTML (<h2>, <h3>, <p>, <ul>, <li>, <table>) for Indian competitive engineering aspirants (${branchLabel}) on:
Topic: ${picked.title}

Include:
1. Exam Overview & Eligibility
2. High-Weightage Syllabus Units
3. Previous Year Cutoff & Safe Score Range
4. 30-Day PYQ & Revision Strategy
5. A clear CTA section linking to:
   - Store Filter: https://maheshiesacademy.edustacks.co.in${storeFilterUrl}
   - Free Solved PYQs: https://maheshiesacademy.edustacks.co.in/questions-bank

Keep it accurate, practical, and ~500-700 words.`;

        const result = await model.generateContent(prompt);
        const htmlContent = result.response.text().replace(/^```html\s*/i, '').replace(/```\s*$/i, '').trim();
        const slug = `${picked.key}-${Date.now()}`;

        const { data: post, error: insertErr } = await supabaseAdmin
            .from('posts')
            .insert({
                title: picked.title,
                slug,
                summary: `Complete ${picked.title} — syllabus weightage, cutoff trends, and solved PYQ strategy.`,
                content: htmlContent,
                status: 'draft',
                access_control: 'Public',
                institute_id: 10,
                is_deleted: false,
            })
            .select('id, title, slug')
            .single();

        if (insertErr) throw new Error(insertErr.message);

        const chatIds = await getAdminNotificationChatIds();
        const msg = `✍️ <b>SEO Draft Created (${branchLabel}):</b>\n• <b>${post.title}</b> (Post ID #${post.id})\n• Review & publish in <code>/admin/posts</code>`;
        for (const chatId of chatIds) {
            await sendMessage(chatId, msg, { parse_mode: 'HTML' });
        }

        await logAgentRun({
            agentId,
            status: 'ok',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - start,
            meta: { topicKey: picked.key, postId: post.id },
        });

        return { success: true, postId: post.id, title: post.title, status: 'draft' };
    } catch (err) {
        await logAgentRun({
            agentId,
            status: 'error',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'SEO guide builder failed',
        });
        return { success: false, error: err?.message || 'SEO guide builder failed' };
    }
}
