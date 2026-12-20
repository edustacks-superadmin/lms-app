'use client';

import React from 'react';
import {
    Droplets,
    Gauge,
    Thermometer,
    Layers,
    AlertTriangle,
    CheckCircle2,
    Flame,
    Wind,
    ArrowDown,
    ArrowUp,
    Zap,
    BookOpen,
    Calculator,
    Target,
    Sparkles
} from 'lucide-react';

const CARD_PALETTES = [
    'bg-blue-200 border-blue-500 text-blue-950',
    'bg-indigo-200 border-indigo-500 text-indigo-950',
    'bg-emerald-200 border-emerald-500 text-emerald-950',
    'bg-amber-200 border-amber-500 text-amber-950',
    'bg-violet-200 border-violet-500 text-violet-950',
    'bg-rose-200 border-rose-500 text-rose-950'
];

function stripMarkdownAndLatex(text) {
    return String(text || '')
        .replace(/\$\$[\s\S]*?\$\$/g, '')
        .replace(/\$([^$]+)\$/g, (_, rawTex) => {
            let tex = rawTex
                .replace(/\\text\{([^}]*)\}/g, '$1')
                .replace(/\\mathbf\{([^}]*)\}/g, '$1')
                .replace(/\\mathrm\{([^}]*)\}/g, '$1')
                .replace(/\\overline\{([^}]*)\}/g, '$1̄')
                .replace(/\\bar\{([^}]*)\}/g, '$1̄')
                .replace(/\\forall/g, 'V')
                // Flatten simple subscript/superscript braces first so \frac{a_{sub}}{b_{sub}} matches cleanly
                .replace(/([_^])\{([^{}]*)\}/g, '$1$2');
            // Unwrap nested \frac{a}{b} up to 3 levels deep
            for (let pass = 0; pass < 3; pass++) {
                tex = tex.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
            }
            return tex
                .replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
                .replace(/\\rho/g, 'ρ').replace(/\\mu/g, 'μ').replace(/\\nu/g, 'ν')
                .replace(/\\sigma/g, 'σ').replace(/\\tau/g, 'τ').replace(/\\theta/g, 'θ')
                .replace(/\\gamma/g, 'γ').replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β')
                .replace(/\\pi/g, 'π').replace(/\\Delta/g, 'Δ').replace(/\\delta/g, 'δ')
                .replace(/\\eta/g, 'η').replace(/\\phi/g, 'φ').replace(/\\psi/g, 'ψ')
                .replace(/\\omega/g, 'ω').replace(/\\lambda/g, 'λ').replace(/\\infty/g, '∞')
                .replace(/\\times/g, '×').replace(/\\cdot/g, '·').replace(/\\le/g, '≤')
                .replace(/\\ge/g, '≥').replace(/\\approx/g, '≈').replace(/\\pm/g, '±')
                .replace(/\\to/g, '→').replace(/\\implies/g, '⇒').replace(/\\partial/g, '∂')
                .replace(/\\left|\\right|\\quad|\\qquad|\\,|\\;/g, ' ')
                .replace(/\\[a-zA-Z]+/g, '')
                .replace(/[{}]/g, '')
                .replace(/_/g, ' ')
                .replace(/\s{2,}/g, ' ')
                .trim();
        })
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function extractCardItems(slide) {
    const items = [];
    for (const pt of (slide?.points || [])) {
        const trimmed = String(pt || '').trim();
        if (!trimmed || trimmed.startsWith('$$')) continue;
        const m = trimmed.match(/^\*\*([^*]+?)\*\*\s*(?:[:—–-]\s*)?(.*)$/);
        if (m) {
            const label = stripMarkdownAndLatex(m[1]).replace(/[:—–-]\s*$/, '').trim();
            const detail = stripMarkdownAndLatex(m[2] || '').trim();
            items.push({ label, detail });
        } else {
            items.push({ label: '', detail: stripMarkdownAndLatex(trimmed) });
        }
    }
    return items.slice(0, 6);
}

