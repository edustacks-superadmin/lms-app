'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    CheckCircle2,
    Check,
    Sparkles,
    BookOpen,
    FileText,
    HelpCircle,
    Zap,
    TrendingUp,
    ShieldCheck,
    Award,
    Clock,
    ChevronDown,
    ArrowRight,
    Star,
    Smartphone,
    Layers,
    MessageCircle,
    ShoppingCart,
    Percent,
    AlertCircle
} from 'lucide-react';

const PRODUCTS = [
    {
        id: 'test_series',
        name: 'Comprehensive Test Series',
        tag: 'Evaluation & Speed',
        icon: Award,
        color: 'from-blue-600 to-indigo-600',
        badgeColor: 'bg-blue-100 text-blue-800',
        standalonePrice: 799,
        features: [
            '150+ Subject-Wise & Full-Length Mock Tests',
            'Real Exam Interface with Timer & Negative Marking',
            'Instant State Ranking & Subject Performance Analysis',
            'Detailed Step-by-Step Solutions with KaTeX Math'
        ],
        description: 'Build real exam stamina and timing under strict test pressure with real-time peer percentiles.'
    },
    {
        id: 'enotes',
        name: 'High-Yield Chapter e-Notes',
        tag: 'Concept Mastery',
        icon: BookOpen,
        color: 'from-emerald-600 to-teal-600',
        badgeColor: 'bg-emerald-100 text-emerald-800',
        standalonePrice: 499,
        features: [
            'Concise, Exam-Focused Theory for Every Topic',
            'Highlighted Trap Concepts & Standard Derivations',
            'Downloadable PDF for Offline Mobile/Tablet Reading',
            'Curated by Top Rankers & Subject Matter Specialists'
        ],
        description: 'Zero fluff theory. 300+ pages distilled down to the exact points tested in previous examinations.'
    },
    {
        id: 'pyqs',
        name: '10-Year Topic-Wise Solved PYQs',
        tag: 'Exam Trend Radar',
        icon: FileText,
        color: 'from-amber-600 to-orange-600',
        badgeColor: 'bg-amber-100 text-amber-800',
        standalonePrice: 399,
        features: [
            'Last 10 Years Questions Categorized by Chapter',
            'Detailed Explanation for Correct & Incorrect Options',
            'Identifies High-Yield & Repeating Question Patterns',
            'Includes Official Answer Keys with Disputed Question Notes'
        ],
        description: 'Understand the examiner’s mind. Over 30% of competitive exam questions are direct or modified repeats.'
    },
    {
        id: 'revision_charts',
        name: 'Quick Revision Formula Charts',
        tag: 'Last-Mile Retention',
        icon: Zap,
        color: 'from-purple-600 to-pink-600',
        badgeColor: 'bg-purple-100 text-purple-800',
        standalonePrice: 299,
        features: [
            '1-Page Visual Mindmaps for Every Single Subject',
            'Every Formula, Unit, and Dimension at a Single Glance',
            'High-Retention Color Coded Memory Architecture',
            'Ideal for 10-Minute Daily Recall & Morning Exam Revision'
        ],
        description: 'Never drop marks on forgotten formulas. Revise the entire syllabus in just 2 hours before the exam.'
    }
];

