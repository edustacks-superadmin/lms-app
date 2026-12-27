import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

const MASTER_COURSE_IDS = [275, 276];

// Default linked exam course content IDs per master_key (Civil: #245, #236, #51, #100; GS: #259, #51, #245)
const DEFAULT_LINKS = {
    'civil-01-eng-mechanics': [6379, 6620],
    'civil-02-som': [6377, 6345, 6621],
    'civil-03-structural-analysis': [6369, 6385, 6622],
    'civil-04-building-materials': [6380, 6368, 6317, 6617],
    'civil-05-concrete-tech': [6382, 6348, 6618],
    'civil-06-building-drawing-maint': [6565],
    'civil-07-cad': [6566],
    'civil-08-surveying': [6381, 6324, 6619],
    'civil-09-geotech': [6375, 6383, 6328, 6623],
    'civil-10-fluid-hydraulics': [6378, 6384, 6332, 6627],
    'civil-11-hydrology': [6389, 6373, 6335, 6628],
    'civil-11b-irrigation': [6635, 6636, 6637, 6638],
    'civil-12-rcc': [6386, 6371, 6350, 6625],
    'civil-13-steel': [6388, 6370, 6354, 6626],
    'civil-14-transportation': [6390, 6376, 6338, 6629],
    'civil-15-environmental': [6391, 6374, 6342, 6624],
    'civil-16-estimating': [6392, 6321, 6630],
    'civil-17-contracts-mgmt': [6567, 6372, 6631],
    'civil-18-adv-construction': [6393, 6632],
    'gs-01-indian-polity': [5982, 6360],
    'gs-02-indian-history': [5980, 6361],
    'gs-03-geography': [5981, 6362],
    'gs-04-indian-economy': [5983],
    'gs-05-general-science': [5979, 6363, 6396, 6401],
    'gs-06-environment-ecology': [5984, 6395],
    'gs-07-disaster-gis': [5985],
    'gs-08-computers-it': [6394],
    'gs-09-current-events-gk': [5978, 6397, 6402],
    'gs-10-reasoning': [5986, 6357, 6358, 6359, 6400],
    'gs-11-aptitude-math': [5987, 6399],
};

const LATEX_CMD_RE = /(?<![\\a-zA-Z])(approx|alpha|beta|gamma|delta|epsilon|theta|lambda|mu|nu|rho|sigma|tau|phi|psi|omega|Delta|Sigma|Omega|times|div|pm|mp|leq|geq|neq|equiv|propto|infty|sqrt|frac|circ|cdot|sin|cos|tan|partial)(?![a-z])/g;

function lintString(str) {
    if (typeof str !== 'string') return str;
    let out = str
        .replace(/\x0c/g, '\\f')
        .replace(/\x08/g, '\\b')
        .replace(/\r/g, '\\r')
        .replace(/\t/g, '\\t')
        .replace(/\n(?=(?:eq|abla|ot|u\b|atural))/g, '\\n')
        .replace(/\^circ\b/g, '^\\circ');

    out = out.replace(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g, (block) =>
        block.replace(LATEX_CMD_RE, (_, cmd) => `\\${cmd}`)
    );
    return out;
}

function lintEnote(obj) {
    const walk = (val) => {
        if (typeof val === 'string') return lintString(val);
        if (Array.isArray(val)) return val.map(walk);
        if (val && typeof val === 'object') {
            const res = {};
            for (const [k, v] of Object.entries(val)) res[k] = walk(v);
            return res;
        }
        return val;
    };
    const cleaned = walk(obj);
    if (Array.isArray(cleaned?.headings)) {
        cleaned.headings = cleaned.headings.map((h) => ({
            ...h,
            heading: typeof h.heading === 'string'
                ? h.heading.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
                : h.heading,
        }));
    }
    return cleaned;
}

