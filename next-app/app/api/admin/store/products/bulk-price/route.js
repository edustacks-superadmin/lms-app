import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const ALLOWED_ADMIN_ROLES = new Set(['admin', 'superadmin', 'super_admin', 'staff', 'instructor', 'owner']);

function roundUpTo9(val) {
    const n = Math.max(9, Math.ceil(Number(val) || 0));
    const rem = n % 10;
    return rem === 9 ? n : n + (9 - rem);
}

async function verifyAdminCaller(req) {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
        return { ok: false, status: 401, error: 'Authentication required for bulk price updates' };
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user) {
        return { ok: false, status: 401, error: 'Invalid or expired session' };
    }

    let member = null;
    const { data: byAuth } = await supabaseAdmin
        .from('members')
        .select('id, role')
        .eq('auth_user_id', user.id)
        .maybeSingle();
    member = byAuth;

    if (!member && user.email) {
        const { data: byEmail } = await supabaseAdmin
            .from('members')
            .select('id, role')
            .ilike('email', user.email)
            .maybeSingle();
        member = byEmail;
    }

    const role = String(member?.role || '').toLowerCase().trim();
    if (!member || !ALLOWED_ADMIN_ROLES.has(role)) {
        return { ok: false, status: 403, error: 'Admin or staff permission required' };
    }

    return { ok: true, memberId: member.id, role };
}

export async function POST(req) {
    try {
        const auth = await verifyAdminCaller(req);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const body = await req.json();
        const updates = Array.isArray(body?.updates) ? body.updates : [];
        const enforceRoundTo9 = body?.roundTo9 !== false;

        if (updates.length === 0) {
            return NextResponse.json({ error: 'No product updates provided' }, { status: 400 });
        }

        const parsedUpdates = updates
            .map((u) => {
                const id = parseInt(u.id, 10);
                const rawPrice = Number(u.price);
                if (!Number.isFinite(id) || !Number.isFinite(rawPrice) || rawPrice < 1) return null;

                const finalPrice = enforceRoundTo9 ? roundUpTo9(rawPrice) : Math.round(rawPrice);
                let finalMrp = undefined;
                if (u.strikethrough_price === null) {
                    finalMrp = null;
                } else if (u.strikethrough_price !== undefined) {
                    const rawMrp = Number(u.strikethrough_price);
                    if (Number.isFinite(rawMrp) && rawMrp > 0) {
                        finalMrp = enforceRoundTo9 ? roundUpTo9(rawMrp) : Math.round(rawMrp);
                    }
                }
                return { id, finalPrice, finalMrp };
            })
            .filter(Boolean);

        if (parsedUpdates.length === 0) {
            return NextResponse.json({ error: 'No valid price updates found' }, { status: 400 });
        }

        // Fetch existing prices to skip no-ops, protect MRP >= price, and capture undo snapshots
        const ids = parsedUpdates.map((u) => u.id);
        const { data: existingRows, error: fetchErr } = await supabaseAdmin
            .from('products')
            .select('id, price, strikethrough_price')
            .in('id', ids);

        if (fetchErr) {
            throw fetchErr;
        }

        const existingMap = new Map((existingRows || []).map((r) => [r.id, r]));
        const nowIso = new Date().toISOString();

        const sanitized = [];
        const previousSnapshots = [];
        let skippedCount = 0;

        for (const u of parsedUpdates) {
            const cur = existingMap.get(u.id);
            if (!cur) {
                skippedCount++;
                continue;
            }

            const curPrice = Number(cur.price) || 0;
            const curMrp = cur.strikethrough_price !== null && cur.strikethrough_price !== undefined
                ? Number(cur.strikethrough_price)
                : null;

            const payload = {
                price: u.finalPrice,
                updated_at: nowIso,
            };

            let targetMrp = curMrp;
            if (u.finalMrp !== undefined) {
                targetMrp = u.finalMrp;
                payload.strikethrough_price = targetMrp;
            } else if (curMrp !== null && curMrp > 0 && u.finalPrice > curMrp) {
                // Keep MRP above selling price so discount badges never invert
                targetMrp = enforceRoundTo9 ? roundUpTo9(u.finalPrice * 1.5) : Math.round(u.finalPrice * 1.5);
                payload.strikethrough_price = targetMrp;
            }

            if (payload.price === curPrice && targetMrp === curMrp) {
                skippedCount++;
                continue;
            }

            previousSnapshots.push({
                id: u.id,
                price: curPrice,
                strikethrough_price: curMrp,
            });
            sanitized.push({ id: u.id, payload });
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
            skippedCount,
            failedCount,
            previousSnapshots,
        });
    } catch (error) {
        console.error('[Bulk Price Update] Error:', error);
        return NextResponse.json({ error: error.message || 'Failed to update prices' }, { status: 500 });
    }
}
