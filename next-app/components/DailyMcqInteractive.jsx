'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, Volume2, Share2, MessageCircle, Send } from 'lucide-react';

export function DailyAudioAndShare({ date, instituteId = 10, title, shareUrl }) {
    const [lang, setLang] = useState('tanglish');
    const audioSrc = `/api/daily-content/audio?date=${encodeURIComponent(date)}&instituteId=${instituteId}&lang=${lang}`;
    const waText = encodeURIComponent(`📰 *${title}*\n\nRead Today's Exam Current Affairs + Daily Quiz:\n${shareUrl}`);
    const tgText = encodeURIComponent(`📰 ${title}`);

    return (
        <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-lg border border-slate-800 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                        <Volume2 className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-white">Listen to Today&apos;s Briefing</p>
                        <p className="text-xs text-slate-400">Switch between Tanglish &amp; English audio</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
                        <button
                            type="button"
                            onClick={() => setLang('tanglish')}
                            className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                                lang === 'tanglish' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            Tanglish
                        </button>
                        <button
                            type="button"
                            onClick={() => setLang('en')}
                            className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                                lang === 'en' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            English
                        </button>
                    </div>
                    <a
                        href={`https://wa.me/?text=${waText}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition"
                    >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                    </a>
                    <a
                        href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${tgText}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition"
                    >
                        <Send className="w-3.5 h-3.5" />
                        Telegram
                    </a>
                </div>
            </div>
            <audio key={audioSrc} controls preload="none" src={audioSrc} className="w-full h-10 rounded-lg" />
        </div>
    );
}

export function DailyMcqInteractive({ mcq }) {
    const [selected, setSelected] = useState(null);

    if (!mcq || !mcq.content_data) return null;
    const data = mcq.content_data;
    const options = Array.isArray(data.options) ? data.options : [];
    const correctLabel = String(data.answer || '').trim().toUpperCase();

    return (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mt-8">
            <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    🎯 Question of the Day {data.subject_name ? `• ${data.subject_name}` : ''}
                </span>
                <span className="text-xs text-slate-500 font-medium">Tap an option to check</span>
            </div>

            <div
                className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed mb-4"
                dangerouslySetInnerHTML={{ __html: data.question_text || mcq.summary || '' }}
            />

            <div className="space-y-2.5">
                {options.map((opt, idx) => {
                    const label = String(opt.label || String.fromCharCode(65 + idx)).toUpperCase();
                    const isPicked = selected === label;
                    const isRight = Boolean(opt.is_correct) || (correctLabel && label === correctLabel);

                    let btnClass = 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800';
                    if (selected) {
                        if (isRight) {
                            btnClass = 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500';
                        } else if (isPicked) {
                            btnClass = 'bg-rose-50 border-rose-500 text-rose-950';
                        } else {
                            btnClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
                        }
                    }

                    return (
                        <button
                            key={opt.id || label}
                            type="button"
                            onClick={() => setSelected(label)}
                            className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-xl border transition ${btnClass}`}
                        >
                            <div className="flex items-start gap-3">
                                <span className="w-7 h-7 rounded-lg bg-white border border-slate-300 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                                    {label}
                                </span>
                                <span className="text-sm sm:text-base font-medium">{opt.text}</span>
                            </div>
                            {selected && isRight && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                            {selected && isPicked && !isRight && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                        </button>
                    );
                })}
            </div>

            {selected && data.explanation && (
                <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-sm text-slate-800 leading-relaxed">
                    <p className="font-bold text-emerald-900 mb-1">Explanation:</p>
                    <div dangerouslySetInnerHTML={{ __html: data.explanation }} />
                </div>
            )}
        </div>
    );
}
