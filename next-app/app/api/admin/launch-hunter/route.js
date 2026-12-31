import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { runLaunchHunterForProduct } from '@/lib/server/demandHunter';

export const dynamic = 'force-dynamic';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);

        const [{ data: demands }, { data: runs }, { data: products }] = await Promise.all([
            supabaseAdmin
                .from('course_demand_requests')
                .select('*')
                .eq('institute_id', instituteId)
                .order('created_at', { ascending: false })
                .limit(500),
            supabaseAdmin
                .from('launch_hunter_runs')
                .select('*')
                .eq('institute_id', instituteId)
                .order('created_at', { ascending: false })
                .limit(25),
            supabaseAdmin
                .from('products')
                .select('id, title, price, status')
                .eq('institute_id', instituteId)
                .in('status', ['active', 'published'])
                .order('id', { ascending: false })
                .limit(200),
        ]);

        // Aggregate unmet demand by topic_key
        const byTopic = new Map();
        for (const row of demands || []) {
            const existing = byTopic.get(row.topic_key) || {
                topicKey: row.topic_key,
                topicLabel: row.topic_label,
                waitingCount: 0,
                notifiedCount: 0,
                channels: { whatsapp: 0, telegram: 0, youtube: 0, web: 0 },
                latestAt: row.created_at,
                sampleMessage: row.raw_message || '',
            };
            if (row.status === 'waiting') existing.waitingCount++;
            else existing.notifiedCount++;
            const ch = existing.channels[row.channel] !== undefined ? row.channel : 'web';
            existing.channels[ch]++;
            byTopic.set(row.topic_key, existing);
        }

        const demandSummary = Array.from(byTopic.values()).sort((a, b) => b.waitingCount - a.waitingCount);

        return NextResponse.json({
            success: true,
            demandSummary,
            runs: runs || [],
            products: products || [],
        });
    } catch (err) {
        console.error('[Launch Hunter GET] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const body = await req.json();
        const productId = parseInt(body?.productId || '0', 10);
        const instituteId = parseInt(body?.instituteId || '10', 10);
        const couponCode = String(body?.couponCode || '').trim();
        const dryRun = Boolean(body?.dryRun);
        const customKeywords = String(body?.keywords || '')
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);

        if (!productId) {
            return NextResponse.json({ success: false, error: 'productId is required' }, { status: 400 });
        }

        const summary = await runLaunchHunterForProduct({
            productId,
            instituteId,
            customKeywords,
            couponCode,
            dryRun,
        });

        return NextResponse.json({ success: true, summary });
    } catch (err) {
        console.error('[Launch Hunter POST] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
