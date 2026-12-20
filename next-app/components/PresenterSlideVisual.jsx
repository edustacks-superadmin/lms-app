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
    Zap
} from 'lucide-react';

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
                <div className="bg-gradient-to-br from-slate-900 to-blue-950 border-2 border-slate-600 rounded-2xl p-5 text-white shadow-md flex flex-col gap-3">
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-300 text-center">
                        Differential U-Tube Manometer
                    </div>
                    <svg viewBox="0 0 420 225" className="w-full h-auto block">
                        <circle cx="70" cy="58" r="24" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="3" />
                        <text x="70" y="64" textAnchor="middle" fill="#0F172A" fontSize="17" fontWeight="900">A</text>
                        <circle cx="350" cy="86" r="24" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="3" />
                        <text x="350" y="92" textAnchor="middle" fill="#0F172A" fontSize="17" fontWeight="900">B</text>
                        <path d="M94,58 L138,58 L138,180 A72,38 0 0 0 282,180 L282,86 L326,86" fill="none" stroke="#CBD5E1" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M94,58 L138,58 L138,162" fill="none" stroke="#38BDF8" strokeWidth="14" />
                        <path d="M138,162 L138,180 A72,38 0 0 0 282,180 L282,126" fill="none" stroke="#94A3B8" strokeWidth="14" />
                        <path d="M282,126 L282,86 L326,86" fill="none" stroke="#60A5FA" strokeWidth="14" />
                        <line x1="108" y1="162" x2="314" y2="162" stroke="#FCD34D" strokeWidth="2.5" strokeDasharray="6,4" />
                        <text x="210" y="155" textAnchor="middle" fill="#FCD34D" fontSize="12" fontWeight="800">Datum (Same Fluid)</text>
                        <text x="58" y="122" fill="#A7F3D0" fontSize="14" fontWeight="800">&darr; +&rho;gh</text>
                        <text x="304" y="148" fill="#FDA4AF" fontSize="14" fontWeight="800">&uarr; &minus;&rho;gh</text>
                    </svg>
                    <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="bg-white/10 border border-white/20 rounded-xl p-2.5">
                            <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">Going Down</div>
                            <div className="text-lg font-bold text-emerald-300 mt-0.5">+ &rho; g h</div>
                        </div>
                        <div className="bg-white/10 border border-white/20 rounded-xl p-2.5">
                            <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">Going Up</div>
                            <div className="text-lg font-bold text-rose-300 mt-0.5">&minus; &rho; g h</div>
                        </div>
                    </div>
                </div>
            );

        case 'fm2-inverted':
            return (
                <div className="bg-sky-200 border-2 border-sky-500 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
                    <div className="text-xs font-bold uppercase tracking-widest text-sky-900 text-center">
                        Inverted U-Tube (Light Fluid, S &lt; 1)
                    </div>
                    <svg viewBox="0 0 420 220" className="w-full h-auto block">
                        <path d="M96,174 L138,174 L138,56 A72,34 0 0 1 282,56 L282,150 L324,150" fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M96,174 L138,174 L138,94" fill="none" stroke="#2563EB" strokeWidth="14" />
                        <path d="M282,118 L282,150 L324,150" fill="none" stroke="#0EA5E9" strokeWidth="14" />
                        <path d="M138,94 L138,56 A72,34 0 0 1 282,56 L282,118" fill="none" stroke="#FBBF24" strokeWidth="14" />
                        <circle cx="72" cy="174" r="22" fill="#2563EB" stroke="#0F172A" strokeWidth="3" />
                        <text x="72" y="180" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="900">A</text>
                        <circle cx="348" cy="150" r="22" fill="#0EA5E9" stroke="#0F172A" strokeWidth="3" />
                        <text x="348" y="156" textAnchor="middle" fill="#0F172A" fontSize="16" fontWeight="900">B</text>
                        <text x="210" y="16" textAnchor="middle" fill="#92400E" fontSize="14" fontWeight="800">Light Oil / Air (S &lt; 1)</text>
                        <line x1="110" y1="94" x2="310" y2="94" stroke="#991B1B" strokeWidth="2" strokeDasharray="5,4" />
                    </svg>
                    <div className="bg-slate-900 text-amber-300 rounded-xl py-2.5 px-3 text-center text-xs font-bold tracking-wider">
                        IDEAL FOR SMALL PRESSURE DIFFERENCES (&Delta;p)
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
                <div className="bg-gradient-to-br from-slate-900 to-blue-950 border-2 border-slate-600 rounded-2xl p-5 text-white shadow-md flex flex-col gap-3">
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-300 text-center">
                        Curved Gate Force Resolution
                    </div>
                    <svg viewBox="0 0 400 220" className="w-full h-auto block">
                        <line x1="20" y1="34" x2="360" y2="34" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="6,4" />
                        <text x="26" y="24" fill="#7DD3FC" fontSize="13" fontWeight="700">Free Surface</text>
                        <path d="M120,34 L250,34 L250,174 A130,130 0 0 1 120,44 Z" fill="#38BDF8" fillOpacity="0.35" />
                        <path d="M250,44 A130,130 0 0 1 120,174" fill="none" stroke="#FBBF24" strokeWidth="7" strokeLinecap="round" />
                        <line x1="56" y1="128" x2="150" y2="128" stroke="#60A5FA" strokeWidth="4" />
                        <polygon points="154,128 141,122 141,134" fill="#60A5FA" />
                        <text x="64" y="118" fill="#93C5FD" fontSize="17" fontWeight="800">F H</text>
                        <line x1="206" y1="44" x2="206" y2="112" stroke="#34D399" strokeWidth="4" />
                        <polygon points="206,118 200,105 212,105" fill="#34D399" />
                        <text x="216" y="84" fill="#6EE7B7" fontSize="17" fontWeight="800">F V</text>
                        <line x1="154" y1="128" x2="282" y2="188" stroke="#F43F5E" strokeWidth="4.5" />
                        <polygon points="290,192 276,192 281,181" fill="#F43F5E" />
                        <text x="296" y="196" fill="#FDA4AF" fontSize="19" fontWeight="900">F R</text>
                        <circle cx="154" cy="128" r="5" fill="#FFFFFF" />
                    </svg>
                    <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="bg-white/10 border border-white/20 rounded-xl p-2.5">
                            <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">F H</div>
                            <div className="text-base font-bold text-sky-300 mt-0.5">Vertical Proj.</div>
                        </div>
                        <div className="bg-white/10 border border-white/20 rounded-xl p-2.5">
                            <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">F V</div>
                            <div className="text-base font-bold text-emerald-300 mt-0.5">Liquid Weight</div>
                        </div>
                    </div>
                </div>
            );

        default:
            return null;
    }
}
