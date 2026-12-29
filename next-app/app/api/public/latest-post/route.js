import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const instituteId = Number(searchParams.get('instituteId') || 10);

    const { data: post, error } = await supabaseAdmin
      .from('posts')
      .select('id, title, slug, summary, publication_date, created_at')
      .eq('status', 'published')
      .eq('access_control', 'Public')
      .eq('is_deleted', false)
      .eq('institute_id', instituteId)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { success: true, post: post || null },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to fetch latest post' },
      { status: 500 }
    );
  }
}
