import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase Admin Client
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
    try {
        const { id } = await params;

        if (!id) {
            return NextResponse.json({ error: 'Question ID is required' }, { status: 400 });
        }

        // Fetch the question with subject
        const { data: question, error: questionError } = await supabaseAdmin
            .from('questions')
            .select('*, subjects(name, parent_id)')
            .eq('id', id)
            .single();

        if (questionError) {
            console.error('Error fetching question:', questionError);
            return NextResponse.json({ error: questionError.message }, { status: 500 });
        }

        if (!question) {
            return NextResponse.json({ error: 'Question not found' }, { status: 404 });
        }

        // Fetch options, tags in parallel
        const [optionsResult, tagsResult] = await Promise.all([
            supabaseAdmin.from('question_options').select('*').eq('question_id', id),
            supabaseAdmin.from('question_tags').select('*').eq('question_id', id)
        ]);

        // Sort options by order or label
        const options = (optionsResult.data || []).sort((a, b) =>
            (a.option_order ?? 0) - (b.option_order ?? 0) || (a.option_label || '').localeCompare(b.option_label || '')
        );

        // Combine data
        const result = {
            ...question,
            options,
            tags: tagsResult.data || []
        };

        return NextResponse.json({
            success: true,
            data: result
        });

    } catch (err) {
        console.error('API Server Error:', err);
        return NextResponse.json({ error: 'Internal Server Error', details: err.message }, { status: 500 });
    }
}

export async function PUT(request, { params }) {
    try {
        const { id } = await params;
        const body = await request.json();
        const { questionData, options, tags } = body;

        if (!id) return NextResponse.json({ error: 'Question ID required' }, { status: 400 });

        // 1. Prepare Question update payload
        const updatePayload = {
            ...questionData,
            updated_at: new Date()
        };

        // Determine correct answer label and formatted options json
        if (options && Array.isArray(options)) {
            const correctOpt = options.find(o => o.is_correct);
            if (correctOpt) {
                updatePayload.answer = (correctOpt.option_label || '').toUpperCase();
            }
            updatePayload.options = options.map((opt, idx) => ({
                label: (opt.option_label || String.fromCharCode(65 + idx)).toUpperCase(),
                text: opt.option_text || ''
            }));
        }

        const { error: matchError } = await supabaseAdmin
            .from('questions')
            .update(updatePayload)
            .eq('id', id);

        if (matchError) throw matchError;

        // 2. Options Update (Delete & Insert cleanly to support adding E, F, etc. or removing options)
        if (options && Array.isArray(options)) {
            const { error: delError } = await supabaseAdmin
                .from('question_options')
                .delete()
                .eq('question_id', id);

            if (delError) throw delError;

            const optionsToInsert = options.map((opt, idx) => ({
                question_id: parseInt(id, 10),
                option_label: (opt.option_label || String.fromCharCode(97 + idx)).toLowerCase(),
                option_text: opt.option_text || '',
                is_correct: Boolean(opt.is_correct),
                option_order: idx + 1
            }));

            const { error: optError } = await supabaseAdmin
                .from('question_options')
                .insert(optionsToInsert);

            if (optError) throw optError;
        }

        // 3. Update Tags (Delete & Re-insert)
        await supabaseAdmin.from('question_tags').delete().eq('question_id', id);

        if (tags && tags.length > 0) {
            const tagRows = tags.map(t => ({
                question_id: parseInt(id, 10),
                tag_name: t
            }));
            const { error: tagError } = await supabaseAdmin
                .from('question_tags')
                .insert(tagRows);

            if (tagError) throw tagError;
        }

        return NextResponse.json({ success: true });

    } catch (err) {
        console.error('API Update Error:', err);
        return NextResponse.json({ error: err.message || 'Update failed' }, { status: 500 });
    }
}
