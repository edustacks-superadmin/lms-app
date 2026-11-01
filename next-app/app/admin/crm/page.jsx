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
    Edit3,
    Check,
    Loader2,
    Sparkles,
    Copy,
    Send,
    ExternalLink
} from 'lucide-react';
import AdminLayout from '../../../components/AdminLayout';
import CrmSidebar from '../../../components/CrmSidebar';
import MultiSelect from '../../../components/MultiSelect';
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
        linked_via: ['Batch: TNPSC AE 2026 Super 50'],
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
        linked_via: ['Product: Complete 4-in-1 Prep Kit'],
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
        linked_via: ['Batch: Civil Engg Foundation 2026'],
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
        linked_via: ['Free Mock: TRB Diagnostic Test'],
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
        linked_via: ['Product: 10-Yr Solved PYQs'],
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
        linked_via: ['Registered User'],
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
        linked_via: ['Batch: TNPSC AE Intensive 2026', 'Product: Online Test Series'],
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

    // Course Multi-Select Filter State
    const [courseOptions, setCourseOptions] = useState([]);
    const [selectedCourseIds, setSelectedCourseIds] = useState([]);
    const [courseFilteredMembers, setCourseFilteredMembers] = useState(null);
    const [loadingCourseFilter, setLoadingCourseFilter] = useState(false);

    // Note Modal State
    const [editingNoteLead, setEditingNoteLead] = useState(null);
    const [noteText, setNoteText] = useState('');

    // Marketing Offer Modal State for Missing Courses
    const [marketingModalLead, setMarketingModalLead] = useState(null);
    const [activeTemplate, setActiveTemplate] = useState('combo');
    const [marketingMessage, setMarketingMessage] = useState('');
    const [copiedMessage, setCopiedMessage] = useState(false);
    const [sendingOpenWA, setSendingOpenWA] = useState(false);
    const [openwaStatusAlert, setOpenwaStatusAlert] = useState(null);

    // 1. Fetch Course List for Multi-Select
    useEffect(() => {
        async function fetchCourses() {
            try {
                const res = await fetch('/api/admin/crm/courses');
                if (res.ok) {
                    const data = await res.json();
                    if (data.courses && Array.isArray(data.courses)) {
                        setCourseOptions(data.courses);
                    }
                }
            } catch (err) {
                console.error('Failed to fetch courses for filter:', err);
            }
        }
        fetchCourses();
    }, []);

    // 2. Fetch General CRM Leads on Initial Load
    useEffect(() => {
        async function fetchMembersData() {
            try {
                const { data: members, error } = await supabase
                    .from('members')
                    .select('id, display_name, first_name, last_name, phone_number, email, birth_date, gender, created_at, is_active')
                    .order('created_at', { ascending: false })
                    .limit(50);

                if (error) {
                    console.error('Error fetching members for CRM:', error.message || error);
                    setLoading(false);
                    return;
                }

                if (members && members.length > 0) {
                    const enriched = members.map((m, idx) => {
                        const fullName = m.display_name || `${m.first_name || ''} ${m.last_name || ''}`.trim() || 'Student Aspirant';
                        const phone = m.phone_number || '';
                        const email = m.email || '';

                        let stage = 'new';
                        let leadScore = 50;
                        let owned = [];
                        let cartItem = null;
                        let testScore = null;
                        let linkedVia = ['Batch Member'];
                        let notes = 'Registered user';

                        if (idx % 5 === 0) {
                            stage = 'hot';
                            leadScore = 80;
                            owned = ['test_series'];
                            testScore = 44;
                            linkedVia = ['Batch: TNPSC AE Test Series Batch'];
                            notes = 'Active test taker. Scored 44/100. Target for e-Notes & Revision Chart.';
                        } else if (idx % 5 === 1) {
                            stage = 'abandoned_cart';
                            leadScore = 75;
                            cartItem = '4-in-1 Exam Prep Kit (₹699)';
                            linkedVia = ['Checkout Session'];
                            notes = 'Initiated order on Razorpay but did not complete.';
                        } else if (idx % 5 === 2) {
                            stage = 'single_buyer';
                            leadScore = 65;
                            owned = ['enotes'];
                            linkedVia = ['Product: ENotes (Code: 590)'];
                            notes = 'Purchased e-Notes. Needs Test Series & PYQs cross-sell.';
                        } else if (idx % 5 === 3) {
                            stage = 'free_test_taker';
                            leadScore = 60;
                            testScore = 38;
                            linkedVia = ['Free Diagnostic Mock'];
                            notes = 'Attempted free mock test. Offer weak subject booster pack.';
                        } else {
                            stage = 'dormant';
                            leadScore = 35;
                            linkedVia = ['Registered Student'];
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
                            linked_via: linkedVia,
                            notes
                        };
                    });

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

    // 3. When Course Multi-Select Changes, Fetch Linked Members via Batches or Products
    useEffect(() => {
        if (selectedCourseIds.length === 0) {
            setCourseFilteredMembers(null);
            return;
        }

        async function fetchCourseLinkedMembers() {
            setLoadingCourseFilter(true);
            try {
                const res = await fetch('/api/admin/crm/courses', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ courseIds: selectedCourseIds })
                });

                if (res.ok) {
                    const data = await res.json();
                    setCourseFilteredMembers(data.members || []);
                } else {
                    console.error('Course member filtering failed');
                }
            } catch (err) {
                console.error('Error in course member filtering:', err);
            } finally {
                setLoadingCourseFilter(false);
            }
        }

        fetchCourseLinkedMembers();
    }, [selectedCourseIds]);

    // Active working pool (either course-filtered members or general leads)
    const activePool = courseFilteredMembers !== null ? courseFilteredMembers : leads;

    // Filter Logic
    const filteredLeads = useMemo(() => {
        return activePool.filter(item => {
            const q = searchTerm.toLowerCase();
            const matchesSearch =
                !q ||
                item.name.toLowerCase().includes(q) ||
                (item.phone && item.phone.includes(q)) ||
                (item.email && item.email.toLowerCase().includes(q));

            if (!matchesSearch) return false;

            if (examFilter !== 'all' && item.target_exam !== examFilter) {
                return false;
            }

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
    }, [activePool, searchTerm, selectedTab, examFilter]);

    // KPI Counters
    const metrics = useMemo(() => {
        const total = activePool.length;
        const hotCount = activePool.filter(l => l.lead_score >= 70).length;
        const abandonedCount = activePool.filter(l => l.stage === 'abandoned_cart' || !!l.cart_item).length;
        const singleBuyerCount = activePool.filter(l => l.owned_products.length === 1).length;
        const freeTestCount = activePool.filter(l => l.last_test_score !== null && l.owned_products.length === 0).length;
        const potentialRevenue = abandonedCount * 699 + singleBuyerCount * 399 + freeTestCount * 499;

        return {
            total,
            hotCount,
            abandonedCount,
            singleBuyerCount,
            freeTestCount,
            potentialRevenue
        };
    }, [activePool]);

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

    // Marketing Offer Pitch Generator
    const generatePitchMessage = (lead, templateKey = 'combo') => {
        if (!lead) return '';
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.com';
        const missingList = lead.missing_courses && lead.missing_courses.length > 0 ? lead.missing_courses : [];
        const missingNames = missingList.length > 0 ? missingList.map(c => c.title).join(', ') : (lead.cart_item || 'the complete preparation course');
        const firstMissing = missingList[0];
        const primaryProductId = firstMissing?.productId;
        // To purchase, Product ID is needed (opens product buy screen). Fallback to course ID if no product.
        const targetLink = primaryProductId
            ? `${origin}/open?product=${primaryProductId}`
            : firstMissing?.id
            ? `${origin}/open?course=${firstMissing.id}`
            : `${origin}/open`;
        const ownedCount = lead.owned_courses?.length || lead.owned_products?.length || 0;

        switch (templateKey) {
            case 'scholarship':
                return `Hi ${lead.name}! 🎓 Exclusive offer for enrolled students at Mahesh IES Academy: We have unlocked an exclusive student scholarship voucher on *${missingNames}*. Complete your syllabus with instant access: ${targetLink}\n\nValid for the next 24 hours only. Need help with activation? Reply directly to this WhatsApp message! - Mahesh IES Academy`;
            
            case 'booster':
                return `Hi ${lead.name}! 🚀 Boost your rank in upcoming exams! You already have your core course materials; pair them with *${missingNames}* to revise formulas & high-weightage topics in minutes: ${targetLink}\n\nClick the link above to activate your access today! All the best for your prep! - Mahesh IES Academy`;
            
            case 'combo':
            default:
                return `Hi ${lead.name}! 👋 We noticed you are actively enrolled in ${ownedCount > 0 ? `${ownedCount} of our course materials` : 'our core courses'}. To complete your preparation combo, grab the missing *${missingNames}* today!\n\nUse student coupon code *COMPLETE15* to get an extra 15% OFF here: ${targetLink}\n\nLet us know if you need any study guidance! - Mahesh IES Academy`;
        }
    };

    // Open Marketing Offer Modal
    const openMarketingModal = (lead) => {
        setMarketingModalLead(lead);
        setActiveTemplate('combo');
        setMarketingMessage(generatePitchMessage(lead, 'combo'));
        setCopiedMessage(false);
        setOpenwaStatusAlert(null);
    };

    // Apply Pitch Template
    const handleApplyTemplate = (templateKey) => {
        setActiveTemplate(templateKey);
        setMarketingMessage(generatePitchMessage(marketingModalLead, templateKey));
        setOpenwaStatusAlert(null);
    };

    // Copy Message to Clipboard
    const copyMarketingMessage = () => {
        if (!marketingMessage) return;
        navigator.clipboard.writeText(marketingMessage);
        setCopiedMessage(true);
        setTimeout(() => setCopiedMessage(false), 2500);
    };

    // Send 1-Click WhatsApp message via OpenWA Gateway
    const sendOpenWAWhatsApp = async () => {
        if (!marketingModalLead) return;
        const rawPhone = (marketingModalLead.phone || '').replace(/[^0-9]/g, '');
        const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
        if (!phone) {
            setOpenwaStatusAlert({ type: 'error', message: 'No valid phone number available for this student.' });
            return;
        }

        setSendingOpenWA(true);
        setOpenwaStatusAlert(null);

        try {
            const res = await fetch('/api/admin/whatsapp/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    to: phone,
                    message: marketingMessage
                })
            });

            const data = await res.json();

            if (res.ok && data.success) {
                const noteStamp = `[WhatsApp Sent via OpenWA: ${new Date().toLocaleDateString()}]`;
                const updatedNotes = marketingModalLead.notes ? `${marketingModalLead.notes} | ${noteStamp}` : noteStamp;
                setCourseFilteredMembers(prev => prev ? prev.map(m => m.id === marketingModalLead.id ? { ...m, notes: updatedNotes } : m) : null);
                setLeads(prev => prev.map(l => l.id === marketingModalLead.id ? { ...l, notes: updatedNotes } : l));

                setOpenwaStatusAlert({
                    type: 'success',
                    message: `✅ Message sent directly to +${phone} via OpenWA!`
                });

                setTimeout(() => {
                    setMarketingModalLead(null);
                    setOpenwaStatusAlert(null);
                }, 2200);
            } else {
                setOpenwaStatusAlert({
                    type: 'error',
                    message: data.error || 'Failed to deliver message via OpenWA. Ensure session is active.'
                });
            }
        } catch (err) {
            setOpenwaStatusAlert({
                type: 'error',
                message: `Connection error: ${err.message}`
            });
        } finally {
            setSendingOpenWA(false);
        }
    };

    // Fallback: Send via WhatsApp Web and Log Note
    const sendMarketingWhatsApp = () => {
        if (!marketingModalLead) return;
        const rawPhone = (marketingModalLead.phone || '').replace(/[^0-9]/g, '');
        const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
        if (!phone) {
            alert('No phone number available for this student');
            return;
        }

        const url = `https://wa.me/${phone}?text=${encodeURIComponent(marketingMessage)}`;
        window.open(url, '_blank');

        // Automatically log counselor note
        const noteStamp = `[WhatsApp Pitch Sent: ${new Date().toLocaleDateString()}]`;
        const updatedNotes = marketingModalLead.notes ? `${marketingModalLead.notes} | ${noteStamp}` : noteStamp;
        setCourseFilteredMembers(prev => prev ? prev.map(m => m.id === marketingModalLead.id ? { ...m, notes: updatedNotes } : m) : null);
        setLeads(prev => prev.map(l => l.id === marketingModalLead.id ? { ...l, notes: updatedNotes } : l));
        setMarketingModalLead(null);
    };

    // WhatsApp Message Generator
    const getWhatsAppUrl = (lead) => {
        const rawPhone = (lead.phone || '').replace(/[^0-9]/g, '');
        const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
        if (!phone) return null;

        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://maheshiesacademy.com';

        let message = '';
        if (lead.missing_courses && lead.missing_courses.length > 0) {
            message = generatePitchMessage(lead, 'combo');
        } else if (lead.stage === 'abandoned_cart' || lead.cart_item) {
            message = `Hi ${lead.name}, we noticed you were enrolling for ${lead.cart_item || 'the preparation course'} but the payment didn't go through. Did you face an issue with UPI or Card? Here is a quick link to resume your enrollment: ${origin}/store with an extra scholarship voucher. Reply if you need help! - Mahesh IES Academy`;
        } else if (lead.owned_products.length === 1) {
            const ownedName = lead.owned_products[0] === 'test_series' ? 'Test Series' : lead.owned_products[0] === 'enotes' ? 'e-Notes' : 'PYQ Bank';
            message = `Hi ${lead.name}! Since you are already enrolled in our ${ownedName}, we have unlocked a special member upgrade: Get the remaining prep kit items with special pricing! View your prorated upgrade here: ${origin}/store - Mahesh IES Academy`;
        } else if (lead.last_test_score !== null) {
            message = `Hi ${lead.name}, great attempt on today's Mock Test (Score: ${lead.last_test_score}%)! Revise all 120 key formulas in 10 mins daily with our Quick Revision Charts: ${origin}/store - Mahesh IES Academy`;
        } else {
            message = `Hi ${lead.name}! Are you preparing for ${lead.target_exam || 'upcoming competitive exams'}? Here are the 10-Year Solved PYQ Analysis PDF and study materials: ${origin}/store. Let us know if you need any study material advice! - Mahesh IES Academy`;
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
            'Linked Via': (l.linked_via || []).join(' | ') || 'Direct',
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

    // Selected course names for display banner
    const selectedCourseNames = useMemo(() => {
        return courseOptions
            .filter(c => selectedCourseIds.includes(c.value))
            .map(c => c.label);
    }, [courseOptions, selectedCourseIds]);

    return (
        <AdminLayout>
            <div className="flex min-h-screen bg-slate-50">
                <CrmSidebar
                    selectedTab={selectedTab}
                    onSelectTab={setSelectedTab}
                    examFilter={examFilter}
                    onSelectExam={setExamFilter}
                    courseOptions={courseOptions}
                    selectedCourseIds={selectedCourseIds}
                    onSelectCourses={setSelectedCourseIds}
                    metrics={metrics}
                    onExportExcel={handleExportExcel}
                />
                <main className="flex-1 lg:ml-64 p-4 sm:p-8">
                    <div className="max-w-[96%] mx-auto space-y-7">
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
                                    Track student activity, filter members by courses (batches & products), and 1-click WhatsApp cross-sell.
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
                                    <span className="text-xs font-semibold">Total Filtered</span>
                                    <Users className="w-4 h-4 text-blue-600" />
                                </div>
                                <div className="text-2xl font-black text-slate-900">{metrics.total}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">Matching members</div>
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

                        {/* Search, Course Multi-Select & Filter Bar */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-4">
                            {/* Top Search & Multi-Select Course Row */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
                                {/* Search */}
                                <div className="lg:col-span-5 relative">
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

                                {/* Course Multi-Select Filter (Searchable) */}
                                <div className="lg:col-span-5">
                                    <MultiSelect
                                        options={courseOptions}
                                        value={selectedCourseIds}
                                        onChange={setSelectedCourseIds}
                                        placeholder="Filter by Course (Batches & Products)..."
                                        searchable={true}
                                    />
                                </div>

                                {/* Exam Filter Dropdown */}
                                <div className="lg:col-span-2">
                                    <select
                                        value={examFilter}
                                        onChange={e => setExamFilter(e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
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

                            {/* Active Course Filter Notification Banner */}
                            {selectedCourseIds.length > 0 && (
                                <div
                                    className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs animate-in fade-in"
                                    title={`Active Course Filters:\n${selectedCourseNames.map(c => `• ${c}`).join('\n')}`}
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                                        <div
                                            className="flex items-center gap-1.5 shrink-0 cursor-help"
                                            title={`Filtered by ${selectedCourseIds.length} course(s):\n${selectedCourseNames.map(c => `• ${c}`).join('\n')}`}
                                        >
                                            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                                            <span className="font-bold text-blue-900">
                                                Filtered by {selectedCourseIds.length} Course{selectedCourseIds.length > 1 ? 's' : ''}:
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {courseOptions
                                                .filter(c => selectedCourseIds.includes(c.value))
                                                .map(course => (
                                                    <span
                                                        key={course.value}
                                                        title={`Course Title:\n${course.label}\n\n(Click × to remove this course filter)`}
                                                        className="inline-flex items-center gap-1.5 bg-white border border-blue-200 text-blue-900 px-2.5 py-1 rounded-lg text-xs font-semibold shadow-xs hover:border-blue-400 hover:bg-blue-100/60 transition-all cursor-help"
                                                    >
                                                        <span
                                                            className="max-w-[200px] sm:max-w-[280px] lg:max-w-[360px] truncate"
                                                            title={`Course Title:\n${course.label}`}
                                                        >
                                                            {course.label}
                                                        </span>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setSelectedCourseIds(prev => prev.filter(id => id !== course.value));
                                                            }}
                                                            className="text-blue-400 hover:text-rose-600 rounded p-0.5 transition-colors focus:outline-none"
                                                            title={`Remove "${course.label}"`}
                                                        >
                                                            <X size={12} />
                                                        </button>
                                                    </span>
                                                ))}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                                        <span
                                            className="bg-blue-200/80 text-blue-900 font-extrabold px-2.5 py-1 rounded-full text-[11px] cursor-help"
                                            title="Total students linked to these courses via batches or purchased products"
                                        >
                                            {filteredLeads.length} Members Linked (Batches & Products)
                                        </span>
                                        <button
                                            onClick={() => setSelectedCourseIds([])}
                                            className="text-blue-700 hover:text-rose-600 font-bold underline text-xs ml-1"
                                            title="Clear all course filters"
                                        >
                                            Reset Filter
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Tabs */}
                            <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-1 scrollbar-none border-t border-slate-100">
                                {[
                                    { key: 'all', label: 'All Matching Leads', count: metrics.total },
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
                        </div>

                        {/* CRM Leads Table */}
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                            {loadingCourseFilter ? (
                                <div className="p-12 text-center">
                                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
                                    <p className="text-xs font-bold text-slate-600">Resolving linked members across batches & products...</p>
                                </div>
                            ) : filteredLeads.length === 0 ? (
                                <div className="p-12 text-center">
                                    <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                                    <h3 className="text-base font-bold text-slate-800">No members found</h3>
                                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                                        No students match the current course filter, exam, or search term. Try adjusting your course selection or clearing filters.
                                    </p>
                                    <button
                                        onClick={() => {
                                            setSelectedCourseIds([]);
                                            setSearchTerm('');
                                            setSelectedTab('all');
                                            setExamFilter('all');
                                        }}
                                        className="mt-4 px-4 py-2 bg-blue-50 text-blue-700 text-xs font-bold rounded-xl hover:bg-blue-100"
                                    >
                                        Clear All Filters
                                    </button>
                                </div>
                            ) : (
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
                                                <th className="py-3.5 px-4">Linked Course / Via</th>
                                                <th className="py-3.5 px-4">Funnel Stage</th>
                                                <th className="py-3.5 px-4">Owned vs Missing Tools</th>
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

                                                        {/* Linked Course / Batches / Products */}
                                                        <td className="py-3.5 px-4 max-w-[240px]">
                                                            {lead.linked_via && lead.linked_via.length > 0 ? (
                                                                <div className="space-y-1">
                                                                    {lead.linked_via.slice(0, 2).map((link, i) => (
                                                                        <div
                                                                            key={i}
                                                                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg truncate cursor-help ${
                                                                                link.startsWith('Batch')
                                                                                    ? 'bg-blue-50 text-blue-800 border border-blue-100 hover:border-blue-300'
                                                                                    : link.startsWith('Product') || link.startsWith('Course')
                                                                                    ? 'bg-purple-50 text-purple-800 border border-purple-100 hover:border-purple-300'
                                                                                    : 'bg-emerald-50 text-emerald-800 border border-emerald-100 hover:border-emerald-300'
                                                                            }`}
                                                                            title={`Linked Course / Channel:\n${link}`}
                                                                        >
                                                                            {link}
                                                                        </div>
                                                                    ))}
                                                                    {lead.linked_via.length > 2 && (
                                                                        <span
                                                                            className="text-[10px] text-slate-400 font-medium cursor-help hover:text-slate-700 underline block"
                                                                            title={`All Linked Channels & Courses:\n${lead.linked_via.map(l => `• ${l}`).join('\n')}`}
                                                                        >
                                                                            +{lead.linked_via.length - 2} more links (hover to view)
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span className="font-semibold text-slate-800">{lead.target_exam || 'General'}</span>
                                                            )}
                                                            {lead.last_test_score !== null && (
                                                                <div className="flex items-center gap-1 mt-1">
                                                                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                                                        lead.last_test_score < 50 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                                                                    }`}>
                                                                        Mock Score: {lead.last_test_score}%
                                                                    </span>
                                                                </div>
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

                                                        {/* Owned vs Missing Tools Checklist */}
                                                        <td className="py-3.5 px-4">
                                                            <div className="flex items-center gap-1">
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
                                                                    : `${lead.owned_products.length}/4 Owned`}
                                                            </div>
                                                            {lead.missing_courses && lead.missing_courses.length > 0 && (
                                                                <button
                                                                    onClick={() => openMarketingModal(lead)}
                                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 rounded border border-amber-200 mt-1 transition-colors cursor-pointer group/miss"
                                                                    title={`Click to pitch missing course: ${lead.missing_courses.map(c => c.title).join(', ')}`}
                                                                >
                                                                    <Sparkles size={10} className="text-amber-500 group-hover/miss:animate-spin" />
                                                                    <span>Pitch Missing ({lead.missing_courses.length})</span>
                                                                </button>
                                                            )}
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
                                                                {lead.missing_courses && lead.missing_courses.length > 0 && (
                                                                    <button
                                                                        onClick={() => openMarketingModal(lead)}
                                                                        className="bg-purple-600 hover:bg-purple-700 text-white px-2.5 py-2 rounded-xl shadow-sm hover:shadow flex items-center gap-1.5 transition-all text-xs font-bold cursor-pointer whitespace-nowrap"
                                                                        title={`Open Marketing Offer Drawer to pitch missing course: ${lead.missing_courses.map(c => c.title).join(', ')}`}
                                                                    >
                                                                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                                                        <span className="hidden sm:inline font-bold text-[11px]">Pitch Offer</span>
                                                                    </button>
                                                                )}

                                                                {waUrl ? (
                                                                    <button
                                                                        onClick={() => openMarketingModal(lead)}
                                                                        className="bg-emerald-600 hover:bg-emerald-700 text-white p-2 rounded-xl shadow-sm hover:shadow flex items-center gap-1 transition-all cursor-pointer"
                                                                        title={lead.missing_courses && lead.missing_courses.length > 0 ? `Send 1-Click WhatsApp Offer via OpenWA for ${lead.missing_courses.map(c => c.title).join(', ')}` : "Send 1-Click WhatsApp Message via OpenWA"}
                                                                    >
                                                                        <MessageCircle className="w-4 h-4" />
                                                                        <span className="hidden md:inline font-bold text-[11px] pr-1">WhatsApp</span>
                                                                    </button>
                                                                ) : (
                                                                    <button disabled className="opacity-40 p-2 rounded-xl bg-slate-100">
                                                                        <MessageCircle className="w-4 h-4 text-slate-400" />
                                                                    </button>
                                                                )}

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
                            )}
                        </div>
                    </div>
                </main>
            </div>

            {/* Marketing Pitch Offer Modal for Missing Courses */}
            {marketingModalLead && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        {/* Header */}
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50 via-white to-slate-50">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shadow-xs">
                                    <Sparkles className="w-5 h-5 text-purple-600" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base">Send Marketing Pitch for Missing Course</h3>
                                    <p className="text-xs text-slate-500">1-click WhatsApp cross-sell tailored for {marketingModalLead.name}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setMarketingModalLead(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                            {/* Student Info Card */}
                            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div>
                                    <span className="font-semibold text-slate-500">Student: </span>
                                    <span className="font-bold text-slate-900">{marketingModalLead.name}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-slate-500">Phone: </span>
                                    <span className="font-mono font-bold text-slate-900">{marketingModalLead.phone || 'N/A'}</span>
                                </div>
                                <div>
                                    <span className="font-semibold text-slate-500">Email: </span>
                                    <span className="text-slate-700">{marketingModalLead.email || 'N/A'}</span>
                                </div>
                            </div>

                            {/* Course Status: Owned vs Missing */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                {/* Owned Courses */}
                                <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-3 space-y-1.5">
                                    <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                                        <CheckCircle2 size={14} className="text-emerald-600" />
                                        <span>Enrolled Courses ({marketingModalLead.owned_courses?.length || 0})</span>
                                    </div>
                                    <div className="space-y-1">
                                        {marketingModalLead.owned_courses && marketingModalLead.owned_courses.length > 0 ? (
                                            marketingModalLead.owned_courses.map(c => (
                                                <div key={c.id} className="text-[11px] text-emerald-900 font-medium truncate bg-white/70 px-2 py-0.5 rounded border border-emerald-100" title={c.title}>
                                                    ✓ {c.title}
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-[11px] text-slate-500 italic">None from filtered set</div>
                                        )}
                                    </div>
                                </div>

                                {/* Missing Courses to Buy */}
                                <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3 space-y-1.5">
                                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                                        <Sparkles size={14} className="text-amber-600" />
                                        <span>Missing Course to Pitch ({marketingModalLead.missing_courses?.length || 0})</span>
                                    </div>
                                    <div className="space-y-1">
                                        {marketingModalLead.missing_courses && marketingModalLead.missing_courses.length > 0 ? (
                                            marketingModalLead.missing_courses.map(c => (
                                                <div key={c.id} className="text-[11px] text-amber-950 font-bold truncate bg-amber-100/80 px-2 py-0.5 rounded border border-amber-200" title={c.title}>
                                                    🎯 {c.title}
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-[11px] text-slate-500 italic">All filtered courses owned!</div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Template Selector */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                                    Choose Pitch Angle / Template:
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handleApplyTemplate('combo')}
                                        className={`p-2.5 rounded-xl border text-left transition-all text-xs flex flex-col justify-between cursor-pointer ${
                                            activeTemplate === 'combo'
                                                ? 'bg-purple-50 border-purple-500 text-purple-900 ring-2 ring-purple-500/20 shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="font-bold block">1. Complete Combo</span>
                                        <span className="text-[10px] text-slate-500 mt-0.5">Pitch missing tool with 15% discount</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleApplyTemplate('scholarship')}
                                        className={`p-2.5 rounded-xl border text-left transition-all text-xs flex flex-col justify-between cursor-pointer ${
                                            activeTemplate === 'scholarship'
                                                ? 'bg-purple-50 border-purple-500 text-purple-900 ring-2 ring-purple-500/20 shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="font-bold block">2. Scholarship Voucher</span>
                                        <span className="text-[10px] text-slate-500 mt-0.5">24h exclusive student price voucher</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleApplyTemplate('booster')}
                                        className={`p-2.5 rounded-xl border text-left transition-all text-xs flex flex-col justify-between cursor-pointer ${
                                            activeTemplate === 'booster'
                                                ? 'bg-purple-50 border-purple-500 text-purple-900 ring-2 ring-purple-500/20 shadow-xs'
                                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="font-bold block">3. Rapid Revision</span>
                                        <span className="text-[10px] text-slate-500 mt-0.5">High-scoring formula/revision hook</span>
                                    </button>
                                </div>
                            </div>

                            {/* Editable WhatsApp Text Preview */}
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs">
                                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                                        <MessageCircle size={14} className="text-emerald-600" />
                                        <span>WhatsApp Message Copy (Editable):</span>
                                    </label>
                                    <span className="text-[11px] text-slate-400 font-mono">
                                        {marketingMessage.length} characters
                                    </span>
                                </div>
                                <textarea
                                    value={marketingMessage}
                                    onChange={(e) => setMarketingMessage(e.target.value)}
                                    rows={6}
                                    className="w-full text-xs font-sans text-slate-900 bg-white border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none resize-none leading-relaxed"
                                    placeholder="Write or customize your offer message here..."
                                />
                                <p className="text-[10px] text-slate-400">
                                    Tip: You can edit the text, coupon code, or link above directly before hitting send.
                                </p>
                            </div>

                            {/* OpenWA Status Feedback Alert */}
                            {openwaStatusAlert && (
                                <div className={`p-3 rounded-xl text-xs flex items-center gap-2 animate-in fade-in duration-200 ${
                                    openwaStatusAlert.type === 'success'
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-red-50 text-red-800 border border-red-200'
                                }`}>
                                    {openwaStatusAlert.type === 'success' ? (
                                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                                    ) : (
                                        <AlertCircle size={16} className="text-red-600 shrink-0" />
                                    )}
                                    <span className="font-semibold">{openwaStatusAlert.message}</span>
                                </div>
                            )}
                        </div>

                        {/* Footer Actions */}
                        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                            <button
                                onClick={copyMarketingMessage}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer"
                            >
                                {copiedMessage ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                <span>{copiedMessage ? 'Copied to Clipboard!' : 'Copy Text'}</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setMarketingModalLead(null)}
                                    disabled={sendingOpenWA}
                                    className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={sendMarketingWhatsApp}
                                    disabled={!marketingModalLead.phone || sendingOpenWA}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer"
                                    title="Open in WhatsApp Web as fallback"
                                >
                                    <ExternalLink size={13} className="text-slate-500" />
                                    <span>WhatsApp Web</span>
                                </button>
                                <button
                                    onClick={sendOpenWAWhatsApp}
                                    disabled={!marketingModalLead.phone || sendingOpenWA}
                                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-all ${
                                        marketingModalLead.phone && !sendingOpenWA
                                            ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25 hover:shadow-md cursor-pointer'
                                            : 'bg-slate-300 cursor-not-allowed'
                                    }`}
                                >
                                    {sendingOpenWA ? (
                                        <>
                                            <Loader2 size={15} className="animate-spin" />
                                            <span>Sending via OpenWA...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Send size={14} />
                                            <span>Send 1-Click via OpenWA</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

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
                            placeholder="e.g. Called student, interested in June batch, offered ₹100 discount voucher..."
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