export default function PrepKitPage() {
    const router = useRouter();

    // Already owned products (for the "Complete My Kit" calculator)
    const [ownedProducts, setOwnedProducts] = useState(new Set());
    const [activeFaq, setActiveFaq] = useState(null);

    const toggleOwned = (id) => {
        setOwnedProducts(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    // Total Standalone Value of All 4
    const totalStandaloneValue = 1996;
    // Standard full bundle special
    const fullBundlePrice = 699;

    // Calculate dynamically based on owned products
    const pricing = useMemo(() => {
        const ownedCount = ownedProducts.size;
        if (ownedCount === 0) {
            return {
                original: totalStandaloneValue,
                final: fullBundlePrice,
                discountPercent: 65,
                title: 'Complete 4-in-1 Prep Kit Special',
                subtitle: 'Get all 4 products together and save 65% instantly!'
            };
        } else if (ownedCount === 1) {
            return {
                original: 1397,
                final: 399,
                discountPercent: 71,
                title: 'Upgrade & Complete Your Kit',
                subtitle: 'Since you already own 1 product, unlock the remaining 3 for just ₹399!'
            };
        } else if (ownedCount === 2) {
            return {
                original: 898,
                final: 249,
                discountPercent: 72,
                title: '2-Item Completion Pass',
                subtitle: 'Unlock your remaining 2 missing tools at an exclusive member rate!'
            };
        } else if (ownedCount === 3) {
            return {
                original: 499,
                final: 149,
                discountPercent: 70,
                title: 'Last-Mile Completion Pass',
                subtitle: 'Unlock your final missing piece for just ₹149!'
            };
        } else {
            return {
                original: totalStandaloneValue,
                final: 0,
                discountPercent: 100,
                title: 'You own all 4 tools!',
                subtitle: 'Your preparation kit is 100% complete. Head over to your dashboard.'
            };
        }
    }, [ownedProducts]);

    const handleCheckout = () => {
        // Redirect to student cart or checkout with combo package
        router.push('/student/checkout?plan=prep_kit_4in1');
    };

    const faqs = [
        {
            q: 'How will I receive access after purchasing?',
            a: 'Access is 100% instantaneous. The moment your Razorpay payment completes, all 4 products (Tests, Notes, PYQs, and Charts) are unlocked directly on your account across both our Web Portal and Android Mobile/Tablet App.'
        },
        {
            q: 'What if I have already purchased one of these items separately?',
            a: 'Use our "Upgrade Calculator" above! Check the box next to what you already own, and our system automatically deducts what you paid, letting you complete your 4-in-1 Kit at a heavily discounted member upgrade price (starting at ₹149 to ₹399).'
        },
        {
            q: 'Can I view the e-Notes and Formula Charts offline?',
            a: 'Yes! The e-Notes and Quick Revision Charts can be viewed inside our Android app with offline caching and can also be downloaded to your device for printouts and desktop reading.'
        },
        {
            q: 'Are the questions and notes updated for the latest syllabus?',
            a: 'Absolutely. Our content team updates all test papers, answer keys, and notes whenever an official exam notification or pattern update is published.'
        },
        {
            q: 'How long is the validity of the complete kit?',
            a: 'You get full 1-Year unlimited access from the date of purchase, including all upcoming live mock tests and newly uploaded revision updates.'
        }
    ];

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800 antialiased">
            {/* Top Announcement Tag */}
            <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white text-xs sm:text-sm font-semibold py-2.5 px-4 text-center">
                <div className="max-w-6xl mx-auto flex items-center justify-center gap-2">
                    <span className="bg-amber-400 text-slate-900 text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full">
                        Exam Special
                    </span>
                    <span>The Complete 4-in-1 Preparation System • Save up to 65% Today</span>
                </div>
            </div>

            {/* Hero Section */}
            <section className="relative pt-12 pb-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold uppercase tracking-wider mb-4">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    Everything You Need in One Unified Kit
                </div>

                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight max-w-4xl mx-auto">
                    Stop Juggling Scattered Notes. <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                        Master the Complete 4-in-1 Kit
                    </span>
                </h1>

                <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
                    Most aspirants fail because they rely on only reading or only testing. To secure a top rank, you need the four-pillar cycle:
                    <strong className="text-slate-800"> Concept Theory</strong>,
                    <strong className="text-slate-800"> Formula Recall</strong>,
                    <strong className="text-slate-800"> PYQ Trends</strong>, and
                    <strong className="text-slate-800"> Timed Mock Practice</strong>.
                </p>

                {/* Stat Badges */}
                <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-3xl mx-auto">
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                        <div className="text-2xl font-black text-blue-600">150+</div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5">Mock & Subject Tests</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                        <div className="text-2xl font-black text-emerald-600">10 Yrs</div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5">Topic-Wise Solved PYQs</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                        <div className="text-2xl font-black text-amber-600">300+</div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5">Pages High-Yield Notes</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                        <div className="text-2xl font-black text-purple-600">1-Page</div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5">Formula Cheat Charts</div>
                    </div>
                </div>
            </section>

            {/* Interactive "Build & Upgrade Your Kit" Calculator Section */}
            <section className="py-10 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
                <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 rounded-3xl p-6 sm:p-10 text-white shadow-2xl border border-slate-700 relative overflow-hidden">
                    <div className="absolute top-0 right-0 -mt-10 -mr-10 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

                    <div className="text-center max-w-2xl mx-auto mb-8">
                        <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                            Personalized Kit Pricing
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black mt-3">
                            Already purchased one of our resources?
                        </h2>
                        <p className="text-slate-300 text-sm mt-1.5">
                            Tick the items you already own below. We will automatically deduct your investment so you only pay for what you need!
                        </p>
                    </div>

                    {/* Product Checkboxes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-8">
                        {PRODUCTS.map(prod => {
                            const isOwned = ownedProducts.has(prod.id);
                            const IconComponent = prod.icon;
                            return (
                                <button
                                    key={prod.id}
                                    type="button"
                                    onClick={() => toggleOwned(prod.id)}
                                    className={`flex items-start text-left p-4 rounded-2xl border transition-all ${
                                        isOwned
                                            ? 'bg-blue-900/40 border-blue-400/80 shadow-md ring-2 ring-blue-400/40'
                                            : 'bg-slate-800/60 border-slate-700 hover:bg-slate-800/90'
                                    }`}
                                >
                                    <div className={`w-6 h-6 rounded-lg border flex items-center justify-center mr-3.5 mt-0.5 transition-colors ${
                                        isOwned
                                            ? 'bg-blue-500 border-blue-400 text-white'
                                            : 'border-slate-500 bg-slate-700/50'
                                    }`}>
                                        {isOwned && <Check className="w-4 h-4 stroke-[3]" />}
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-sm text-white">{prod.name}</span>
                                            <span className="text-xs text-slate-400 line-through">₹{prod.standalonePrice}</span>
                                        </div>
                                        <span className="text-[11px] text-blue-300 block mt-0.5">{prod.tag}</span>
                                        <span className={`text-[10px] font-semibold mt-1 inline-block px-1.5 py-0.5 rounded ${
                                            isOwned ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
                                        }`}>
                                            {isOwned ? '✓ Marked as Owned (Deducted)' : 'Click to mark as owned'}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Calculated Price & CTA Box */}
                    <div className="bg-slate-800/90 rounded-2xl p-6 border border-slate-700 flex flex-col md:flex-row items-center justify-between gap-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="bg-emerald-500 text-slate-900 text-xs font-black px-2 py-0.5 rounded uppercase">
                                    {pricing.discountPercent}% OFF
                                </span>
                                <span className="text-slate-300 text-xs font-medium">{pricing.title}</span>
                            </div>
                            <div className="flex items-baseline gap-3">
                                <span className="text-4xl sm:text-5xl font-black text-white">
                                    ₹{pricing.final}
                                </span>
                                <span className="text-lg sm:text-xl text-slate-400 line-through">
                                    ₹{pricing.original}
                                </span>
                                <span className="text-xs text-slate-400">All 1-Year Access Included</span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1 max-w-md">
                                {pricing.subtitle}
                            </p>
                        </div>

                        <div className="w-full md:w-auto flex flex-col sm:flex-row gap-3">
                            {pricing.final > 0 ? (
                                <button
                                    onClick={handleCheckout}
                                    className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-extrabold text-base py-3.5 px-8 rounded-xl shadow-lg hover:shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                                >
                                    <ShoppingCart className="w-5 h-5" />
                                    <span>Get My Prep Kit (₹{pricing.final})</span>
                                    <ArrowRight className="w-4 h-4 ml-1" />
                                </button>
                            ) : (
                                <Link
                                    href="/student/dashboard"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-8 rounded-xl flex items-center justify-center gap-2"
                                >
                                    Go to My Dashboard
                                </Link>
                            )}

                            <a
                                href="https://wa.me/919999999999?text=Hi,%20I%20want%20details%20about%20the%204-in-1%20Prep%20Kit"
                                target="_blank"
                                rel="noreferrer"
                                className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold py-3.5 px-5 rounded-xl border border-slate-600 flex items-center justify-center gap-2 text-sm transition-all"
                            >
                                <MessageCircle className="w-4 h-4 text-emerald-400" />
                                <span>Talk to Counselor</span>
                            </a>
                        </div>
                    </div>
                </div>
            </section>

            {/* Deep Dive into the 4 Pillars */}
            <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
                <div className="text-center max-w-2xl mx-auto mb-10">
                    <span className="text-blue-600 text-xs font-bold uppercase tracking-wider">
                        Inside the Ecosystem
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 mt-2">
                        How the 4 Pillars Guarantee High Scores
                    </h2>
                    <p className="text-slate-600 text-sm mt-2">
                        Every tool solves a specific exam bottleneck that books alone cannot solve.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {PRODUCTS.map(prod => {
                        const IconComponent = prod.icon;
                        return (
                            <div
                                key={prod.id}
                                className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${prod.color} text-white flex items-center justify-center shadow-md`}>
                                            <IconComponent className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${prod.badgeColor}`}>
                                                {prod.tag}
                                            </span>
                                            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{prod.name}</h3>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-sm font-black text-slate-900">₹{prod.standalonePrice}</div>
                                        <div className="text-[10px] text-slate-400">Standalone</div>
                                    </div>
                                </div>

                                <p className="text-slate-600 text-sm mb-5 leading-relaxed">
                                    {prod.description}
                                </p>

                                <ul className="space-y-2.5 border-t border-slate-100 pt-4">
                                    {prod.features.map((feat, i) => (
                                        <li key={i} className="flex items-start text-xs text-slate-700">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-500 mr-2 shrink-0 mt-0.5" />
                                            <span>{feat}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Comparison Matrix: Solo Study vs 4-in-1 Kit */}
            <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
                <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 text-center mb-6">
                        Why Standalone Products Leave Blindspots
                    </h3>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead>
                                <tr className="border-b border-slate-200">
                                    <th className="pb-3 text-slate-500 font-semibold text-xs">Aspirant Approach</th>
                                    <th className="pb-3 text-slate-500 font-semibold text-xs">The Hidden Danger</th>
                                    <th className="pb-3 text-slate-900 font-bold text-xs">With 4-in-1 Prep Kit</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                <tr>
                                    <td className="py-3 font-semibold text-slate-800">Only Reading Notes</td>
                                    <td className="py-3 text-rose-600 text-xs">Panics during the real exam timer & negative marking</td>
                                    <td className="py-3 text-emerald-700 font-medium text-xs">Practices 150+ tests with negative marking</td>
                                </tr>
                                <tr>
                                    <td className="py-3 font-semibold text-slate-800">Only Taking Mock Tests</td>
                                    <td className="py-3 text-rose-600 text-xs">Repeats the same mistakes without fixing underlying theory</td>
                                    <td className="py-3 text-emerald-700 font-medium text-xs">Fixes weak chapters immediately with e-Notes</td>
                                </tr>
                                <tr>
                                    <td className="py-3 font-semibold text-slate-800">Only Solving PYQs</td>
                                    <td className="py-3 text-rose-600 text-xs">Unprepared when unexpected or modified questions appear</td>
                                    <td className="py-3 text-emerald-700 font-medium text-xs">Blends PYQ trends with fresh test simulations</td>
                                </tr>
                                <tr>
                                    <td className="py-3 font-semibold text-slate-800">No Revision Charts</td>
                                    <td className="py-3 text-rose-600 text-xs">Forgets 40% of formulas in the final 7 days</td>
                                    <td className="py-3 text-emerald-700 font-medium text-xs">Revises all 120+ formulas in 10 minutes a day</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>

            {/* Testimonials */}
            <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
                <div className="text-center max-w-2xl mx-auto mb-10">
                    <span className="text-blue-600 text-xs font-bold uppercase tracking-wider">
                        Ranker Success Stories
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                        Loved by 12,000+ Enrolled Aspirants
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                        <div className="flex text-amber-400 mb-2">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-amber-400" />
                            ))}
                        </div>
                        <p className="text-slate-600 text-xs sm:text-sm leading-relaxed italic">
                            &quot;I initially bought only the mock tests. When I realized I kept forgetting formula units, I upgraded to the full kit. The 1-page formula charts saved my preparation in the final 2 weeks.&quot;
                        </p>
                        <div className="mt-4 pt-3 border-t border-slate-100">
                            <div className="font-bold text-slate-900 text-sm">Vignesh S.</div>
                            <div className="text-xs text-blue-600">TNPSC AE Selected Ranker</div>
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                        <div className="flex text-amber-400 mb-2">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-amber-400" />
                            ))}
                        </div>
                        <p className="text-slate-600 text-xs sm:text-sm leading-relaxed italic">
                            &quot;The topic-wise PYQs are pure gold. Knowing which topics have 70% recurring weightage helped me prioritize my studies between my job hours.&quot;
                        </p>
                        <div className="mt-4 pt-3 border-t border-slate-100">
                            <div className="font-bold text-slate-900 text-sm">Priyanka M.</div>
                            <div className="text-xs text-blue-600">SSC JE Grade 1</div>
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                        <div className="flex text-amber-400 mb-2">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-amber-400" />
                            ))}
                        </div>
                        <p className="text-slate-600 text-xs sm:text-sm leading-relaxed italic">
                            &quot;The dynamic upgrade calculator is so student-friendly. Since I already had the e-notes, I got the remaining 3 items for just ₹399. Best investment ever.&quot;
                        </p>
                        <div className="mt-4 pt-3 border-t border-slate-100">
                            <div className="font-bold text-slate-900 text-sm">Karthik R.</div>
                            <div className="text-xs text-blue-600">TRB Polytechnic Aspirant</div>
                        </div>
                    </div>
                </div>
            </section>

            {/* FAQ Section */}
            <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
                <div className="text-center max-w-2xl mx-auto mb-8">
                    <span className="text-blue-600 text-xs font-bold uppercase tracking-wider">
                        Got Doubts?
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                        Frequently Asked Questions
                    </h2>
                </div>

                <div className="space-y-3">
                    {faqs.map((faq, idx) => (
                        <div
                            key={idx}
                            className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm"
                        >
                            <button
                                type="button"
                                onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                                className="w-full text-left p-4 sm:p-5 flex items-center justify-between font-bold text-slate-900 text-sm sm:text-base"
                            >
                                <span>{faq.q}</span>
                                <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${activeFaq === idx ? 'rotate-180 text-blue-600' : ''}`} />
                            </button>
                            {activeFaq === idx && (
                                <div className="px-5 pb-5 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                                    {faq.a}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </section>

            {/* Final Sticky Mobile CTA Bar */}
            <div className="sticky bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3.5 sm:hidden shadow-2xl z-40 flex items-center justify-between">
                <div>
                    <div className="text-[10px] text-slate-500 font-semibold uppercase">4-in-1 Complete Kit</div>
                    <div className="flex items-baseline gap-1.5">
                        <span className="text-xl font-black text-slate-900">₹{pricing.final}</span>
                        <span className="text-xs text-slate-400 line-through">₹{pricing.original}</span>
                    </div>
                </div>
                <button
                    onClick={handleCheckout}
                    className="bg-blue-600 active:bg-blue-700 text-white font-bold text-xs py-2.5 px-5 rounded-xl shadow-md flex items-center gap-1.5"
                >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Get Prep Kit</span>
                </button>
            </div>
        </div>
    );
}
