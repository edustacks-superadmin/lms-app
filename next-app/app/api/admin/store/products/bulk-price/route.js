import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

function roundUpTo9(val) {
    const n = Math.max(9, Math.ceil(Number(val) || 0));
    const rem = n % 10;
    return rem === 9 ? n : n + (9 - rem);
}

export async function POST(req) {
    try {
        const body = await req.json();
        const updates = Array.isArray(body?.updates) ? body.updates : [];
        const enforceRoundTo9 = body?.roundTo9 !== false;

        if (updates.length === 0) {
            return NextResponse.json({ error: 'No product updates provided' }, { status: 400 });
        }

        const sanitized = updates
            .map((u) => {
                const id = parseInt(u.id, 10);
                const rawPrice = Number(u.price);
                if (!Number.isFinite(id) || !Number.isFinite(rawPrice) || rawPrice < 1) return null;

                const finalPrice = enforceRoundTo9 ? roundUpTo9(rawPrice) : Math.round(rawPrice);
                const payload = {
                    price: finalPrice,
                    updated_at: new Date().toISOString(),
                };

                if (u.strikethrough_price !== undefined && u.strikethrough_price !== null) {
                    const rawMrp = Number(u.strikethrough_price);
                    if (Number.isFinite(rawMrp) && rawMrp > 0) {
                        payload.strikethrough_price = enforceRoundTo9 ? roundUpTo9(rawMrp) : Math.round(rawMrp);
                    }
                }
                return { id, payload };
            })
            .filter(Boolean);

        if (sanitized.length === 0) {
            return NextResponse.json({ error: 'No valid price updates found' }, { status: 400 });
        }

        let updatedCount = 0;
        let failedCount = 0;
        const BATCH_SIZE = 10;

        for (let i = 0; i < sanitized.length; i += BATCH_SIZE) {
            const batch = sanitized.slice(i, i + BATCH_SIZE);
            const results = await Promise.allSettled(
                batch.map(({ id, payload }) =>
                    supabaseAdmin.from('products').update(payload).eq('id', id)
                )
            );
            for (const res of results) {
                if (res.status === 'fulfilled' && !res.value?.error) updatedCount++;
                else failedCount++;
            }
        }

        return NextResponse.json({
            success: true,
            updatedCount,
            failedCount,
        });
    } catch (error) {
        console.error('[Bulk Price Update] Error:', error);
        return NextResponse.json({ error: error.message || 'Failed to update prices' }, { status: 500 });
    }
}