export async function POST(request) {
    try {
        const { isAuthenticated, isAdmin } = await getAuthenticatedUser();
        if (!isAuthenticated || !isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const targetMasterKey = body?.masterKey || null;

        // 1. Fetch Master Courses (#275 Civil & #276 GS) chapters & eNotes
        const { data: masterChapters } = await supabaseAdmin
            .from('chapters')
            .select('id')
            .in('course_id', MASTER_COURSE_IDS);

        const masterChIds = (masterChapters || []).map((c) => c.id);
        if (masterChIds.length === 0) {
            return NextResponse.json({ error: 'Master Civil eNotes course not found' }, { status: 404 });
        }

        const { data: masterItems } = await supabaseAdmin
            .from('chapter_contents')
            .select('id, title, url')
            .in('chapter_id', masterChIds)
            .eq('type', 'enotes');

        // 2. Find all eNotes rows in other courses that already carry a master_key
        const { data: taggedTargets } = await supabaseAdmin
            .from('chapter_contents')
            .select('id, title, url')
            .eq('type', 'enotes')
            .ilike('url', '%"master_key"%');

        const targetsByKey = new Map();
        for (const [k, ids] of Object.entries(DEFAULT_LINKS)) {
            targetsByKey.set(k, new Set(ids));
        }
        for (const row of taggedTargets || []) {
            if (masterItems.some((m) => m.id === row.id)) continue;
            try {
                const parsed = JSON.parse(row.url || '{}');
                if (parsed.master_key) {
                    if (!targetsByKey.has(parsed.master_key)) targetsByKey.set(parsed.master_key, new Set());
                    targetsByKey.get(parsed.master_key).add(row.id);
                }
            } catch (_) {}
        }

        let modulesSynced = 0;
        let targetsUpdated = 0;

        for (const mItem of masterItems || []) {
            let masterJson;
            try {
                masterJson = lintEnote(JSON.parse(mItem.url));
            } catch (_) {
                continue;
            }
            const mKey = masterJson.master_key;
            if (!mKey) continue;
            if (targetMasterKey && mKey !== targetMasterKey) continue;

            // Save linted version back to Master if changed
            const lintedMasterStr = JSON.stringify(masterJson);
            if (lintedMasterStr !== mItem.url) {
                await supabaseAdmin.from('chapter_contents').update({ url: lintedMasterStr }).eq('id', mItem.id);
            }

            const linkedIds = Array.from(targetsByKey.get(mKey) || []);
            if (linkedIds.length === 0) continue;

            const { data: targetRows } = await supabaseAdmin
                .from('chapter_contents')
                .select('id, title, url')
                .in('id', linkedIds);

            for (const tRow of targetRows || []) {
                let tJson = {};
                try {
                    tJson = JSON.parse(tRow.url || '{}');
                } catch (_) {}

                const headingFilter = Array.isArray(tJson.heading_filter) ? new Set(tJson.heading_filter) : null;
                const customHeadings = Array.isArray(tJson.headings)
                    ? tJson.headings.filter((h) => h?.custom === true)
                    : [];

                const existingById = new Map(
                    (Array.isArray(tJson.headings) ? tJson.headings : [])
                        .filter((h) => h && h.id)
                        .map((h) => [h.id, h])
                );

                let syncedHeadings = (masterJson.headings || [])
                    .filter((h) => !headingFilter || headingFilter.has(h.id))
                    .map((h) => {
                        const prev = existingById.get(h.id);
                        if (!prev) return h;
                        const merged = { ...h };
                        // Never wipe target slides/audio if Master doesn't have them yet
                        if ((!Array.isArray(merged.slides) || merged.slides.length === 0) && Array.isArray(prev.slides) && prev.slides.length > 0) {
                            merged.slides = prev.slides;
                        }
                        if (!merged.audioUrl && prev.audioUrl) {
                            merged.audioUrl = prev.audioUrl;
                        }
                        return merged;
                    });

                // Append any exam-specific custom headings that aren't in Master
                const masterIds = new Set(syncedHeadings.map((h) => h.id));
                for (const ch of customHeadings) {
                    if (!masterIds.has(ch.id)) syncedHeadings.push(ch);
                }

                const mergedJson = {
                    ...tJson,
                    master_key: mKey,
                    title: tJson.title || tRow.title || masterJson.title,
                    subject: tJson.subject || masterJson.subject,
                    version: masterJson.version || '1.0',
                    description: tJson.description || masterJson.description,
                    headings: syncedHeadings,
                };

                await supabaseAdmin
                    .from('chapter_contents')
                    .update({ url: JSON.stringify(mergedJson) })
                    .eq('id', tRow.id);

                targetsUpdated++;
            }
            modulesSynced++;
        }

        return NextResponse.json({
            success: true,
            modulesSynced,
            targetsUpdated,
            message: `Synced ${modulesSynced} master module(s) across ${targetsUpdated} linked course item(s).`,
        });
    } catch (error) {
        console.error('Master eNotes sync error:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
