import React from 'react';
import Link from 'next/link';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { supabaseAdmin } from '../../lib/supabase';
import { fetchInstituteServer } from '../../lib/server/institute';
import FreeStudyMaterialClient from '../../components/FreeStudyMaterialClient';

export const revalidate = 120;

export async function generateMetadata() {
    const institute = await fetchInstituteServer();
    const name = institute?.name || 'Mahesh IES Academy';
    return {
        title: `Free Study Material PDF (TNPSC AE, GATE, SSC-JE, Group 4) | ${name}`,
        description: `Download free exam-ready formula sheets, syllabus PDFs, and sample solved PYQs for TNPSC AE, GATE Civil, SSC-JE, RRB & TNPSC Group 4 on ${name}.`,
    };
}

export default async function FreeStudyMaterialPage({ searchParams }) {
    const sp = await searchParams;
    const utmSource = sp?.utm_source || 'direct';

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';

    // Select metadata only — never expose raw file_url in SSR HTML before WhatsApp OTP verification
    const { data: rows } = await supabaseAdmin
        .from('resources')
        .select('id, title, description, category, exam_name')
        .eq('institute_id', instituteId)
        .eq('is_active', true)
        .order('id', { ascending: false })
        .limit(60);

    const materials = rows || [];

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
                <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 text-white rounded-3xl p-6 sm:p-10 mb-8 shadow-lg">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-bold mb-3">
                        <BookOpen className="w-4 h-4" />
                        100% Free Exam Study Materials
                    </div>
                    <h1 className="text-2xl sm:text-4xl font-black leading-tight">
                        Free Formula Sheets, Syllabus &amp; PYQ PDFs
                    </h1>
                    <p className="text-slate-300 text-sm sm:text-base mt-2 max-w-2xl">
                        Curated for TNPSC AE / JDO, GATE Civil, SSC-JE, RRB JE &amp; TNPSC Group 4 aspirants. Verify your WhatsApp number once to unlock instant PDF downloads.
                    </p>
                    <div className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
                        <ShieldCheck className="w-4 h-4" />
                        Instant WhatsApp OTP • Direct PDF Delivery
                    </div>
                </div>

                <FreeStudyMaterialClient
                    materials={materials}
                    instituteId={instituteId}
                    utmSource={utmSource}
                />
            </main>
        </div>
    );
}
