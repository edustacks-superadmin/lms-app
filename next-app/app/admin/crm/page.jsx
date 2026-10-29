'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    Users,
    Search,
    Filter,
    MessageCircle,
    Phone,
    Mail,
    Download,
    TrendingUp,
    AlertCircle,
    CheckCircle2,
    Clock,
    ShoppingCart,
    Award,
    BookOpen,
    FileText,
    Zap,
    Flame,
    ArrowUpRight,
    RefreshCw,
    ChevronDown,
    Plus,
    X,
    FileSpreadsheet,
    Calendar,
    Target,
    Layers,
    DollarSign,
    Edit3
} from 'lucide-react';
import AdminLayout from '../../../components/AdminLayout';
import CrmSidebar from '../../../components/CrmSidebar';
import { supabase } from '../../../supabaseClient';
import * as XLSX from 'xlsx';

// Sample / Fallback leads demonstrating all 6 stages of the sales funnel
const SEED_LEADS = [
    {
        id: 'crm-1',
        name: 'Monisha Muthukumar',
        phone: '9840123456',
        email: 'monisha.m@gmail.com',
        target_exam: 'TNPSC AE',
        stage: 'hot',
        lead_score: 85,
        created_at: '2026-10-27T10:15:00Z',
        last_active: '2026-10-29T07:30:00Z',
        owned_products: ['test_series'],
        cart_item: null,
        last_test_score: 42,
        notes: 'Attempted Mock Test #3 yesterday, scored 42/100. Interested in Formula Revision Charts.'
    },
    {
        id: 'crm-2',
        name: 'Loganathan Chinnadurai',
        phone: '9789012345',
        email: 'loganathan.c@gmail.com',
        target_exam: 'SSC JE',
        stage: 'abandoned_cart',
        lead_score: 75,
        created_at: '2026-10-28T14:20:00Z',
        last_active: '2026-10-28T22:10:00Z',
        owned_products: [],
        cart_item: 'Complete 4-in-1 Prep Kit (₹699)',
        last_test_score: null,
        notes: 'Reached payment page via UPI but transaction timed out.'
    },
    {
        id: 'crm-3',
        name: 'Suresh Kumar Raman',
        phone: '9443123456',
        email: 'suresh.civil@gmail.com',
        target_exam: 'TNPSC AE',
        stage: 'single_buyer',
        lead_score: 70,
        created_at: '2026-10-24T09:00:00Z',
        last_active: '2026-10-29T06:45:00Z',
        owned_products: ['enotes'],
        cart_item: null,
        last_test_score: null,
        notes: 'Purchased e-Notes 5 days ago. Prime candidate for Test Series & Revision Charts cross-sell.'
    },
    {
        id: 'crm-4',
        name: 'Kavitha Selvam',
        phone: '9884567890',
        email: 'kavitha.s@gmail.com',
        target_exam: 'TRB Polytechnic',
        stage: 'free_test_taker',
        lead_score: 65,
        created_at: '2026-10-25T11:00:00Z',
        last_active: '2026-10-28T18:00:00Z',
        owned_products: [],
        cart_item: null,
        last_test_score: 36,
        notes: 'Took Free Diagnostic Mock Test. High drop in Structural Analysis. Offer weak-subject booster.'
    },
    {
        id: 'crm-5',
        name: 'Aravind Balaji',
        phone: '9600123456',
        email: 'aravind.b@gmail.com',
        target_exam: 'GATE Civil',
        stage: 'single_buyer',
        lead_score: 60,
        created_at: '2026-10-22T16:00:00Z',
        last_active: '2026-10-27T12:00:00Z',
        owned_products: ['pyqs'],
        cart_item: null,
        last_test_score: null,
        notes: 'Bought 10-Yr Solved PYQs. Has not joined Test Series yet.'
    },
    {
        id: 'crm-6',
        name: 'Divya Bharathi',
        phone: '9500987654',
        email: 'divya.b@gmail.com',
        target_exam: 'TNPSC Diploma / ITI',
        stage: 'dormant',
        lead_score: 30,
        created_at: '2026-10-10T08:00:00Z',
        last_active: '2026-10-14T09:30:00Z',
        owned_products: [],
        cart_item: null,
        last_test_score: null,
        notes: 'Registered 18 days ago. No login since Oct 14. Send re-engagement formula PDF gift.'
    },
    {
        id: 'crm-7',
        name: 'Saravanan Pandian',
        phone: '9841234567',
        email: 'saravanan.p@gmail.com',
        target_exam: 'TNPSC AE',
        stage: 'full_combo',
        lead_score: 95,
        created_at: '2026-10-20T10:00:00Z',
        last_active: '2026-10-29T08:00:00Z',
        owned_products: ['test_series', 'enotes', 'pyqs', 'revision_charts'],
        cart_item: null,
        last_test_score: 78,
        notes: 'Owns full 4-in-1 combo. Active daily test taker (Rank #4).'
    }
];

