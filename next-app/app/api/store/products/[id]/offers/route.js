import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
    try {
        const resolved = await params;
        const rawId = resolved?.id;
        let productId = /^\d+$/.test(String(rawId || '')) ? parseInt(rawId, 10) : null;

        if (!productId && rawId) {
            const { data: prod } = await supabaseAdmin
                .from('products')
                .select('id')
                .ilike('slug', String(rawId).trim())
                .maybeSingle();
            if (prod?.id) productId = prod.id;
        }

        const { data: offers, error } = await supabaseAdmin
            .from('offers')
            .select('id, code, discount_type, discount_value, max_discount_amount, min_order_value, start_date, end_date, valid_from, valid_to, applicable_products, show_on_checkout, status, max_uses, usage_count')
            .eq('institute_id', 10)
            .eq('type', 'coupon')
            .eq('status', 'active')
            .eq('show_on_checkout', true);

        if (error) throw error;

        const now = Date.now();
        const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

        const applicable = (offers || []).filter((o) => {
            if (!o.discount_value || Number(o.discount_value) <= 0) return false;
            if (o.max_uses && (o.usage_count || 0) >= o.max_uses) return false;
            const start = o.start_date || o.valid_from;
            if (start && new Date(start).getTime() > now) return false;
            if (Array.isArray(o.applicable_products) && o.applicable_products.length > 0 && productId) {
                if (!o.applicable_products.map(Number).includes(productId)) return false;
            }
            return true;
        });

        const timedCandidates = [];
        const evergreenCandidates = [];

        for (const o of applicable) {
            const endRaw = o.end_date || o.valid_to;
            if (endRaw) {
                const endMs = new Date(endRaw).getTime();
                if (endMs >= sevenDaysAgo) {
                    timedCandidates.push({
                        id: o.id,
                        code: o.code,
                        discount_type: o.discount_type,
                        discount_value: Number(o.discount_value),
                        expiresAt: new Date(endMs).toISOString(),
                        isExpired: endMs <= now,
                    });
                }
            } else {
                evergreenCandidates.push({
                    id: o.id,
                    code: o.code,
                    discount_type: o.discount_type,
                    discount_value: Number(o.discount_value),
                });
            }
        }

        // Prefer active timed offers first, soonest-to-expire first; otherwise most recently expired
        timedCandidates.sort((a, b) => {
            if (a.isExpired !== b.isExpired) return a.isExpired ? 1 : -1;
            return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
        });

        evergreenCandidates.sort((a, b) => b.discount_value - a.discount_value);

        return NextResponse.json({
            success: true,
            timedOffer: timedCandidates[0] || null,
            evergreenOffer: evergreenCandidates[0] || null,
        });
    } catch (err) {
        console.error('[Product Offers API] Error:', err);
        return NextResponse.json({ success: false, timedOffer: null, evergreenOffer: null }, { status: 500 });
    }
}
