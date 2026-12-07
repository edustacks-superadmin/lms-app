import { headers } from 'next/headers';
import { supabase, supabaseAdmin } from '../../lib/supabase';
import { fetchInstituteServer } from '../../lib/server/institute';
import { buildQuestionSlug } from '../../lib/questionSeo';

const CHUNK_SIZE = 25000;

export async function generateSitemaps() {
    const db = supabaseAdmin || supabase;
    if (!db) return [{ id: 0 }];

    const { count } = await db
        .from('questions')
        .select('id', { count: 'exact', head: true });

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

    // Fetch in batches of 1000 to respect Supabase PostgREST max-rows limit
    const entries = [];
    const batchSize = 1000;

    for (let offset = from; offset <= to; offset += batchSize) {
        const batchEnd = Math.min(offset + batchSize - 1, to);
        const { data, error } = await db
            .from('questions')
            .select('id, question_text, updated_at, created_at')
            .eq('institute_id', instituteId)
            .order('id', { ascending: true })
            .range(offset, batchEnd);

        if (error || !data || data.length === 0) break;

        for (const q of data) {
            entries.push({
                url: `${baseUrl}/question-answer/${buildQuestionSlug(q.question_text, q.id)}`,
                lastModified: q.updated_at || q.created_at || new Date(),
                changeFrequency: 'monthly',
                priority: 0.8,
            });
        }

        if (data.length < batchSize) break;
    }

    return entries;
}
