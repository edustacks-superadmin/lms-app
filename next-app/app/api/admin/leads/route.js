import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const instituteId = parseInt(searchParams.get('instituteId') || '10', 10);
        const exam = searchParams.get('exam') || '';
        const format = searchParams.get('format') || 'json';

        const { data, error } = await supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle();

        if (error) throw error;

        let leads = Array.isArray(data?.admin_dashboard_config?.free_material_leads)
            ? [...data.admin_dashboard_config.free_material_leads].reverse()
            : [];

        if (exam && exam !== 'All') {
            leads = leads.filter((l) => l.target_exam === exam);
        }

        if (format === 'csv') {
            const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const header = ['Name', 'Phone', 'Target Exam', 'Material', 'Source', 'Verified At'];
            const rows = leads.map((l) =>
                [l.name, l.phone, l.target_exam, l.material_title, l.utm_source, l.verified_at].map(esc).join(',')
            );
            const csv = [header.join(','), ...rows].join('\n');
            return new Response(csv, {
                status: 200,
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': `attachment; filename="verified-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
                },
            });
        }

        return NextResponse.json({ success: true, leads });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
