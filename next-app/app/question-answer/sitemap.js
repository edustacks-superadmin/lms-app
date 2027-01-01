import { headers } from 'next/headers';
import { supabase, supabaseAdmin } from '../../lib/supabase';
import { fetchInstituteServer } from '../../lib/server/institute';
import { buildQuestionSlug } from '../../lib/questionSeo';

export const revalidate = 86400;

const CHUNK_SIZE = 5000;
const BATCH_SIZE = 1000;

export async function generateSitemaps() {
    const db = supabaseAdmin || supabase;
    if (!db) return [{ id: 0 }];

    const { count } = await db
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('seo_indexable', true);

    const total = count || 0;
    const numSitemaps = Math.max(1, Math.ceil(total / CHUNK_SIZE));
    return Array.from({ length: numSitemaps }, (_, id) => ({ id }));
}

export default async function sitemap({ id }) {
    const db = supabaseAdmin || supabase;
    if (!db) return [];

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;

    const headersList = await headers();
    const host = headersList.get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
    const baseUrl = `${protocol}://${host}`;

    const chunkId = Number(id) || 0;
    const from = chunkId * CHUNK_SIZE;
    const to = from + CHUNK_SIZE - 1;

    // Run 5x 1000-row range queries in parallel so response completes in <1.5s
    const batchPromises = [];
    for (let offset = from; offset <= to; offset += BATCH_SIZE) {
        const batchEnd = Math.min(offset + BATCH_SIZE - 1, to);
        batchPromises.push(
            db
                .from('questions')
                .select('id, question_text, updated_at, created_at')
                .eq('institute_id', instituteId)
                .eq('seo_indexable', true)
                .order('id', { ascending: true })
                .range(offset, batchEnd)
        );
    }

    const results = await Promise.all(batchPromises);
    const entries = [];

    for (const res of results) {
        if (res.error || !res.data) continue;
        for (const q of res.data) {
            entries.push({
                url: `${baseUrl}/question-answer/${buildQuestionSlug(q.question_text, q.id)}`,
                lastModified: q.updated_at || q.created_at || new Date(),
                changeFrequency: 'monthly',
                priority: 0.8,
            });
        }
    }

    return entries;
}
