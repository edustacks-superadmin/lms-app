'use client';

import React, { useState, useRef } from 'react';
import { useInstitute } from '../../context/InstituteContext';
import { 
    Camera, 
    Share2, 
    Download, 
    Sparkles, 
    Award, 
    HeartHandshake, 
    ExternalLink, 
    Maximize2, 
    Minimize2, 
    CheckCircle2, 
    Instagram, 
    MessageCircle
} from 'lucide-react';
import Link from 'next/link';

export default function SelfieBoothPage() {
    const { institute } = useInstitute();
    const [isFullscreen, setIsFullscreen] = useState(false);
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

    const steps = [
        {
            num: '01',
            title: 'Choose Your Theme Frame',
            desc: 'Select from Student Brand Ambassador, Future Assistant Engineer (AE), Exam Achiever, or Medico Academy.'
        },
        {
            num: '02',
            title: 'Take Selfie or Upload',
            desc: 'Center your face with the live front camera, or choose your favorite profile picture from your phone gallery.'
        },
        {
            num: '03',
            title: 'Personalize Your Title',
            desc: 'Add your name or custom text (optional) to create your one-of-a-kind official academy certificate photo.'
        },
        {
            num: '04',
            title: 'Share on WhatsApp & Insta',
            desc: 'Download your high-resolution badge and share it on WhatsApp Status, Instagram, or LinkedIn with #MaheshIESAcademy!'
        }
    ];

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
            {/* Hero Banner */}
            <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white pt-10 pb-14 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold uppercase tracking-wider mb-3 border border-amber-400/30">
                                <Sparkles size={14} className="animate-spin text-amber-400" />
                                Official Student Brand Ambassador Booth
                            </div>
                            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
                                Wear Your <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400">Academy Badge</span>
                            </h1>
                            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                                Celebrate your learning journey, inspire your friends, and stand proud as an official student ambassador of <strong>{institute?.name || 'Mahesh IES Academy'}</strong>.
                            </p>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
                            <button
                                onClick={handleShare}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-sm font-medium border border-slate-700 transition-colors shadow-sm"
                            >
                                {copied ? <CheckCircle2 size={16} className="text-emerald-400" /> : <Share2 size={16} />}
                                {copied ? 'Link Copied!' : 'Share Booth'}
                            </button>
                            <a
                                href="/selfie-booth/index.html"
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

            {/* Main Interactive Booth Container */}
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 w-full">
                <div 
                    ref={containerRef}
                    className="relative bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden"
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

                    {/* Iframe View */}
                    <div className="w-full h-[760px] sm:h-[840px] bg-slate-100">
                        <iframe
                            src="/selfie-booth/index.html"
                            title="Mahesh IES Academy Selfie Booth"
                            className="w-full h-full border-0"
                            allow="camera; microphone; fullscreen"
                        />
                    </div>
                </div>
            </div>

            {/* How It Works Steps */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
                <div className="text-center max-w-2xl mx-auto mb-12">
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                        How It Works in 4 Easy Steps
                    </h2>
                    <p className="mt-2 text-slate-600 text-sm sm:text-base">
                        Get your personalized academy badge in less than 30 seconds with complete privacy.
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {steps.map((s, idx) => (
                        <div 
                            key={idx}
                            className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm relative overflow-hidden flex flex-col justify-between"
                        >
                            <span className="text-4xl font-extrabold text-blue-100 absolute top-4 right-4 font-mono select-none">
                                {s.num}
                            </span>
                            <div className="relative z-10">
                                <h3 className="text-lg font-bold text-slate-900 mb-2">
                                    {s.title}
                                </h3>
                                <p className="text-slate-600 text-sm leading-relaxed">
                                    {s.desc}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Ambassador Perks & Motivation */}
                <div className="mt-14 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-8 sm:p-12 text-white shadow-xl flex flex-col lg:flex-row items-center justify-between gap-8">
                    <div className="max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-semibold uppercase tracking-wider mb-3 border border-amber-300/30">
                            <Award size={14} /> Student Ambassador Rewards
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                            Post on Your WhatsApp Status & Win Rewards!
                        </h3>
                        <p className="mt-3 text-slate-300 text-sm sm:text-base leading-relaxed">
                            Share your selfie with <strong>#MaheshIESAcademy</strong> on WhatsApp Status or Instagram story, tag us, and send a screenshot to our support team to unlock <strong>bonus mock tests</strong> and exclusive study materials!
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4 shrink-0">
                        <Link
                            href="/achievers"
                            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors shadow-md text-center"
                        >
                            View Achievers Wall
                        </Link>
                        <Link
                            href="/store"
                            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition-colors text-center"
                        >
                            Explore Courses
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
