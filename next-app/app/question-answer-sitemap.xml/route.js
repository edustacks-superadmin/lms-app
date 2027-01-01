import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { supabase, supabaseAdmin } from '../../lib/supabase';
import { fetchInstituteServer } from '../../lib/server/institute';

const CHUNK_SIZE = 5000;

export async function GET() {
    const db = supabaseAdmin || supabase;
    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;

    const headersList = await headers();
    const host = headersList.get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https';
    const baseUrl = `${protocol}://${host}`;

    let total = 0;
    if (db) {
        const { count } = await db
            .from('questions')
            .select('id', { count: 'exact', head: true })
            .eq('institute_id', instituteId)
            .eq('seo_indexable', true);
        total = count || 0;
    }

    const numSitemaps = Math.max(1, Math.ceil(total / CHUNK_SIZE));
    const now = new Date().toISOString();

    const sitemapsXml = Array.from({ length: numSitemaps }, (_, i) => (
        `  <sitemap>\n    <loc>${baseUrl}/question-answer/sitemap/${i}.xml</loc>\n    <lastmod>${now}</lastmod>\n  </sitemap>`
    )).join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapsXml}\n</sitemapindex>`;

    return new NextResponse(xml, {
        status: 200,
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=86400',
        },
    });
}
