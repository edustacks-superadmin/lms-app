'use client';

import React, { useEffect, useState } from 'react';
import { Download, Users, Filter, Loader2, Rocket, Flame } from 'lucide-react';

const EXAMS = ['All', 'TNPSC AE / JDO', 'GATE Civil', 'SSC-JE / RRB JE', 'TNPSC Group 4 / GS', 'EEE / Mechanical'];

export default function AdminLeadsPage() {
    const [tab, setTab] = useState('verified');
    const [leads, setLeads] = useState([]);
    const [exam, setExam] = useState('All');
    const [loading, setLoading] = useState(true);
    const [demandData, setDemandData] = useState({ demandSummary: [], runs: [], products: [] });
    const [selectedProductId, setSelectedProductId] = useState('');
    const [hunterKeywords, setHunterKeywords] = useState('');
    const [hunterCoupon, setHunterCoupon] = useState('');
    const [hunterRunning, setHunterRunning] = useState(false);
    const [hunterResult, setHunterResult] = useState(null);

    useEffect(() => {
        setLoading(true);
        if (tab === 'demand') {
            fetch('/api/admin/launch-hunter')
                .then((r) => r.json())
                .then((d) => {
                    setDemandData({
                        demandSummary: Array.isArray(d?.demandSummary) ? d.demandSummary : [],
                        runs: Array.isArray(d?.runs) ? d.runs : [],
                        products: Array.isArray(d?.products) ? d.products : [],
                    });
                    if (!selectedProductId && Array.isArray(d?.products) && d.products.length > 0) {
                        setSelectedProductId(String(d.products[0].id));
                    }
                })
                .catch(() => {})
                .finally(() => setLoading(false));
            return;
        }
        fetch(`/api/admin/leads?type=${tab}&exam=${encodeURIComponent(exam)}`)
            .then((r) => r.json())
            .then((d) => setLeads(Array.isArray(d?.leads) ? d.leads : []))
            .catch(() => setLeads([]))
            .finally(() => setLoading(false));
    }, [exam, tab]);

    const runHunter = async (dryRun) => {
        if (!selectedProductId) return;
        setHunterRunning(true);
        setHunterResult(null);
        try {
            const res = await fetch('/api/admin/launch-hunter', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productId: Number(selectedProductId),
                    keywords: hunterKeywords,
                    couponCode: hunterCoupon,
                    dryRun,
                }),
            });
            const data = await res.json();
            if (data?.success) {
                setHunterResult(data.summary);
                if (!dryRun) {
                    const ref = await fetch('/api/admin/launch-hunter').then((r) => r.json());
                    setDemandData({
                        demandSummary: Array.isArray(ref?.demandSummary) ? ref.demandSummary : [],
                        runs: Array.isArray(ref?.runs) ? ref.runs : [],
                        products: Array.isArray(ref?.products) ? ref.products : [],
                    });
                }
            }
        } finally {
            setHunterRunning(false);
        }
    };

    const csvUrl = `/api/admin/leads?type=${tab}&exam=${encodeURIComponent(exam)}&format=csv`;

    return (
        <div className="p-6 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
                        <Users className="w-6 h-6 text-blue-600" />
                        Leads &amp; Prime Group Radar ({leads.length})
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        WhatsApp-verified PDF leads &amp; active aspirants from external WA/TG groups
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="inline-flex rounded-xl bg-slate-100 p-1">
                        <button
                            type="button"
                            onClick={() => setTab('verified')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                tab === 'verified' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                            }`}
                        >
                            Verified PDF Leads
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('prime')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                tab === 'prime' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
                            }`}
                        >
                            Prime Group Radar
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('demand')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 ${
                                tab === 'demand' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600'
                            }`}
                        >
                            <Flame className="w-3.5 h-3.5" />
                            Demand &amp; Launch Hunter
                        </button>
                    </div>
                    <a
                        href={csvUrl}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
                    >
                        <Download className="w-4 h-4" />
                        Export CSV
                    </a>
                </div>
            </div>

            {tab !== 'demand' && (
                <div className="flex flex-wrap items-center gap-2 mb-5">
                    <Filter className="w-4 h-4 text-slate-400 mr-1" />
                    {EXAMS.map((ex) => (
                        <button
                            key={ex}
                            type="button"
                            onClick={() => setExam(ex)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                exam === ex ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                        >
                            {ex}
                        </button>
                    ))}
                </div>
            )}

            {tab === 'demand' && (
                <div className="space-y-6 mb-6">
                    <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm">
                        <h2 className="text-base font-extrabold flex items-center gap-2 mb-1">
                            <Rocket className="w-4 h-4 text-amber-400" />
                            Launch AI Lead Hunter for a Newly Created Product
                        </h2>
                        <p className="text-xs text-slate-300 mb-4">
                            Searches Waitlist + WhatsApp + Telegram + YouTube requests for matching aspirants, sends personalized launch offers, and queues 24h / 72h follow-ups.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                            <select
                                value={selectedProductId}
                                onChange={(e) => setSelectedProductId(e.target.value)}
                                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-white"
                            >
                                {demandData.products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        #{p.id} — {p.title} (₹{p.price})
                                    </option>
                                ))}
                            </select>
                            <input
                                type="text"
                                value={hunterKeywords}
                                onChange={(e) => setHunterKeywords(e.target.value)}
                                placeholder="Extra keywords (comma-separated, optional)"
                                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400"
                            />
                            <input
                                type="text"
                                value={hunterCoupon}
                                onChange={(e) => setHunterCoupon(e.target.value)}
                                placeholder="Early-bird coupon code (optional)"
                                className="bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 uppercase"
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                disabled={hunterRunning || !selectedProductId}
                                onClick={() => runHunter(true)}
                                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold disabled:opacity-50"
                            >
                                {hunterRunning ? 'Scanning...' : 'Preview Matched Leads (Dry Run)'}
                            </button>
                            <button
                                type="button"
                                disabled={hunterRunning || !selectedProductId}
                                onClick={() => runHunter(false)}
                                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black disabled:opacity-50"
                            >
                                {hunterRunning ? 'Launching...' : '🚀 Launch & Notify Matched Leads'}
                            </button>
                        </div>
                        {hunterResult && (
                            <div className="mt-4 bg-slate-800/80 border border-slate-700 rounded-xl p-3 text-xs text-slate-200">
                                <strong>{hunterResult.dryRun ? 'Dry Run Preview' : 'Launch Complete'}</strong> for <em>{hunterResult.productTitle}</em> — Keywords: {hunterResult.keywords?.join(', ')}
                                <div className="mt-1 flex flex-wrap gap-4 font-bold text-amber-300">
                                    <span>Waitlist Matched: {hunterResult.matched?.waitlist} (Notified: {hunterResult.sent?.waitlistNotified})</span>
                                    <span>WhatsApp Matched: {hunterResult.matched?.whatsapp} (Sent: {hunterResult.sent?.whatsapp})</span>
                                    <span>Telegram Matched: {hunterResult.matched?.telegram} (Sent: {hunterResult.sent?.telegram})</span>
                                    <span>YouTube Queued: {hunterResult.matched?.youtube}</span>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-800">
                            Unmet Course Demand Leaderboard (What Students Are Asking For)
                        </div>
                        {demandData.demandSummary.length === 0 ? (
                            <div className="p-8 text-center text-slate-500 text-sm">
                                No unmet course requests logged yet — incoming WhatsApp, Telegram &amp; YouTube inquiries for missing courses will appear here automatically.
                            </div>
                        ) : (
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Requested Exam / Course</th>
                                        <th className="px-4 py-3">Waiting</th>
                                        <th className="px-4 py-3">Notified</th>
                                        <th className="px-4 py-3">Channels</th>
                                        <th className="px-4 py-3">Latest Inquiry</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {demandData.demandSummary.map((d) => (
                                        <tr key={d.topicKey} className="hover:bg-slate-50">
                                            <td className="px-4 py-3 font-bold text-slate-900">{d.topicLabel}</td>
                                            <td className="px-4 py-3 font-black text-amber-600">{d.waitingCount}</td>
                                            <td className="px-4 py-3 text-emerald-700 font-bold">{d.notifiedCount}</td>
                                            <td className="px-4 py-3 text-xs text-slate-600">
                                                WA: {d.channels.whatsapp} · TG: {d.channels.telegram} · YT: {d.channels.youtube}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">{d.sampleMessage}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}

            {tab !== 'demand' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                {loading ? (
                    <div className="p-10 flex justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    </div>
                ) : leads.length === 0 ? (
                    <div className="p-10 text-center text-slate-500 text-sm">No verified leads yet.</div>
                ) : tab === 'prime' ? (
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Platform</th>
                                <th className="px-4 py-3">Name</th>
                                <th className="px-4 py-3">Contact</th>
                                <th className="px-4 py-3">Score</th>
                                <th className="px-4 py-3">Exam</th>
                                <th className="px-4 py-3">Sample Question</th>
                                <th className="px-4 py-3">Group</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {leads.map((l, idx) => (
                                <tr key={l.key || idx} className="hover:bg-slate-50">
                                    <td className="px-4 py-3 font-bold uppercase text-xs text-blue-700">
                                        {l.platform}
                                        {l.lead_type === 'new_joiner' && (
                                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                                NEW JOINER
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-slate-900">{l.name}</td>
                                    <td className="px-4 py-3 font-mono text-emerald-700">
                                        {l.phone ? `+${l.phone}` : l.username ? `@${l.username}` : '-'}
                                    </td>
                                    <td className="px-4 py-3 font-black text-amber-600">{l.score}</td>
                                    <td className="px-4 py-3">{l.detected_exam}</td>
                                    <td className="px-4 py-3 max-w-xs truncate text-xs text-slate-600">{l.sample_question}</td>
                                    <td className="px-4 py-3 text-xs text-slate-500 max-w-[160px] truncate">{l.group_name}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : (
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Name</th>
                                <th className="px-4 py-3">WhatsApp</th>
                                <th className="px-4 py-3">Target Exam</th>
                                <th className="px-4 py-3">Material</th>
                                <th className="px-4 py-3">Source</th>
                                <th className="px-4 py-3">Verified At</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {leads.map((l, idx) => (
                                <tr key={idx} className="hover:bg-slate-50">
                                    <td className="px-4 py-3 font-semibold text-slate-900">{l.name}</td>
                                    <td className="px-4 py-3 font-mono text-emerald-700">+{l.phone}</td>
                                    <td className="px-4 py-3">{l.target_exam}</td>
                                    <td className="px-4 py-3 max-w-xs truncate">{l.material_title}</td>
                                    <td className="px-4 py-3 text-xs text-slate-500">{l.utm_source}</td>
                                    <td className="px-4 py-3 text-xs text-slate-500">
                                        {l.verified_at ? new Date(l.verified_at).toLocaleString('en-IN') : '-'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
            )}
        </div>
    );
}
