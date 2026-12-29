import { supabaseAdmin } from '@/lib/supabaseAdmin';

/**
 * Finds 2-3 active paid store products most relevant to a public SEO question/topic page.
 */
export async function getSeoMatchedProducts({ subjectName = '', folderName = '', questionText = '', instituteId = 10, limit = 3 } = {}) {
    try {
        const { data: products } = await supabaseAdmin
            .from('products')
            .select('id, title, price, strikethrough_price, image, slug, short_description')
            .eq('institute_id', instituteId)
            .eq('is_active', true)
            .gt('price', 0)
            .limit(150);

        if (!products || products.length === 0) return [];

        const context = `${subjectName} ${folderName} ${questionText}`.toLowerCase();

        // Detect stream/exam hints
        const wantsMech = /mech|thermo|fluid\s*machinery|ic\s*engine|manufacturing|399/.test(context);
        const wantsEee = /electrical|circuit|power\s*system|transformer|induction|400/.test(context);
        const wantsGs = /general\s*studies|polity|history|geography|economy|aptitude|tamil/.test(context);
        const wantsGate = /\bgate\b/.test(context);
        const wantsSsc = /\bssc\b/.test(context);
        const wantsJdo = /\bjdo\b|diploma|surveyor|draftsman|draughtsman|443/.test(context);

        const scored = products.map((p) => {
            const t = String(p.title || '').toLowerCase();
            let score = 0;

            if (wantsMech && /mech|399/.test(t)) score += 40;
            else if (wantsEee && /eee|electrical|400/.test(t)) score += 40;
            else if (wantsGs && /general\s*studies|\bgs\b|tamil/.test(t)) score += 35;
            else if (wantsGate && /\bgate\b/.test(t)) score += 35;
            else if (wantsSsc && /\bssc\b/.test(t)) score += 35;
            else if (wantsJdo && /\bjdo\b|diploma|443/.test(t)) score += 35;
            else if (!wantsMech && !wantsEee && !wantsGs && /civil|398|tnpsc\s*ae/.test(t)) score += 25;

            // Boost high-converting entry & combo packs
            if (/test\s*series/i.test(t)) score += 15;
            if (/pyq|booklet/i.test(t)) score += 14;
            if (/combo/i.test(t)) score += 12;
            if (/e-?notes/i.test(t)) score += 10;

            // Favor accessible price points (₹199 - ₹1999) over ₹15k/₹25k packs
            const price = Number(p.price || 0);
            if (price >= 199 && price <= 1999) score += 10;
            else if (price > 5000) score -= 10;

            return { ...p, _score: score };
        });

        scored.sort((a, b) => b._score - a._score || Number(a.price) - Number(b.price));

        return scored.slice(0, limit).map(({ _score, ...rest }) => rest);
    } catch (err) {
        console.warn('[SEO Matched Products] Error:', err?.message);
        return [];
    }
}
