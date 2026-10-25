import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { DEFAULT_WHATSAPP_TEMPLATES } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function GET() {
    try {
        const { data: inst, error } = await supabaseAdmin
            .from('institute_settings')
            .select('id, feature_flags')
            .limit(1)
            .single();

        if (error) {
            return NextResponse.json({ success: false, error: error.message }, { status: 500 });
        }

        const savedTemplates = inst?.feature_flags?.whatsapp_templates || {};

        // Merge defaults with custom templates
        const mergedTemplates = {};
        for (const [key, def] of Object.entries(DEFAULT_WHATSAPP_TEMPLATES)) {
            mergedTemplates[key] = {
                ...def,
                ...(savedTemplates[key] || {})
            };
        }

        return NextResponse.json({
            success: true,
            templates: mergedTemplates
        });
    } catch (err) {
        console.error('[API WhatsApp Templates GET] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { templates } = body;

        if (!templates || typeof templates !== 'object') {
            return NextResponse.json({ success: false, error: 'Invalid templates payload' }, { status: 400 });
        }

        // Fetch current feature_flags
        const { data: inst, error: fetchErr } = await supabaseAdmin
            .from('institute_settings')
            .select('id, feature_flags')
            .limit(1)
            .single();

        if (fetchErr) {
            return NextResponse.json({ success: false, error: fetchErr.message }, { status: 500 });
        }

        const currentFlags = inst?.feature_flags || {};
        const updatedFlags = {
            ...currentFlags,
            whatsapp_templates: {
                ...(currentFlags.whatsapp_templates || {}),
                ...templates
            }
        };

        const { error: updateErr } = await supabaseAdmin
            .from('institute_settings')
            .update({ feature_flags: updatedFlags })
            .eq('id', inst.id);

        if (updateErr) {
            return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            message: 'WhatsApp templates updated successfully!',
            templates: updatedFlags.whatsapp_templates
        });

    } catch (err) {
        console.error('[API WhatsApp Templates POST] Error:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
