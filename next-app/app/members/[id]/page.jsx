'use client';

function formatPersonName(name) {
    if (!name || typeof name !== 'string') return name;
    if (name.includes('@')) return name;
    const trimmed = name.trim();
    if (!trimmed) return name;

    return trimmed
        .split(/\s+/)
        .map(word => {
            if (word.includes('.')) {
                return word
                    .split('.')
                    .map(part => {
                        if (!part) return '';
                        if (part.length === 1) return part.toUpperCase();
                        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
                    })
                    .join('.');
            }
            if (word.length === 1) return word.toUpperCase();
            if (/^(II|III|IV|VI|VII|VIII)$/i.test(word)) return word.toUpperCase();
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ');
}


import React, { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { useUsers } from '../../../context/UserContext';
import { supabase } from '../../../supabaseClient';
import { ChevronLeft, Edit, Mail, Phone, MapPin, Calendar, User, Shield, Layers, Plus, ShoppingBag, Monitor, Smartphone, Globe, Trash2, MoreVertical, Key, TrendingUp, Award, Wallet, Gift, Sparkles, CheckCircle, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { getUserSessions, revokeSession, revokeAllSessions } from '../../actions/user';
import ConfirmationModal from '../../../components/ConfirmationModal';
import RecordOfflineAttemptModal from '../../../components/RecordOfflineAttemptModal';

// Use React.use() to unwrap params in Next.js 15+ / 16
const MemberDetails = ({ params }) => {
    // Determine how to unwrap params. In Next.js 15+, params is a Promise.
    const resolvedParams = React.use(params);
    const id = resolvedParams.id;

    const router = useRouter();

    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [subscriptions, setSubscriptions] = useState([]);
    const [enrollments, setEnrollments] = useState([]);
    const [orders, setOrders] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [extendModalOpen, setExtendModalOpen] = useState(false);
    const [selectedSubscription, setSelectedSubscription] = useState(null);
    const [newExpiryDate, setNewExpiryDate] = useState('');
    const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
    const [loadingExams, setLoadingExams] = useState(false);
    const [recordOfflineModal, setRecordOfflineModal] = useState(false);
    const [examStats, setExamStats] = useState({
        totalTestsTaken: 0,
        totalQuestionsAttempted: 0,
        totalCorrectAnswers: 0
    });
    const [confirmationModal, setConfirmationModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        confirmText: 'Confirm',
        cancelText: 'Cancel',
        isDanger: false,
        onConfirm: () => { }
    });
    const { updateUser, updateUserPassword } = useUsers();

    // Wallet management states
    const [walletData, setWalletData] = useState(null);
    const [loadingWallet, setLoadingWallet] = useState(false);
    const [awardWalletModalOpen, setAwardWalletModalOpen] = useState(false);

    const fetchWallet = async () => {
        const memberId = user?.id || id;
        if (!memberId) return;
        setLoadingWallet(true);
        try {
            const res = await fetch(`/api/admin/members/${memberId}/wallet`);
            const data = await res.json();
            if (data.success) {
                setWalletData(data.wallet);
            }
        } catch (err) {
            console.error('Error fetching member wallet:', err);
        } finally {
            setLoadingWallet(false);
        }
    };

    useEffect(() => {
        if (id) {
            fetchWallet();
        }
    }, [id]);

    // Fetch member directly from database
    useEffect(() => {
        const fetchMember = async () => {
            try {
                const { data, error } = await supabase
                    .from('members')
                    .select(`
                        *,
                        batch_members(
                            batch_id,
                            batches(name)
                        )
                    `)
                    .eq('id', id)
                    .single();

                if (error) throw error;

                // Map to expected format
                const mappedUser = {
                    ...data,
                    displayName: data.display_name || data.email || 'No Name',
                    joinedDate: data.created_at ? new Date(data.created_at).toLocaleDateString('en-GB') : '-',
                    batches: data.batch_members && data.batch_members.length > 0
                        ? data.batch_members.map(bm => bm.batches?.name).filter(Boolean).join(', ')
                        : null
                };

                setUser(mappedUser);
            } catch (error) {
                console.error('Error fetching member:', error);
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        if (id) {
            fetchMember();
        }
    }, [id]);

    useEffect(() => {
        if (user?.id) {
            const fetchDetails = async () => {
                // Fetch Subscriptions
                try {
                    const { data: subData, error: subError } = await supabase
                        .from('subscriptions')
                        .select('*, batch:batches(name)')
                        .eq('member_id', user.id)
                        .order('expires_on', { ascending: false });

                    if (subError) console.error('Error fetching subscriptions:', subError);
                    else setSubscriptions(subData || []);
                } catch (e) {
                    console.error("Sub fetch error", e);
                }

                // Fetch Orders
                try {
                    const { data: orderData, error: orderError } = await supabase
                        .from('orders')
                        .select('*, product:products(id, title, image, validity, validity_type)')
                        .or(`member_id.eq.${user.id},user_id.eq.${user.id}`)
                        .order('created_at', { ascending: false });

                    if (orderError) console.error('Error fetching orders:', orderError);
                    else setOrders(orderData || []);
                } catch (e) {
                    console.error("Order fetch error", e);
                }

                // Fetch Course Enrollments
                try {
                    const { data: enrData, error: enrError } = await supabase
                        .from('enrollments')
                        .select('*, courses(id, title)')
                        .eq('member_id', user.id)
                        .order('enrolled_at', { ascending: false });

                    if (enrError) console.error('Error fetching enrollments:', enrError);
                    else setEnrollments(enrData || []);
                } catch (e) {
                    console.error("Enrollment fetch error", e);
                }

                // Fetch Sessions (needs auth_user_id)
                let authUserId = user.auth_user_id;
                if (!authUserId) {
                    // Start fetching auth_user_id from Supabase if missing
                    const { data: memberData } = await supabase
                        .from('members')
                        .select('auth_user_id')
                        .eq('id', user.id)
                        .single();
                    if (memberData) authUserId = memberData.auth_user_id;
                }

                if (authUserId) {
                    const res = await getUserSessions(authUserId);
                    if (res.success) setSessions(res.data);
                    else console.error(res.error);
                }
            };
            fetchDetails();
        }
    }, [user]);

    // Fetch Exams summary for this member
    useEffect(() => {
        const fetchExamData = async () => {
            const memberId = user?.id || id;
            if (!memberId) return;

            setLoadingExams(true);
            try {
                // 1. Fetch attempts count for this member
                const { data: attempts, error: attError } = await supabase
                    .from('exam_attempts')
                    .select('id')
                    .eq('member_id', memberId);

                if (attError) throw attError;
                if (!attempts || attempts.length === 0) {
                    setExamStats({ totalTestsTaken: 0, totalQuestionsAttempted: 0, totalCorrectAnswers: 0 });
                    return;
                }

                // 2. Fetch answers to compute attempted and correct questions
                const attemptIds = attempts.map(a => a.id);
                let totalAttempted = 0;
                let totalCorrect = 0;

                if (attemptIds.length > 0) {
                    const { data: answersData } = await supabase
                        .from('exam_answers')
                        .select('is_correct, selected_option_index')
                        .in('attempt_id', attemptIds);

                    (answersData || []).forEach(a => {
                        const hasChosen = a.selected_option_index !== null && a.selected_option_index !== undefined && a.selected_option_index >= 0;
                        if (hasChosen) {
                            totalAttempted++;
                            if (a.is_correct) {
                                totalCorrect++;
                            }
                        }
                    });
                }

                setExamStats({
                    totalTestsTaken: attempts.length,
                    totalQuestionsAttempted: totalAttempted,
                    totalCorrectAnswers: totalCorrect
                });
            } catch (err) {
                console.error('Error fetching member exam details:', err);
            } finally {
                setLoadingExams(false);
            }
        };

        if (user || id) {
            fetchExamData();
        }
    }, [user, id]);

    const handleBlockUser = async () => {
        setConfirmationModal({
            isOpen: true,
            title: user.is_blocked ? 'Unblock User' : 'Block User',
            message: `Are you sure you want to ${user.is_blocked ? 'unblock' : 'block'} this user?`,
            confirmText: user.is_blocked ? 'Unblock' : 'Block',
            isDanger: !user.is_blocked, // Blocking is dangerous
            onConfirm: async () => {
                const result = await updateUser(user.id, {
                    is_blocked: !user.is_blocked,
                    status: !user.is_blocked ? 'suspended' : 'active'
                });

                if (result.success) {
                    setUser(prev => ({ ...prev, is_blocked: !prev.is_blocked, status: !prev.is_blocked ? 'suspended' : 'active' }));
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Success',
                        message: `User ${user.is_blocked ? 'unblocked' : 'blocked'} successfully`,
                        confirmText: 'OK',
                        cancelText: null,
                        onConfirm: () => window.location.reload()
                    });
                } else {
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Error',
                        message: 'Failed to update user status: ' + result.error,
                        confirmText: 'OK',
                        cancelText: null,
                        isDanger: true,
                        onConfirm: () => { }
                    });
                }
            }
        });
    };

    const handleRevokeSession = async (sessionId) => {
        setConfirmationModal({
            isOpen: true,
            title: 'Revoke Session',
            message: 'Are you sure you want to logout this device?',
            confirmText: 'Logout',
            isDanger: true,
            onConfirm: async () => {
                const res = await revokeSession(sessionId);
                if (res.success) {
                    setSessions(prev => prev.filter(s => s.id !== sessionId));
                } else {
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Error',
                        message: 'Failed to revoke session: ' + res.error,
                        confirmText: 'OK',
                        cancelText: null,
                        isDanger: true,
                        onConfirm: () => { }
                    });
                }
            }
        });
    };

    const handleRevokeAllSessions = async () => {
        setConfirmationModal({
            isOpen: true,
            title: 'Revoke All Sessions',
            message: 'Are you sure you want to logout all devices?',
            confirmText: 'Logout All',
            isDanger: true,
            onConfirm: async () => {
                let authUserId = user.auth_user_id;
                if (!authUserId) {
                    const { data: memberData } = await supabase.from('members').select('auth_user_id').eq('id', user.id).single();
                    authUserId = memberData?.auth_user_id;
                }

                if (!authUserId) return;

                const res = await revokeAllSessions(authUserId);
                if (res.success) {
                    setSessions([]);
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Success',
                        message: 'All devices logged out successfully',
                        confirmText: 'OK',
                        cancelText: null,
                        onConfirm: () => { }
                    });
                } else {
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Error',
                        message: 'Failed to revoke all sessions: ' + res.error,
                        confirmText: 'OK',
                        cancelText: null,
                        isDanger: true,
                        onConfirm: () => { }
                    });
                }
            }
        });
    };

    const handleUnsubscribeFromMember = async (subscriptionId) => {
        setConfirmationModal({
            isOpen: true,
            title: 'Unsubscribe Member',
            message: 'Are you sure you want to unsubscribe this user from this batch?',
            confirmText: 'Unsubscribe',
            isDanger: true,
            onConfirm: async () => {
                try {
                    const { error } = await supabase
                        .from('subscriptions')
                        .update({ status: 'Inactive' })
                        .eq('id', subscriptionId);

                    if (error) throw error;

                    // Refresh subscriptions
                    setSubscriptions(prev => prev.filter(s => s.id !== subscriptionId));
                    setActiveDropdown(null);

                    setConfirmationModal({
                        isOpen: true,
                        title: 'Success',
                        message: 'Subscription updated successfully!',
                        confirmText: 'OK',
                        cancelText: null,
                        onConfirm: () => { }
                    });
                } catch (error) {
                    console.error('Error unsubscribing:', error);
                    setConfirmationModal({
                        isOpen: true,
                        title: 'Error',
                        message: 'Error updating subscription: ' + error.message,
                        confirmText: 'OK',
                        cancelText: null,
                        isDanger: true,
                        onConfirm: () => { }
                    });
                }
            }
        });
    };

    const handleExtendExpiry = (subscription) => {
        setSelectedSubscription(subscription);
        setNewExpiryDate(subscription.expires_on || '');
        setExtendModalOpen(true);
        setActiveDropdown(null);
    };

    const handleUpdateExpiry = async () => {
        if (!newExpiryDate) {
            setConfirmationModal({
                isOpen: true,
                title: 'Error',
                message: 'Please select a new expiry date',
                confirmText: 'OK',
                cancelText: null,
                isDanger: false,
                onConfirm: () => { }
            });
            return;
        }

        try {
            const today = new Date().toISOString().split('T')[0];
            const newStatus = (!newExpiryDate || newExpiryDate >= today) ? 'Active' : 'Expired';
            const { error } = await supabase
                .from('subscriptions')
                .update({ 
                    expires_on: newExpiryDate,
                    status: newStatus 
                })
                .eq('id', selectedSubscription.id);

            if (error) throw error;

            // Also update member's expiry_date if needed
            if (selectedSubscription.member_id) {
                await supabase
                    .from('members')
                    .update({ expiry_date: newExpiryDate })
                    .eq('id', selectedSubscription.member_id);
            }

            // Refresh subscriptions
            setSubscriptions(prev => prev.map(s =>
                s.id === selectedSubscription.id
                    ? { ...s, expires_on: newExpiryDate, status: newStatus }
                    : s
            ));

            setExtendModalOpen(false);
            setSelectedSubscription(null);
            setNewExpiryDate('');

            setConfirmationModal({
                isOpen: true,
                title: 'Success',
                message: 'Expiry date updated successfully!',
                confirmText: 'OK',
                cancelText: null,
                onConfirm: () => { }
            });
        } catch (error) {
            console.error('Error updating expiry:', error);
            setConfirmationModal({
                isOpen: true,
                title: 'Error',
                message: 'Error updating expiry date: ' + error.message,
                confirmText: 'OK',
                cancelText: null,
                isDanger: true,
                onConfirm: () => { }
            });
        }
    };

    const getDeviceIcon = (ua) => {
        if (!ua) return Globe;
        const lower = ua.toLowerCase();
        if (lower.includes('mobile') || lower.includes('android') || lower.includes('iphone')) return Smartphone;
        return Monitor;
    };

    const formatUserAgent = (ua) => {
        if (!ua) return 'Unknown Device';

        let browser = 'Browser';
        let os = 'Unknown OS';

        if (ua.includes('Chrome')) browser = 'Chrome';
        else if (ua.includes('Firefox')) browser = 'Firefox';
        else if (ua.includes('Safari')) browser = 'Safari';
        else if (ua.includes('Edge')) browser = 'Edge';

        if (ua.includes('Android')) {
            const match = ua.match(/Android\s([0-9.]+)/);
            os = match ? `Android ${match[1]}` : 'Android';
        } else if (ua.includes('iPhone')) {
            os = 'iOS';
        } else if (ua.includes('Windows')) {
            os = 'Windows';
        } else if (ua.includes('Mac')) {
            os = 'macOS';
        } else if (ua.includes('Linux')) {
            os = 'Linux';
        }

        return `${browser} on ${os}`;
    };

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px', color: '#666' }}>
                Loading member details...
            </div>
        );
    }

    if (!user) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px', color: '#666' }}>
                <p>Member not found</p>
                <button
                    className="mt-4 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 transition-colors text-slate-700 font-medium"
                    onClick={() => router.push('/members')}
                >
                    Back to Members
                </button>
            </div>
        );
    }

    const DetailItem = ({ icon: Icon, label, value }) => (
        <div className="flex items-start gap-3 py-2.5 sm:py-3 border-b border-slate-100 last:border-0">
            <div className="mt-0.5 text-slate-400 shrink-0">
                <Icon size={18} />
            </div>
            <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500 mb-0.5">{label}</div>
                <div className="text-sm text-slate-900 font-medium break-words">{value || '--'}</div>
            </div>
        </div>
    );

    return (
        <div className="p-3 sm:p-6 max-w-7xl mx-auto space-y-6 sm:space-y-8">
            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
                    <div className="flex items-center gap-3 sm:gap-4">
                        <button
                            onClick={() => router.push('/members')}
                            className="p-2 bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors text-slate-500 shrink-0 shadow-sm"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">Member Details</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">View member information</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                        <button
                            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors font-medium text-xs sm:text-sm shadow-sm"
                            onClick={() => router.push(`/members/${id}/progress`)}
                        >
                            <TrendingUp size={16} /> Progress Report
                        </button>
                        <button
                            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-xs sm:text-sm shadow-sm"
                            onClick={() => router.push(`/members/${id}/edit`)}
                        >
                            <Edit size={16} /> Edit Member
                        </button>
                    </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 sm:p-6 md:p-8">
                        {/* Profile Header */}
                        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 pb-6 sm:pb-8 border-b border-slate-100 mb-6 sm:mb-8 text-center sm:text-left">
                            {/* Smart Avatar */}
                            <div
                                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-4 border-white shadow-md overflow-hidden flex items-center justify-center text-white shrink-0 mx-auto sm:mx-0"
                                style={{
                                    backgroundColor: (() => {
                                        const colors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];
                                        const colorIndex = ((user.displayName || user.email || '').length + (user.id || 0)) % colors.length;
                                        return colors[colorIndex];
                                    })()
                                }}
                            >
                                {user.photo_url ? (
                                    <img
                                        src={user.photo_url}
                                        alt={user.display_name}
                                        className="w-full h-full object-cover"
                                        onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                ) : (
                                    <span className="text-3xl sm:text-4xl font-bold">
                                        {(user.display_name || user.email || '?').substring(0, 2).toUpperCase()}
                                    </span>
                                )}
                            </div>

                            <div className="flex-1 w-full">
                                <div className="flex flex-col sm:flex-row justify-between items-center sm:items-start gap-3 sm:gap-0">
                                    <div>
                                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1.5 sm:mb-2 tracking-tight">
                                            {formatPersonName(user.display_name || user.username || 'Unknown User')}
                                        </h2>
                                        <div className="flex gap-2 items-center justify-center sm:justify-start">
                                            <span className={`px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-xs font-semibold capitalize ${user.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                                                user.role === 'staff' ? 'bg-sky-100 text-sky-700' :
                                                    user.role === 'mentor' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700'
                                                }`}>
                                                {user.role || 'Student'}
                                            </span>
                                            <span className={`px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-xs font-semibold capitalize flex items-center gap-1.5 ${user.status === 'active' || !user.is_blocked ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                                }`}>
                                                <div className="w-1.5 h-1.5 rounded-full bg-current"></div>
                                                {user.is_blocked ? 'Blocked' : 'Active'}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Quick Actions */}
                                    <div className="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0 justify-center sm:justify-end">
                                        <button
                                            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-sm"
                                            onClick={() => setChangePasswordModalOpen(true)}
                                        >
                                            <Key size={14} /> Change Password
                                        </button>
                                        <button
                                            className="flex-1 sm:flex-none justify-center flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors shadow-sm"
                                            onClick={handleBlockUser}
                                        >
                                            <Shield size={14} /> {user.is_blocked ? 'Unblock' : 'Block'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Details Grid */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-6 sm:gap-y-8">
                            {/* Left Column */}
                            <div>
                                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">
                                    Personal Information
                                </h3>
                                <div className="flex flex-col">
                                    <DetailItem icon={User} label="Full Name" value={formatPersonName((`${user.first_name || ''} ${user.last_name || ''}`).trim() || user.display_name)} />
                                    <DetailItem icon={Mail} label="Email Address" value={user.email} />
                                    <DetailItem icon={Phone} label="Mobile Number" value={user.phone_number || user.mobile || user.custom_data?.phone_number || user.custom_data?.mobile} />
                                    <DetailItem icon={Calendar} label="Birth Date" value={
                                        user.birth_date ? new Date(user.birth_date).toLocaleDateString() :
                                        (user.custom_data?.birth_date ? new Date(user.custom_data.birth_date).toLocaleDateString() :
                                        (user.custom_data?.dob ? new Date(user.custom_data.dob).toLocaleDateString() : null))
                                    } />
                                    <DetailItem icon={User} label="Gender" value={
                                        (() => {
                                            const g = user.gender || user.custom_data?.gender;
                                            if (!g) return null;
                                            return g.charAt(0).toUpperCase() + g.slice(1).toLowerCase();
                                        })()
                                    } />
                                </div>
                            </div>

                            {/* Right Column */}
                            <div>
                                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">
                                    Account & Address
                                </h3>
                                <div className="flex flex-col">
                                    <DetailItem icon={Shield} label="Username" value={user.username} />

                                    {/* Batches as Tags */}
                                    <div className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
                                        <div className="mt-0.5 text-slate-400"><Layers size={18} /></div>
                                        <div>
                                            <div className="text-xs text-slate-500 mb-1">Batches</div>
                                            <div className="flex flex-wrap gap-2">
                                                {user.batches ? (
                                                    user.batches.split(',').map((batch, i) => (
                                                        <span key={i} className="px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded text-xs font-medium">
                                                            {batch.trim()}
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span className="text-slate-400 text-sm italic">No batches assigned</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <DetailItem icon={Calendar} label="Joined Date" value={user.joinedDate} />
                                    <DetailItem icon={MapPin} label="Address" value={
                                        [user.address1, user.address2, user.city || user.custom_data?.city, user.state || user.custom_data?.state, user.zip || user.custom_data?.zip || user.custom_data?.pincode]
                                            .filter(Boolean)
                                            .join(', ') || 'Not Provided'
                                    } />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Mahesh IES Student Wallet Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 max-w-5xl mx-auto overflow-hidden">
                    <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-sm">
                                    <Wallet size={22} className="sm:w-6 sm:h-6" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                                            {formatPersonName(user.display_name || user.first_name || user.username || 'Student')} Wallet
                                        </h3>
                                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 tracking-wide shrink-0">
                                            ACTIVE
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Student can apply this wallet balance for course and test series purchases
                                    </p>
                                </div>
                            </div>

                            <button
                                onClick={() => setAwardWalletModalOpen(true)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs sm:text-sm shadow-sm transition-colors w-full sm:w-auto cursor-pointer"
                            >
                                <Award size={16} /> Award Wallet Cash / Prize 🏆
                            </button>
                        </div>

                        {/* Balance Metric Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
                            <div className="bg-gradient-to-br from-emerald-500/10 via-emerald-50/50 to-teal-50 border border-emerald-200 rounded-xl p-3.5 sm:p-4">
                                <span className="text-[11px] sm:text-xs font-bold text-emerald-800 uppercase tracking-wider">Total Available Balance</span>
                                <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1">
                                    ₹{(walletData?.totalBalance || 0).toFixed(2)}
                                </div>
                                <span className="text-[10px] sm:text-[11px] text-emerald-600 font-medium">Usable on Mobile App & Web Checkout</span>
                            </div>

                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4">
                                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Reward / Scholarship Cash</span>
                                <div className="text-xl sm:text-2xl font-bold text-slate-800 mt-1">
                                    ₹{(walletData?.rewardBalance || 0).toFixed(2)}
                                </div>
                                <span className="text-[10px] sm:text-[11px] text-slate-500">Test topper prizes & referral rewards</span>
                            </div>

                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4">
                                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">Direct Deposit Cash</span>
                                <div className="text-xl sm:text-2xl font-bold text-slate-800 mt-1">
                                    ₹{(walletData?.depositBalance || 0).toFixed(2)}
                                </div>
                                <span className="text-[10px] sm:text-[11px] text-slate-500">Student self-recharges</span>
                            </div>
                        </div>

                        {/* Recent Transactions Table */}
                        <div>
                            <div className="flex items-center justify-between mb-3">
                                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                    Recent Wallet Transactions
                                </h4>
                                {loadingWallet && (
                                    <span className="text-xs text-slate-400">Refreshing wallet...</span>
                                )}
                            </div>

                            {walletData?.transactions && walletData.transactions.length > 0 ? (
                                <div className="border border-slate-200 rounded-lg overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                                    <table className="w-full min-w-[500px] text-left border-collapse text-xs sm:text-sm">
                                        <thead>
                                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                                                <th className="px-3 sm:px-4 py-2.5">Date</th>
                                                <th className="px-3 sm:px-4 py-2.5">Type</th>
                                                <th className="px-3 sm:px-4 py-2.5">Reason / Description</th>
                                                <th className="px-3 sm:px-4 py-2.5 text-right">Amount</th>
                                                <th className="px-3 sm:px-4 py-2.5 text-right">Balance After</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {walletData.transactions.slice(0, 5).map(tx => (
                                                <tr key={tx.id} className="hover:bg-slate-50">
                                                    <td className="px-3 sm:px-4 py-2.5 sm:py-3 text-slate-600 text-xs whitespace-nowrap">
                                                        {new Date(tx.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-2.5 sm:py-3">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] sm:text-[11px] font-bold ${
                                                            tx.type === 'CREDIT' 
                                                                ? 'bg-emerald-100 text-emerald-800' 
                                                                : 'bg-slate-100 text-slate-700'
                                                        }`}>
                                                            {tx.source === 'TEST_TOPPER_REWARD' ? '🏆 Test Prize' : (tx.source || tx.type)}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-2.5 sm:py-3 text-slate-900 font-medium break-words">
                                                        {tx.description}
                                                    </td>
                                                    <td className={`px-3 sm:px-4 py-2.5 sm:py-3 text-right font-bold ${
                                                        tx.type === 'CREDIT' ? 'text-emerald-600' : 'text-slate-800'
                                                    }`}>
                                                        {tx.type === 'CREDIT' ? `+₹${tx.amount.toFixed(2)}` : `-₹${tx.amount.toFixed(2)}`}
                                                    </td>
                                                    <td className="px-3 sm:px-4 py-2.5 sm:py-3 text-right text-slate-500 text-xs font-semibold">
                                                        ₹{tx.balanceAfter.toFixed(2)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="text-center py-6 border border-dashed border-slate-200 rounded-lg text-slate-500 text-xs bg-slate-50/50">
                                    No wallet transactions yet. Click <strong>"Award Wallet Cash / Prize"</strong> above to credit this student.
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Subscriptions Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 overflow-visible max-w-5xl mx-auto">
                    <div className="p-4 sm:p-6 md:p-8 overflow-visible">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-6">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">Active Subscriptions</h3>
                            <button
                                className="flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm w-full sm:w-auto"
                                onClick={() => router.push('/settings/subscription')}
                            >
                                <Plus size={16} /> Create Subscription
                            </button>
                        </div>

                        <div className="relative overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                            <table className="w-full min-w-[480px] text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-4 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Batch</th>
                                        <th className="px-4 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Expires On</th>
                                        <th className="px-4 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {subscriptions.length > 0 ? (
                                        subscriptions.map(sub => (
                                            <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-900 font-medium">{sub.batch?.name || 'Unknown Batch'}</td>
                                                <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-900">
                                                    {!sub.expires_on ? (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                            Limited Validity
                                                        </span>
                                                    ) : (
                                                        new Date(sub.expires_on).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
                                                    )}
                                                </td>
                                                <td className="px-4 sm:px-6 py-3 sm:py-4 relative">
                                                    <button
                                                        onClick={() => setActiveDropdown(activeDropdown === sub.id ? null : sub.id)}
                                                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                                    >
                                                        <MoreVertical size={18} />
                                                    </button>
                                                    {activeDropdown === sub.id && (
                                                        <>
                                                            <div className="fixed inset-0 z-40" onClick={() => setActiveDropdown(null)}></div>
                                                            <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden py-1 animate-in fade-in zoom-in-95 duration-100 origin-top-right">
                                                                <button
                                                                    onClick={() => handleUnsubscribeFromMember(sub.id)}
                                                                    className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                                                                >
                                                                    Unsubscribe
                                                                </button>
                                                                <button
                                                                    onClick={() => handleExtendExpiry(sub)}
                                                                    className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                                                                >
                                                                    Extend Expiry Date
                                                                </button>
                                                            </div>
                                                        </>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="3" className="px-4 sm:px-6 py-8 sm:py-12 text-center text-slate-500 italic text-xs sm:text-sm">
                                                No active subscriptions found
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Exams Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 max-w-5xl mx-auto">
                    <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-6">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">Exams</h3>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                                <button
                                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors shadow-sm"
                                    onClick={() => setRecordOfflineModal(true)}
                                >
                                    <Award size={14} /> Record Offline Score
                                </button>
                                <button
                                    className="flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-sm"
                                    onClick={() => router.push(`/members/${id}/progress`)}
                                >
                                    <TrendingUp size={14} /> Full Progress Report
                                </button>
                            </div>
                        </div>

                        {loadingExams ? (
                            <div className="py-4 text-slate-500 text-sm">Loading exam details...</div>
                        ) : (
                            <div>
                                <div className="border-t border-slate-100 mb-4 divide-y divide-slate-100">
                                    <div className="flex justify-between items-center py-3 sm:py-3.5 text-xs sm:text-sm">
                                        <span className="text-slate-600">Number of Tests Taken</span>
                                        <span className="font-semibold text-slate-900">{examStats.totalTestsTaken}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 sm:py-3.5 text-xs sm:text-sm">
                                        <span className="text-slate-600">Number of Questions Attempted</span>
                                        <span className="font-semibold text-slate-900">{examStats.totalQuestionsAttempted}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 sm:py-3.5 text-xs sm:text-sm">
                                        <span className="text-slate-600">Number of Correct Answers</span>
                                        <span className="font-semibold text-slate-900">{examStats.totalCorrectAnswers}</span>
                                    </div>
                                </div>

                                <div className="pt-2">
                                    <button
                                        onClick={() => router.push(`/members/${id}/progress`)}
                                        className="text-blue-600 hover:text-blue-800 text-xs sm:text-sm font-medium hover:underline inline-flex items-center gap-1.5"
                                    >
                                        View all {user?.display_name || user?.email || 'student'}'s Exams →
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Enrolled Courses & Study Materials Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 max-w-5xl mx-auto">
                    <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex items-center gap-3 mb-4 sm:mb-6">
                            <Layers size={20} className="text-slate-900" />
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">Enrolled Courses & Study Materials</h3>
                        </div>
                        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                            <table className="w-full min-w-[520px] text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Course / Material</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Enrolled On</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Access Expiry</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Progress</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {enrollments.length > 0 ? (
                                        enrollments.map(enr => {
                                            const isExpired = enr.expires_at && new Date(enr.expires_at) < new Date();
                                            return (
                                                <tr key={enr.id} className="hover:bg-slate-50 transition-colors">
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-semibold text-slate-900">
                                                        {enr.courses?.title || `Course #${enr.course_id}`}
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500 whitespace-nowrap">
                                                        {enr.enrolled_at ? new Date(enr.enrolled_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '-'}
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm whitespace-nowrap">
                                                        {!enr.expires_at ? (
                                                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Limited Validity</span>
                                                        ) : (
                                                            <span className={isExpired ? 'text-red-600 font-semibold' : 'text-slate-700'}>
                                                                {new Date(enr.expires_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-700">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-16 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                                <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${Math.min(100, enr.progress || 0)}%` }}></div>
                                                            </div>
                                                            <span className="text-xs font-semibold">{enr.progress || 0}%</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4">
                                                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                                            isExpired
                                                                ? 'bg-red-100 text-red-700 border border-red-200'
                                                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                        }`}>
                                                            {isExpired ? 'Expired' : (enr.status || 'Active')}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan="5" className="px-3 sm:px-6 py-8 text-center text-slate-400 italic text-xs sm:text-sm">
                                                No active course enrollments
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Orders Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 max-w-5xl mx-auto">
                    <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex items-center gap-3 mb-4 sm:mb-6">
                            <ShoppingBag size={20} className="text-slate-900" />
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">Order History</h3>
                        </div>
                        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                            <table className="w-full min-w-[520px] text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Order ID</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Product</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Date</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Method</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Amount</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {orders.length > 0 ? (
                                        orders.map(order => (
                                            <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-bold font-mono text-blue-600">#{order.id}</td>
                                                <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-medium text-slate-900">
                                                    {order.product?.title || 'Unknown Product'}
                                                </td>
                                                <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500 whitespace-nowrap">
                                                    {new Date(order.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                                </td>
                                                <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs text-slate-600">
                                                    <span className="capitalize font-medium">{order.payment_method || 'Online'}</span>
                                                    {order.razorpay_payment_id && (
                                                        <span className="block text-[10px] text-slate-400 font-mono mt-0.5">{order.razorpay_payment_id}</span>
                                                    )}
                                                </td>
                                                <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-bold text-slate-900">₹{order.amount}</td>
                                                <td className="px-3 sm:px-6 py-3 sm:py-4">
                                                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${order.status === 'completed' || order.status === 'success' ? 'bg-green-100 text-green-700 border border-green-200' :
                                                        order.status === 'pending' ? 'bg-orange-100 text-orange-700 border border-orange-200' :
                                                            'bg-red-100 text-red-700 border border-red-200'
                                                        }`}>
                                                        {order.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="6" className="px-3 sm:px-6 py-8 sm:py-12 text-center text-slate-500 italic text-xs sm:text-sm">
                                                No orders found
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Sessions Section */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 mt-6 sm:mt-8 mb-8 sm:mb-12 max-w-5xl mx-auto">
                    <div className="p-4 sm:p-6 md:p-8">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-6">
                            <div className="flex items-center gap-3">
                                <Monitor size={20} className="text-slate-900" />
                                <h3 className="text-base sm:text-lg font-bold text-slate-900">Currently Logged in devices</h3>
                            </div>
                            {sessions.length > 0 && (
                                <button
                                    onClick={handleRevokeAllSessions}
                                    className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors shadow-sm w-full sm:w-auto text-center"
                                >
                                    Logout of all devices
                                </button>
                            )}
                        </div>

                        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                            <table className="w-full min-w-[560px] text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200">
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">S.No</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Device name</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Last used</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Location</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">IP Address</th>
                                        <th className="px-3 sm:px-6 py-2.5 sm:py-3 text-xs font-bold text-slate-500 uppercase tracking-wider"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {sessions.length > 0 ? (
                                        sessions.map((session, index) => {
                                            const DeviceIcon = getDeviceIcon(session.user_agent);
                                            return (
                                                <tr key={session.id} className="hover:bg-slate-50 transition-colors">
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500">{index + 1}</td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-900">
                                                        <div className="flex items-center gap-2">
                                                            <DeviceIcon size={16} className="text-slate-500 shrink-0" />
                                                            <span title={session.user_agent} className="truncate max-w-[180px] sm:max-w-xs">{formatUserAgent(session.user_agent)}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500 whitespace-nowrap">
                                                        {session.updated_at ? new Date(session.updated_at).toLocaleString() : 'Unknown'}
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500">
                                                        Unknown
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-blue-600 font-mono">
                                                        {session.ip || 'Unknown'}
                                                    </td>
                                                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-right">
                                                        <button
                                                            onClick={() => handleRevokeSession(session.id)}
                                                            title="Logout device"
                                                            className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan="6" className="px-3 sm:px-6 py-8 sm:py-12 text-center text-slate-500 italic text-xs sm:text-sm">
                                                No active sessions found
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Extend Expiry Modal */}
                {/* Extend Expiry Modal */}
                {extendModalOpen && (
                    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in zoom-in-95 fade-in duration-200">
                            <h3 className="text-lg font-bold text-slate-900 mb-4">
                                Extend Expiry Date
                            </h3>

                            <p className="text-sm text-slate-500 mb-6">
                                Update expiry date for <strong>{user?.display_name || 'User'}</strong> in <strong>{selectedSubscription?.batch?.name || 'Batch'}</strong>
                            </p>

                            <div className="mb-6 space-y-2">
                                <label className="block text-sm font-medium text-slate-700">
                                    Current Expiry: {selectedSubscription?.expires_on ? new Date(selectedSubscription.expires_on).toLocaleDateString() : 'N/A'}
                                </label>
                                <div className="relative">
                                    <Calendar size={18} className="absolute left-3 top-2.5 text-slate-400" />
                                    <input
                                        type="date"
                                        value={newExpiryDate}
                                        onChange={(e) => setNewExpiryDate(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-sm"
                                        min={new Date().toISOString().split('T')[0]}
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3">
                                <button
                                    className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                                    onClick={() => {
                                        setExtendModalOpen(false);
                                        setSelectedSubscription(null);
                                        setNewExpiryDate('');
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
                                    onClick={handleUpdateExpiry}
                                >
                                    Update Expiry
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Change Password Modal */}
                {changePasswordModalOpen && (
                    <ChangePasswordModal
                        user={user}
                        onClose={() => setChangePasswordModalOpen(false)}
                    />
                )}

                {/* Confirmation Modal */}
                {confirmationModal.isOpen && (
                    <ConfirmationModal
                        isOpen={confirmationModal.isOpen}
                        onClose={() => setConfirmationModal(prev => ({ ...prev, isOpen: false }))}
                        onConfirm={confirmationModal.onConfirm}
                        title={confirmationModal.title}
                        message={confirmationModal.message}
                        confirmText={confirmationModal.confirmText}
                        cancelText={confirmationModal.cancelText}
                        isDanger={confirmationModal.isDanger}
                    />
                )}

                {/* Record Offline Attempt Modal */}
                <RecordOfflineAttemptModal
                    isOpen={recordOfflineModal}
                    initialMember={user}
                    onClose={() => setRecordOfflineModal(false)}
                    onSuccess={() => {
                        // Reload exam statistics
                        const fetchExamData = async () => {
                            if (!user?.id) return;
                            try {
                                const { data: attempts } = await supabase
                                    .from('exam_attempts')
                                    .select('id')
                                    .eq('member_id', user.id);
                                if (attempts) {
                                    setExamStats(prev => ({ ...prev, totalTestsTaken: attempts.length }));
                                }
                            } catch (e) {
                                console.error('Failed to reload exam stats:', e);
                            }
                        };
                        fetchExamData();
                    }}
                />

                {/* Award Wallet Cash / Prize Modal */}
                {awardWalletModalOpen && (
                    <AwardWalletModal
                        user={user}
                        onClose={() => setAwardWalletModalOpen(false)}
                        onSuccess={(data) => {
                            setWalletData(data.wallet);
                            setConfirmationModal({
                                isOpen: true,
                                title: 'Wallet Credited Successfully! 🎉',
                                message: data.message || 'The student wallet has been credited successfully.',
                                confirmText: 'Done',
                                cancelText: null,
                                isDanger: false,
                                onConfirm: () => {}
                            });
                        }}
                    />
                )}
            </div>
        </div>

    );
};

const ChangePasswordModal = ({ user, onClose }) => {
    const { updateUserPassword } = useUsers();
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!password || password.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }

        setLoading(true);
        setError(null);

        // Use the auth_user_id (auth id) if available, otherwise fallback to member id/get it from RPC logic
        const targetId = user.auth_user_id || user.id;

        const result = await updateUserPassword(targetId, password);

        setLoading(false);

        if (result.success) {
            setSuccess(true);
            setTimeout(() => {
                onClose();
            }, 2000);
        } else {
            setError(result.error);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6 animate-in zoom-in-95 fade-in duration-200">
                <h3 className="text-lg font-bold text-slate-900 mb-6">Change Password</h3>

                {success ? (
                    <div className="text-center py-6">
                        <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 text-green-600">
                            <Shield size={24} />
                        </div>
                        <p className="text-green-700 font-medium">Password updated successfully!</p>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <p className="text-sm text-slate-500 mb-6">
                            Update password for <strong>{user?.display_name || user?.email}</strong>
                        </p>

                        {error && (
                            <div className="p-3 rounded-lg bg-red-50 text-red-600 text-sm mb-4 border border-red-100 flex items-center gap-2">
                                <Shield size={16} />
                                {error}
                            </div>
                        )}

                        <div className="mb-6">
                            <label className="block text-sm font-medium text-slate-700 mb-1.5">
                                New Password
                            </label>
                            <div className="relative">
                                <Key size={16} className="absolute left-3 top-3 text-slate-400" />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter new password"
                                    className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all text-sm"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 transition-colors"
                                >
                                    <Edit size={14} />
                                </button>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                                onClick={onClose}
                                disabled={loading}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                disabled={loading}
                            >
                                {loading ? 'Updating...' : 'Update Password'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
};

const AwardWalletModal = ({ user, onClose, onSuccess }) => {
    const [amount, setAmount] = useState('250');
    const [source, setSource] = useState('TEST_TOPPER_REWARD');
    const [balanceType, setBalanceType] = useState('REWARD');
    const [description, setDescription] = useState('Rank 1 Cash Prize — APPSC Mock Test 🏆');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    const quickAmounts = [100, 250, 500, 1000];
    const quickReasons = [
        '🥇 Rank 1 Cash Prize — Test Series',
        '🥈 Rank 2 Cash Prize — Test Series',
        '🥉 Rank 3 Cash Prize — Test Series',
        '⭐ Weekly Mock Test Topper Award',
        '🎓 Merit Scholarship Cash',
        '🤝 Referral Champion Special Bonus'
    ];

    const handleSubmit = async (e) => {
        e.preventDefault();
        const num = parseFloat(amount);
        if (isNaN(num) || num <= 0) {
            setError('Please enter a valid amount');
            return;
        }

        setSubmitting(true);
        setError(null);
        try {
            const res = await fetch(`/api/admin/members/${user.id}/wallet`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: num,
                    balanceType,
                    source,
                    description: description || 'Awarded by Admin'
                })
            });

            const data = await res.json();
            if (!data.success) {
                throw new Error(data.error || 'Failed to credit wallet');
            }

            onSuccess(data);
            onClose();
        } catch (err) {
            console.error('Error awarding wallet cash:', err);
            setError(err.message || 'Failed to credit wallet');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in zoom-in-95 fade-in duration-200">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shadow-sm">
                            <Award size={22} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-slate-900">Award Wallet Cash / Prize</h3>
                            <p className="text-xs text-slate-500">
                                Credit cash directly into {user?.display_name || user?.first_name || user?.email}'s wallet
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    {error && (
                        <div className="p-3 bg-red-50 text-red-600 text-xs rounded-lg border border-red-200">
                            {error}
                        </div>
                    )}

                    {/* Amount Input & Presets */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                            Prize Amount (₹)
                        </label>
                        <div className="relative">
                            <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-base">₹</span>
                            <input
                                type="number"
                                min="1"
                                step="1"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="Enter amount"
                                className="w-full pl-8 pr-4 py-2.5 border border-slate-300 rounded-lg text-slate-900 font-bold text-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                                required
                            />
                        </div>
                        <div className="flex items-center gap-2 mt-2">
                            <span className="text-[11px] text-slate-400 font-medium">Quick Presets:</span>
                            {quickAmounts.map(preset => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setAmount(String(preset))}
                                    className={`px-3 py-1 text-xs font-bold rounded-md border transition-all cursor-pointer ${
                                        amount === String(preset)
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                    }`}
                                >
                                    ₹{preset}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Reason / Note with Quick Buttons */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                            Reason / Description
                        </label>
                        <input
                            type="text"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="e.g. Rank 1 Prize — APPSC Mock 1"
                            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                            required
                        />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                            {quickReasons.map(r => (
                                <button
                                    key={r}
                                    type="button"
                                    onClick={() => setDescription(r)}
                                    className="px-2.5 py-1 text-[11px] bg-slate-100 text-slate-700 rounded-md border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors cursor-pointer"
                                >
                                    {r}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Balance Category */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                Award Category
                            </label>
                            <select
                                value={source}
                                onChange={(e) => setSource(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 outline-none bg-white"
                            >
                                <option value="TEST_TOPPER_REWARD">🏆 Test Topper / Merit Prize</option>
                                <option value="ADMIN_ADJUSTMENT">⚙️ Admin Goodwill Adjustment</option>
                                <option value="SCHOLARSHIP">🎓 Scholarship Grant</option>
                                <option value="REFERRAL_BONUS">🤝 Referral / Influencer Bonus</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                Wallet Ledger Type
                            </label>
                            <select
                                value={balanceType}
                                onChange={(e) => setBalanceType(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-800 outline-none bg-white"
                            >
                                <option value="REWARD">Reward / Scholarship Balance</option>
                                <option value="DEPOSIT">Direct Deposit Balance</option>
                            </select>
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                            disabled={submitting}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {submitting ? 'Crediting Wallet...' : `Confirm & Credit ₹${amount}`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default MemberDetails;