function AutoSlideVisual({ slide, slideIndex = 0, totalSlides = 0 }) {
    if (!slide) return null;
    const badge = String(slide.badge || '').toUpperCase();
    const isOverview = badge.includes('OVERVIEW') || slideIndex === 0;
    const isRecap = badge.includes('CHEAT') || badge.includes('RECAP') || (totalSlides > 1 && slideIndex === totalSlides - 1);
    const isFormula = badge.includes('FORMULA') || badge.includes('UNIT');
    const items = extractCardItems(slide);
    const hasNotes = Array.isArray(slide.speakerNotes) && slide.speakerNotes.length > 0;
    const hasDisplayEq = (slide.points || []).some(p => String(p || '').trim().startsWith('$$'));

    if (isOverview || isRecap) {
        return (
            <div className="bg-slate-100 border-2 border-slate-400 rounded-2xl p-4 shadow-sm flex flex-col gap-3">
                <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-700">
                    {isRecap ? <Sparkles size={15} className="text-amber-600" /> : <BookOpen size={15} className="text-blue-700" />}
                    <span>{isRecap ? 'Rapid Revision Checklist' : 'Lecture Roadmap'}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    {(items.length ? items : [{ label: 'Topic', detail: slide.title }]).map((item, i) => (
                        <div key={i} className={`rounded-xl border-2 px-3.5 py-3 shadow-sm ${CARD_PALETTES[i % CARD_PALETTES.length]}`}>
                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-85">
                                <CheckCircle2 size={13} className="shrink-0" />
                                <span className="truncate">{item.label || `Point ${i + 1}`}</span>
                            </div>
                            {item.detail && (
                                <div className="text-xs font-semibold mt-1 leading-snug line-clamp-2 opacity-90">
                                    {item.detail}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (isFormula) {
        return (
            <div className="bg-gradient-to-br from-slate-900 to-blue-950 border-2 border-slate-600 rounded-2xl p-5 text-white shadow-md flex flex-col gap-3">
                <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-300">
                    <Calculator size={15} />
                    <span>{hasDisplayEq ? 'Exam Quick-Check' : 'Key Formula Notes'}</span>
                </div>
                <div className="space-y-2.5">
                    {items.slice(0, 4).map((item, i) => (
                        <div key={i} className="bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                                {i + 1}
                            </span>
                            <div className="min-w-0">
                                {item.label && <div className="text-[11px] uppercase tracking-wider font-bold text-sky-300">{item.label}</div>}
                                <div className="text-xs font-semibold text-slate-100 leading-snug line-clamp-2">{item.detail || item.label}</div>
                            </div>
                        </div>
                    ))}
                </div>
                <div className="bg-emerald-500/20 border border-emerald-400/50 rounded-xl px-3 py-2 text-center text-[11px] font-bold text-emerald-200 tracking-wide">
                    Verify SI Units &amp; Boundary Conditions
                </div>
            </div>
        );
    }

    return (
        <div className="bg-blue-200 border-2 border-blue-500 rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-900">
                <Target size={15} />
                <span>High-Yield Concept Card</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
                {items.slice(0, 4).map((item, i) => (
                    <div key={i} className="bg-white border border-blue-300 rounded-xl px-4 py-2.5 shadow-xs flex items-start gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                            {i + 1}
                        </span>
                        <div className="min-w-0">
                            {item.label && <div className="text-xs font-extrabold text-blue-950">{item.label}</div>}
                            {item.detail && <div className="text-xs font-medium text-slate-700 leading-snug line-clamp-2">{item.detail}</div>}
                        </div>
                    </div>
                ))}
            </div>
            <div className="bg-slate-900 text-amber-300 rounded-xl px-3 py-2 text-center text-[11px] font-bold tracking-wider uppercase">
                {hasNotes ? 'TNPSC • GATE • ESE Exam Focus' : 'Quick Concept Snapshot'}
            </div>
        </div>
    );
}

/**
 * Rich, crisp SVG/React visual panel rendered on the right side of
 * Presenter Mode slides when no static imageUrl is attached.
 */
export default function PresenterSlideVisual({ visualType }) {
    if (!visualType) return null;

    switch (visualType) {
        case 'properties':
            return (
                <div className="bg-blue-200 border-2 border-blue-500 rounded-2xl p-6 flex flex-col gap-5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-blue-700">
                        <Droplets size={16} />
                        <span>Density Comparison (4°C)</span>
                    </div>
                    <div className="space-y-4">
                        <div>
                            <div className="flex justify-between text-sm font-extrabold text-slate-700 mb-1.5">
                                <span>Pure Water (S = 1.0)</span>
                                <span className="text-blue-600">1,000 kg/m³</span>
                            </div>
                            <div className="w-full h-5 rounded-full bg-slate-200 overflow-hidden">
                                <div className="h-full bg-blue-500 rounded-full w-[12%] animate-pulse" />
                            </div>
                        </div>
                        <div>
                            <div className="flex justify-between text-sm font-extrabold text-slate-700 mb-1.5">
                                <span>Mercury Hg (S = 13.6)</span>
                                <span className="text-slate-800">13,600 kg/m³</span>
                            </div>
                            <div className="w-full h-5 rounded-full bg-slate-200 overflow-hidden">
                                <div className="h-full bg-slate-700 rounded-full w-full" />
                            </div>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="bg-white rounded-xl p-3 border border-blue-100 text-center">
                            <div className="text-[11px] font-bold text-slate-500 uppercase">Water γ</div>
                            <div className="text-lg font-black text-blue-700">9.81 kN/m³</div>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-slate-200 text-center">
                            <div className="text-[11px] font-bold text-slate-500 uppercase">13.6 × Heavier</div>
                            <div className="text-lg font-black text-slate-800">No Unit (S)</div>
                        </div>
                    </div>
                </div>
            );

        case 'velocity-profile':
            return (
                <div className="bg-gradient-to-br from-slate-900 to-blue-950 border border-slate-700 rounded-2xl p-6 text-white shadow-md">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300 mb-4">
                        <Layers size={16} />
                        <span>Shear Layers (du / dy)</span>
                    </div>
                    <svg viewBox="0 0 360 190" className="w-full h-auto">
                        {/* Moving top plate */}
                        <rect x="20" y="18" width="320" height="14" rx="4" fill="#F59E0B" />
                        <text x="26" y="12" fill="#FCD34D" fontSize="11" fontWeight="bold">Moving Plate (velocity U)</text>
                        <line x1="280" y1="25" x2="330" y2="25" stroke="#0F172A" strokeWidth="3" />
                        <polygon points="330,25 321,20 321,30" fill="#0F172A" />

                        {/* Velocity vectors */}
                        {[
                            { y: 52, len: 250 },
                            { y: 78, len: 195 },
                            { y: 104, len: 140 },
                            { y: 130, len: 85 },
                            { y: 152, len: 35 }
                        ].map((row, idx) => (
                            <g key={idx}>
                                <line x1="40" y1={row.y} x2={40 + row.len} y2={row.y} stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
                                <polygon points={`${40 + row.len + 6},${row.y} ${40 + row.len - 4},${row.y - 5} ${40 + row.len - 4},${row.y + 5}`} fill="#7DD3FC" />
                            </g>
                        ))}
                        {/* Velocity profile curve */}
                        <line x1="40" y1="168" x2="296" y2="38" stroke="#F87171" strokeWidth="2.5" strokeDasharray="5,4" />
                        {/* Fixed bottom plate */}
                        <rect x="20" y="168" width="320" height="12" rx="3" fill="#475569" />
                        <text x="26" y="188" fill="#CBD5E1" fontSize="10" fontWeight="bold">Fixed Plate (u = 0, No-slip condition)</text>
                    </svg>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 text-center">
                        <div className="bg-white/10 rounded-xl p-2.5">
                            <div className="text-[10px] uppercase text-slate-300 font-bold">SI Unit</div>
                            <div className="text-sm font-black text-amber-300">Pa·s (N·s/m²)</div>
                        </div>
                        <div className="bg-white/10 rounded-xl p-2.5">
                            <div className="text-[10px] uppercase text-slate-300 font-bold">CGS Unit</div>
                            <div className="text-sm font-black text-sky-300">1 Poise = 0.1 Pa·s</div>
                        </div>
                    </div>
                </div>
            );

        case 'kinematic':
            return (
                <div className="bg-indigo-200 border-2 border-indigo-500 rounded-2xl p-6 flex flex-col gap-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-700">
                        <Gauge size={16} />
                        <span>Quick Unit &amp; Dimension Card</span>
                    </div>
                    <div className="bg-white rounded-2xl border border-indigo-100 p-4 text-center shadow-xs">
                        <div className="text-xs font-bold uppercase text-slate-400 mb-1">Dimensional Formula</div>
                        <div className="text-3xl font-black text-indigo-700 tracking-wide">
                            M<sup className="text-rose-600">0</sup> L<sup>2</sup> T<sup>−1</sup>
                        </div>
                        <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full">
                            <Zap size={12} />
                            Independent of Mass (M)
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="bg-white rounded-xl p-3 border border-slate-200">
                            <div className="text-[11px] font-bold text-slate-500 uppercase">SI Unit</div>
                            <div className="text-lg font-black text-slate-900">m² / s</div>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-amber-200">
                            <div className="text-[11px] font-bold text-amber-700 uppercase">1 Stoke</div>
                            <div className="text-lg font-black text-amber-700">10⁻⁴ m²/s</div>
                        </div>
                    </div>
                </div>
            );

        case 'temp-viscosity':
            return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-rose-200 border-2 border-rose-500 rounded-2xl p-5 flex flex-col items-center text-center shadow-sm">
                        <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
                            <Flame size={26} />
                        </div>
                        <div className="text-xs font-black uppercase tracking-wider text-rose-700 mb-1">Liquids</div>
                        <div className="flex items-center gap-1 text-2xl font-black text-slate-900 my-1">
                            <span>T</span>
                            <ArrowUp size={22} className="text-rose-600" />
                            <span className="mx-1 text-slate-400">→</span>
                            <span>μ</span>
                            <ArrowDown size={22} className="text-emerald-600" />
                        </div>
                        <p className="text-xs font-semibold text-slate-600 mt-1">
                            Cohesion weakens.<br />Heated honey/oil flows faster.
                        </p>
                    </div>
                    <div className="bg-sky-200 border-2 border-sky-500 rounded-2xl p-5 flex flex-col items-center text-center shadow-sm">
                        <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center mb-3">
                            <Wind size={26} />
                        </div>
                        <div className="text-xs font-black uppercase tracking-wider text-sky-700 mb-1">Gases</div>
                        <div className="flex items-center gap-1 text-2xl font-black text-slate-900 my-1">
                            <span>T</span>
                            <ArrowUp size={22} className="text-rose-600" />
                            <span className="mx-1 text-slate-400">→</span>
                            <span>μ</span>
                            <ArrowUp size={22} className="text-rose-600" />
                        </div>
                        <p className="text-xs font-semibold text-slate-600 mt-1">
                            More molecular collisions.<br />μ<sub>gas</sub> ∝ √T
                        </p>
                    </div>
                    <div className="sm:col-span-2 bg-slate-900 text-amber-300 rounded-xl p-3 flex items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                        <Thermometer size={15} />
                        <span>Opposite Behaviour — Classic Exam Trap</span>
                    </div>
                </div>
            );

        case 'surface-tension':
            return (
                <div className="bg-sky-200 border-2 border-sky-500 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="text-xs font-black uppercase tracking-wider text-sky-700 text-center">
                        Visual Memory Ratio — 2 : 4 : 8
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="bg-white rounded-2xl p-3 border border-sky-200 flex flex-col items-center gap-2">
                            <div className="w-12 h-16 rounded-full bg-gradient-to-b from-sky-300 to-blue-500 shadow-inner" />
                            <div className="text-[11px] font-extrabold text-slate-600 uppercase">Jet</div>
                            <div className="text-lg font-black text-blue-700">2σ / d</div>
                        </div>
                        <div className="bg-white rounded-2xl p-3 border border-blue-200 flex flex-col items-center gap-2">
                            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-sky-300 to-blue-600 border-2 border-blue-700 shadow-md" />
                            <div className="text-[11px] font-extrabold text-slate-600 uppercase">Droplet (1×)</div>
                            <div className="text-lg font-black text-blue-700">4σ / d</div>
                        </div>
                        <div className="bg-white rounded-2xl p-3 border border-purple-200 flex flex-col items-center gap-2">
                            <div className="w-14 h-14 rounded-full border-4 border-purple-500 ring-4 ring-purple-200/70 bg-purple-50/40" />
                            <div className="text-[11px] font-extrabold text-purple-700 uppercase">Bubble (2×)</div>
                            <div className="text-lg font-black text-purple-700">8σ / d</div>
                        </div>
                    </div>
                    <div className="bg-blue-700 text-white text-center text-xs font-black rounded-xl py-2 tracking-wider">
                        SOAP BUBBLE = INNER + OUTER SURFACE (DOUBLE)
                    </div>
                </div>
            );

        case 'cavitation':
            return (
                <div className="bg-gradient-to-br from-slate-900 to-rose-950 border border-rose-800 rounded-2xl p-6 text-white shadow-md space-y-4">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                        <AlertTriangle size={16} />
                        <span>Cavitation Cycle</span>
                    </div>
                    <div className="space-y-2.5 text-sm font-bold">
                        <div className="bg-white/10 rounded-xl p-3 flex items-center gap-3">
                            <span className="w-7 h-7 rounded-full bg-sky-500 text-slate-950 font-black flex items-center justify-center shrink-0">1</span>
                            <span>Low Pressure Zone (p ≤ p<sub>v</sub>) → Liquid boils</span>
                        </div>
                        <div className="bg-white/10 rounded-xl p-3 flex items-center gap-3">
                            <span className="w-7 h-7 rounded-full bg-amber-400 text-slate-950 font-black flex items-center justify-center shrink-0">2</span>
                            <span>Vapour bubbles sweep to High Pressure Zone</span>
                        </div>
                        <div className="bg-rose-500/30 border border-rose-400/60 rounded-xl p-3 flex items-center gap-3 animate-pulse">
                            <span className="w-7 h-7 rounded-full bg-rose-500 text-white font-black flex items-center justify-center shrink-0">3</span>
                            <span>Violent Implosion → Shock waves &amp; Pitting!</span>
                        </div>
                    </div>
                    <div className="bg-emerald-500/20 border border-emerald-400/50 rounded-xl p-2.5 text-center text-xs font-extrabold text-emerald-200">
                        FIX: Maintain Adequate NPSH + Resistant Alloys
                    </div>
                </div>
            );

        case 'roadmap':
        case 'recap':
            return (
                <div className="grid grid-cols-2 gap-4">
                    {[
                        { label: 'Dynamic', value: <>1 P = 0.1 Pa&middot;s</>, color: 'bg-blue-200 border-blue-500 text-blue-950' },
                        { label: 'Kinematic', value: <>1 St = 10<sup>&minus;4</sup> m<sup>2</sup>/s</>, color: 'bg-indigo-200 border-indigo-500 text-indigo-950' },
                        { label: 'Dimension', value: <>L<sup>2</sup> T<sup>&minus;1</sup></>, color: 'bg-violet-200 border-violet-500 text-violet-950' },
                        { label: 'ST Ratio', value: <>2 : 4 : 8</>, color: 'bg-amber-200 border-amber-500 text-amber-950' },
                        { label: 'Manometer', value: <>d &gt; 12 mm</>, color: 'bg-emerald-200 border-emerald-500 text-emerald-950' },
                        { label: 'Cavitation', value: <>Keep p &gt; p<sub>v</sub></>, color: 'bg-rose-200 border-rose-500 text-rose-950' }
                    ].map((card, i) => (
                        <div key={i} className={`rounded-2xl border-2 px-5 py-4 text-center shadow-sm ${card.color}`}>
                            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest opacity-80">
                                <CheckCircle2 size={14} />
                                {card.label}
                            </div>
                            <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums mt-1.5 leading-tight">
                                {card.value}
                            </div>
                        </div>
                    ))}
                </div>
            );

        case 'fm2-roadmap':
        case 'fm2-recap':
            return (
                <div className="grid grid-cols-2 gap-4">
                    {[
                        { label: '1 atm Pressure', value: <>101.325 kPa</>, color: 'bg-blue-200 border-blue-500 text-blue-950' },
                        { label: 'Hg Head', value: <>760 mm Hg</>, color: 'bg-indigo-200 border-indigo-500 text-indigo-950' },
                        { label: 'Water Head', value: <>10.33 m</>, color: 'bg-violet-200 border-violet-500 text-violet-950' },
                        { label: <>Rectangle h<sub>cp</sub></>, value: <>2/3 &times; d</>, color: 'bg-amber-200 border-amber-500 text-amber-950' },
                        { label: <>Triangle h<sub>cp</sub></>, value: <>h/2 | 3h/4</>, color: 'bg-emerald-200 border-emerald-500 text-emerald-950' },
                        { label: <>Circle h<sub>cp</sub></>, value: <>5/8 &times; d</>, color: 'bg-rose-200 border-rose-500 text-rose-950' }
                    ].map((card, i) => (
                        <div key={i} className={`rounded-2xl border-2 px-5 py-4 text-center shadow-sm ${card.color}`}>
                            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest opacity-85">
                                <CheckCircle2 size={14} />
                                <span>{card.label}</span>
                            </div>
                            <div className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums mt-1.5 leading-tight">
                                {card.value}
                            </div>
                        </div>
                    ))}
                </div>
            );

        case 'fm2-hydrostatic':
            return (
                <div className="bg-blue-200 border-2 border-blue-500 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
                    <div className="text-xs font-bold uppercase tracking-widest text-blue-900 text-center">
                        Hydrostatic Paradox (Same h &rArr; Same p)
                    </div>
                    <svg viewBox="0 0 420 205" className="w-full h-auto block">
                        <line x1="16" y1="36" x2="404" y2="36" stroke="#1D4ED8" strokeWidth="2.5" strokeDasharray="6,5" />
                        <text x="18" y="26" fill="#1E40AF" fontSize="13" fontWeight="700">Free Surface (same height h)</text>
                        <polygon points="28,36 122,36 122,164 28,164" fill="#60A5FA" fillOpacity="0.7" stroke="#0F172A" strokeWidth="3" />
                        <text x="75" y="185" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">Wide</text>
                        <polygon points="184,36 226,36 226,164 184,164" fill="#60A5FA" fillOpacity="0.7" stroke="#0F172A" strokeWidth="3" />
                        <text x="205" y="185" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">Narrow</text>
                        <polygon points="274,36 392,36 355,164 311,164" fill="#60A5FA" fillOpacity="0.7" stroke="#0F172A" strokeWidth="3" />
                        <text x="333" y="185" textAnchor="middle" fill="#0F172A" fontSize="13" fontWeight="700">Flared</text>
                        <line x1="154" y1="36" x2="154" y2="164" stroke="#991B1B" strokeWidth="2.5" />
                        <polygon points="154,36 149,47 159,47" fill="#991B1B" />
                        <polygon points="154,164 149,153 159,153" fill="#991B1B" />
                        <text x="160" y="106" fill="#991B1B" fontSize="16" fontWeight="800">h</text>
                        <line x1="18" y1="164" x2="404" y2="164" stroke="#0F172A" strokeWidth="3.5" />
                    </svg>
                    <div className="bg-slate-900 text-amber-300 rounded-xl py-2.5 px-3 text-center text-xs font-bold tracking-wider">
                        p<sub>1</sub> = p<sub>2</sub> = p<sub>3</sub> = &rho; g h (Shape Independent!)
                    </div>
                </div>
            );

        case 'fm2-pressure-scale':
            return (
                <div className="bg-indigo-200 border-2 border-indigo-500 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
                    <div className="text-xs font-bold uppercase tracking-widest text-indigo-900 text-center">
                        Pressure Datum Scale
                    </div>
                    <svg viewBox="0 0 420 265" className="w-full h-auto block">
                        <rect x="34" y="20" width="130" height="106" rx="10" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2" />
                        <text x="99" y="56" textAnchor="middle" fill="#1E40AF" fontSize="14" fontWeight="800">+ p gauge</text>
                        <text x="99" y="78" textAnchor="middle" fill="#1E3A8A" fontSize="12" fontWeight="600">(Above p atm)</text>
                        <rect x="34" y="136" width="130" height="96" rx="10" fill="#FECDD3" stroke="#E11D48" strokeWidth="2" />
                        <text x="99" y="176" textAnchor="middle" fill="#9F1239" fontSize="14" fontWeight="800">Vacuum (p vac)</text>
                        <text x="99" y="198" textAnchor="middle" fill="#881337" fontSize="12" fontWeight="600">(&minus; gauge)</text>
                        <line x1="20" y1="131" x2="400" y2="131" stroke="#0F172A" strokeWidth="3" strokeDasharray="7,5" />
                        <rect x="180" y="114" width="220" height="32" rx="8" fill="#0F172A" />
                        <text x="290" y="135" textAnchor="middle" fill="#FCD34D" fontSize="13" fontWeight="800">p atm = 101.325 kPa</text>
                        <line x1="20" y1="240" x2="400" y2="240" stroke="#475569" strokeWidth="3" />
                        <text x="290" y="258" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="800">Absolute Zero (Perfect Vacuum = 0)</text>
                        <line x1="210" y1="20" x2="210" y2="240" stroke="#047857" strokeWidth="3" />
                        <polygon points="210,20 205,32 215,32" fill="#047857" />
                        <polygon points="210,240 205,228 215,228" fill="#047857" />
                        <rect x="224" y="42" width="160" height="44" rx="10" fill="#A7F3D0" stroke="#059669" strokeWidth="2" />
                        <text x="304" y="61" textAnchor="middle" fill="#064E3B" fontSize="14" fontWeight="800">p abs =</text>
                        <text x="304" y="79" textAnchor="middle" fill="#064E3B" fontSize="13" fontWeight="700">p atm + p gauge</text>
                    </svg>
                </div>
            );

        case 'fm2-utube':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Differential U-Tube Manometer</div>
                        <div className="text-[11px] font-semibold text-slate-200">p<sub>A</sub> &minus; p<sub>B</sub> = &rho;<sub>m</sub>gh + &rho;<sub>2</sub>gy &minus; &rho;<sub>1</sub>g(x + h)</div>
                    </div>
                    <svg viewBox="0 0 460 304" className="w-full h-auto block">
                        <defs>
                            <marker id="arrDark" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                            </marker>
                        </defs>
                        {/* Outer glass walls */}
                        <path d="M72,92 L132,92 L132,232 A78,34 0 0 0 288,232 L288,68 L352,68" fill="none" stroke="#1E293B" strokeWidth="26" strokeLinejoin="round" />
                        <path d="M72,92 L132,92 L132,232 A78,34 0 0 0 288,232 L288,68 L352,68" fill="none" stroke="#FFFFFF" strokeWidth="20" strokeLinejoin="round" />
                        {/* Fluid 1 (left, sky blue) from A down to Datum y=214 */}
                        <path d="M72,92 L132,92 L132,214" fill="none" stroke="#38BDF8" strokeWidth="18" strokeLinejoin="round" />
                        {/* Heavy manometric fluid rho_m (dark slate/silver Hg) from y=214 around bottom up to y=132 */}
                        <path d="M132,214 L132,232 A78,34 0 0 0 288,232 L288,132" fill="none" stroke="#64748B" strokeWidth="18" strokeLinejoin="round" />
                        {/* Fluid 2 (right, emerald-teal) from y=132 up to B at y=68 */}
                        <path d="M288,132 L288,68 L352,68" fill="none" stroke="#34D399" strokeWidth="18" strokeLinejoin="round" />
                        {/* Meniscus interface markers */}
                        <line x1="122" y1="214" x2="142" y2="214" stroke="#0F172A" strokeWidth="2.5" />
                        <line x1="278" y1="132" x2="298" y2="132" stroke="#0F172A" strokeWidth="2.5" />
                        {/* Datum line X-X */}
                        <line x1="92" y1="214" x2="365" y2="214" stroke="#B91C1C" strokeWidth="2" strokeDasharray="6,4" />
                        <text x="106" y="232" fill="#B91C1C" fontSize="11.5" fontWeight="800">X</text>
                        <text x="370" y="218" fill="#B91C1C" fontSize="11.5" fontWeight="800">X (Datum)</text>
                        {/* Level guide lines */}
                        <line x1="72" y1="92" x2="194" y2="92" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="194" y1="132" x2="395" y2="132" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="352" y1="68" x2="405" y2="68" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        {/* Dimension: x + h (left of left limb) */}
                        <line x1="100" y1="95" x2="100" y2="211" stroke="#0F172A" strokeWidth="1.6" markerStart="url(#arrDark)" markerEnd="url(#arrDark)" />
                        <rect x="61" y="140" width="35" height="20" rx="4" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1" />
                        <text x="78" y="154" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">x + h</text>
                        {/* Dimension: x (between y=92 and y=132) */}
                        <line x1="184" y1="95" x2="184" y2="129" stroke="#0F172A" strokeWidth="1.6" markerStart="url(#arrDark)" markerEnd="url(#arrDark)" />
                        <text x="193" y="116" fill="#0F172A" fontSize="12" fontWeight="800">x</text>
                        {/* Dimension: h (between y=132 and y=214) */}
                        <line x1="322" y1="135" x2="322" y2="211" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrRed)" markerEnd="url(#arrRed)" />
                        <rect x="328" y="162" width="22" height="20" rx="4" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1" />
                        <text x="339" y="176" textAnchor="middle" fill="#B91C1C" fontSize="12" fontWeight="800">h</text>
                        {/* Dimension: y (between y=68 and y=132) */}
                        <line x1="392" y1="71" x2="392" y2="129" stroke="#0F172A" strokeWidth="1.6" markerStart="url(#arrDark)" markerEnd="url(#arrDark)" />
                        <rect x="398" y="90" width="22" height="20" rx="4" fill="#D1FAE5" stroke="#059669" strokeWidth="1" />
                        <text x="409" y="104" textAnchor="middle" fill="#065F46" fontSize="12" fontWeight="800">y</text>
                        {/* Pipe A & B */}
                        <circle cx="52" cy="92" r="24" fill="#38BDF8" stroke="#0F172A" strokeWidth="3" />
                        <text x="52" y="98" textAnchor="middle" fill="#0F172A" fontSize="17" fontWeight="900">A</text>
                        <text x="52" y="58" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Fluid 1 (&rho;&#8321;)</text>
                        <circle cx="352" cy="68" r="22" fill="#34D399" stroke="#0F172A" strokeWidth="3" />
                        <text x="352" y="74" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="900">B</text>
                        <text x="352" y="36" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">Fluid 2 (&rho;&#8322;)</text>
                        {/* Mercury label */}
                        <rect x="130" y="276" width="160" height="22" rx="6" fill="#F1F5F9" stroke="#64748B" strokeWidth="1" />
                        <text x="210" y="291" textAnchor="middle" fill="#1E293B" fontSize="11.5" fontWeight="800">Heavy Fluid: Mercury (&rho;m)</text>
                    </svg>
                    <div className="flex items-center justify-center gap-4 text-[10.5px] font-bold text-slate-700 border-t border-slate-200 pt-1.5">
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> &rho;<sub>1</sub> (Down: +)</span>
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-500 inline-block" /> &rho;<sub>m</sub> Hg (Up: &minus;)</span>
                        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> &rho;<sub>2</sub> (Up: &minus;)</span>
                    </div>
                </div>
            );

        case 'fm2-inverted':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Inverted U-Tube Manometer (Light Fluid, S &lt; 1)</div>
                        <div className="text-[11px] font-semibold text-slate-200">p<sub>A</sub> &minus; p<sub>B</sub> = &rho;<sub>1</sub>gh<sub>1</sub> &minus; &rho;<sub>m</sub>gh &minus; &rho;<sub>2</sub>gh<sub>2</sub></div>
                    </div>
                    <svg viewBox="0 0 460 280" className="w-full h-auto block">
                        <defs>
                            <marker id="arrDark2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrRed2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                            </marker>
                        </defs>
                        {/* Label clear above arch */}
                        <rect x="132" y="8" width="156" height="22" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
                        <text x="210" y="23" textAnchor="middle" fill="#92400E" fontSize="11" fontWeight="800">Light Oil / Air (&rho;&#8336;, S &lt; 1)</text>
                        {/* Outer glass walls */}
                        <path d="M74,232 L134,232 L134,76 A76,34 0 0 1 286,76 L286,214 L348,214" fill="none" stroke="#1E293B" strokeWidth="26" strokeLinejoin="round" />
                        <path d="M74,232 L134,232 L134,76 A76,34 0 0 1 286,76 L286,214 L348,214" fill="none" stroke="#FFFFFF" strokeWidth="20" strokeLinejoin="round" />
                        {/* Light fluid rho_m on top from left interface (y=96) over arch down to right interface (y=160) */}
                        <path d="M134,96 L134,76 A76,34 0 0 1 286,76 L286,160" fill="none" stroke="#FBBF24" strokeWidth="18" strokeLinejoin="round" />
                        {/* Fluid 1 (left, blue) from A (y=232) up to left interface (y=96) */}
                        <path d="M74,232 L134,232 L134,96" fill="none" stroke="#38BDF8" strokeWidth="18" strokeLinejoin="round" />
                        {/* Fluid 2 (right, teal) from right interface (y=160) down to B (y=214) */}
                        <path d="M286,160 L286,214 L348,214" fill="none" stroke="#34D399" strokeWidth="18" strokeLinejoin="round" />
                        {/* Meniscus markers */}
                        <line x1="124" y1="96" x2="144" y2="96" stroke="#0F172A" strokeWidth="2.5" />
                        <line x1="276" y1="160" x2="296" y2="160" stroke="#0F172A" strokeWidth="2.5" />
                        {/* Datum line X-X at left interface y=96 */}
                        <line x1="90" y1="96" x2="365" y2="96" stroke="#B91C1C" strokeWidth="2" strokeDasharray="6,4" />
                        <text x="77" y="100" fill="#B91C1C" fontSize="11.5" fontWeight="800">X</text>
                        <text x="370" y="100" fill="#B91C1C" fontSize="11.5" fontWeight="800">X (Datum)</text>
                        {/* Level guide for right interface y=160 */}
                        <line x1="286" y1="160" x2="405" y2="160" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="348" y1="214" x2="405" y2="214" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        {/* Dimension h1 (left: y=96 to y=232) */}
                        <line x1="104" y1="99" x2="104" y2="229" stroke="#0F172A" strokeWidth="1.6" markerStart="url(#arrDark2)" markerEnd="url(#arrDark2)" />
                        <rect x="74" y="154" width="24" height="20" rx="4" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1" />
                        <text x="86" y="168" textAnchor="middle" fill="#0369A1" fontSize="11.5" fontWeight="800">h&#8321;</text>
                        {/* Dimension h (between Datum y=96 and right interface y=160) */}
                        <line x1="322" y1="99" x2="322" y2="157" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrRed2)" markerEnd="url(#arrRed2)" />
                        <rect x="328" y="118" width="22" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                        <text x="339" y="132" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">h</text>
                        {/* Dimension h2 (between right interface y=160 and B y=214) */}
                        <line x1="392" y1="163" x2="392" y2="211" stroke="#0F172A" strokeWidth="1.6" markerStart="url(#arrDark2)" markerEnd="url(#arrDark2)" />
                        <rect x="398" y="177" width="24" height="20" rx="4" fill="#D1FAE5" stroke="#059669" strokeWidth="1" />
                        <text x="410" y="191" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="800">h&#8322;</text>
                        {/* Pipe A & B */}
                        <circle cx="52" cy="232" r="23" fill="#38BDF8" stroke="#0F172A" strokeWidth="3" />
                        <text x="52" y="238" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="900">A</text>
                        <text x="52" y="270" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Fluid 1 (&rho;&#8321;)</text>
                        <circle cx="352" cy="214" r="23" fill="#34D399" stroke="#0F172A" strokeWidth="3" />
                        <text x="352" y="220" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="900">B</text>
                        <text x="352" y="253" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">Fluid 2 (&rho;&#8322;)</text>
                    </svg>
                    <div className="bg-sky-50 border border-sky-200 rounded-lg py-1 px-2 text-center text-[10.5px] font-bold text-sky-900">
                        Best for <strong>small &Delta;p</strong> &mdash; light fluid gives large, easy-to-read deflection h
                    </div>
                </div>
            );

        case 'fm2-sections':
            return (
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-blue-200 border-2 border-blue-500 text-blue-950 rounded-2xl p-4 flex flex-col items-center gap-2 text-center shadow-sm">
                        <svg width="64" height="58" viewBox="0 0 64 58"><line x1="4" y1="8" x2="60" y2="8" stroke="#1D4ED8" strokeWidth="2.5" /><rect x="14" y="8" width="36" height="44" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="2.5" /><circle cx="32" cy="30" r="3.5" fill="#0F172A" /><circle cx="32" cy="38" r="4" fill="#DC2626" /></svg>
                        <div className="text-sm font-bold uppercase tracking-wider">Rectangle</div>
                        <div className="text-base font-semibold tabular-nums">h&#772; = d/2 &rarr; <strong>h<sub>cp</sub> = 2d/3</strong></div>
                    </div>
                    <div className="bg-emerald-200 border-2 border-emerald-500 text-emerald-950 rounded-2xl p-4 flex flex-col items-center gap-2 text-center shadow-sm">
                        <svg width="64" height="58" viewBox="0 0 64 58"><line x1="4" y1="8" x2="60" y2="8" stroke="#047857" strokeWidth="2.5" /><polygon points="10,8 54,8 32,52" fill="#34D399" stroke="#064E3B" strokeWidth="2.5" /><circle cx="32" cy="23" r="3.5" fill="#0F172A" /><circle cx="32" cy="31" r="4" fill="#DC2626" /></svg>
                        <div className="text-sm font-bold uppercase tracking-wider">Tri (Base Top)</div>
                        <div className="text-base font-semibold tabular-nums">h&#772; = h/3 &rarr; <strong>h<sub>cp</sub> = h/2</strong></div>
                    </div>
                    <div className="bg-amber-200 border-2 border-amber-500 text-amber-950 rounded-2xl p-4 flex flex-col items-center gap-2 text-center shadow-sm">
                        <svg width="64" height="58" viewBox="0 0 64 58"><line x1="4" y1="8" x2="60" y2="8" stroke="#B45309" strokeWidth="2.5" /><polygon points="32,8 54,52 10,52" fill="#FBBF24" stroke="#78350F" strokeWidth="2.5" /><circle cx="32" cy="37" r="3.5" fill="#0F172A" /><circle cx="32" cy="43" r="4" fill="#DC2626" /></svg>
                        <div className="text-sm font-bold uppercase tracking-wider">Tri (Vertex Top)</div>
                        <div className="text-base font-semibold tabular-nums">h&#772; = 2h/3 &rarr; <strong>h<sub>cp</sub> = 3h/4</strong></div>
                    </div>
                    <div className="bg-rose-200 border-2 border-rose-500 text-rose-950 rounded-2xl p-4 flex flex-col items-center gap-2 text-center shadow-sm">
                        <svg width="64" height="58" viewBox="0 0 64 58"><line x1="4" y1="8" x2="60" y2="8" stroke="#BE123C" strokeWidth="2.5" /><circle cx="32" cy="30" r="22" fill="#FB7185" stroke="#881337" strokeWidth="2.5" /><circle cx="32" cy="30" r="3.5" fill="#0F172A" /><circle cx="32" cy="38" r="4" fill="#DC2626" /></svg>
                        <div className="text-sm font-bold uppercase tracking-wider">Circle (d)</div>
                        <div className="text-base font-semibold tabular-nums">h&#772; = d/2 &rarr; <strong>h<sub>cp</sub> = 5d/8</strong></div>
                    </div>
                </div>
            );

        case 'fm2-curved':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Hydrostatic Force on Curved Gate AB</div>
                        <div className="text-[11px] font-semibold text-slate-200">F<sub>R</sub> = &radic;(F<sub>H</sub><sup>2</sup> + F<sub>V</sub><sup>2</sup>) &nbsp;|&nbsp; Passes through Center of Curvature O</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                            <marker id="arrRedF" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Free Surface at y=46 */}
                        <line x1="28" y1="46" x2="365" y2="46" stroke="#0284C7" strokeWidth="2.5" />
                        <polygon points="62,46 56,37 68,37" fill="#0284C7" />
                        <line x1="54" y1="51" x2="70" y2="51" stroke="#0284C7" strokeWidth="1.5" />
                        <text x="76" y="39" fill="#0369A1" fontSize="11.5" fontWeight="800">Free Liquid Surface</text>
                        {/* Exact water column ABOVE curved gate AB (center O=(150,86), R=126) */}
                        {/* A = (276, 86), B = (150, 212) */}
                        <path d="M150,46 L276,46 L276,86 A126,126 0 0 1 150,212 L150,46 Z" fill="#BAE6FD" fillOpacity="0.9" stroke="#0284C7" strokeWidth="1.2" />
                        {/* Subtle hatching on water left of vertical projection (x=150) */}
                        <line x1="150" y1="86" x2="150" y2="212" stroke="#1D4ED8" strokeWidth="2.5" strokeDasharray="5,4" />
                        <text x="142" y="138" textAnchor="end" fill="#1E40AF" fontSize="10.5" fontWeight="800" transform="rotate(-90 138 150)">Vertical Projection (A&#8346;)</text>
                        {/* Curved gate AB (quarter circle centered at O(150,86), R=126) */}
                        <path d="M276,86 A126,126 0 0 1 150,212" fill="none" stroke="#B45309" strokeWidth="9" strokeLinecap="round" />
                        <path d="M276,86 A126,126 0 0 1 150,212" fill="none" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" />
                        <text x="285" y="90" fill="#0F172A" fontSize="13" fontWeight="900">A</text>
                        <text x="143" y="232" fill="#0F172A" fontSize="13" fontWeight="900">B</text>
                        {/* Center of curvature O */}
                        <circle cx="150" cy="86" r="4.5" fill="#0F172A" />
                        <text x="132" y="81" fill="#0F172A" fontSize="13" fontWeight="900">O</text>
                        <line x1="150" y1="86" x2="276" y2="86" stroke="#475569" strokeWidth="1.3" strokeDasharray="4,4" />
                        <text x="213" y="79" textAnchor="middle" fill="#334155" fontSize="11" fontWeight="700">R</text>
                        {/* Point of action P on curved gate at 42 deg below horizontal */}
                        {/* P = (150 + 126*cos(42), 86 + 126*sin(42)) = (243.6, 170.3) */}
                        <line x1="150" y1="86" x2="244" y2="170" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4,4" />
                        {/* F_H horizontal force arrow pointing right to P */}
                        <line x1="244" y1="170" x2="344" y2="170" stroke="#1D4ED8" strokeWidth="3.5" markerEnd="url(#arrBlue)" />
                        <text x="352" y="175" fill="#1E40AF" fontSize="14" fontWeight="900">F&#8341;</text>
                        {/* F_V vertical force arrow pointing straight down from P */}
                        <line x1="244" y1="170" x2="244" y2="250" stroke="#047857" strokeWidth="3.5" markerEnd="url(#arrGreen)" />
                        <text x="212" y="252" fill="#065F46" fontSize="14" fontWeight="900">F&#8348;</text>
                        {/* Dashed parallelogram closing lines */}
                        <line x1="344" y1="170" x2="344" y2="250" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="244" y1="250" x2="344" y2="250" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3,3" />
                        {/* F_R resultant vector diagonal (passes through O!) */}
                        <line x1="244" y1="170" x2="341" y2="248" stroke="#DC2626" strokeWidth="4" markerEnd="url(#arrRedF)" />
                        <text x="350" y="258" fill="#B91C1C" fontSize="15" fontWeight="900">F&#7523;</text>
                        {/* Angle alpha arc */}
                        <path d="M278,170 A34,34 0 0 1 271,191" fill="none" stroke="#B91C1C" strokeWidth="1.8" />
                        <text x="284" y="189" fill="#B91C1C" fontSize="12" fontWeight="800">&alpha;</text>
                        {/* Weight of column label inside shaded water */}
                        <text x="206" y="104" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Water Column</text>
                        <text x="206" y="118" textAnchor="middle" fill="#0369A1" fontSize="10.5" fontWeight="700">(W = &rho;gV)</text>
                        {/* Intersection dot P */}
                        <circle cx="244" cy="170" r="5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
                    </svg>
                    <div className="grid grid-cols-2 gap-2 text-[10.5px] font-bold text-center">
                        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-lg py-1">F<sub>H</sub> = &rho;gA<sub>p</sub>h&#772;<sub>p</sub> (Right)</div>
                        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg py-1">F<sub>V</sub> = &rho;gV<sub>col</sub> (Down)</div>
                    </div>
                </div>
            );

        case 'fm4-streamlines':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2.5">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Streamline, Pathline &amp; Streakline</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Flow Visualization Lines in Fluid Kinematics</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrVBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrPath" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                        </defs>
                        {/* Panel 1: Streamline */}
                        <rect x="8" y="8" width="444" height="78" rx="10" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="20" y="27" fill="#1E3A8A" fontSize="11.5" fontWeight="800">1. STREAMLINE (Tangent to velocity V at instant t)</text>
                        <path d="M28,66 Q160,22 280,58 T434,42" fill="none" stroke="#1D4ED8" strokeWidth="3" />
                        <line x1="92" y1="49" x2="142" y2="38" stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#arrVBlue)" />
                        <circle cx="92" cy="49" r="3.5" fill="#1E3A8A" />
                        <text x="114" y="59" fill="#B91C1C" fontSize="10.5" fontWeight="800">V&#8321;</text>
                        <line x1="224" y1="44" x2="274" y2="57" stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#arrVBlue)" />
                        <circle cx="224" cy="44" r="3.5" fill="#1E3A8A" />
                        <text x="249" y="42" fill="#B91C1C" fontSize="10.5" fontWeight="800">V&#8322;</text>
                        <line x1="348" y1="68" x2="396" y2="57" stroke="#DC2626" strokeWidth="2.5" markerEnd="url(#arrVBlue)" />
                        <circle cx="348" cy="68" r="3.5" fill="#1E3A8A" />
                        <text x="372" y="79" fill="#B91C1C" fontSize="10.5" fontWeight="800">V&#8323;</text>

                        {/* Panel 2: Pathline */}
                        <rect x="8" y="98" width="444" height="78" rx="10" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
                        <text x="20" y="117" fill="#065F46" fontSize="11.5" fontWeight="800">2. PATHLINE (Single particle trajectory over time)</text>
                        <path d="M36,158 C120,122 195,172 285,134 S385,148 424,132" fill="none" stroke="#047857" strokeWidth="2.8" strokeDasharray="6,4" markerEnd="url(#arrPath)" />
                        <circle cx="36" cy="158" r="5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                        <text x="36" y="171" textAnchor="middle" fill="#065F46" fontSize="9.5" fontWeight="800">t&#8320;</text>
                        <circle cx="152" cy="144" r="5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                        <text x="152" y="135" textAnchor="middle" fill="#065F46" fontSize="9.5" fontWeight="800">t&#8321;</text>
                        <circle cx="276" cy="138" r="5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                        <text x="276" y="129" textAnchor="middle" fill="#065F46" fontSize="9.5" fontWeight="800">t&#8322;</text>
                        <circle cx="390" cy="142" r="5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.5" />
                        <text x="390" y="160" textAnchor="middle" fill="#065F46" fontSize="9.5" fontWeight="800">t&#8323;</text>

                        {/* Panel 3: Streakline */}
                        <rect x="8" y="188" width="444" height="82" rx="10" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1.5" />
                        <text x="20" y="207" fill="#92400E" fontSize="11.5" fontWeight="800">3. STREAKLINE (Locus of particles passing fixed point P)</text>
                        <rect x="34" y="232" width="38" height="24" rx="4" fill="#475569" />
                        <text x="53" y="248" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="800">Dye</text>
                        <circle cx="78" cy="244" r="4.5" fill="#DC2626" />
                        <text x="78" y="262" textAnchor="middle" fill="#991B1B" fontSize="9.5" fontWeight="800">P</text>
                        <path d="M78,244 Q165,214 250,248 T428,224" fill="none" stroke="#D97706" strokeWidth="3" />
                        <circle cx="132" cy="231" r="4" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
                        <circle cx="192" cy="231" r="4" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
                        <circle cx="262" cy="251" r="4" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
                        <circle cx="338" cy="248" r="4" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
                        <circle cx="408" cy="229" r="4" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
                    </svg>
                    <div className="bg-rose-50 border border-rose-300 rounded-lg py-1.5 px-2.5 text-center text-[10.5px] font-extrabold text-rose-900">
                        STEADY FLOW: Streamline &equiv; Pathline &equiv; Streakline (All 3 coincide!)
                    </div>
                </div>
            );

        case 'fm4-flownet':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Flow Net &amp; Orthogonality (&phi; &perp; &psi;)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">(dy/dx)<sub>&phi;</sub> &times; (dy/dx)<sub>&psi;</sub> = &minus;1 &nbsp;|&nbsp; Curvilinear Squares</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrFlowNet" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                        </defs>
                        {/* Soil / domain background */}
                        <rect x="28" y="34" width="404" height="202" rx="10" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
                        {/* Streamlines (psi = const, solid blue horizontal curves) */}
                        <path d="M36,74 Q230,52 424,74" fill="none" stroke="#1D4ED8" strokeWidth="2.8" markerEnd="url(#arrFlowNet)" />
                        <path d="M36,134 Q230,112 424,134" fill="none" stroke="#1D4ED8" strokeWidth="2.8" markerEnd="url(#arrFlowNet)" />
                        <path d="M36,194 Q230,172 424,194" fill="none" stroke="#1D4ED8" strokeWidth="2.8" markerEnd="url(#arrFlowNet)" />
                        {/* Equipotential lines (phi = const, dashed red orthogonal curves) */}
                        <line x1="98" y1="36" x2="98" y2="234" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="6,4" />
                        <line x1="186" y1="36" x2="186" y2="234" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="6,4" />
                        <line x1="274" y1="36" x2="274" y2="234" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="6,4" />
                        <line x1="362" y1="36" x2="362" y2="234" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="6,4" />
                        {/* Highlighted flow square */}
                        <rect x="186" y="124" width="88" height="60" fill="#DBEAFE" fillOpacity="0.45" />
                        {/* 90-degree orthogonality markers */}
                        <rect x="98" y="59" width="11" height="11" fill="none" stroke="#0F172A" strokeWidth="1.6" />
                        <rect x="186" y="114" width="11" height="11" fill="none" stroke="#0F172A" strokeWidth="1.6" />
                        <rect x="274" y="114" width="11" height="11" fill="none" stroke="#0F172A" strokeWidth="1.6" />
                        <rect x="362" y="177" width="11" height="11" fill="none" stroke="#0F172A" strokeWidth="1.6" />
                        <text x="206" y="111" fill="#0F172A" fontSize="10.5" fontWeight="800">90&deg;</text>
                        <text x="230" y="158" textAnchor="middle" fill="#1E3A8A" fontSize="10.5" fontWeight="800">&Delta;q = const</text>
                        {/* Labels for phi lines */}
                        <text x="98" y="24" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">&phi;&#8321;</text>
                        <text x="186" y="24" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">&phi;&#8322;</text>
                        <text x="274" y="24" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">&phi;&#8323;</text>
                        <text x="362" y="24" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">&phi;&#8324;</text>
                        {/* Labels for psi lines */}
                        <text x="14" y="78" fill="#1E40AF" fontSize="11.5" fontWeight="800">&psi;&#8321;</text>
                        <text x="14" y="138" fill="#1E40AF" fontSize="11.5" fontWeight="800">&psi;&#8322;</text>
                        <text x="14" y="198" fill="#1E40AF" fontSize="11.5" fontWeight="800">&psi;&#8323;</text>
                        {/* Flow direction & Head drop */}
                        <text x="230" y="256" textAnchor="middle" fill="#334155" fontSize="11" fontWeight="700">Constant head drop &Delta;&phi; between adjacent equipotential lines</text>
                    </svg>
                    <div className="flex items-center justify-center gap-5 text-[10.5px] font-bold text-slate-700 border-t border-slate-200 pt-1.5">
                        <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-blue-700 inline-block" /> Streamlines (&psi; = const)</span>
                        <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 border-t-2 border-dashed border-red-600 inline-block" /> Equipotential (&phi; = const)</span>
                        <span className="text-slate-900">&perp; Always 90&deg;</span>
                    </div>
                </div>
            );

        case 'fm7-pipes-series-parallel':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2.5">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Compound Pipes: Series vs Parallel</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Discharge (Q) &amp; Friction Head Loss (h<sub>f</sub>) Rules</div>
                    </div>
                    <svg viewBox="0 0 460 282" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPipeQ" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#FFFFFF" />
                            </marker>
                        </defs>
                        {/* TOP PANEL: PIPES IN SERIES */}
                        <rect x="8" y="8" width="444" height="122" rx="10" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.6" />
                        <text x="20" y="28" fill="#1E3A8A" fontSize="11.5" fontWeight="800">1. PIPES IN SERIES (End-to-End)</text>
                        <rect x="330" y="16" width="110" height="20" rx="5" fill="#1D4ED8" />
                        <text x="385" y="30" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">Q = Q&#8321; = Q&#8322; = Q&#8323;</text>
                        {/* Pipe 1 (wide) */}
                        <rect x="32" y="48" width="132" height="36" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="2.2" />
                        <text x="98" y="70" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">L&#8321;, d&#8321;</text>
                        {/* Pipe 2 (narrow) */}
                        <rect x="164" y="57" width="132" height="18" fill="#2563EB" stroke="#1E3A8A" strokeWidth="2.2" />
                        <text x="230" y="70" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">L&#8322;, d&#8322;</text>
                        {/* Pipe 3 (medium) */}
                        <rect x="296" y="51" width="132" height="30" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="2.2" />
                        <text x="362" y="70" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">L&#8323;, d&#8323;</text>
                        {/* Flow arrow */}
                        <line x1="16" y1="66" x2="31" y2="66" stroke="#1E3A8A" strokeWidth="3" />
                        <line x1="428" y1="66" x2="444" y2="66" stroke="#1E3A8A" strokeWidth="3" />
                        {/* Formula badge */}
                        <rect x="86" y="96" width="288" height="24" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.2" />
                        <text x="230" y="112" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">
                            Total Loss: h<tspan dy="3" fontSize="8.5">f</tspan><tspan dy="-3"> = h</tspan><tspan dy="3" fontSize="8.5">f1</tspan><tspan dy="-3"> + h</tspan><tspan dy="3" fontSize="8.5">f2</tspan><tspan dy="-3"> + h</tspan><tspan dy="3" fontSize="8.5">f3</tspan>
                        </text>

                        {/* BOTTOM PANEL: PIPES IN PARALLEL */}
                        <rect x="8" y="142" width="444" height="132" rx="10" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.6" />
                        <text x="20" y="162" fill="#065F46" fontSize="11.5" fontWeight="800">2. PIPES IN PARALLEL (Branched)</text>
                        <rect x="306" y="150" width="134" height="20" rx="5" fill="#047857" />
                        <text x="373" y="164" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">
                            h<tspan dy="2.5" fontSize="7.5">f</tspan><tspan dy="-2.5"> = h</tspan><tspan dy="2.5" fontSize="7.5">f1</tspan><tspan dy="-2.5"> = h</tspan><tspan dy="2.5" fontSize="7.5">f2</tspan><tspan dy="-2.5"> = h</tspan><tspan dy="2.5" fontSize="7.5">f3</tspan>
                        </text>
                        {/* Inlet & Outlet manifolds */}
                        <line x1="36" y1="208" x2="96" y2="208" stroke="#065F46" strokeWidth="12" />
                        <line x1="96" y1="184" x2="96" y2="232" stroke="#065F46" strokeWidth="10" strokeLinecap="round" />
                        <line x1="364" y1="184" x2="364" y2="232" stroke="#065F46" strokeWidth="10" strokeLinecap="round" />
                        <line x1="364" y1="208" x2="424" y2="208" stroke="#065F46" strokeWidth="12" />
                        {/* Branch 1 */}
                        <rect x="96" y="177" width="268" height="14" fill="#34D399" stroke="#065F46" strokeWidth="1.8" />
                        <text x="230" y="187.5" textAnchor="middle" fill="#022C22" fontSize="9.5" fontWeight="800">Pipe 1 (Q&#8321;)</text>
                        {/* Branch 2 */}
                        <rect x="96" y="201" width="268" height="14" fill="#10B981" stroke="#065F46" strokeWidth="1.8" />
                        <text x="230" y="211.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800">Pipe 2 (Q&#8322;)</text>
                        {/* Branch 3 */}
                        <rect x="96" y="225" width="268" height="14" fill="#6EE7B7" stroke="#065F46" strokeWidth="1.8" />
                        <text x="230" y="235.5" textAnchor="middle" fill="#022C22" fontSize="9.5" fontWeight="800">Pipe 3 (Q&#8323;)</text>
                        {/* Junction dots */}
                        <circle cx="96" cy="208" r="5" fill="#FDE047" stroke="#065F46" strokeWidth="1.5" />
                        <text x="80" y="198" fill="#065F46" fontSize="10" fontWeight="800">A</text>
                        <circle cx="364" cy="208" r="5" fill="#FDE047" stroke="#065F46" strokeWidth="1.5" />
                        <text x="373" y="198" fill="#065F46" fontSize="10" fontWeight="800">B</text>
                        <text x="58" y="197" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="800">Q</text>
                        <text x="404" y="197" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="800">Q</text>
                        {/* Formula badge */}
                        <rect x="86" y="246" width="288" height="22" rx="6" fill="#D1FAE5" stroke="#059669" strokeWidth="1.2" />
                        <text x="230" y="261" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="800">Total Discharge: Q = Q&#8321; + Q&#8322; + Q&#8323;</text>
                    </svg>
                </div>
            );

        case 'fm11-rect-notch':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Rectangular Notch / Sharp-Crested Weir</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Front View &mdash; Elemental Strip Integration</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrRN" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrRNRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                            </marker>
                        </defs>
                        {/* Notch plate body */}
                        <rect x="34" y="44" width="392" height="196" rx="6" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
                        {/* Rectangular opening */}
                        <rect x="116" y="44" width="228" height="150" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
                        {/* Water filling notch up to y=74 */}
                        <rect x="116" y="74" width="228" height="120" fill="#7DD3FC" fillOpacity="0.88" stroke="#0284C7" strokeWidth="1.5" />
                        {/* Free water surface line */}
                        <line x1="100" y1="74" x2="360" y2="74" stroke="#0369A1" strokeWidth="2.5" />
                        <polygon points="154,74 148,64 160,64" fill="#0369A1" />
                        <text x="166" y="67" fill="#0369A1" fontSize="11" fontWeight="800">Water Surface</text>
                        {/* Elemental strip at depth h, thickness dh */}
                        <rect x="117" y="128" width="226" height="18" fill="#1D4ED8" fillOpacity="0.82" stroke="#1E3A8A" strokeWidth="1.2" />
                        <text x="230" y="141" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="800">Elemental Strip (Area = b &middot; dh)</text>
                        {/* Depth h arrow (surface y=74 to strip y=128) */}
                        <line x1="90" y1="76" x2="90" y2="126" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrRNRed)" markerEnd="url(#arrRNRed)" />
                        <rect x="64" y="92" width="22" height="18" rx="4" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1" />
                        <text x="75" y="105" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">h</text>
                        {/* Thickness dh arrow */}
                        <line x1="358" y1="128" x2="358" y2="146" stroke="#1E3A8A" strokeWidth="1.8" />
                        <text x="366" y="141" fill="#1E3A8A" fontSize="11" fontWeight="800">dh</text>
                        {/* Total head H arrow (surface y=74 to crest y=194) */}
                        <line x1="388" y1="76" x2="388" y2="192" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrRN)" markerEnd="url(#arrRN)" />
                        <rect x="394" y="124" width="24" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                        <text x="406" y="138" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">H</text>
                        {/* Width b arrow */}
                        <line x1="118" y1="214" x2="342" y2="214" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrRN)" markerEnd="url(#arrRN)" />
                        <rect x="216" y="204" width="28" height="20" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
                        <text x="230" y="218" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">b</text>
                        {/* Crest label */}
                        <line x1="116" y1="194" x2="344" y2="194" stroke="#991B1B" strokeWidth="3.5" />
                        <text x="230" y="262" textAnchor="middle" fill="#334155" fontSize="11.5" fontWeight="800">Sharp Crest / Sill (Integrate h = 0 to H) &nbsp;|&nbsp; C<tspan dy="2.5" fontSize="8.5">d</tspan><tspan dy="-2.5"> = 0.60 &ndash; 0.62</tspan></text>
                    </svg>
                </div>
            );

        case 'fm11-v-notch':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Triangular Notch / V-Notch</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Best for Small Discharges &amp; Constant C<sub>d</sub></div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrVN" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrVNRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                            </marker>
                        </defs>
                        {/* Plate */}
                        <rect x="34" y="38" width="392" height="202" rx="6" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
                        {/* V-notch cutout: apex at (230, 206), top corners at (104, 38) and (356, 38) */}
                        <polygon points="104,38 356,38 230,206" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                        {/* Water inside V-notch up to y=74 -> x from 131 to 329 */}
                        <polygon points="131,74 329,74 230,206" fill="#7DD3FC" fillOpacity="0.9" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="116" y1="74" x2="344" y2="74" stroke="#0369A1" strokeWidth="2.5" />
                        <text x="230" y="64" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Water Surface</text>
                        {/* Elemental strip at y=128..144 -> width interpolates linearly */}
                        <polygon points="171.5,128 288.5,128 276.5,144 183.5,144" fill="#1D4ED8" fillOpacity="0.86" stroke="#1E3A8A" strokeWidth="1.2" />
                        <text x="230" y="139.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800">dh strip</text>
                        {/* Centerline */}
                        <line x1="230" y1="74" x2="230" y2="218" stroke="#475569" strokeWidth="1.4" strokeDasharray="5,4" />
                        {/* Angle arc for theta at apex */}
                        <path d="M206,174 A40,40 0 0 1 254,174" fill="none" stroke="#B91C1C" strokeWidth="2" />
                        <text x="213" y="164" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="800">&theta;/2</text>
                        <text x="247" y="164" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="800">&theta;/2</text>
                        {/* Depth h arrow */}
                        <line x1="94" y1="76" x2="94" y2="126" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrVNRed)" markerEnd="url(#arrVNRed)" />
                        <rect x="66" y="92" width="22" height="18" rx="4" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1" />
                        <text x="77" y="105" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="800">h</text>
                        {/* H - h arrow */}
                        <line x1="94" y1="130" x2="94" y2="204" stroke="#065F46" strokeWidth="1.8" />
                        <text x="64" y="172" textAnchor="middle" fill="#065F46" fontSize="10.5" fontWeight="800">H &minus; h</text>
                        {/* Total head H */}
                        <line x1="382" y1="76" x2="382" y2="204" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrVN)" markerEnd="url(#arrVN)" />
                        <rect x="390" y="130" width="24" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                        <text x="402" y="144" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">H</text>
                        {/* Apex dot */}
                        <circle cx="230" cy="206" r="4" fill="#991B1B" />
                        <text x="230" y="226" textAnchor="middle" fill="#991B1B" fontSize="11" fontWeight="800">Vertex Angle &theta; (90&deg; standard)</text>
                        <text x="230" y="262" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="800">For &theta; = 90&deg;, C<tspan dy="2.5" fontSize="8.5">d</tspan><tspan dy="-2.5"> = 0.60 &rArr; Q = 1.417 H</tspan><tspan dy="-4" fontSize="8.5">5/2</tspan></text>
                    </svg>
                </div>
            );

        case 'fm11-francis-weir':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Francis Formula &mdash; End Contractions (n = 2)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Effective Crest Length L<sub>eff</sub> = L &minus; 0.1 n H</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrFW" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrFWRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Outer channel walls */}
                        <rect x="28" y="42" width="404" height="176" rx="6" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
                        {/* Physical weir opening L (x=96..364) */}
                        <rect x="96" y="42" width="268" height="142" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
                        {/* Water filling physical width */}
                        <rect x="96" y="72" width="268" height="112" fill="#E0F2FE" />
                        {/* Contracted effective nappe (x=136..324) */}
                        <rect x="136" y="72" width="188" height="112" fill="#38BDF8" fillOpacity="0.88" stroke="#0369A1" strokeWidth="2" />
                        {/* Left contraction zone 0.1H */}
                        <rect x="96" y="72" width="40" height="112" fill="#FCA5A5" fillOpacity="0.7" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4,3" />
                        <text x="116" y="130" textAnchor="middle" fill="#991B1B" fontSize="9.5" fontWeight="900">0.1H</text>
                        {/* Right contraction zone 0.1H */}
                        <rect x="324" y="72" width="40" height="112" fill="#FCA5A5" fillOpacity="0.7" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4,3" />
                        <text x="344" y="130" textAnchor="middle" fill="#991B1B" fontSize="9.5" fontWeight="900">0.1H</text>
                        {/* Inward contraction arrows */}
                        <line x1="80" y1="100" x2="128" y2="100" stroke="#DC2626" strokeWidth="2" markerEnd="url(#arrFWRed)" />
                        <line x1="380" y1="100" x2="332" y2="100" stroke="#DC2626" strokeWidth="2" markerEnd="url(#arrFWRed)" />
                        {/* Labels */}
                        <text x="230" y="124" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="800">Effective Nappe</text>
                        <text x="230" y="140" textAnchor="middle" fill="#0C4A6E" fontSize="11" fontWeight="800">L<tspan dy="2.5" fontSize="8">eff</tspan><tspan dy="-2.5"> = L &minus; 0.1 n H</tspan></text>
                        {/* Total Crest Length L */}
                        <line x1="98" y1="202" x2="362" y2="202" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrFW)" markerEnd="url(#arrFW)" />
                        <rect x="190" y="192" width="80" height="19" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
                        <text x="230" y="205.5" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">Crest L</text>
                        {/* Head H */}
                        <line x1="400" y1="74" x2="400" y2="182" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrFW)" markerEnd="url(#arrFW)" />
                        <text x="412" y="132" fill="#0F172A" fontSize="12" fontWeight="800">H</text>
                        {/* Bottom summary */}
                        <rect x="34" y="228" width="392" height="40" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.4" />
                        <text x="230" y="246" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">n = 2 for standard contracted weir &rArr; L<tspan dy="2.5" fontSize="8">eff</tspan><tspan dy="-2.5"> = L &minus; 0.2 H</tspan></text>
                        <text x="230" y="261" textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="700">With Approach Velocity V<tspan dy="2" fontSize="8">a</tspan><tspan dy="-2">: use (H + h</tspan><tspan dy="2" fontSize="8">a</tspan><tspan dy="-2">)</tspan><tspan dy="-3" fontSize="8">3/2</tspan><tspan dy="3"> &minus; h</tspan><tspan dy="2" fontSize="8">a</tspan><tspan dy="-2"></tspan><tspan dy="-3" fontSize="8">3/2</tspan><tspan dy="3">, h</tspan><tspan dy="2" fontSize="8">a</tspan><tspan dy="-2"> = V</tspan><tspan dy="2" fontSize="8">a</tspan><tspan dy="-2"></tspan><tspan dy="-3" fontSize="8">2</tspan><tspan dy="3">/2g</tspan></text>
                    </svg>
                </div>
            );

        case 'fm11-cippoletti-weir':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Cippoletti Trapezoidal Weir</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Exact Side Slope 1H : 4V (Self-Correcting End Contractions)</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrCW" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                        </defs>
                        {/* Plate */}
                        <rect x="34" y="42" width="392" height="190" rx="6" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
                        {/* Trapezoidal cutout: bottom crest (146,192)-(314,192) L=168; height=132 -> 1H:4V => dx=33 */}
                        <polygon points="113,60 347,60 314,192 146,192" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
                        {/* Central rectangular water part */}
                        <rect x="146" y="72" width="168" height="120" fill="#38BDF8" fillOpacity="0.88" stroke="#0284C7" strokeWidth="1.5" />
                        {/* Left & Right triangular side wings */}
                        <polygon points="116,72 146,72 146,192" fill="#FBBF24" fillOpacity="0.85" stroke="#B45309" strokeWidth="1.8" />
                        <polygon points="314,72 344,72 314,192" fill="#FBBF24" fillOpacity="0.85" stroke="#B45309" strokeWidth="1.8" />
                        {/* Water surface line */}
                        <line x1="100" y1="72" x2="360" y2="72" stroke="#0369A1" strokeWidth="2.5" />
                        <text x="230" y="132" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="800">Rectangular Core</text>
                        <text x="230" y="148" textAnchor="middle" fill="#0C4A6E" fontSize="10.5" fontWeight="700">(No L &minus; 0.2H needed!)</text>
                        {/* Slope triangle callout on right side */}
                        <line x1="344" y1="72" x2="378" y2="72" stroke="#991B1B" strokeWidth="1.8" />
                        <line x1="378" y1="72" x2="378" y2="192" stroke="#991B1B" strokeWidth="1.8" />
                        <text x="361" y="65" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="900">1 H</text>
                        <text x="394" y="136" fill="#991B1B" fontSize="10.5" fontWeight="900">4 V</text>
                        {/* Angle theta label */}
                        <text x="323" y="176" fill="#78350F" fontSize="10.5" fontWeight="800">&theta;</text>
                        {/* Crest length L */}
                        <line x1="148" y1="210" x2="312" y2="210" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrCW)" markerEnd="url(#arrCW)" />
                        <text x="230" y="226" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="800">Crest Length L</text>
                        {/* Left wing callout */}
                        <text x="86" y="128" textAnchor="middle" fill="#92400E" fontSize="9.5" fontWeight="800">Side Wing</text>
                        <text x="86" y="140" textAnchor="middle" fill="#92400E" fontSize="9" fontWeight="700">= 1 Contr.</text>
                        {/* Bottom formula badge */}
                        <rect x="44" y="240" width="372" height="28" rx="7" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.4" />
                        <text x="230" y="258.5" textAnchor="middle" fill="#78350F" fontSize="11.5" fontWeight="800">tan &theta; = 1/4 = 0.25 &nbsp;|&nbsp; Q = 1.864 L H<tspan dy="-4" fontSize="8.5">3/2</tspan><tspan dy="4"> (C</tspan><tspan dy="2.5" fontSize="8.5">d</tspan><tspan dy="-2.5"> = 0.632)</tspan></text>
                    </svg>
                </div>
            );

        case 'fm11-broad-crested':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Broad-Crested Weir (Side Elevation)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Control Section &mdash; Critical Depth h = (2/3) H</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrBC" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrBCBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                        </defs>
                        {/* Total Energy Line (TEL) at y=58 */}
                        <line x1="26" y1="58" x2="365" y2="58" stroke="#DC2626" strokeWidth="2.2" strokeDasharray="6,4" />
                        <text x="120" y="48" textAnchor="middle" fill="#B91C1C" fontSize="11" fontWeight="800">Total Energy Line (TEL)</text>
                        {/* Water profile: upstream subcritical y=66 -> drops to critical y=104 over crest -> supercritical y=184 */}
                        <path d="M26,66 L138,66 Q162,74 176,104 L318,104 Q346,112 368,184 L434,184 L434,228 L26,228 Z" fill="#7DD3FC" fillOpacity="0.88" stroke="#0284C7" strokeWidth="2" />
                        {/* Weir masonry block */}
                        <rect x="148" y="168" width="184" height="60" fill="#94A3B8" stroke="#1E293B" strokeWidth="2.5" />
                        {/* Channel bed */}
                        <line x1="24" y1="228" x2="436" y2="228" stroke="#0F172A" strokeWidth="3.5" />
                        {/* Crest top line */}
                        <line x1="148" y1="168" x2="332" y2="168" stroke="#0F172A" strokeWidth="3" />
                        {/* Dimension H (TEL y=58 to crest y=168) */}
                        <line x1="118" y1="60" x2="118" y2="166" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrBC)" markerEnd="url(#arrBC)" />
                        <line x1="112" y1="168" x2="148" y2="168" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <rect x="92" y="106" width="22" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                        <text x="103" y="120" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">H</text>
                        {/* Dimension V^2/2g = H/3 (TEL y=58 to water surface y=104) */}
                        <line x1="240" y1="60" x2="240" y2="102" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrBC)" markerEnd="url(#arrBC)" />
                        <text x="250" y="85" fill="#B91C1C" fontSize="10.5" fontWeight="800">V&sup2;/2g = H/3</text>
                        {/* Dimension h = 2/3 H (surface y=104 to crest y=168) */}
                        <line x1="240" y1="106" x2="240" y2="166" stroke="#065F46" strokeWidth="2" markerStart="url(#arrBC)" markerEnd="url(#arrBC)" />
                        <text x="250" y="140" fill="#065F46" fontSize="11" fontWeight="800">h = (2/3) H</text>
                        {/* Crest width B */}
                        <line x1="150" y1="198" x2="330" y2="198" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrBC)" markerEnd="url(#arrBC)" />
                        <rect x="196" y="188" width="88" height="20" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
                        <text x="240" y="202" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">B &gt; 0.4 H</text>
                        {/* Flow regime labels */}
                        <text x="66" y="106" textAnchor="middle" fill="#1E3A8A" fontSize="10" fontWeight="800">Subcritical</text>
                        <line x1="40" y1="118" x2="86" y2="118" stroke="#1D4ED8" strokeWidth="2.2" markerEnd="url(#arrBCBlue)" />
                        <text x="394" y="172" textAnchor="middle" fill="#991B1B" fontSize="10" fontWeight="800">Supercritical</text>
                        {/* Bottom formula badge */}
                        <rect x="44" y="240" width="372" height="28" rx="7" fill="#ECFDF5" stroke="#059669" strokeWidth="1.4" />
                        <text x="230" y="258.5" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="800">Q<tspan dy="2.5" fontSize="8.5">max</tspan><tspan dy="-2.5"> = 1.705 C</tspan><tspan dy="2.5" fontSize="8.5">d</tspan><tspan dy="-2.5"> L H</tspan><tspan dy="-4" fontSize="8.5">3/2</tspan><tspan dy="4"> &nbsp;(at critical depth)</tspan></text>
                    </svg>
                </div>
            );

        case 'hm1-stationary-jet':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Jet Impinging on Stationary Plates</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Mass Flow Rate: m&#775; = &rho; a V</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrJet1" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                            <marker id="arrJetRed1" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Case 1: Normal flat plate */}
                        <rect x="8" y="8" width="142" height="258" rx="10" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="79" y="27" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">1. Normal Flat</text>
                        <rect x="18" y="106" width="56" height="16" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="26" y1="114" x2="68" y2="114" stroke="#0369A1" strokeWidth="2.5" markerEnd="url(#arrJet1)" />
                        <text x="42" y="99" textAnchor="middle" fill="#0369A1" fontSize="10.5" fontWeight="800">V, a</text>
                        {/* Plate */}
                        <rect x="78" y="54" width="10" height="120" fill="#475569" stroke="#0F172A" strokeWidth="1.5" />
                        {/* Deflected jet up & down */}
                        <line x1="74" y1="104" x2="74" y2="62" stroke="#0284C7" strokeWidth="2.2" markerEnd="url(#arrJet1)" />
                        <line x1="74" y1="124" x2="74" y2="166" stroke="#0284C7" strokeWidth="2.2" markerEnd="url(#arrJet1)" />
                        {/* Force arrow */}
                        <line x1="92" y1="114" x2="128" y2="114" stroke="#DC2626" strokeWidth="3" markerEnd="url(#arrJetRed1)" />
                        <text x="112" y="103" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="800">F<tspan dy="2" fontSize="7.5">x</tspan></text>
                        <rect x="18" y="200" width="122" height="50" rx="7" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.2" />
                        <text x="79" y="220" textAnchor="middle" fill="#1E3A8A" fontSize="10" fontWeight="700">90&deg; to jet</text>
                        <text x="79" y="239" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="900">F<tspan dy="2" fontSize="8">x</tspan><tspan dy="-2"> = &rho;aV&sup2;</tspan></text>

                        {/* Case 2: Inclined flat plate */}
                        <rect x="159" y="8" width="142" height="258" rx="10" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
                        <text x="230" y="27" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">2. Inclined (&theta;)</text>
                        <rect x="169" y="106" width="52" height="16" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="176" y1="114" x2="216" y2="114" stroke="#0369A1" strokeWidth="2.5" markerEnd="url(#arrJet1)" />
                        <text x="193" y="99" textAnchor="middle" fill="#0369A1" fontSize="10.5" fontWeight="800">V, a</text>
                        {/* Inclined plate */}
                        <line x1="210" y1="162" x2="254" y2="66" stroke="#475569" strokeWidth="9" strokeLinecap="round" />
                        <text x="208" y="136" fill="#065F46" fontSize="11" fontWeight="800">&theta;</text>
                        {/* Normal force arrow */}
                        <line x1="236" y1="116" x2="274" y2="132" stroke="#DC2626" strokeWidth="3" markerEnd="url(#arrJetRed1)" />
                        <text x="266" y="114" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="800">F<tspan dy="2" fontSize="7.5">n</tspan></text>
                        <rect x="169" y="200" width="122" height="50" rx="7" fill="#D1FAE5" stroke="#059669" strokeWidth="1.2" />
                        <text x="230" y="220" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="700">Angle &theta; to jet</text>
                        <text x="230" y="239" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="900">F<tspan dy="2" fontSize="8">n</tspan><tspan dy="-2"> = &rho;aV&sup2; sin&theta;</tspan></text>

                        {/* Case 3: Curved symmetrical vane (180 deg) */}
                        <rect x="310" y="8" width="142" height="258" rx="10" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
                        <text x="381" y="27" textAnchor="middle" fill="#92400E" fontSize="11" fontWeight="800">3. Curved (180&deg;)</text>
                        <rect x="320" y="106" width="52" height="16" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="326" y1="114" x2="366" y2="114" stroke="#0369A1" strokeWidth="2.5" markerEnd="url(#arrJet1)" />
                        <text x="342" y="99" textAnchor="middle" fill="#0369A1" fontSize="10.5" fontWeight="800">V</text>
                        {/* Curved cup */}
                        <path d="M352,66 Q418,114 352,162" fill="none" stroke="#475569" strokeWidth="8" strokeLinecap="round" />
                        {/* Return deflected arrows */}
                        <line x1="354" y1="74" x2="324" y2="74" stroke="#0284C7" strokeWidth="2.2" markerEnd="url(#arrJet1)" />
                        <line x1="354" y1="154" x2="324" y2="154" stroke="#0284C7" strokeWidth="2.2" markerEnd="url(#arrJet1)" />
                        {/* Force arrow */}
                        <line x1="396" y1="114" x2="432" y2="114" stroke="#DC2626" strokeWidth="3" markerEnd="url(#arrJetRed1)" />
                        <text x="415" y="103" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="800">2F</text>
                        <rect x="320" y="200" width="122" height="50" rx="7" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" />
                        <text x="381" y="220" textAnchor="middle" fill="#92400E" fontSize="10" fontWeight="700">180&deg; deflection</text>
                        <text x="381" y="239" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="900">F<tspan dy="2" fontSize="8">x</tspan><tspan dy="-2"> = 2&rho;aV&sup2;</tspan></text>
                    </svg>
                </div>
            );

        case 'hm1-moving-plate':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Single Moving Flat Plate</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Relative Velocity = (V &minus; u) &nbsp;|&nbsp; &eta;<sub>max</sub> = 8/27 (&approx; 29.6%)</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrMPBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                            <marker id="arrMPRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrMPGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                        </defs>
                        {/* Nozzle */}
                        <polygon points="28,100 84,114 84,134 28,148" fill="#475569" stroke="#0F172A" strokeWidth="2" />
                        <text x="54" y="92" textAnchor="middle" fill="#334155" fontSize="11" fontWeight="800">Nozzle</text>
                        {/* Water jet */}
                        <rect x="84" y="114" width="154" height="20" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="100" y1="124" x2="210" y2="124" stroke="#0369A1" strokeWidth="3" markerEnd="url(#arrMPBlue)" />
                        <rect x="128" y="84" width="76" height="22" rx="5" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1" />
                        <text x="166" y="99" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Jet V, area a</text>
                        {/* Moving flat plate */}
                        <rect x="240" y="54" width="16" height="140" rx="3" fill="#64748B" stroke="#0F172A" strokeWidth="2" />
                        {/* Splash arrows */}
                        <line x1="234" y1="104" x2="234" y2="56" stroke="#0284C7" strokeWidth="2.4" markerEnd="url(#arrMPBlue)" />
                        <line x1="234" y1="144" x2="234" y2="192" stroke="#0284C7" strokeWidth="2.4" markerEnd="url(#arrMPBlue)" />
                        {/* Plate velocity u arrow */}
                        <line x1="262" y1="124" x2="344" y2="124" stroke="#047857" strokeWidth="3.5" markerEnd="url(#arrMPGreen)" />
                        <rect x="278" y="92" width="106" height="22" rx="5" fill="#D1FAE5" stroke="#059669" strokeWidth="1.2" />
                        <text x="331" y="107" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">Plate speed u</text>
                        {/* Force arrow */}
                        <line x1="262" y1="156" x2="338" y2="156" stroke="#DC2626" strokeWidth="3" markerEnd="url(#arrMPRed)" />
                        <text x="352" y="160" fill="#B91C1C" fontSize="11" fontWeight="800">F<tspan dy="2" fontSize="8">x</tspan><tspan dy="-2"> = &rho;a(V&minus;u)&sup2;</tspan></text>
                        {/* Rollers underneath */}
                        <circle cx="248" cy="204" r="7" fill="#CBD5E1" stroke="#0F172A" strokeWidth="1.8" />
                        <line x1="184" y1="212" x2="340" y2="212" stroke="#334155" strokeWidth="2.5" strokeDasharray="6,4" />
                        {/* Bottom comparison strip */}
                        <rect x="28" y="226" width="404" height="40" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="230" y="244" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">Striking Mass Flow: m&#775; = &rho; a (V &minus; u) &nbsp;|&nbsp; Peak at u = V / 3</text>
                        <text x="230" y="259" textAnchor="middle" fill="#B91C1C" fontSize="11" fontWeight="800">Maximum Theoretical Efficiency: &eta;<tspan dy="2" fontSize="8">max</tspan><tspan dy="-2"> = 8 / 27 &approx; 29.6%</tspan></text>
                    </svg>
                </div>
            );

        case 'hm1-series-wheel':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Series of Plates &amp; Vanes on Wheel</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Full Mass Intercepted: m&#775; = &rho; a V &nbsp;(Peak at u = V / 2)</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrSWBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                        </defs>
                        {/* Wheel center (230, 108) */}
                        <circle cx="230" cy="108" r="68" fill="#F1F5F9" stroke="#334155" strokeWidth="3" />
                        <circle cx="230" cy="108" r="14" fill="#475569" stroke="#0F172A" strokeWidth="2" />
                        {/* Radial blades (series around rim) */}
                        {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
                            const rad = (deg * Math.PI) / 180;
                            const x1 = 230 + 68 * Math.cos(rad);
                            const y1 = 108 + 68 * Math.sin(rad);
                            const x2 = 230 + 96 * Math.cos(rad);
                            const y2 = 108 + 96 * Math.sin(rad);
                            return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1E293B" strokeWidth="6" strokeLinecap="round" />;
                        })}
                        {/* Jet striking bottom blade at y=190 */}
                        <rect x="46" y="182" width="178" height="16" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="60" y1="190" x2="196" y2="190" stroke="#0369A1" strokeWidth="3" markerEnd="url(#arrSWBlue)" />
                        <text x="118" y="175" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Jet V (&rho;aV)</text>
                        {/* Rotation arrow */}
                        <path d="M276,62 A68,68 0 0 1 298,104" fill="none" stroke="#DC2626" strokeWidth="3" />
                        <text x="328" y="76" fill="#B91C1C" fontSize="11" fontWeight="800">&omega; (u = V/2)</text>
                        {/* Bottom comparison boxes */}
                        <rect x="20" y="216" width="204" height="52" rx="9" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.6" />
                        <text x="122" y="236" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">Flat Plates in Series</text>
                        <text x="122" y="256" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="900">&eta;<tspan dy="2" fontSize="8">max</tspan><tspan dy="-2"> = 50% (at u = V/2)</tspan></text>

                        <rect x="236" y="216" width="204" height="52" rx="9" fill="#D1FAE5" stroke="#059669" strokeWidth="1.6" />
                        <text x="338" y="236" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">Curved Vanes (180&deg;)</text>
                        <text x="338" y="256" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="900">&eta;<tspan dy="2" fontSize="8">max</tspan><tspan dy="-2"> = 100% (at u = V/2)</tspan></text>
                    </svg>
                </div>
            );

        case 'hm1-velocity-triangle':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Rotor Velocity Triangle</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Vector Relation: V = u + V<sub>r</sub> &nbsp;|&nbsp; Components V<sub>w</sub> &amp; V<sub>f</sub></div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrVTA" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrVTG" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                            <marker id="arrVTR" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrVTO" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#D97706" />
                            </marker>
                        </defs>
                        {/* Base line (tangential direction) at y=200 */}
                        <line x1="34" y1="200" x2="424" y2="200" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4,4" />
                        {/* Blade tip point B=(190, 200), Apex C=(374, 58), Origin A=(58, 200) */}
                        {/* Vertical flow component V_f from (374, 200) to (374, 58) */}
                        <line x1="374" y1="200" x2="374" y2="62" stroke="#D97706" strokeWidth="3.5" markerEnd="url(#arrVTO)" />
                        <text x="386" y="136" fill="#B45309" fontSize="13" fontWeight="900">V<tspan dy="2.5" fontSize="9">f</tspan></text>
                        <text x="412" y="136" fill="#92400E" fontSize="10" fontWeight="700">(Flow)</text>
                        {/* Right angle box */}
                        <rect x="362" y="188" width="12" height="12" fill="none" stroke="#0F172A" strokeWidth="1.6" />
                        {/* Absolute velocity V from A(58,200) to C(374,58) */}
                        <line x1="58" y1="200" x2="369" y2="60" stroke="#1D4ED8" strokeWidth="4" markerEnd="url(#arrVTA)" />
                        <text x="190" y="114" fill="#1E3A8A" fontSize="14" fontWeight="900">V</text>
                        <text x="160" y="128" fill="#1E40AF" fontSize="10" fontWeight="700">(Absolute)</text>
                        {/* Blade velocity u from A(58,200) to B(190,200) */}
                        <line x1="58" y1="200" x2="186" y2="200" stroke="#047857" strokeWidth="4" markerEnd="url(#arrVTG)" />
                        <text x="142" y="191" textAnchor="middle" fill="#065F46" fontSize="13.5" fontWeight="900">u</text>
                        {/* Relative velocity V_r from B(190,200) to C(374,58) */}
                        <line x1="190" y1="200" x2="370" y2="61" stroke="#DC2626" strokeWidth="4" markerEnd="url(#arrVTR)" />
                        <text x="274" y="152" fill="#B91C1C" fontSize="13.5" fontWeight="900">V<tspan dy="2.5" fontSize="9">r</tspan></text>
                        <text x="260" y="168" fill="#991B1B" fontSize="10" fontWeight="700">(Relative)</text>
                        {/* Whirl component V_w dimension below base */}
                        <line x1="58" y1="224" x2="374" y2="224" stroke="#1E3A8A" strokeWidth="2" markerEnd="url(#arrVTA)" />
                        <line x1="58" y1="204" x2="58" y2="232" stroke="#475569" strokeWidth="1.2" />
                        <line x1="374" y1="204" x2="374" y2="232" stroke="#475569" strokeWidth="1.2" />
                        <rect x="166" y="214" width="100" height="20" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1" />
                        <text x="216" y="228" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">V<tspan dy="2" fontSize="8">w</tspan><tspan dy="-2"> (Whirl)</tspan></text>
                        {/* Angle alpha at A */}
                        <path d="M98,200 A40,40 0 0 0 94,183" fill="none" stroke="#1D4ED8" strokeWidth="2" />
                        <text x="108" y="186" fill="#1D4ED8" fontSize="12" fontWeight="800">&alpha;</text>
                        {/* Angle beta at B */}
                        <path d="M228,200 A38,38 0 0 0 220,176" fill="none" stroke="#DC2626" strokeWidth="2" />
                        <text x="234" y="186" fill="#B91C1C" fontSize="12" fontWeight="800">&beta;</text>
                        {/* Bottom note */}
                        <text x="230" y="262" textAnchor="middle" fill="#334155" fontSize="11" fontWeight="800">V<tspan dy="2" fontSize="8">w</tspan><tspan dy="-2"> drives Torque &amp; Work &nbsp;|&nbsp; V</tspan><tspan dy="2" fontSize="8">f</tspan><tspan dy="-2"> governs Discharge Q</tspan></text>
                    </svg>
                </div>
            );

        case 'hm2-hydro-plant':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Hydro-Electric Power Plant Layout</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Water Flow: Reservoir &rarr; Penstock &rarr; Surge Tank &rarr; Turbine &rarr; Tailrace</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrHP" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#FFFFFF" />
                            </marker>
                        </defs>
                        {/* Sky / mountain slope */}
                        <polygon points="10,236 10,72 130,72 178,128 286,188 450,236" fill="#D6D3D1" stroke="#57534E" strokeWidth="1.5" />
                        {/* Reservoir water */}
                        <rect x="10" y="72" width="112" height="84" fill="#38BDF8" fillOpacity="0.9" stroke="#0284C7" strokeWidth="1.5" />
                        <text x="66" y="64" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Reservoir</text>
                        {/* Dam wall */}
                        <polygon points="122,56 138,56 154,178 122,178" fill="#64748B" stroke="#1E293B" strokeWidth="2" />
                        <text x="132" y="47" textAnchor="middle" fill="#1E293B" fontSize="10" fontWeight="800">Dam</text>
                        {/* Trash Rack at inlet */}
                        <line x1="118" y1="112" x2="118" y2="148" stroke="#991B1B" strokeWidth="4" strokeDasharray="3,2" />
                        <text x="72" y="138" textAnchor="middle" fill="#991B1B" fontSize="9.5" fontWeight="800">Trash Rack</text>
                        {/* Penstock pipe */}
                        <path d="M122,130 L246,130 L328,196" fill="none" stroke="#1E293B" strokeWidth="18" strokeLinejoin="round" />
                        <path d="M122,130 L246,130 L328,196" fill="none" stroke="#0EA5E9" strokeWidth="11" strokeLinejoin="round" />
                        <text x="200" y="114" textAnchor="middle" fill="#0C4A6E" fontSize="10.5" fontWeight="800">Penstock</text>
                        {/* Surge Tank */}
                        <rect x="234" y="48" width="24" height="82" fill="#E0F2FE" stroke="#1E293B" strokeWidth="2.5" />
                        <rect x="235.5" y="76" width="21" height="53" fill="#38BDF8" />
                        <rect x="204" y="24" width="84" height="20" rx="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
                        <text x="246" y="38" textAnchor="middle" fill="#92400E" fontSize="10" fontWeight="800">Surge Tank</text>
                        {/* Powerhouse */}
                        <rect x="314" y="156" width="66" height="68" rx="4" fill="#FDE68A" stroke="#92400E" strokeWidth="2" />
                        <text x="347" y="173" textAnchor="middle" fill="#78350F" fontSize="9" fontWeight="800">Powerhouse</text>
                        {/* Turbine circle */}
                        <circle cx="342" cy="198" r="14" fill="#2563EB" stroke="#0F172A" strokeWidth="2" />
                        <text x="342" y="202" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="900">T</text>
                        {/* Draft tube */}
                        <polygon points="348,208 386,216 386,232 348,220" fill="#0284C7" stroke="#0F172A" strokeWidth="1.5" />
                        <text x="366" y="249" textAnchor="middle" fill="#0C4A6E" fontSize="9.5" fontWeight="800">Draft Tube</text>
                        {/* Tailrace */}
                        <rect x="386" y="216" width="64" height="20" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                        <text x="418" y="210" textAnchor="middle" fill="#0369A1" fontSize="10" fontWeight="800">Tailrace</text>
                        {/* Gross Head H line */}
                        <line x1="18" y1="72" x2="18" y2="216" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="4,3" />
                        <text x="40" y="196" fill="#991B1B" fontSize="10" fontWeight="800">Gross Head H</text>
                        {/* Ground baseline */}
                        <line x1="8" y1="236" x2="452" y2="236" stroke="#0F172A" strokeWidth="3" />
                        {/* Sequence pills */}
                        <text x="230" y="268" textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="800">Surge tank relieves water hammer by reducing effective penstock length</text>
                    </svg>
                </div>
            );

        case 'hm3-pelton-bucket':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Pelton Wheel Bucket &amp; Splitter Geometry</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Deflection: 160&deg;&ndash;165&deg; &nbsp;|&nbsp; Residual Exit Angle &beta;<sub>2</sub> = 10&deg;&ndash;15&deg;</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPBBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                            <marker id="arrPBRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Incoming water jet d from bottom/left pointing up to splitter */}
                        <rect x="218" y="168" width="24" height="62" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.8" />
                        <line x1="230" y1="224" x2="230" y2="128" stroke="#0369A1" strokeWidth="3.5" markerEnd="url(#arrPBBlue)" />
                        <text x="230" y="246" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Incoming Jet (diameter d, velocity V)</text>
                        {/* Double hemispherical Pelton bucket plan view */}
                        {/* Left cup */}
                        <path d="M230,114 C224,62 126,56 122,126 C120,164 148,186 164,192" fill="none" stroke="#475569" strokeWidth="10" strokeLinecap="round" />
                        {/* Right cup */}
                        <path d="M230,114 C236,62 334,56 338,126 C340,164 312,186 296,192" fill="none" stroke="#475569" strokeWidth="10" strokeLinecap="round" />
                        {/* Sharp splitter ridge */}
                        <polygon points="230,102 222,130 238,130" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" />
                        <rect x="180" y="26" width="100" height="22" rx="6" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
                        <text x="230" y="41" textAnchor="middle" fill="#991B1B" fontSize="11" fontWeight="800">Sharp Splitter</text>
                        <line x1="230" y1="48" x2="230" y2="100" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="3,3" />
                        {/* Split water jets exiting at beta_2 = 10-15 deg */}
                        <line x1="142" y1="158" x2="108" y2="210" stroke="#0284C7" strokeWidth="3.2" markerEnd="url(#arrPBBlue)" />
                        <line x1="318" y1="158" x2="352" y2="210" stroke="#0284C7" strokeWidth="3.2" markerEnd="url(#arrPBBlue)" />
                        {/* Vertical dashed reference lines for beta_2 */}
                        <line x1="142" y1="158" x2="142" y2="214" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="318" y1="158" x2="318" y2="214" stroke="#475569" strokeWidth="1.2" strokeDasharray="3,3" />
                        <text x="74" y="186" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="800">&beta;&#8322; = 10&deg;&ndash;15&deg;</text>
                        <text x="386" y="186" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="800">&beta;&#8322; = 10&deg;&ndash;15&deg;</text>
                        <text x="164" y="116" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">50% Jet</text>
                        <text x="296" y="116" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">50% Jet</text>
                        {/* Bottom Tygun formula badge */}
                        <rect x="34" y="252" width="392" height="22" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
                        <text x="230" y="267" textAnchor="middle" fill="#78350F" fontSize="11" fontWeight="800">Tygun&apos;s Formula: Z = 15 + D / (2d) = 15 + 0.5 m &nbsp;(m = Jet Ratio D/d)</text>
                    </svg>
                </div>
            );

        case 'hm3-inlet-triangle':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Pelton Wheel &mdash; Inlet Velocity Triangle</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Tangential Entry (&alpha;<sub>1</sub> = 0&deg;) &mdash; Strictly Collinear Vectors</div>
                    </div>
                    <svg viewBox="0 0 460 265" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPIBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrPIGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                            <marker id="arrPIRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Bucket pitch circle curve at bottom */}
                        <path d="M40,210 Q230,148 420,210" fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="6,4" />
                        <text x="230" y="206" textAnchor="middle" fill="#475569" fontSize="10.5" fontWeight="700">Runner Pitch Circle (Tangent Line)</text>
                        {/* Small bucket sketch at right */}
                        <path d="M388,108 Q418,136 388,164" fill="none" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
                        <text x="418" y="138" fill="#334155" fontSize="9.5" fontWeight="800">Bucket</text>
                        {/* Total V_1 = V_w1 vector (top track y=84) */}
                        <line x1="48" y1="84" x2="372" y2="84" stroke="#1D4ED8" strokeWidth="4.5" markerEnd="url(#arrPIBlue)" />
                        <line x1="48" y1="84" x2="48" y2="146" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3,3" />
                        <line x1="376" y1="84" x2="376" y2="146" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3,3" />
                        <rect x="150" y="50" width="126" height="24" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.2" />
                        <text x="213" y="66" textAnchor="middle" fill="#1E3A8A" fontSize="12" fontWeight="900">V<tspan dy="2.5" fontSize="8.5">1</tspan><tspan dy="-2.5"> = V</tspan><tspan dy="2.5" fontSize="8.5">w1</tspan><tspan dy="-2.5"> (Jet)</tspan></text>
                        {/* Collinear u_1 + V_r1 track (y=136) */}
                        <line x1="48" y1="136" x2="184" y2="136" stroke="#047857" strokeWidth="4.5" markerEnd="url(#arrPIGreen)" />
                        <rect x="78" y="106" width="76" height="22" rx="5" fill="#D1FAE5" stroke="#059669" strokeWidth="1.2" />
                        <text x="116" y="121" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="800">u<tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> (Bucket)</tspan></text>

                        <line x1="192" y1="136" x2="372" y2="136" stroke="#DC2626" strokeWidth="4.5" markerEnd="url(#arrPIRed)" />
                        <rect x="224" y="106" width="118" height="22" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
                        <text x="283" y="121" textAnchor="middle" fill="#991B1B" fontSize="11.5" fontWeight="800">V<tspan dy="2" fontSize="8">r1</tspan><tspan dy="-2"> = V</tspan><tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> &minus; u</tspan><tspan dy="2" fontSize="8">1</tspan></text>
                        {/* Node dots */}
                        <circle cx="48" cy="136" r="4.5" fill="#0F172A" />
                        <circle cx="188" cy="136" r="4.5" fill="#0F172A" />
                        <circle cx="376" cy="136" r="4.5" fill="#0F172A" />
                        {/* Bottom summary bar */}
                        <rect x="28" y="222" width="404" height="32" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.4" />
                        <text x="230" y="242" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">&alpha;<tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> = 0&deg; &nbsp;|&nbsp; V</tspan><tspan dy="2" fontSize="8">f1</tspan><tspan dy="-2"> = 0 &nbsp;|&nbsp; V</tspan><tspan dy="2" fontSize="8">w1</tspan><tspan dy="-2"> = V</tspan><tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> &nbsp;|&nbsp; V</tspan><tspan dy="2" fontSize="8">r1</tspan><tspan dy="-2"> = V</tspan><tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> &minus; u</tspan></text>
                    </svg>
                </div>
            );

        case 'hm3-outlet-triangle':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Pelton Wheel &mdash; Outlet Velocity Triangle</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">With Blade Friction: V<sub>r2</sub> = k V<sub>r1</sub> = k (V<sub>1</sub> &minus; u)</div>
                    </div>
                    <svg viewBox="0 0 460 272" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPOBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrPOGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                            <marker id="arrPORed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrPOAmber" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#D97706" />
                            </marker>
                        </defs>
                        {/* Bucket exit edge */}
                        <path d="M352,44 Q396,62 380,96" fill="none" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
                        <text x="410" y="64" fill="#334155" fontSize="9.5" fontWeight="800">Exit</text>
                        {/* Reference horizontal line at y=96 */}
                        <line x1="40" y1="96" x2="420" y2="96" stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="4,4" />
                        {/* Origin D=(376,96) -> Horizontal base going left to E=(92,96) */}
                        {/* V_r2 from D(376,96) down-left to F(126,184) */}
                        <line x1="376" y1="96" x2="132" y2="182" stroke="#DC2626" strokeWidth="4" markerEnd="url(#arrPORed)" />
                        <text x="196" y="130" textAnchor="middle" fill="#B91C1C" fontSize="13" fontWeight="900">V<tspan dy="2.5" fontSize="9">r2</tspan><tspan dy="-2.5"> = kV</tspan><tspan dy="2.5" fontSize="9">r1</tspan></text>
                        {/* u_2 from G(222,184) pointing RIGHT to F? Standard Pelton triangle: */}
                        {/* From exit tip D(376,96): V_r2 down-left to F(126,184); u_2 goes RIGHT from F(126,184) to H(264,184); V_2 from D(376,96) to H(264,184) */}
                        <line x1="126" y1="184" x2="258" y2="184" stroke="#047857" strokeWidth="4" markerEnd="url(#arrPOGreen)" />
                        <text x="192" y="203" textAnchor="middle" fill="#065F46" fontSize="12.5" fontWeight="900">u<tspan dy="2" fontSize="8.5">2</tspan><tspan dy="-2"> = u</tspan></text>
                        {/* V_2 absolute velocity from D(376,96) to H(264,184) */}
                        <line x1="376" y1="96" x2="268" y2="181" stroke="#1D4ED8" strokeWidth="3.8" markerEnd="url(#arrPOBlue)" />
                        <text x="342" y="152" fill="#1E3A8A" fontSize="12.5" fontWeight="900">V<tspan dy="2" fontSize="8.5">2</tspan></text>
                        {/* Vertical V_f2 from D(376,96) down to (376,184) */}
                        <line x1="376" y1="96" x2="376" y2="180" stroke="#D97706" strokeWidth="2.8" strokeDasharray="5,3" markerEnd="url(#arrPOAmber)" />
                        <text x="394" y="146" fill="#B45309" fontSize="11.5" fontWeight="800">V<tspan dy="2" fontSize="8">f2</tspan></text>
                        {/* Horizontal base extension for V_w2 */}
                        <line x1="264" y1="184" x2="376" y2="184" stroke="#1E3A8A" strokeWidth="2.5" strokeDasharray="4,3" />
                        <text x="320" y="203" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">V<tspan dy="2" fontSize="8">w2</tspan></text>
                        {/* Angle beta_2 / phi at D */}
                        <path d="M332,96 A44,44 0 0 0 335,111" fill="none" stroke="#DC2626" strokeWidth="2" />
                        <text x="304" y="109" fill="#B91C1C" fontSize="11.5" fontWeight="800">&beta;<tspan dy="2" fontSize="8">2</tspan></text>
                        {/* Bottom summary */}
                        <rect x="24" y="220" width="412" height="42" rx="8" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.4" />
                        <text x="230" y="238" textAnchor="middle" fill="#78350F" fontSize="11" fontWeight="800">V<tspan dy="2" fontSize="8">w2</tspan><tspan dy="-2"> = V</tspan><tspan dy="2" fontSize="8">r2</tspan><tspan dy="-2"> cos &beta;</tspan><tspan dy="2" fontSize="8">2</tspan><tspan dy="-2"> &minus; u &nbsp;|&nbsp; Friction factor k = 0.85 to 0.95</tspan></text>
                        <text x="230" y="254" textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="700">Work / s / unit weight = (V<tspan dy="2" fontSize="7.5">w1</tspan><tspan dy="-2"> + V</tspan><tspan dy="2" fontSize="7.5">w2</tspan><tspan dy="-2">) u / g</tspan></text>
                    </svg>
                </div>
            );

        case 'fm5-euler-element':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Euler&apos;s Equation &mdash; Fluid Element on Streamline</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Force Balance (&Sigma;F<sub>s</sub> = m &middot; a<sub>s</sub>): Pressure + Gravity = Inertia</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrEBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrERed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrEGreen" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                        </defs>
                        {/* Curved streamline passing through element */}
                        <path d="M24,202 Q210,148 436,48" fill="none" stroke="#0284C7" strokeWidth="2.5" strokeDasharray="6,4" />
                        <text x="396" y="42" textAnchor="middle" fill="#0369A1" fontSize="11" fontWeight="800">Streamline (s)</text>

                        {/* Tilted cylindrical fluid element rotated -24 deg centered at (230, 128) */}
                        <g transform="translate(230, 128) rotate(-24)">
                            {/* Element body */}
                            <rect x="-78" y="-22" width="156" height="44" rx="4" fill="#BAE6FD" fillOpacity="0.92" stroke="#1E3A8A" strokeWidth="2.4" />
                            {/* End caps ellipses */}
                            <ellipse cx="-78" cy="0" rx="8" ry="22" fill="#7DD3FC" stroke="#1E3A8A" strokeWidth="2" />
                            <ellipse cx="78" cy="0" rx="8" ry="22" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="2" />
                            <text x="0" y="5" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="800">dA &times; ds</text>
                            {/* Forward pressure force p dA */}
                            <line x1="-132" y1="0" x2="-88" y2="0" stroke="#1D4ED8" strokeWidth="3.5" markerEnd="url(#arrEBlue)" />
                            <text x="-136" y="-12" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="900">p &middot; dA</text>
                            {/* Opposing pressure force (p + dp) dA */}
                            <line x1="138" y1="0" x2="90" y2="0" stroke="#DC2626" strokeWidth="3.5" markerEnd="url(#arrERed)" />
                            <text x="128" y="-14" textAnchor="middle" fill="#B91C1C" fontSize="11" fontWeight="900">(p + dp) dA</text>
                            {/* Length ds bracket above */}
                            <line x1="-76" y1="-34" x2="76" y2="-34" stroke="#334155" strokeWidth="1.6" />
                            <line x1="-78" y1="-26" x2="-78" y2="-39" stroke="#334155" strokeWidth="1.2" />
                            <line x1="78" y1="-26" x2="78" y2="-39" stroke="#334155" strokeWidth="1.2" />
                            <rect x="-16" y="-45" width="32" height="17" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="1" />
                            <text x="0" y="-33" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">ds</text>
                        </g>

                        {/* Gravity weight vector straight down from center (230, 128) */}
                        <line x1="230" y1="128" x2="230" y2="210" stroke="#047857" strokeWidth="3.5" markerEnd="url(#arrEGreen)" />
                        <text x="242" y="198" fill="#065F46" fontSize="11.5" fontWeight="900">dW = &rho;g dA ds</text>
                        {/* Angle theta to vertical / dz indicator */}
                        <line x1="230" y1="128" x2="262" y2="128" stroke="#64748B" strokeWidth="1.3" strokeDasharray="3,3" />
                        <text x="205" y="176" fill="#065F46" fontSize="11" fontWeight="800">&theta;</text>
                        <path d="M230,160 A32,32 0 0 1 215,156" fill="none" stroke="#047857" strokeWidth="1.6" />
                        {/* Elevation dz indicator on left */}
                        <text x="58" y="218" fill="#475569" fontSize="10.5" fontWeight="800">cos &theta; = dz / ds</text>
                        {/* Center dot */}
                        <circle cx="230" cy="128" r="4.5" fill="#0F172A" />

                        {/* Bottom Euler formula badge */}
                        <rect x="28" y="228" width="404" height="38" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="230" y="245" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">Inviscid &amp; Steady Flow along Streamline (Dividing by &rho; dA ds)</text>
                        <text x="230" y="260" textAnchor="middle" fill="#0F172A" fontSize="12" fontWeight="900">dp / &rho; + V dV + g dz = 0</text>
                    </svg>
                </div>
            );

        case 'fm6-pipe-bend':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Forces on a Pipe Bend (Angle &theta;)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Control Volume Free-Body Diagram &amp; Thrust Block</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPB1Blue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#1D4ED8" />
                            </marker>
                            <marker id="arrPB1Red" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#DC2626" />
                            </marker>
                            <marker id="arrPB1Green" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#047857" />
                            </marker>
                        </defs>
                        {/* Horizontal reference line */}
                        <line x1="36" y1="168" x2="365" y2="168" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="5,4" />
                        {/* Pipe bend outer wall & water core (curves from (88,168) right to (200,168) then bends up-right at 38 deg) */}
                        <path d="M88,168 L194,168 Q236,168 268,142 L346,80" fill="none" stroke="#1E293B" strokeWidth="48" strokeLinecap="butt" />
                        <path d="M88,168 L194,168 Q236,168 268,142 L346,80" fill="none" stroke="#7DD3FC" strokeWidth="36" strokeLinecap="butt" />
                        {/* Concrete anchor/thrust block hatching behind bend */}
                        <rect x="218" y="176" width="54" height="32" rx="4" fill="#CBD5E1" stroke="#475569" strokeWidth="1.8" />
                        <text x="245" y="196" textAnchor="middle" fill="#1E293B" fontSize="9.5" fontWeight="800">Anchor</text>
                        {/* Inlet Section 1 labels */}
                        <line x1="88" y1="140" x2="88" y2="196" stroke="#0F172A" strokeWidth="2.5" strokeDasharray="3,2" />
                        <text x="88" y="213" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">Sec 1 (A<tspan dy="2" fontSize="8">1</tspan><tspan dy="-2">)</tspan></text>
                        {/* p1 A1 force pushing right */}
                        <line x1="22" y1="168" x2="78" y2="168" stroke="#1D4ED8" strokeWidth="3.8" markerEnd="url(#arrPB1Blue)" />
                        <text x="48" y="156" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="900">p<tspan dy="2" fontSize="8">1</tspan><tspan dy="-2">A</tspan><tspan dy="2" fontSize="8">1</tspan></text>
                        {/* V1 inside pipe */}
                        <line x1="112" y1="168" x2="174" y2="168" stroke="#0369A1" strokeWidth="3" markerEnd="url(#arrPB1Blue)" />
                        <text x="142" y="159" textAnchor="middle" fill="#0C4A6E" fontSize="11" fontWeight="800">V<tspan dy="2" fontSize="8">1</tspan></text>
                        {/* Outlet Section 2 */}
                        <text x="366" y="114" fill="#0F172A" fontSize="11" fontWeight="800">Sec 2 (A<tspan dy="2" fontSize="8">2</tspan><tspan dy="-2">)</tspan></text>
                        {/* V2 exiting pipe up-right */}
                        <line x1="286" y1="128" x2="338" y2="86" stroke="#0369A1" strokeWidth="3" markerEnd="url(#arrPB1Blue)" />
                        <text x="294" y="96" fill="#0C4A6E" fontSize="11" fontWeight="800">V<tspan dy="2" fontSize="8">2</tspan></text>
                        {/* p2 A2 pressure force pushing inward back along outlet */}
                        <line x1="396" y1="40" x2="352" y2="75" stroke="#DC2626" strokeWidth="3.8" markerEnd="url(#arrPB1Red)" />
                        <text x="394" y="72" textAnchor="middle" fill="#B91C1C" fontSize="11.5" fontWeight="900">p<tspan dy="2" fontSize="8">2</tspan><tspan dy="-2">A</tspan><tspan dy="2" fontSize="8">2</tspan></text>
                        {/* Angle theta arc */}
                        <path d="M292,168 A48,48 0 0 0 282,138" fill="none" stroke="#0F172A" strokeWidth="1.8" />
                        <text x="304" y="156" fill="#0F172A" fontSize="12" fontWeight="900">&theta;</text>
                        {/* Resultant reaction arrows F_x, F_y */}
                        <line x1="168" y1="196" x2="214" y2="196" stroke="#047857" strokeWidth="3" markerEnd="url(#arrPB1Green)" />
                        <text x="150" y="200" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">F<tspan dy="2" fontSize="8">x</tspan></text>
                        <line x1="245" y1="212" x2="245" y2="232" stroke="#047857" strokeWidth="3" />
                        <text x="262" y="226" fill="#065F46" fontSize="11" fontWeight="800">F<tspan dy="2" fontSize="8">y</tspan></text>
                        {/* Bottom summary bar */}
                        <rect x="24" y="236" width="412" height="32" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.4" />
                        <text x="230" y="256" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">Resultant Anchor Thrust: R = &radic;(F<tspan dy="2" fontSize="8">x</tspan><tspan dy="-5" fontSize="8">2</tspan><tspan dy="3"> + F</tspan><tspan dy="2" fontSize="8">y</tspan><tspan dy="-5" fontSize="8">2</tspan><tspan dy="3">) &nbsp;|&nbsp; tan &alpha; = F</tspan><tspan dy="2" fontSize="8">y</tspan><tspan dy="-2"> / F</tspan><tspan dy="2" fontSize="8">x</tspan></text>
                    </svg>
                </div>
            );

        case 'fm6-pitot-tube':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Pitot Tube &mdash; Stagnation Head Principle</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Velocity Head h = V<sup>2</sup> / 2g = H<sub>stag</sub> &minus; h<sub>static</sub></div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrPTBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                            <marker id="arrPTRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
                            </marker>
                        </defs>
                        {/* Horizontal pipe body */}
                        <rect x="20" y="138" width="420" height="84" fill="#BAE6FD" stroke="#1E293B" strokeWidth="3" />
                        {/* Static piezometer tube (left) */}
                        <rect x="118" y="64" width="18" height="76" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.5" />
                        <rect x="119.5" y="96" width="15" height="44" fill="#38BDF8" />
                        <line x1="118" y1="96" x2="290" y2="96" stroke="#0284C7" strokeWidth="1.8" strokeDasharray="5,4" />
                        <text x="127" y="54" textAnchor="middle" fill="#0369A1" fontSize="10" fontWeight="800">Static Tube</text>
                        {/* L-shaped Pitot tube (right) facing incoming flow */}
                        <path d="M236,180 L306,180 L306,36" fill="none" stroke="#1E293B" strokeWidth="18" strokeLinejoin="round" />
                        <path d="M236,180 L306,180 L306,36" fill="none" stroke="#FFFFFF" strokeWidth="12" strokeLinejoin="round" />
                        <path d="M236,180 L306,180 L306,52" fill="none" stroke="#0EA5E9" strokeWidth="11" strokeLinejoin="round" />
                        <line x1="296" y1="52" x2="365" y2="52" stroke="#DC2626" strokeWidth="1.8" strokeDasharray="5,4" />
                        <text x="306" y="25" textAnchor="middle" fill="#991B1B" fontSize="10" fontWeight="800">Pitot Tube (Total)</text>
                        {/* Flow arrows */}
                        <line x1="40" y1="180" x2="178" y2="180" stroke="#0369A1" strokeWidth="3.2" markerEnd="url(#arrPTBlue)" />
                        <text x="72" y="169" textAnchor="middle" fill="#0C4A6E" fontSize="12" fontWeight="900">Flow V</text>
                        {/* Stagnation point dot */}
                        <circle cx="232" cy="180" r="6" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.8" />
                        <text x="210" y="206" textAnchor="middle" fill="#991B1B" fontSize="10" fontWeight="800">Stagnation (V = 0)</text>
                        {/* Differential head h = V^2/2g bracket */}
                        <line x1="348" y1="54" x2="348" y2="94" stroke="#DC2626" strokeWidth="2.2" markerStart="url(#arrPTRed)" markerEnd="url(#arrPTRed)" />
                        <rect x="356" y="61" width="84" height="24" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
                        <text x="398" y="77" textAnchor="middle" fill="#991B1B" fontSize="11" fontWeight="900">h = V&sup2;/2g</text>
                        {/* h_static label */}
                        <text x="166" y="88" fill="#0369A1" fontSize="10" fontWeight="800">h<tspan dy="2" fontSize="7.5">static</tspan></text>
                        <text x="398" y="45" textAnchor="middle" fill="#991B1B" fontSize="10" fontWeight="800">H<tspan dy="2" fontSize="7.5">stag</tspan></text>
                        {/* Bottom summary bar */}
                        <rect x="28" y="234" width="404" height="32" rx="8" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.4" />
                        <text x="230" y="254" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">V = C<tspan dy="2" fontSize="8">v</tspan><tspan dy="-2"> &radic;(2gh) &nbsp;|&nbsp; C</tspan><tspan dy="2" fontSize="8">v</tspan><tspan dy="-2"> &approx; 0.98 &ndash; 1.0 (Local Point Velocity)</tspan></text>
                    </svg>
                </div>
            );

        case 'fm7-minor-losses':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Minor Head Losses in Pipe Systems</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Geometry Changes &amp; Eddy Separation (h<sub>L</sub> = k V<sup>2</sup> / 2g)</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        {/* 1. Sudden Expansion (top-left) */}
                        <rect x="8" y="8" width="218" height="126" rx="10" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="117" y="27" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="800">1. Sudden Expansion</text>
                        <rect x="24" y="56" width="66" height="28" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="2" />
                        <rect x="90" y="38" width="120" height="64" fill="#7DD3FC" stroke="#1E3A8A" strokeWidth="2" />
                        {/* Eddy swirl zones */}
                        <circle cx="104" cy="48" r="6" fill="none" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="3,2" />
                        <circle cx="104" cy="92" r="6" fill="none" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="3,2" />
                        <text x="56" y="74" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">V&#8321;</text>
                        <text x="160" y="74" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">V&#8322; (Eddies)</text>
                        <text x="117" y="122" textAnchor="middle" fill="#1E3A8A" fontSize="11" fontWeight="900">h<tspan dy="2" fontSize="8">e</tspan><tspan dy="-2"> = (V</tspan><tspan dy="2" fontSize="8">1</tspan><tspan dy="-2"> &minus; V</tspan><tspan dy="2" fontSize="8">2</tspan><tspan dy="-2">)</tspan><tspan dy="-4" fontSize="8">2</tspan><tspan dy="4"> / 2g</tspan></text>

                        {/* 2. Sudden Contraction (top-right) */}
                        <rect x="234" y="8" width="218" height="126" rx="10" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
                        <text x="343" y="27" textAnchor="middle" fill="#92400E" fontSize="11" fontWeight="800">2. Sudden Contraction</text>
                        <rect x="250" y="38" width="84" height="64" fill="#7DD3FC" stroke="#1E3A8A" strokeWidth="2" />
                        <rect x="334" y="56" width="102" height="28" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="2" />
                        {/* Vena contracta neck */}
                        <path d="M334,58 Q356,65 376,58" fill="none" stroke="#DC2626" strokeWidth="1.8" />
                        <path d="M334,82 Q356,75 376,82" fill="none" stroke="#DC2626" strokeWidth="1.8" />
                        <text x="358" y="49" textAnchor="middle" fill="#991B1B" fontSize="8.5" fontWeight="800">Vena Contracta</text>
                        <text x="290" y="74" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">V&#8321;</text>
                        <text x="408" y="74" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">V&#8322;</text>
                        <text x="343" y="122" textAnchor="middle" fill="#78350F" fontSize="11" fontWeight="900">h<tspan dy="2" fontSize="8">c</tspan><tspan dy="-2"> = 0.5 V</tspan><tspan dy="2" fontSize="8">2</tspan><tspan dy="-4" fontSize="8">2</tspan><tspan dy="4"> / 2g &nbsp;(C</tspan><tspan dy="2" fontSize="8">c</tspan><tspan dy="-2"> &approx; 0.62)</tspan></text>

                        {/* 3. Sharp Pipe Entrance (bottom-left) */}
                        <rect x="8" y="144" width="218" height="126" rx="10" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
                        <text x="117" y="163" textAnchor="middle" fill="#065F46" fontSize="11" fontWeight="800">3. Pipe Entrance (Sharp)</text>
                        <rect x="24" y="174" width="68" height="66" fill="#7DD3FC" stroke="#0284C7" strokeWidth="2" />
                        <rect x="92" y="193" width="116" height="28" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="2" />
                        <line x1="92" y1="172" x2="92" y2="242" stroke="#1E293B" strokeWidth="4" />
                        <text x="58" y="211" textAnchor="middle" fill="#0C4A6E" fontSize="9.5" fontWeight="800">Tank</text>
                        <text x="150" y="211" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">Pipe (V)</text>
                        <text x="117" y="258" textAnchor="middle" fill="#065F46" fontSize="11.5" fontWeight="900">h<tspan dy="2" fontSize="8">i</tspan><tspan dy="-2"> = 0.5 V&sup2; / 2g</tspan></text>

                        {/* 4. Pipe Exit (bottom-right) */}
                        <rect x="234" y="144" width="218" height="126" rx="10" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="1.5" />
                        <text x="343" y="163" textAnchor="middle" fill="#9F1239" fontSize="11" fontWeight="800">4. Pipe Exit (to Reservoir)</text>
                        <rect x="250" y="193" width="116" height="28" fill="#38BDF8" stroke="#1E3A8A" strokeWidth="2" />
                        <rect x="366" y="174" width="68" height="66" fill="#7DD3FC" stroke="#0284C7" strokeWidth="2" />
                        <line x1="366" y1="172" x2="366" y2="242" stroke="#1E293B" strokeWidth="4" />
                        <text x="308" y="211" textAnchor="middle" fill="#0F172A" fontSize="10" fontWeight="800">Pipe (V)</text>
                        <text x="400" y="211" textAnchor="middle" fill="#9F1239" fontSize="9.5" fontWeight="800">Full KE Lost</text>
                        <text x="343" y="258" textAnchor="middle" fill="#9F1239" fontSize="11.5" fontWeight="900">h<tspan dy="2" fontSize="8">o</tspan><tspan dy="-2"> = 1.0 V&sup2; / 2g</tspan></text>
                    </svg>
                </div>
            );

        case 'fm10-vena-contracta':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Sharp-Edged Orifice &amp; Vena Contracta</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Section C&ndash;C at x &approx; d / 2 &nbsp;|&nbsp; Minimum Jet Area a<sub>c</sub></div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrVC" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                            <marker id="arrVCBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                        </defs>
                        {/* Tank water body */}
                        <rect x="24" y="38" width="144" height="190" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
                        {/* Free surface */}
                        <line x1="24" y1="38" x2="168" y2="38" stroke="#0369A1" strokeWidth="2.5" />
                        <polygon points="62,38 56,29 68,29" fill="#0369A1" />
                        <text x="98" y="30" textAnchor="middle" fill="#0369A1" fontSize="10.5" fontWeight="800">Water Surface</text>
                        {/* Tank wall with sharp orifice gap (y=114..186 => d=72) */}
                        <rect x="168" y="24" width="14" height="90" fill="#475569" stroke="#0F172A" strokeWidth="2" />
                        <rect x="168" y="186" width="14" height="44" fill="#475569" stroke="#0F172A" strokeWidth="2" />
                        {/* Tank bottom */}
                        <line x1="22" y1="228" x2="184" y2="228" stroke="#0F172A" strokeWidth="3.5" />
                        {/* Centerline */}
                        <line x1="24" y1="150" x2="430" y2="150" stroke="#475569" strokeWidth="1.2" strokeDasharray="5,4" />
                        {/* Contracting jet from orifice (x=182, y=114..186) to vena contracta (x=276, y=128..172) */}
                        <path d="M182,114 Q232,126 276,128 L422,128 L422,172 L276,172 Q232,174 182,186 Z" fill="#38BDF8" fillOpacity="0.9" stroke="#0369A1" strokeWidth="2" />
                        {/* Converging streamlines inside tank */}
                        <path d="M84,96 Q146,102 182,122 Q232,132 276,134 L402,134" fill="none" stroke="#1E3A8A" strokeWidth="1.5" markerEnd="url(#arrVCBlue)" />
                        <path d="M84,204 Q146,198 182,178 Q232,168 276,166 L402,166" fill="none" stroke="#1E3A8A" strokeWidth="1.5" markerEnd="url(#arrVCBlue)" />
                        <line x1="84" y1="150" x2="402" y2="150" stroke="#1E3A8A" strokeWidth="1.6" markerEnd="url(#arrVCBlue)" />
                        {/* Vena contracta section C-C line */}
                        <line x1="276" y1="92" x2="276" y2="210" stroke="#DC2626" strokeWidth="2.4" strokeDasharray="5,3" />
                        <text x="276" y="84" textAnchor="middle" fill="#991B1B" fontSize="11" fontWeight="900">C</text>
                        <text x="276" y="222" textAnchor="middle" fill="#991B1B" fontSize="11" fontWeight="900">C</text>
                        <rect x="292" y="92" width="128" height="24" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
                        <text x="356" y="108" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="800">Vena Contracta (a<tspan dy="2" fontSize="7.5">c</tspan><tspan dy="-2">)</tspan></text>
                        {/* Head H arrow */}
                        <line x1="56" y1="40" x2="56" y2="148" stroke="#0F172A" strokeWidth="2" markerStart="url(#arrVC)" markerEnd="url(#arrVC)" />
                        <rect x="34" y="86" width="22" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="1" />
                        <text x="45" y="100" textAnchor="middle" fill="#92400E" fontSize="12" fontWeight="800">H</text>
                        {/* Distance d/2 arrow */}
                        <line x1="184" y1="206" x2="274" y2="206" stroke="#B91C1C" strokeWidth="1.8" markerStart="url(#arrVC)" markerEnd="url(#arrVC)" />
                        <rect x="206" y="196" width="46" height="19" rx="4" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1" />
                        <text x="229" y="209.5" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="800">&approx; d / 2</text>
                        {/* Diameter d label */}
                        <text x="150" y="154" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="800">d (a)</text>
                        {/* Purely axial note */}
                        <text x="358" y="190" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">Parallel Streamlines</text>
                        <text x="358" y="202" textAnchor="middle" fill="#0C4A6E" fontSize="9.5" fontWeight="700">(Purely Axial Velocity)</text>
                        {/* Bottom summary bar */}
                        <rect x="24" y="238" width="412" height="28" rx="7" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.4" />
                        <text x="230" y="256" textAnchor="middle" fill="#1E3A8A" fontSize="11.5" fontWeight="800">C<tspan dy="2" fontSize="8">c</tspan><tspan dy="-2"> = a</tspan><tspan dy="2" fontSize="8">c</tspan><tspan dy="-2"> / a &approx; 0.61 &ndash; 0.64 &nbsp;|&nbsp; V</tspan><tspan dy="2" fontSize="8">th</tspan><tspan dy="-2"> = &radic;(2gH)</tspan></text>
                    </svg>
                </div>
            );

        case 'fm10-borda':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Internal Borda&apos;s (Re-Entrant) Mouthpiece</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Running Free (C<sub>d</sub> = 0.50) vs Running Full (C<sub>d</sub> = 0.707)</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        {/* TOP PANEL: RUNNING FREE */}
                        <rect x="8" y="8" width="444" height="126" rx="10" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.5" />
                        <text x="20" y="27" fill="#1E3A8A" fontSize="11" fontWeight="800">1. RUNNING FREE (Does NOT touch walls)</text>
                        <rect x="336" y="16" width="104" height="20" rx="5" fill="#1D4ED8" />
                        <text x="388" y="30" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">C<tspan dy="2" fontSize="7.5">d</tspan><tspan dy="-2"> = C</tspan><tspan dy="2" fontSize="7.5">c</tspan><tspan dy="-2"> = 0.50</tspan></text>
                        {/* Tank water */}
                        <rect x="20" y="38" width="150" height="84" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.4" />
                        {/* Tank wall */}
                        <rect x="170" y="34" width="10" height="24" fill="#475569" />
                        <rect x="170" y="102" width="10" height="22" fill="#475569" />
                        {/* Re-entrant pipe projecting inward */}
                        <rect x="116" y="54" width="136" height="6" fill="#334155" />
                        <rect x="116" y="98" width="136" height="6" fill="#334155" />
                        {/* Contracting jet passing cleanly out without touching pipe walls */}
                        <path d="M116,60 Q148,70 176,70 L324,70 L324,88 L176,88 Q148,88 116,98 Z" fill="#0284C7" fillOpacity="0.88" />
                        {/* Air gap callout */}
                        <text x="284" y="64" textAnchor="middle" fill="#991B1B" fontSize="8.5" fontWeight="800">Air Gap</text>
                        <text x="378" y="83" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">Jet Area = 0.5 a</text>
                        <text x="64" y="84" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">Tank</text>

                        {/* BOTTOM PANEL: RUNNING FULL */}
                        <rect x="8" y="144" width="444" height="126" rx="10" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.5" />
                        <text x="20" y="163" fill="#065F46" fontSize="11" fontWeight="800">2. RUNNING FULL (Fills entire exit section)</text>
                        <rect x="314" y="152" width="126" height="20" rx="5" fill="#047857" />
                        <text x="377" y="166" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">C<tspan dy="2" fontSize="7.5">d</tspan><tspan dy="-2"> = 1/&radic;2 &approx; 0.707</tspan></text>
                        {/* Tank water */}
                        <rect x="20" y="174" width="150" height="84" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.4" />
                        {/* Tank wall */}
                        <rect x="170" y="170" width="10" height="24" fill="#475569" />
                        <rect x="170" y="238" width="10" height="22" fill="#475569" />
                        {/* Re-entrant pipe projecting inward */}
                        <rect x="116" y="190" width="156" height="6" fill="#334155" />
                        <rect x="116" y="234" width="156" height="6" fill="#334155" />
                        {/* Jet contracts at vena contracta then expands to fill entire pipe exit */}
                        <path d="M116,196 Q146,204 170,204 Q202,204 226,196 L326,196 L326,234 L226,234 Q202,226 170,226 Q146,226 116,234 Z" fill="#0284C7" fillOpacity="0.88" />
                        {/* Eddy swirl zones */}
                        <circle cx="188" cy="200" r="4.5" fill="none" stroke="#DC2626" strokeWidth="1.4" strokeDasharray="2,1.5" />
                        <circle cx="188" cy="230" r="4.5" fill="none" stroke="#DC2626" strokeWidth="1.4" strokeDasharray="2,1.5" />
                        <text x="382" y="218" textAnchor="middle" fill="#065F46" fontSize="10" fontWeight="800">Full Exit (Area = a)</text>
                        <text x="64" y="220" textAnchor="middle" fill="#0C4A6E" fontSize="10" fontWeight="800">Tank</text>
                        <text x="200" y="258" textAnchor="middle" fill="#334155" fontSize="9.5" fontWeight="700">Eddy loss after vena contracta expands jet to fill pipe</text>
                    </svg>
                </div>
            );

        case 'hm4-draft-tube':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Conical Draft Tube (Reaction Turbine)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">Airtight Expanding Pipe: Converts V<sub>2</sub><sup>2</sup>/2g &rarr; Pressure Head</div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrDT" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                            </marker>
                            <marker id="arrDTBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                                <path d="M0,0 L10,5 L0,10 z" fill="#0369A1" />
                            </marker>
                        </defs>
                        {/* Reaction turbine runner housing */}
                        <rect x="148" y="18" width="124" height="44" rx="8" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" />
                        <text x="210" y="45" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="900">Turbine Runner</text>
                        {/* Tailrace water pool */}
                        <rect x="28" y="176" width="404" height="54" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="28" y1="176" x2="432" y2="176" stroke="#0369A1" strokeWidth="2.5" />
                        <polygon points="74,176 68,167 80,167" fill="#0369A1" />
                        <text x="86" y="169" fill="#0369A1" fontSize="10.5" fontWeight="800">Tailrace Level</text>
                        {/* Conical expanding draft tube (top narrower x=182..238, bottom wider x=150..270) */}
                        <polygon points="182,62 238,62 272,208 148,208" fill="#38BDF8" fillOpacity="0.9" stroke="#1E293B" strokeWidth="3" />
                        {/* Flow arrows downward */}
                        <line x1="210" y1="74" x2="210" y2="132" stroke="#0C4A6E" strokeWidth="3.2" markerEnd="url(#arrDTBlue)" />
                        <line x1="210" y1="146" x2="210" y2="196" stroke="#0C4A6E" strokeWidth="2.5" markerEnd="url(#arrDTBlue)" />
                        {/* Section 2 (top) */}
                        <line x1="158" y1="62" x2="328" y2="62" stroke="#B91C1C" strokeWidth="1.6" strokeDasharray="4,3" />
                        <text x="128" y="66" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="800">Sec 2 (V<tspan dy="2" fontSize="7.5">2</tspan><tspan dy="-2">)</tspan></text>
                        {/* Section 3 (exit, submerged) */}
                        <line x1="128" y1="208" x2="328" y2="208" stroke="#0F172A" strokeWidth="1.6" strokeDasharray="4,3" />
                        <text x="104" y="212" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="800">Sec 3 (V<tspan dy="2" fontSize="7.5">3</tspan><tspan dy="-2">)</tspan></text>
                        {/* Suction head H_s bracket between Sec 2 (y=62) and Tailrace (y=176) */}
                        <line x1="308" y1="64" x2="308" y2="174" stroke="#B91C1C" strokeWidth="2.2" markerStart="url(#arrDT)" markerEnd="url(#arrDT)" />
                        <rect x="316" y="108" width="44" height="22" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
                        <text x="338" y="123" textAnchor="middle" fill="#991B1B" fontSize="11.5" fontWeight="900">H<tspan dy="2" fontSize="8">s</tspan></text>
                        {/* Diverging velocity note */}
                        <rect x="316" y="28" width="124" height="58" rx="7" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.2" />
                        <text x="378" y="46" textAnchor="middle" fill="#1E3A8A" fontSize="9.5" fontWeight="800">Common Types:</text>
                        <text x="378" y="60" textAnchor="middle" fill="#334155" fontSize="9" fontWeight="700">1. Conical Diffuser</text>
                        <text x="378" y="72" textAnchor="middle" fill="#334155" fontSize="9" fontWeight="700">2. Elbow &bull; 3. Moody</text>
                        {/* Sub-atmospheric note */}
                        <rect x="32" y="96" width="112" height="36" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
                        <text x="88" y="112" textAnchor="middle" fill="#92400E" fontSize="9.5" fontWeight="800">V<tspan dy="2" fontSize="7.5">3</tspan><tspan dy="-2"> &lt; V</tspan><tspan dy="2" fontSize="7.5">2</tspan></text>
                        <text x="88" y="125" textAnchor="middle" fill="#78350F" fontSize="8.5" fontWeight="700">p<tspan dy="2" fontSize="7">2</tspan><tspan dy="-2"> &lt; p</tspan><tspan dy="2" fontSize="7">atm</tspan><tspan dy="-2"> (Suction)</tspan></text>
                        {/* Bottom equation bar */}
                        <rect x="24" y="238" width="412" height="30" rx="7" fill="#ECFDF5" stroke="#059669" strokeWidth="1.4" />
                        <text x="230" y="257" textAnchor="middle" fill="#065F46" fontSize="10.8" fontWeight="800">p<tspan dy="2" fontSize="7.5">2</tspan><tspan dy="-2">/&rho;g = p</tspan><tspan dy="2" fontSize="7.5">atm</tspan><tspan dy="-2">/&rho;g &minus; H</tspan><tspan dy="2" fontSize="7.5">s</tspan><tspan dy="-2"> &minus; (V</tspan><tspan dy="2" fontSize="7.5">2</tspan><tspan dy="-4" fontSize="7.5">2</tspan><tspan dy="2"> &minus; V</tspan><tspan dy="2" fontSize="7.5">3</tspan><tspan dy="-4" fontSize="7.5">2</tspan><tspan dy="2">)/2g + h</tspan><tspan dy="2" fontSize="7.5">f</tspan></text>
                    </svg>
                </div>
            );

        case 'hm4-thoma-cavitation':
            return (
                <div className="bg-white border-2 border-slate-500 rounded-2xl p-4 shadow-md flex flex-col gap-2">
                    <div className="bg-slate-900 text-white rounded-xl py-1.5 px-3 text-center">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">Thoma&apos;s Cavitation Factor (&sigma;)</div>
                        <div className="text-[10.5px] font-semibold text-slate-200">&sigma; = (H<sub>atm</sub> &minus; H<sub>vap</sub> &minus; H<sub>s</sub>) / H &nbsp;|&nbsp; Safe when &sigma; &gt; &sigma;<sub>c</sub></div>
                    </div>
                    <svg viewBox="0 0 460 278" className="w-full h-auto block">
                        <defs>
                            <marker id="arrTC" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F172A" />
                            </marker>
                        </defs>
                        {/* Left side: Turbine runner + cavitation zone */}
                        <rect x="44" y="26" width="128" height="44" rx="8" fill="#64748B" stroke="#0F172A" strokeWidth="2.5" />
                        <text x="108" y="53" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="900">Runner Blades</text>
                        {/* Tailrace */}
                        <rect x="20" y="158" width="190" height="46" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.5" />
                        <line x1="20" y1="158" x2="210" y2="158" stroke="#0369A1" strokeWidth="2.5" />
                        <text x="58" y="177" textAnchor="middle" fill="#0369A1" fontSize="9.5" fontWeight="800">Tailrace</text>
                        {/* Expanding draft tube */}
                        <polygon points="82,70 134,70 162,188 54,188" fill="#38BDF8" fillOpacity="0.88" stroke="#1E293B" strokeWidth="2.5" />
                        {/* Cavitation danger zone bubbles right at blade exit / draft tube inlet */}
                        <circle cx="94" cy="80" r="6" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
                        <circle cx="114" cy="88" r="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
                        <circle cx="102" cy="98" r="4.5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
                        <circle cx="122" cy="76" r="4" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.8" />
                        <rect x="148" y="72" width="106" height="36" rx="6" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.4" />
                        <text x="201" y="88" textAnchor="middle" fill="#991B1B" fontSize="9.5" fontWeight="900">CAVITATION ZONE</text>
                        <text x="201" y="101" textAnchor="middle" fill="#B91C1C" fontSize="8.5" fontWeight="700">p &le; p<tspan dy="1.5" fontSize="6.5">v</tspan><tspan dy="-1.5"> (Pitting)</tspan></text>
                        {/* H_s bracket */}
                        <line x1="28" y1="72" x2="28" y2="156" stroke="#B91C1C" strokeWidth="2" markerStart="url(#arrTC)" markerEnd="url(#arrTC)" />
                        <text x="38" y="120" fill="#991B1B" fontSize="11" fontWeight="900">H<tspan dy="2" fontSize="8">s</tspan></text>
                        {/* Right side: Head Margin Bar Comparison */}
                        <rect x="274" y="20" width="166" height="176" rx="10" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.6" />
                        <text x="357" y="40" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="800">HEAD MARGIN</text>
                        {/* Bar representing H_b */}
                        <rect x="294" y="54" width="38" height="122" rx="4" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
                        <text x="313" y="118" textAnchor="middle" fill="#1E3A8A" fontSize="10.5" fontWeight="900">H<tspan dy="2" fontSize="7.5">b</tspan></text>
                        {/* H_s portion */}
                        <rect x="348" y="114" width="38" height="62" rx="4" fill="#FECACA" stroke="#DC2626" strokeWidth="1.8" />
                        <text x="367" y="149" textAnchor="middle" fill="#991B1B" fontSize="10.5" fontWeight="900">H<tspan dy="2" fontSize="7.5">s</tspan></text>
                        {/* Available margin H_b - H_s */}
                        <rect x="348" y="54" width="38" height="58" rx="4" fill="#A7F3D0" stroke="#059669" strokeWidth="1.8" />
                        <text x="367" y="80" textAnchor="middle" fill="#065F46" fontSize="9" fontWeight="900">H<tspan dy="1.5" fontSize="7">b</tspan><tspan dy="-1.5">&minus;H</tspan><tspan dy="1.5" fontSize="7">s</tspan></text>
                        <text x="367" y="94" textAnchor="middle" fill="#065F46" fontSize="8" fontWeight="800">(Safe)</text>
                        <text x="412" y="86" textAnchor="middle" fill="#047857" fontSize="8.5" fontWeight="800">&gt; 0</text>
                        <text x="412" y="146" textAnchor="middle" fill="#B91C1C" fontSize="8.5" fontWeight="800">Raise</text>
                        <text x="412" y="157" textAnchor="middle" fill="#B91C1C" fontSize="8.5" fontWeight="800">Lower</text>

                        {/* Bottom safety criterion strip */}
                        <rect x="18" y="216" width="208" height="48" rx="8" fill="#D1FAE5" stroke="#059669" strokeWidth="1.8" />
                        <text x="122" y="236" textAnchor="middle" fill="#065F46" fontSize="12" fontWeight="900">&sigma; &gt; &sigma;<tspan dy="2" fontSize="8.5">c</tspan><tspan dy="-2"> &nbsp; SAFE</tspan></text>
                        <text x="122" y="253" textAnchor="middle" fill="#047857" fontSize="9.5" fontWeight="700">No cavitation &bull; Smooth operation</text>

                        <rect x="234" y="216" width="208" height="48" rx="8" fill="#FFE4E6" stroke="#E11D48" strokeWidth="1.8" />
                        <text x="338" y="236" textAnchor="middle" fill="#9F1239" fontSize="12" fontWeight="900">&sigma; &le; &sigma;<tspan dy="2" fontSize="8.5">c</tspan><tspan dy="-2"> &nbsp; DANGER</tspan></text>
                        <text x="338" y="253" textAnchor="middle" fill="#BE123C" fontSize="9.5" fontWeight="700">Bubble implosion, noise &amp; pitting</text>
                    </svg>
                </div>
            );

        default:
            return null;
    }
}
