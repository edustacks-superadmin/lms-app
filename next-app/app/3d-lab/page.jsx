'use client';

import React, { useState, useRef } from 'react';
import { useInstitute } from '../../context/InstituteContext';
import { 
    Maximize2, 
    Minimize2, 
    Share2, 
    ExternalLink, 
    Box, 
    Layers, 
    Eye, 
    Sliders, 
    Compass, 
    Building2, 
    HelpCircle, 
    BookOpen,
    CheckCircle2
} from 'lucide-react';
import Link from 'next/link';

export default function ThreeDLabPage() {
    const { institute } = useInstitute();
    const [isFullscreen, setIsFullscreen] = useState(false);

    const flags = institute?.feature_flags || {};
    const headerMenu = flags.header_menu || {};
    const isMaheshIES = Number(institute?.id) === 10 || institute?.slug === 'maheshiesacademy';
    const isLabEnabled = headerMenu.show3dLab !== undefined
        ? Boolean(headerMenu.show3dLab)
        : (flags.threeDLabEnabled !== undefined ? Boolean(flags.threeDLabEnabled) : isMaheshIES);
    const [copied, setCopied] = useState(false);
    const containerRef = useRef(null);

    const toggleFullscreen = () => {
        if (!containerRef.current) return;

        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen().then(() => {
                setIsFullscreen(true);
            }).catch(err => {
                console.error('Error attempting fullscreen:', err);
            });
        } else {
            document.exitFullscreen().then(() => {
                setIsFullscreen(false);
            }).catch(err => {
                console.error('Error exiting fullscreen:', err);
            });
        }
    };

    const handleShare = () => {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        }
    };

    const models = [
        {
            id: 'beam',
            title: 'RCC Beam',
            category: 'Structural Engineering',
            desc: 'A simply supported beam under flexural loading. Demonstrates how bottom tension bars resist sagging, top hanger bars secure stirrups, and closed shear stirrups prevent diagonal tension cracks near supports.',
            features: ['Exploded layer view', 'Section cutting along Length/Height/Width', 'See-through concrete toggle']
        },
        {
            id: 'column',
            title: 'RCC Column',
            category: 'Concrete Technology',
            desc: 'A short column carrying axial compression. Demonstrates vertical longitudinal rebar resisting axial force and bending, while lateral ties confine the concrete core and prevent bar buckling outwards.',
            features: ['Rebar cage inspection', 'Lateral tie pitch examination', 'Axial section slice']
        },
        {
            id: 'truss',
            title: 'Warren Truss Bridge',
            category: 'Steel & Bridge Engineering',
            desc: 'A complete Warren truss bridge with deck slab and cross girders. Members are color-coded in real time: red indicates compression members, and blue indicates tension members under load.',
            features: ['Color-coded force visualization', 'Deck slab & cross girders', 'Full assembly explosion']
        },
        {
            id: 'wall',
            title: 'Cantilever Retaining Wall',
            category: 'Geotechnical Engineering',
            desc: 'Retaining wall holding backfill soil. Visualizes the triangular active earth pressure distribution, tension steel on the soil face of the stem, and the stabilizing weight on the heel slab.',
            features: ['Earth pressure vector arrows', 'Toe & heel slab rebar details', 'Soil layer slice']
        },
        {
            id: 'footing',
            title: 'Isolated Pad Footing',
            category: 'Foundation Engineering',
            desc: 'A shallow pad foundation spreading column loads over the supporting soil. Shows the two-way bottom rebar mesh, column starter dowels, and the protective lean concrete (PCC) bed.',
            features: ['Two-way bottom rebar mat', 'Starter bar embedment', 'Safe bearing capacity simulation']
        },
        {
            id: 'theo',
            title: 'Transit Theodolite',
            category: 'Surveying & Geomatics',
            desc: 'Interactive surveying instrument. Turn the horizontal circle and elevate the line of sight using real-time sliders to read horizontal bearings and zenith angles as tested in competitive exams.',
            features: ['Real-time line of sight elevation', 'Horizontal & vertical circles', 'Tribrach leveling screws']
        }
    ];

    if (institute && !isLabEnabled) {
        return (
            <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 text-center bg-slate-50">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-blue-100">
                    <Box size={32} />
                </div>
                <h2 className="text-2xl font-bold text-slate-800 mb-2">3D Lab Not Available</h2>
                <p className="text-slate-500 max-w-md mb-6 text-sm">
                    This interactive 3D lab module is currently not enabled for {institute?.name || 'this portal'}.
                </p>
                <Link href="/" className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition">
                    Back to Home
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            
            {/* Hero Banner */}
            <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white pt-10 pb-12 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold uppercase tracking-wider mb-3 border border-blue-400/30">
                                <Box size={14} className="animate-pulse" />
                                Interactive Virtual Laboratory
                            </div>
                            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
                                Civil Engineering <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-amber-300 to-yellow-400">3D Lab</span>
                            </h1>
                            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-3xl leading-relaxed">
                                Rotate, zoom, explode, and slice through real reinforced concrete structures and surveying equipment. Built for civil engineering students preparing for competitive examinations.
                            </p>
                        </div>

                        {/* Top Action Buttons */}
                        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
                            <button
                                onClick={handleShare}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-sm font-medium border border-slate-700 transition-colors shadow-sm"
                            >
                                {copied ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Share2 size={16} />}
                                {copied ? 'Link Copied!' : 'Share Lab'}
                            </button>
                            <a
                                href={`/3d-lab/index.html?name=${encodeURIComponent(institute?.name || 'Civil Engineering')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors shadow-sm"
                            >
                                <ExternalLink size={16} />
                                Direct Full Window
                            </a>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3D Lab Interactive Canvas Section */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 w-full">
                <div 
                    ref={containerRef}
                    className="relative bg-slate-900 rounded-2xl shadow-2xl border border-slate-700 overflow-hidden group"
                >
                    {/* Fullscreen Overlay Button */}
                    <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                        <button
                            onClick={toggleFullscreen}
                            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
                            className="p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-900 text-white backdrop-blur-md border border-slate-700 transition-all shadow-md hover:scale-105"
                        >
                            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                        </button>
                    </div>

                    {/* IFrame Viewer */}
                    <div className="w-full h-[620px] sm:h-[720px] lg:h-[800px] bg-slate-900">
                        <iframe
                            src={`/3d-lab/index.html?name=${encodeURIComponent(institute?.name || 'Civil Engineering')}`}
                            title={`${institute?.name || 'Civil Engineering'} 3D Lab`}
                            className="w-full h-full border-0"
                            allow="fullscreen"
                        />
                    </div>
                </div>

                {/* How to Interact Helper Bar */}
                <div className="mt-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm text-slate-600">
                    <div className="flex items-center gap-2">
                        <HelpCircle size={16} className="text-blue-500 shrink-0" />
                        <span className="font-semibold text-slate-800">Interaction Guide:</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                            <strong>Rotate:</strong> Left click & drag / 1 finger
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            <strong>Zoom:</strong> Scroll wheel / 2 finger pinch
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                            <strong>Pan:</strong> Right click & drag / 2 fingers
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                            <strong>Inspect:</strong> Tap any component in 3D
                        </span>
                    </div>
                </div>
            </div>

            {/* Educational Models Breakdown */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 w-full">
                <div className="text-center max-w-3xl mx-auto mb-12">
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                        Included 3D Engineering Models
                    </h2>
                    <p className="mt-3 text-slate-600 text-sm sm:text-base">
                        Master the internal mechanics, rebar cages, and force distributions of fundamental civil structures through practical 3D dissection.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {models.map((m) => (
                        <div 
                            key={m.id}
                            className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                        >
                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                                        {m.category}
                                    </span>
                                    <span className="text-xs text-slate-400 font-mono uppercase">
                                        #{m.id}
                                    </span>
                                </div>
                                <h3 className="text-xl font-bold text-slate-900 mb-2">
                                    {m.title}
                                </h3>
                                <p className="text-slate-600 text-sm leading-relaxed mb-4">
                                    {m.desc}
                                </p>
                            </div>

                            <div className="pt-4 border-t border-slate-100">
                                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                    <Sliders size={13} className="text-slate-400" /> Key Features
                                </h4>
                                <ul className="space-y-1.5">
                                    {m.features.map((f, i) => (
                                        <li key={i} className="text-xs text-slate-700 flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                                            {f}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Call to Action for Students */}
                <div className="mt-16 bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-8 sm:p-12 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-8">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold mb-3 border border-white/20">
                            <BookOpen size={14} /> Comprehensive Civil Exam Preparation
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                            Ready to Crack TNPSC AE & IES Civil Engineering?
                        </h3>
                        <p className="mt-2 text-blue-100 text-sm sm:text-base">
                            Join {institute?.name || 'Mahesh IES Academy'} for full-length online mock tests, subject-wise question banks, detailed explanations, and classroom video lectures.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 shrink-0">
                        <Link
                            href="/store"
                            className="px-6 py-3.5 rounded-xl bg-white text-blue-600 font-bold text-sm hover:bg-blue-50 transition-colors shadow-md"
                        >
                            Explore Courses & Test Series
                        </Link>
                        <Link
                            href="/courses"
                            className="px-6 py-3.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white font-bold text-sm border border-blue-400/30 transition-colors"
                        >
                            Free Study Resources
                        </Link>
                    </div>
                </div>
            </div>


        </div>
    );
}
