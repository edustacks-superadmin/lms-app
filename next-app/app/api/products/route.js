import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    const instituteId = searchParams.get('instituteId');

    if (!instituteId) {
        return NextResponse.json({ error: 'Institute ID is required' }, { status: 400 });
    }

    try {
        const { data: products, error: prodErr } = await supabaseAdmin
            .from('products')
            .select('*')
            .eq('institute_id', parseInt(instituteId, 10))
            .order('display_order', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false });

        if (prodErr) throw prodErr;

        const allTagIds = [...new Set(
            (products || []).flatMap(p => Array.isArray(p.tags) ? p.tags.map(Number) : [])
        )].filter(id => !isNaN(id) && id > 0);

        let tagsMap = {};
        if (allTagIds.length > 0) {
            const { data: tags } = await supabaseAdmin
                .from('tags')
                .select('id, name, color')
                .in('id', allTagIds);
            (tags || []).forEach(t => {
                tagsMap[t.id] = { id: t.id, name: t.name, color: t.color };
            });
        }

        const serializedProducts = (products || []).map(product => {
            const pTags = Array.isArray(product.tags) ? product.tags.map(Number) : [];
            return {
                ...product,
                tags: pTags,
                product_tags: pTags.map(id => tagsMap[id]).filter(Boolean)
            };
        });

        return NextResponse.json(serializedProducts);
    } catch (error) {
        console.error('Error fetching products:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