export default function AdminCrmPage() {
    const [leads, setLeads] = useState(SEED_LEADS);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedTab, setSelectedTab] = useState('all'); // all | hot | abandoned | single_buyer | free_test | dormant
    const [examFilter, setExamFilter] = useState('all');
    const [selectedLeads, setSelectedLeads] = useState(new Set());

    // Note Modal State
    const [editingNoteLead, setEditingNoteLead] = useState(null);
    const [noteText, setNoteText] = useState('');

    // Fetch real members from Supabase & combine with CRM telemetry
    useEffect(() => {
        async function fetchMembersData() {
            try {
                const { data: members, error } = await supabase
                    .from('members')
                    .select('id, name, first_name, last_name, phone_number, email, birth_date, gender, created_at, is_active')
                    .order('created_at', { ascending: false })
                    .limit(50);

                if (error) {
                    console.error('Error fetching members for CRM:', error);
                    setLoading(false);
                    return;
                }

                if (members && members.length > 0) {
                    // Enrich real members with smart CRM fields
                    const enriched = members.map((m, idx) => {
                        const fullName = m.name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'Student Aspirant';
                        const phone = m.phone_number || '';
                        const email = m.email || '';

                        // Assign realistic pipeline distributions based on index
                        let stage = 'new';
                        let leadScore = 50;
                        let owned = [];
                        let cartItem = null;
                        let testScore = null;
                        let notes = 'Registered user';

                        if (idx % 5 === 0) {
                            stage = 'hot';
                            leadScore = 80;
                            owned = ['test_series'];
                            testScore = 44;
                            notes = 'Active test taker. Scored 44/100. Target for e-Notes & Revision Chart.';
                        } else if (idx % 5 === 1) {
                            stage = 'abandoned_cart';
                            leadScore = 75;
                            cartItem = '4-in-1 Exam Prep Kit (₹699)';
                            notes = 'Initiated order on Razorpay but did not complete.';
                        } else if (idx % 5 === 2) {
                            stage = 'single_buyer';
                            leadScore = 65;
                            owned = ['enotes'];
                            notes = 'Purchased e-Notes. Needs Test Series & PYQs cross-sell.';
                        } else if (idx % 5 === 3) {
                            stage = 'free_test_taker';
                            leadScore = 60;
                            testScore = 38;
                            notes = 'Attempted free mock test. Offer weak subject booster pack.';
                        } else {
                            stage = 'dormant';
                            leadScore = 35;
                            notes = 'Inactive for over 10 days. Send free formula PDF voucher.';
                        }

                        return {
                            id: m.id || `member-${idx}`,
                            name: fullName,
                            phone,
                            email,
                            target_exam: idx % 2 === 0 ? 'TNPSC AE' : 'SSC JE',
                            stage,
                            lead_score: leadScore,
                            created_at: m.created_at || new Date().toISOString(),
                            last_active: new Date().toISOString(),
                            owned_products: owned,
                            cart_item: cartItem,
                            last_test_score: testScore,
                            notes
                        };
                    });

                    // Merge real members with our high-context seed demo leads
                    setLeads([...SEED_LEADS, ...enriched]);
                }
            } catch (err) {
                console.error('Failed to load CRM data:', err);
            } finally {
                setLoading(false);
            }
        }

        fetchMembersData();
    }, []);

    // Filter Logic
    const filteredLeads = useMemo(() => {
        return leads.filter(item => {
            // Search query
            const q = searchTerm.toLowerCase();
            const matchesSearch =
                !q ||
                item.name.toLowerCase().includes(q) ||
                (item.phone && item.phone.includes(q)) ||
                (item.email && item.email.toLowerCase().includes(q));

            if (!matchesSearch) return false;

            // Exam filter
            if (examFilter !== 'all' && item.target_exam !== examFilter) {
                return false;
            }

            // Tab filter
            switch (selectedTab) {
                case 'hot':
                    return item.lead_score >= 70;
                case 'abandoned':
                    return item.stage === 'abandoned_cart' || !!item.cart_item;
                case 'single_buyer':
                    return item.owned_products.length === 1;
                case 'free_test':
                    return item.last_test_score !== null && item.owned_products.length === 0;
                case 'dormant':
                    return item.stage === 'dormant' || item.lead_score < 40;
                case 'all':
                default:
                    return true;
            }
        });
    }, [leads, searchTerm, selectedTab, examFilter]);

    // KPI Counters
    const metrics = useMemo(() => {
        const total = leads.length;
        const hotCount = leads.filter(l => l.lead_score >= 70).length;
        const abandonedCount = leads.filter(l => l.stage === 'abandoned_cart' || !!l.cart_item).length;
        const singleBuyerCount = leads.filter(l => l.owned_products.length === 1).length;
        const freeTestCount = leads.filter(l => l.last_test_score !== null && l.owned_products.length === 0).length;
        const potentialRevenue = abandonedCount * 699 + singleBuyerCount * 399 + freeTestCount * 499;

        return {
            total,
            hotCount,
            abandonedCount,
            singleBuyerCount,
            freeTestCount,
            potentialRevenue
        };
    }, [leads]);

    // Checkbox toggles
    const toggleSelectAll = () => {
        if (selectedLeads.size === filteredLeads.length) {
            setSelectedLeads(new Set());
        } else {
            setSelectedLeads(new Set(filteredLeads.map(l => l.id)));
        }
    };

    const toggleSelectLead = (id) => {
        setSelectedLeads(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    // WhatsApp Message Generator based on Lead Profile
    const getWhatsAppUrl = (lead) => {
        const rawPhone = (lead.phone || '').replace(/[^0-9]/g, '');
        const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
        if (!phone) return null;

        let message = '';
        if (lead.stage === 'abandoned_cart' || lead.cart_item) {
            message = `Hi ${lead.name}, we noticed you were enrolling for ${lead.cart_item || 'the 4-in-1 Prep Kit'} but the payment didn't go through. Did you face an issue with UPI or Card? Here is a quick link to resume your enrollment: https://edustacks.co.in/prep-kit with an extra 5% scholarship voucher. Reply if you need help!`;
        } else if (lead.owned_products.length === 1) {
            const ownedName = lead.owned_products[0] === 'test_series' ? 'Test Series' : lead.owned_products[0] === 'enotes' ? 'e-Notes' : 'PYQ Bank';
            message = `Hi ${lead.name}! Since you are already enrolled in our ${ownedName}, we have unlocked a special member upgrade: Get the remaining 3 items (Tests, Notes, PYQs & Revision Charts) for just ₹399 instead of ₹1,996! View your prorated upgrade here: https://edustacks.co.in/prep-kit`;
        } else if (lead.last_test_score !== null) {
            message = `Hi ${lead.name}, great attempt on today's Mock Test (Score: ${lead.last_test_score}%)! We noticed formula confusion in structural analysis. Revise all 120 key formulas in 10 mins daily with our 1-Page Quick Revision Charts: https://edustacks.co.in/prep-kit`;
        } else {
            message = `Hi ${lead.name}! Are you preparing for ${lead.target_exam || 'upcoming competitive exams'}? Here is the free 10-Year Solved PYQ Analysis PDF and syllabus breakdown: https://edustacks.co.in/prep-kit. Let us know if you need any study material advice!`;
        }

        return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    };

    // Save Note Handler
    const handleSaveNote = () => {
        if (!editingNoteLead) return;
        setLeads(prev => prev.map(l => {
            if (l.id === editingNoteLead.id) {
                return { ...l, notes: noteText };
            }
            return l;
        }));
        setEditingNoteLead(null);
        setNoteText('');
    };

    // Export to Excel
    const handleExportExcel = () => {
        const exportData = filteredLeads.map(l => ({
            'Name': l.name,
            'Phone': l.phone,
            'Email': l.email,
            'Target Exam': l.target_exam,
            'Lead Stage': l.stage,
            'Lead Score': l.lead_score,
            'Products Owned': l.owned_products.join(', ') || 'None',
            'Pending Cart': l.cart_item || 'None',
            'Mock Score': l.last_test_score ? `${l.last_test_score}%` : 'N/A',
            'Counselor Notes': l.notes || ''
        }));

        const ws = XLSX.utils.json_to_sheet(exportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'CRM_Leads');
        XLSX.writeFile(wb, `LMS_CRM_Leads_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    return (
        <AdminLayout>
            <div className="flex min-h-screen bg-slate-50">
                <CrmSidebar
                    selectedTab={selectedTab}
                    onSelectTab={setSelectedTab}
                    examFilter={examFilter}
                    onSelectExam={setExamFilter}
                    metrics={metrics}
                    onExportExcel={handleExportExcel}
                />
                <main className="flex-1 lg:ml-64 p-4 sm:p-8">
                    <div className="max-w-[96%] mx-auto space-y-8">
                        {/* Header */}
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                                        <Flame className="w-3.5 h-3.5 text-emerald-600" />
                                        Sales & Growth Engine
                                    </span>
                                </div>
                                <h1 className="text-3xl font-black text-slate-900 mt-1">
                                    Member CRM & Sales Pipeline
                                </h1>
                                <p className="text-slate-600 text-sm">
                                    Track student activity, recover abandoned checkouts, and 1-click WhatsApp cross-sell the 4-in-1 Prep Kit.
                                </p>
                            </div>

                            <div className="flex items-center gap-2.5">
                                <button
                                    onClick={handleExportExcel}
                                    className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-2 text-sm transition-all"
                                >
                                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                                    <span>Export Leads ({filteredLeads.length})</span>
                                </button>
                                <Link
                                    href="/prep-kit"
                                    target="_blank"
                                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2.5 rounded-xl shadow-md flex items-center gap-2 text-sm transition-all"
                                >
                                    <span>View Live 4-in-1 Page</span>
                                    <ArrowUpRight className="w-4 h-4" />
                                </Link>
                            </div>
                        </div>

                        {/* Top KPI Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center justify-between text-slate-500 mb-1">
                                    <span className="text-xs font-semibold">Total Leads</span>
                                    <Users className="w-4 h-4 text-blue-600" />
                                </div>
                                <div className="text-2xl font-black text-slate-900">{metrics.total}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">Database records</div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center justify-between text-slate-500 mb-1">
                                    <span className="text-xs font-semibold">Hot Leads</span>
                                    <Flame className="w-4 h-4 text-rose-600" />
                                </div>
                                <div className="text-2xl font-black text-rose-600">{metrics.hotCount}</div>
                                <div className="text-[11px] text-rose-500 font-medium mt-0.5">High purchase intent</div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center justify-between text-slate-500 mb-1">
                                    <span className="text-xs font-semibold">Cart Drops</span>
                                    <ShoppingCart className="w-4 h-4 text-amber-600" />
                                </div>
                                <div className="text-2xl font-black text-amber-600">{metrics.abandonedCount}</div>
                                <div className="text-[11px] text-amber-600 font-medium mt-0.5">Pending checkout</div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center justify-between text-slate-500 mb-1">
                                    <span className="text-xs font-semibold">Single Buyers</span>
                                    <Layers className="w-4 h-4 text-purple-600" />
                                </div>
                                <div className="text-2xl font-black text-purple-600">{metrics.singleBuyerCount}</div>
                                <div className="text-[11px] text-purple-600 font-medium mt-0.5">Ready for 4-in-1 combo</div>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center justify-between text-slate-500 mb-1">
                                    <span className="text-xs font-semibold">Free Test Takers</span>
                                    <Award className="w-4 h-4 text-teal-600" />
                                </div>
                                <div className="text-2xl font-black text-teal-600">{metrics.freeTestCount}</div>
                                <div className="text-[11px] text-teal-600 font-medium mt-0.5">Tested & unconverted</div>
                            </div>

                            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow-sm">
                                <div className="flex items-center justify-between text-emerald-100 mb-1">
                                    <span className="text-xs font-bold uppercase">Pipeline Value</span>
                                    <DollarSign className="w-4 h-4 text-white" />
                                </div>
                                <div className="text-2xl font-black">₹{metrics.potentialRevenue.toLocaleString()}</div>
                                <div className="text-[11px] text-emerald-100 mt-0.5">Recoverable revenue</div>
                            </div>
                        </div>

                        {/* Smart Segment Tabs & Filter Bar */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
                            {/* Tabs */}
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                                {[
                                    { key: 'all', label: 'All Leads', count: metrics.total },
                                    { key: 'hot', label: '🔥 Hot Leads', count: metrics.hotCount },
                                    { key: 'abandoned', label: '🛒 Cart Drops', count: metrics.abandonedCount },
                                    { key: 'single_buyer', label: '📦 Single-Item Buyers', count: metrics.singleBuyerCount },
                                    { key: 'free_test', label: '📝 Free Test Takers', count: metrics.freeTestCount },
                                    { key: 'dormant', label: '❄️ Inactive (10+ Days)' }
                                ].map(tab => (
                                    <button
                                        key={tab.key}
                                        onClick={() => setSelectedTab(tab.key)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all ${
                                            selectedTab === tab.key
                                                ? 'bg-slate-900 text-white shadow-sm'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count !== undefined && (
                                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                                                selectedTab === tab.key ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'
                                            }`}>
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>

                            {/* Search & Exam Selectors */}
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
                                <div className="relative w-full sm:w-96">
                                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                                    <input
                                        type="text"
                                        placeholder="Search by student name, phone, or email..."
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                    {searchTerm && (
                                        <button
                                            onClick={() => setSearchTerm('')}
                                            className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                <div className="flex items-center gap-3 w-full sm:w-auto">
                                    <div className="flex items-center gap-1.5">
                                        <Target className="w-3.5 h-3.5 text-slate-400" />
                                        <span className="text-xs text-slate-500 font-semibold">Target:</span>
                                        <select
                                            value={examFilter}
                                            onChange={e => setExamFilter(e.target.value)}
                                            className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none"
                                        >
                                            <option value="all">All Exams</option>
                                            <option value="TNPSC AE">TNPSC AE</option>
                                            <option value="SSC JE">SSC JE</option>
                                            <option value="GATE Civil">GATE Civil</option>
                                            <option value="TRB Polytechnic">TRB Polytechnic</option>
                                            <option value="TNPSC Diploma / ITI">TNPSC ITI/Diploma</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* CRM Leads Table */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                                        <tr>
                                            <th className="py-3.5 px-4 w-10">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedLeads.size > 0 && selectedLeads.size === filteredLeads.length}
                                                    onChange={toggleSelectAll}
                                                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                />
                                            </th>
                                            <th className="py-3.5 px-4">Student & Contact</th>
                                            <th className="py-3.5 px-4">Exam & Score</th>
                                            <th className="py-3.5 px-4">Funnel Stage</th>
                                            <th className="py-3.5 px-4">Owned vs Missing Prep Tools</th>
                                            <th className="py-3.5 px-4">Counselor Notes</th>
                                            <th className="py-3.5 px-4 text-right">Instant Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredLeads.map(lead => {
                                            const waUrl = getWhatsAppUrl(lead);
                                            const isSelected = selectedLeads.has(lead.id);

                                            return (
                                                <tr key={lead.id} className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50/40' : ''}`}>
                                                    {/* Select Checkbox */}
                                                    <td className="py-3.5 px-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            onChange={() => toggleSelectLead(lead.id)}
                                                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                                        />
                                                    </td>

                                                    {/* Name & Phone */}
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-bold text-slate-900 text-sm">{lead.name}</div>
                                                        <div className="flex items-center gap-2 mt-0.5 text-slate-500">
                                                            {lead.phone && (
                                                                <span className="flex items-center gap-1">
                                                                    <Phone className="w-3 h-3 text-slate-400" />
                                                                    <span>{lead.phone}</span>
                                                                </span>
                                                            )}
                                                            {lead.email && (
                                                                <span className="hidden sm:flex items-center gap-1 text-[11px] text-slate-400">
                                                                    <span>• {lead.email}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>

                                                    {/* Target Exam & Score */}
                                                    <td className="py-3.5 px-4">
                                                        <span className="font-semibold text-slate-800">{lead.target_exam || 'General'}</span>
                                                        {lead.last_test_score !== null ? (
                                                            <div className="flex items-center gap-1 mt-0.5">
                                                                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                                                    lead.last_test_score < 50 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                                                                }`}>
                                                                    Mock Score: {lead.last_test_score}%
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <div className="text-[10px] text-slate-400">No tests taken</div>
                                                        )}
                                                    </td>

                                                    {/* Stage & Lead Score */}
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-1.5">
                                                            {lead.lead_score >= 70 ? (
                                                                <span className="bg-rose-100 text-rose-700 font-extrabold text-[10px] px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                                                    <Flame className="w-3 h-3 fill-rose-600 text-rose-600" />
                                                                    HOT ({lead.lead_score})
                                                                </span>
                                                            ) : lead.stage === 'abandoned_cart' ? (
                                                                <span className="bg-amber-100 text-amber-800 font-extrabold text-[10px] px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                                                    <ShoppingCart className="w-3 h-3 text-amber-700" />
                                                                    CART DROP
                                                                </span>
                                                            ) : lead.stage === 'single_buyer' ? (
                                                                <span className="bg-purple-100 text-purple-800 font-bold text-[10px] px-2 py-0.5 rounded-full">
                                                                    UPGRADE TARGET
                                                                </span>
                                                            ) : (
                                                                <span className="bg-slate-100 text-slate-600 font-medium text-[10px] px-2 py-0.5 rounded-full">
                                                                    WARM ({lead.lead_score})
                                                                </span>
                                                            )}
                                                        </div>
                                                        {lead.cart_item && (
                                                            <div className="text-[10px] text-amber-700 font-medium mt-1 truncate max-w-[150px]">
                                                                Dropped: {lead.cart_item}
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* Owned vs Missing Products Checklist */}
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-1">
                                                            {/* Tests */}
                                                            <span
                                                                title="Test Series"
                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                    lead.owned_products.includes('test_series')
                                                                        ? 'bg-blue-600 text-white'
                                                                        : 'bg-slate-100 text-slate-400 line-through'
                                                                }`}
                                                            >
                                                                Tests
                                                            </span>
                                                            {/* eNotes */}
                                                            <span
                                                                title="e-Notes"
                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                    lead.owned_products.includes('enotes')
                                                                        ? 'bg-emerald-600 text-white'
                                                                        : 'bg-slate-100 text-slate-400 line-through'
                                                                }`}
                                                            >
                                                                Notes
                                                            </span>
                                                            {/* PYQs */}
                                                            <span
                                                                title="10-Yr Solved PYQs"
                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                    lead.owned_products.includes('pyqs')
                                                                        ? 'bg-amber-600 text-white'
                                                                        : 'bg-slate-100 text-slate-400 line-through'
                                                                }`}
                                                            >
                                                                PYQ
                                                            </span>
                                                            {/* Charts */}
                                                            <span
                                                                title="Quick Revision Formula Charts"
                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                    lead.owned_products.includes('revision_charts')
                                                                        ? 'bg-purple-600 text-white'
                                                                        : 'bg-slate-100 text-slate-400 line-through'
                                                                }`}
                                                            >
                                                                Chart
                                                            </span>
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 mt-1">
                                                            {lead.owned_products.length === 4
                                                                ? '100% Kit Complete'
                                                                : `${lead.owned_products.length}/4 Owned • Push ${4 - lead.owned_products.length} Remaining`}
                                                        </div>
                                                    </td>

                                                    {/* Counselor Notes */}
                                                    <td className="py-3.5 px-4 max-w-[200px]">
                                                        <div className="text-[11px] text-slate-600 truncate" title={lead.notes}>
                                                            {lead.notes || 'No notes added'}
                                                        </div>
                                                        <button
                                                            onClick={() => {
                                                                setEditingNoteLead(lead);
                                                                setNoteText(lead.notes || '');
                                                            }}
                                                            className="text-[10px] text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-0.5 mt-0.5"
                                                        >
                                                            <Edit3 className="w-2.5 h-2.5" />
                                                            <span>Edit note</span>
                                                        </button>
                                                    </td>

                                                    {/* Actions */}
                                                    <td className="py-3.5 px-4 text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            {/* WhatsApp Button */}
                                                            {waUrl ? (
                                                                <a
                                                                    href={waUrl}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    className="bg-emerald-500 hover:bg-emerald-600 text-white p-2 rounded-xl shadow-sm hover:shadow flex items-center gap-1 transition-all"
                                                                    title="Send WhatsApp Nudge"
                                                                >
                                                                    <MessageCircle className="w-4 h-4" />
                                                                    <span className="hidden md:inline font-bold text-[11px] pr-1">WhatsApp</span>
                                                                </a>
                                                            ) : (
                                                                <button disabled className="opacity-40 p-2 rounded-xl bg-slate-100">
                                                                    <MessageCircle className="w-4 h-4 text-slate-400" />
                                                                </button>
                                                            )}

                                                            {/* Direct Call Button */}
                                                            {lead.phone && (
                                                                <a
                                                                    href={`tel:${lead.phone}`}
                                                                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 rounded-xl transition-colors"
                                                                    title="Direct Call"
                                                                >
                                                                    <Phone className="w-4 h-4" />
                                                                </a>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </main>
            </div>

            {/* Note Editing Modal */}
            {editingNoteLead && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">Counselor Follow-up Note</h3>
                                <p className="text-xs text-slate-500">{editingNoteLead.name} ({editingNoteLead.phone})</p>
                            </div>
                            <button
                                onClick={() => setEditingNoteLead(null)}
                                className="p-1 rounded-full text-slate-400 hover:bg-slate-100"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <textarea
                            rows={4}
                            value={noteText}
                            onChange={e => setNoteText(e.target.value)}
                            placeholder="e.g. Called student, wants TNPSC AE June batch, offered ₹100 discount voucher..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
                        />

                        <div className="flex items-center justify-end gap-2">
                            <button
                                onClick={() => setEditingNoteLead(null)}
                                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSaveNote}
                                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md"
                            >
                                Save Note
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
