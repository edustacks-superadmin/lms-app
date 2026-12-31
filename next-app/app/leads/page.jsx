'use client';

import React, { useEffect, useState } from 'react';
import { Download, Users, Filter, Loader2 } from 'lucide-react';

const EXAMS = ['All', 'TNPSC AE / JDO', 'GATE Civil', 'SSC-JE / RRB JE', 'TNPSC Group 4 / GS', 'EEE / Mechanical'];

export default function AdminLeadsPage() {
    const [leads, setLeads] = useState([]);
    const [exam, setExam] = useState('All');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        fetch(`/api/admin/leads?exam=${encodeURIComponent(exam)}`)
            .then((r) => r.json())
            .then((d) => setLeads(Array.isArray(d?.leads) ? d.leads : []))
            .catch(() => setLeads([]))
            .finally(() => setLoading(false));
    }, [exam]);

    const csvUrl = `/api/admin/leads?exam=${encodeURIComponent(exam)}&format=csv`;

    return (
        <div className="p-6 max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
                        <Users className="w-6 h-6 text-blue-600" />
                        Verified Free Material Leads ({leads.length})
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        WhatsApp-verified students from /free-study-material
                    </p>
                </div>
                <a
                    href={csvUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
                >
                    <Download className="w-4 h-4" />
                    Export CSV
                </a>
            </div>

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

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                {loading ? (
                    <div className="p-10 flex justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                    </div>
                ) : leads.length === 0 ? (
                    <div className="p-10 text-center text-slate-500 text-sm">No verified leads yet.</div>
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
        </div>
    );
}
