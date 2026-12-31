import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Calendar, ChevronLeft, ChevronRight, Newspaper, Sparkles, ArrowRight, BookOpen } from 'lucide-react';
import { supabaseAdmin } from '../../../../lib/supabase';
import { fetchInstituteServer } from '../../../../lib/server/institute';
import { autoGenerateAndSaveDailyNews } from '../../../../lib/dailyNewsService';
import { DailyAudioAndShare, DailyMcqInteractive } from '../../../../components/DailyMcqInteractive';

export const revalidate = 120;

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

function getTodayIST() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

function formatReadableDate(isoDate) {
    const dt = new Date(`${isoDate}T00:00:00Z`);
    return dt.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

async function getDailyPageData(date, instituteId) {
    const { data: items } = await supabaseAdmin
        .from('daily_scheduled_content')
        .select('*')
        .eq('institute_id', instituteId)
        .eq('publish_date', date);

    let currentAffairs = (items || []).find((i) => i.type === 'current_affairs') || null;
    const dailyMcq = (items || []).find((i) => i.type === 'daily_mcq') || null;

    if (!currentAffairs && date === getTodayIST()) {
        try {
            currentAffairs = await autoGenerateAndSaveDailyNews(date, instituteId, supabaseAdmin);
        } catch (e) {
            console.error('[Public CA Page] Auto-generate failed:', e.message);
        }
    }

    const [prevRes, nextRes, recentRes, settingsRes] = await Promise.all([
        supabaseAdmin
            .from('daily_scheduled_content')
            .select('publish_date')
            .eq('institute_id', instituteId)
            .eq('type', 'current_affairs')
            .lt('publish_date', date)
            .order('publish_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
        supabaseAdmin
            .from('daily_scheduled_content')
            .select('publish_date')
            .eq('institute_id', instituteId)
            .eq('type', 'current_affairs')
            .gt('publish_date', date)
            .order('publish_date', { ascending: true })
            .limit(1)
            .maybeSingle(),
        supabaseAdmin
            .from('daily_scheduled_content')
            .select('publish_date, title')
            .eq('institute_id', instituteId)
            .eq('type', 'current_affairs')
            .order('publish_date', { ascending: false })
            .limit(10),
        supabaseAdmin
            .from('institute_settings')
            .select('admin_dashboard_config')
            .eq('institute_id', instituteId)
            .maybeSingle(),
    ]);

    const caVideoId =
        currentAffairs?.content_data?.youtube_video_id ||
        settingsRes.data?.admin_dashboard_config?.yt_shorts_config?.ca_videos?.[date] ||
        null;

    return {
        currentAffairs,
        dailyMcq,
        prevDate: prevRes.data?.publish_date || null,
        nextDate: nextRes.data?.publish_date || null,
        recentDates: recentRes.data || [],
        caVideoId,
    };
}

export async function generateMetadata({ params }) {
    const { date } = await params;
    if (!DATE_RX.test(date)) {
        return { title: 'Current Affairs Not Found' };
    }
    const institute = await fetchInstituteServer();
    const instituteName = institute?.name || 'Mahesh IES Academy';
    const readable = formatReadableDate(date);
    const host = (await headers()).get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = host.includes('localhost') ? 'http' : 'https';
    const url = `${protocol}://${host}/current-affairs/daily/${date}`;

    return {
        title: `Daily Current Affairs: ${readable} (TNPSC, SSC, RRB) | ${instituteName}`,
        description: `Read high-yield exam-oriented Daily Current Affairs for ${readable} with audio briefing and daily MCQ practice on ${instituteName}.`,
        alternates: { canonical: url },
        openGraph: {
            title: `Daily Current Affairs: ${readable} | ${instituteName}`,
            description: `Exam-ready Current Affairs points + Daily Quiz for TNPSC, SSC, RRB & UPSC aspirants.`,
            url,
            type: 'article',
        },
    };
}

export default async function DailyCurrentAffairsPage({ params }) {
    const { date } = await params;
    if (!DATE_RX.test(date)) {
        notFound();
    }

    const institute = await fetchInstituteServer();
    const instituteId = institute?.id || 10;
    const instituteName = institute?.name || 'Mahesh IES Academy';

    const { currentAffairs, dailyMcq, prevDate, nextDate, recentDates, caVideoId } = await getDailyPageData(date, instituteId);

    const host = (await headers()).get('host') || 'maheshiesacademy.edustacks.co.in';
    const protocol = host.includes('localhost') ? 'http' : 'https';
    const shareUrl = `${protocol}://${host}/current-affairs/daily/${date}`;

    const points = Array.isArray(currentAffairs?.content_data?.points)
        ? currentAffairs.content_data.points
        : [];
    const readableDate = formatReadableDate(date);
    const pageTitle = currentAffairs?.title || `📰 Daily Current Affairs: ${readableDate}`;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 mb-4">
                    <Link href="/" className="hover:text-slate-800">Home</Link>
                    <span>/</span>
                    <Link href="/current-affairs" className="hover:text-slate-800">Current Affairs</Link>
                    <span>/</span>
                    <span className="font-semibold text-slate-800">{date}</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2">
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-6">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold mb-3">
                                <Calendar className="w-3.5 h-3.5" />
                                {readableDate}
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight mb-2">
                                {pageTitle}
                            </h1>
                            {currentAffairs?.summary && (
                                <p className="text-slate-600 text-sm sm:text-base">{currentAffairs.summary}</p>
                            )}

                            <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-slate-100">
                                {prevDate ? (
                                    <Link
                                        href={`/current-affairs/daily/${prevDate}`}
                                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-blue-600"
                                    >
                                        <ChevronLeft className="w-4 h-4" />
                                        {prevDate}
                                    </Link>
                                ) : <span />}
                                {nextDate ? (
                                    <Link
                                        href={`/current-affairs/daily/${nextDate}`}
                                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-blue-600"
                                    >
                                        {nextDate}
                                        <ChevronRight className="w-4 h-4" />
                                    </Link>
                                ) : <span />}
                            </div>
                        </div>

                        {points.length > 0 ? (
                            <>
                                <div className="mb-6">
                                    <DailyAudioAndShare
                                        date={date}
                                        instituteId={instituteId}
                                        title={pageTitle}
                                        shareUrl={shareUrl}
                                    />
                                </div>

                                <div className="space-y-4">
                                    {points.map((pt, idx) => (
                                        <article
                                            key={idx}
                                            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 flex gap-4"
                                        >
                                            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 mt-0.5">
                                                {idx + 1}
                                            </div>
                                            <p className="text-slate-800 text-base leading-relaxed font-medium">
                                                {pt}
                                            </p>
                                        </article>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                                <Newspaper className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                                <h2 className="text-lg font-bold text-slate-800 mb-1">
                                    No Current Affairs archived for {date}
                                </h2>
                                <p className="text-sm text-slate-500 mb-4">
                                    Browse today&apos;s update or pick another date from the archive.
                                </p>
                                <Link
                                    href="/current-affairs"
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
                                >
                                    View Latest Current Affairs
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        )}

                        <DailyMcqInteractive mcq={dailyMcq} />

                        {caVideoId && (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mt-8">
                                <h2 className="text-lg font-black text-slate-900 mb-3">
                                    🎬 Watch 50-Sec Tanglish Current Affairs Short
                                </h2>
                                <div className="aspect-[9/16] max-w-[320px] mx-auto rounded-2xl overflow-hidden bg-slate-950 shadow-md">
                                    <iframe
                                        src={`https://www.youtube.com/embed/${caVideoId}`}
                                        title={`Current Affairs Short ${date}`}
                                        className="w-full h-full"
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                        allowFullScreen
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <aside className="space-y-6">
                        <div className="bg-gradient-to-br from-blue-700 to-indigo-900 text-white rounded-2xl p-6 shadow-md">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                                <Sparkles className="w-4 h-4" />
                                Free Daily Practice
                            </div>
                            <h3 className="text-xl font-black mb-2">4,400+ Solved PYQs &amp; Mock Tests</h3>
                            <p className="text-sm text-blue-100 mb-4">
                                Prepare for TNPSC AE, Group 1/2/4, SSC-JE, RRB &amp; GATE with structured E-Notes and test series.
                            </p>
                            <div className="flex flex-col gap-2.5">
                                <Link
                                    href="/store"
                                    className="w-full text-center py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
                                >
                                    Explore Store &amp; Test Series
                                </Link>
                                <a
                                    href="https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full text-center py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-sm transition"
                                >
                                    Download Android App
                                </a>
                            </div>
                        </div>

                        {recentDates.length > 0 && (
                            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                                <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
                                    <BookOpen className="w-4 h-4 text-blue-600" />
                                    Recent Current Affairs
                                </h3>
                                <ul className="space-y-2">
                                    {recentDates.map((item) => (
                                        <li key={item.publish_date}>
                                            <Link
                                                href={`/current-affairs/daily/${item.publish_date}`}
                                                className={`block px-3 py-2 rounded-xl text-sm transition ${
                                                    item.publish_date === date
                                                        ? 'bg-blue-50 text-blue-700 font-bold'
                                                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                                                }`}
                                            >
                                                <span className="block text-xs text-slate-400">{item.publish_date}</span>
                                                <span className="line-clamp-1">{item.title || `Daily CA (${item.publish_date})`}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </aside>
                </div>
            </main>
        </div>
    );
}
