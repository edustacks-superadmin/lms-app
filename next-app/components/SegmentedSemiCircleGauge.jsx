'use client';

import React from 'react';

function polarToCartesian(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad),
    };
}

function describeArc(cx, cy, r, startDeg, endDeg) {
    const start = polarToCartesian(cx, cy, r, startDeg);
    const end = polarToCartesian(cx, cy, r, endDeg);
    const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export default function SegmentedSemiCircleGauge({
    totalQuestions = 0,
    totalCorrect = 0,
    totalWrong = 0,
    score = 0,
    totalMarks = 0,
    percentage = 'N/A',
    activeFilter = 'all',
    onSelectFilter,
}) {
    const total = Math.max(0, Number(totalQuestions) || 0);
    const correct = Math.max(0, Number(totalCorrect) || 0);
    const wrong = Math.max(0, Number(totalWrong) || 0);
    const unanswered = Math.max(0, total - correct - wrong);
    const attempted = correct + wrong;
    const accuracyPct = attempted > 0 ? ((correct / attempted) * 100).toFixed(1) : '0.0';

    const rawSegments = [
        { key: 'correct', label: 'Correct', value: correct, color: '#3b82f6', bgClass: 'bg-blue-50 border-blue-200 text-blue-700', dotClass: 'bg-blue-500' },
        { key: 'incorrect', label: 'Incorrect', value: wrong, color: '#ec4899', bgClass: 'bg-pink-50 border-pink-200 text-pink-700', dotClass: 'bg-pink-500' },
        { key: 'unanswered', label: 'Skipped', value: unanswered, color: '#cbd5e1', bgClass: 'bg-slate-50 border-slate-200 text-slate-600', dotClass: 'bg-slate-300' },
    ];

    const activeSegments = rawSegments.filter((s) => s.value > 0);
    const GAP_DEG = activeSegments.length > 1 ? 14 : 0;
    const totalGap = GAP_DEG * Math.max(0, activeSegments.length - 1);
    const usableDeg = Math.max(20, 180 - totalGap);

    const cx = 140;
    const cy = 140;
    const r = 108;

    let cursorDeg = -180;
    const arcs = activeSegments.map((seg, idx) => {
        const proportion = total > 0 ? seg.value / total : 1 / activeSegments.length;
        const sweep = Math.max(3, proportion * usableDeg);
        const startDeg = cursorDeg;
        const endDeg = idx === activeSegments.length - 1 ? 0 : Math.min(0, startDeg + sweep);
        cursorDeg = endDeg + GAP_DEG;
        return {
            ...seg,
            path: describeArc(cx, cy, r, startDeg, endDeg),
        };
    });

    const pctDisplay = percentage && percentage !== 'N/A'
        ? percentage
        : (totalMarks > 0 ? `${((Number(score) / Number(totalMarks)) * 100).toFixed(1)}%` : '0%');

    return (
        <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col items-center justify-between h-full shadow-2xs">
            <div className="w-full flex items-center justify-between mb-1">
                <h3 className="text-sm font-bold text-slate-800">Performance Breakdown</h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    Accuracy: {accuracyPct}%
                </span>
            </div>

            {/* Semi-Circular Segmented Arc */}
            <div className="relative w-full max-w-[290px] flex flex-col items-center my-2">
                <svg viewBox="0 0 280 162" className="w-full h-auto overflow-visible">
                    {/* Subtle base track */}
                    <path
                        d={describeArc(cx, cy, r, -180, 0)}
                        fill="none"
                        stroke="#f1f5f9"
                        strokeWidth="22"
                        strokeLinecap="round"
                    />

                    {/* Segmented arcs (Blue = Correct, Pink = Incorrect, Slate = Skipped) */}
                    {arcs.map((arc) => (
                        <path
                            key={arc.key}
                            d={arc.path}
                            fill="none"
                            stroke={arc.color}
                            strokeWidth="22"
                            strokeLinecap="round"
                            className="transition-all duration-500 cursor-pointer hover:opacity-85"
                            onClick={() => onSelectFilter && onSelectFilter(activeFilter === arc.key ? 'all' : arc.key)}
                        />
                    ))}
                </svg>

                {/* Center Score Readout */}
                <div className="absolute bottom-2 inset-x-0 flex flex-col items-center pointer-events-none">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Total Score
                    </span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                        <span className="text-2xl font-extrabold text-slate-900">{score}</span>
                        {totalMarks ? (
                            <span className="text-xs font-semibold text-slate-400">/ {totalMarks}</span>
                        ) : null}
                    </div>
                    <span className="mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {pctDisplay}
                    </span>
                </div>
            </div>

            {/* 3 Clickable Legend / Filter Pills */}
            <div className="w-full grid grid-cols-3 gap-2 mt-2">
                {rawSegments.map((seg) => {
                    const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
                    const isSelected = activeFilter === seg.key;
                    return (
                        <button
                            key={seg.key}
                            type="button"
                            onClick={() => onSelectFilter && onSelectFilter(isSelected ? 'all' : seg.key)}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${seg.bgClass} ${
                                isSelected ? 'ring-2 ring-indigo-500 shadow-xs' : 'hover:opacity-90'
                            }`}
                        >
                            <div className="flex items-center gap-1.5">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                                <span className="text-[11px] font-bold truncate">{seg.label}</span>
                            </div>
                            <div className="mt-1 flex items-baseline justify-between">
                                <span className="text-base font-extrabold">{seg.value}</span>
                                <span className="text-[10px] font-semibold opacity-75">{pct}%</span>
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
