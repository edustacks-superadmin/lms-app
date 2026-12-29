import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { isAgentEnabled, logAgentRun } from '@/lib/server/agentTelemetry';
import { getAdminNotificationChatIds } from '@/lib/telegram-admin/orderNotifier';
import { sendMessage } from '@/lib/telegram-admin/client';

export const maxDuration = 30;

/**
 * Store Product Description & Tag Auditor
 * GET /api/cron/product-qa
 */
export async function GET(req) {
    const start = Date.now();
    try {
        const cronSecret = req.headers.get('x-cron-secret');
        const expectedSecret = process.env.CRON_SECRET;
        if (expectedSecret && cronSecret !== expectedSecret) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        if (!(await isAgentEnabled('product-catalog-qa'))) {
            return NextResponse.json({ success: true, skipped: true, reason: 'Agent is paused' });
        }

        const { data: products, error } = await supabaseAdmin
            .from('products')
            .select('id, title, description, short_description, image, tags')
            .eq('is_active', true)
            .order('id', { ascending: false });

        if (error) {
            throw new Error(error.message);
        }

        const weakDescription = [];
        const missingImage = [];
        const missingTags = [];

        for (const p of products || []) {
            const plainDesc = String(p.description || '').replace(/<[^>]+>/g, ' ').trim();
            if (plainDesc.length < 80) weakDescription.push({ id: p.id, title: p.title });
            if (!p.image) missingImage.push({ id: p.id, title: p.title });
            if (!Array.isArray(p.tags) || p.tags.length === 0) missingTags.push({ id: p.id, title: p.title });
        }

        if (weakDescription.length > 0 || missingImage.length > 0 || missingTags.length > 0) {
            const lines = [];
            if (weakDescription.length > 0) {
                lines.push(`• <b>Short/Missing Description (${weakDescription.length}):</b> ${weakDescription.slice(0, 5).map(x => `#${x.id} ${x.title}`).join(', ')}`);
            }
            if (missingImage.length > 0) {
                lines.push(`• <b>Missing Thumbnail (${missingImage.length}):</b> ${missingImage.slice(0, 5).map(x => `#${x.id} ${x.title}`).join(', ')}`);
            }
            if (missingTags.length > 0) {
                lines.push(`• <b>Missing Store Tags (${missingTags.length}):</b> ${missingTags.slice(0, 5).map(x => `#${x.id} ${x.title}`).join(', ')}`);
            }

            const chatIds = await getAdminNotificationChatIds();
            const msg = `🛍️ <b>Product Catalog QA Audit</b> (${products?.length || 0} active)\n\n${lines.join('\n')}`;
            for (const chatId of chatIds) {
                await sendMessage(chatId, msg, { parse_mode: 'HTML' });
            }
        }

        await logAgentRun({
            agentId: 'product-catalog-qa',
            status: 'ok',
            provider: 'internal',
            model: 'product-qa',
            latencyMs: Date.now() - start,
            meta: {
                activeProducts: products?.length || 0,
                weakDescription: weakDescription.length,
                missingImage: missingImage.length,
                missingTags: missingTags.length,
            },
        });

        return NextResponse.json({
            success: true,
            activeProducts: products?.length || 0,
            weakDescription: weakDescription.length,
            missingImage: missingImage.length,
            missingTags: missingTags.length,
        });
    } catch (err) {
        await logAgentRun({
            agentId: 'product-catalog-qa',
            status: 'error',
            provider: 'internal',
            model: 'product-qa',
            latencyMs: Date.now() - start,
            errorMessage: err?.message || 'Product QA failed',
        });
        return NextResponse.json({ success: false, error: err?.message || 'Product QA failed' }, { status: 500 });
    }
}
