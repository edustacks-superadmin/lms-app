import React from 'react';
import Link from 'next/link';
import { Calendar, ArrowRight, Newspaper } from 'lucide-react';
import { supabaseAdmin } from '../../lib/supabase';
import { fetchInstituteServer } from '../../lib/server/institute';

export const revalidate = 120;

export async function generateMetadata() {
    const institute = await fetchInstituteServer();
    const name = institute?.name || 'Mahesh IES Academy';
    return {
        title: `Daily Current Affairs Archive (TNPSC, SSC, RRB, UPSC) | ${name}`,
        description: `Browse daily exam-oriented Current Affairs with audio briefings and daily MCQs on ${name}.`,
    };
}

export default async function CurrentAffairsIndexPage() {
    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';

    const todayIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    const { data: rows } = await supabaseAdmin
        .from('daily_scheduled_content')
        .select('id, publish_date, title, summary')
        .eq('institute_id', instituteId)
        .eq('type', 'current_affairs')
        .order('publish_date', { ascending: false })
        .limit(60);

    const list = rows || [];

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Link href="/" className="font-extrabold text-base sm:text-lg text-slate-900 truncate">
                        {instituteName}
                    </Link>
                    <Link href="/store" className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition">
                        Test Series
                    </Link>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
                <div className="bg-gradient-to-r from-slate-900 to-blue-900 text-white rounded-2xl p-6 sm:p-8 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                            <Newspaper className="w-4 h-4" />
                            Daily Exam Current Affairs
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-black">TNPSC • SSC • RRB • UPSC Archive</h1>
                        <p className="text-sm text-slate-300 mt-1">
                            High-yield daily news points, audio briefings, and Question of the Day.
                        </p>
                    </div>
                    <Link
                        href={`/current-affairs/daily/${todayIst}`}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shrink-0 transition"
                    >
                        Read Today ({todayIst})
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {list.map((item) => (
                        <Link
                            key={item.id || item.publish_date}
                            href={`/current-affairs/daily/${item.publish_date}`}
                            className="bg-white rounded-2xl border border-slate-200 hover:border-blue-400 hover:shadow-md p-5 transition flex flex-col justify-between gap-3"
                        >
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 mb-2">
                                    <Calendar className="w-3.5 h-3.5" />
                                    {item.publish_date}
                                </div>
                                <h2 className="text-lg font-bold text-slate-900 line-clamp-2">
                                    {item.title || `Daily Current Affairs: ${item.publish_date}`}
                                </h2>
                                {item.summary && (
                                    <p className="text-sm text-slate-600 mt-1.5 line-clamp-2">{item.summary}</p>
                                )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600">
                                Read Full Briefing <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                        </Link>
                    ))}
                </div>
            </main>
        </div>
    );
}
