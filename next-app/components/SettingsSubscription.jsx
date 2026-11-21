import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Search, MoreVertical, Calendar, User, Layers, ChevronLeft, ChevronRight, X, Clock, ArrowLeft, ChevronDown, Check, Loader2, ExternalLink } from 'lucide-react';
import MultiSelect from './MultiSelect';
import { useRef } from 'react';
import { useUsers } from '../context/UserContext';
import { useBatches } from '../context/BatchContext';
import { supabase } from '../supabaseClient';
import { useInstitute } from '../context/InstituteContext';

import { addMembersToBatch } from '../app/actions/batch';

const SettingsSubscription = () => {
    const { institute } = useInstitute();
    const [view, setView] = useState('list'); // 'list' or 'create'
    const [subscriptions, setSubscriptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeDropdown, setActiveDropdown] = useState(null);

    // Context Data
    const { users } = useUsers();
    const { batches } = useBatches();

    // Form State
    const [formData, setFormData] = useState({
        member_id: '', // Changed from user_id to member_id for clarity
        batch_id: '',
        expires_on: ''
    });

    // Multi-Select & Searchable Form State for "Create Subscription"
    const [allBatches, setAllBatches] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [selectedBatchIds, setSelectedBatchIds] = useState([]);
    const [expiryDate, setExpiryDate] = useState('');
    const [userSearchTerm, setUserSearchTerm] = useState('');
    const [userSearchResults, setUserSearchResults] = useState([]);
    const [searchingUsers, setSearchingUsers] = useState(false);
    const [userDropdownOpen, setUserDropdownOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const userSearchRef = useRef(null);

    // Extend Expiry State
    const [extendModalOpen, setExtendModalOpen] = useState(false);
    const [selectedSubscription, setSelectedSubscription] = useState(null);
    const [newExpiryDate, setNewExpiryDate] = useState('');

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    useEffect(() => {
        fetchSubscriptions();
    }, [institute?.id]);

    // Load all batches for multi-select
    useEffect(() => {
        async function fetchAllBatches() {
            try {
                const { data, error } = await supabase
                    .from('batches')
                    .select('id, name')
                    .order('name');
                if (!error && data) {
                    setAllBatches(data);
                }
            } catch (err) {
                console.error('Error fetching batches:', err);
            }
        }
        fetchAllBatches();
    }, []);

    // Close user dropdown on outside click
    useEffect(() => {
        const handleClickOutsideUser = (event) => {
            if (userSearchRef.current && !userSearchRef.current.contains(event.target)) {
                setUserDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutsideUser);
        return () => document.removeEventListener('mousedown', handleClickOutsideUser);
    }, []);

    // Debounced user search
    useEffect(() => {
        if (!userSearchTerm || userSearchTerm.trim().length < 2) {
            setUserSearchResults((users || []).slice(0, 15));
            return;
        }

        const term = userSearchTerm.trim();
        const localMatches = (users || []).filter(u => {
            const name = (u.name || u.display_name || '').toLowerCase();
            const email = (u.email || '').toLowerCase();
            const phone = (u.phone_number || u.phone || '').toLowerCase();
            const q = term.toLowerCase();
            return name.includes(q) || email.includes(q) || phone.includes(q);
        });

        if (localMatches.length > 0) {
            setUserSearchResults(localMatches.slice(0, 20));
        }

        const timer = setTimeout(async () => {
            setSearchingUsers(true);
            try {
                const { data, error } = await supabase
                    .from('members')
                    .select('id, display_name, first_name, last_name, email, phone_number, photo_url')
                    .or(`display_name.ilike.%${term}%,first_name.ilike.%${term}%,email.ilike.%${term}%,phone_number.ilike.%${term}%`)
                    .limit(20);

                if (!error && data) {
                    const existingIds = new Set(localMatches.map(m => m.id));
                    const combined = [...localMatches, ...data.filter(d => !existingIds.has(d.id))];
                    setUserSearchResults(combined.slice(0, 20));
                }
            } catch (err) {
                console.error('Error searching members:', err);
            } finally {
                setSearchingUsers(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [userSearchTerm, users]);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (activeDropdown && !event.target.closest('.dropdown-container')) {
                setActiveDropdown(null);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [activeDropdown]);

        const fetchSubscriptions = async () => {
        setLoading(true);
        try {
            // Fetch subscriptions with related member and batch data
            let query = supabase
                .from('subscriptions')
                .select(`
                    *,
                    batch:batches(id, name),
                    member:members(display_name, email, photo_url, first_name, last_name)
                `)
                .order('created_at', { ascending: false });

            const targetInstituteId = institute?.id || 10;
            if (targetInstituteId) {
                query = query.eq('institute_id', targetInstituteId);
            }

            const { data, error } = await query;
            if (error) throw error;

            // Auto-expire / reactivate subscriptions based on expiry date
            const today = new Date().toISOString().split('T')[0];
            const expiredSubs = (data || []).filter(sub =>
                sub.expires_on && sub.expires_on < today && sub.status === 'Active'
            );

            if (expiredSubs.length > 0) {
                const expiredIds = expiredSubs.map(sub => sub.id);
                await supabase
                    .from('subscriptions')
                    .update({ status: 'Expired' })
                    .in('id', expiredIds);
            }

            const reactivatedSubs = (data || []).filter(sub =>
                (!sub.expires_on || sub.expires_on >= today) && sub.status === 'Expired'
            );

            if (reactivatedSubs.length > 0) {
                const reactivateIds = reactivatedSubs.map(sub => sub.id);
                await supabase
                    .from('subscriptions')
                    .update({ status: 'Active' })
                    .in('id', reactivateIds);
            }

            const updatedData = (data || []).map(s => {
                if (s.expires_on && s.expires_on < today) {
                    return { ...s, status: 'Expired' };
                } else if (!s.expires_on || s.expires_on >= today) {
                    if (s.status === 'Expired') {
                        return { ...s, status: 'Active' };
                    }
                }
                return s;
            });
            setSubscriptions(updatedData);
        } catch (error) {
            console.error('Error fetching subscriptions:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // 1. Resolve student ID
        const memberId = selectedUser?.id || formData.member_id;
        if (!memberId || isNaN(parseInt(memberId))) {
            alert('Please search and select a student first');
            return;
        }

        // 2. Resolve batch IDs
        const batchIds = (selectedBatchIds && selectedBatchIds.length > 0)
            ? selectedBatchIds
            : (formData.batch_id ? [formData.batch_id] : []);

        const validBatchIds = batchIds.map(id => parseInt(id)).filter(id => !isNaN(id));
        if (validBatchIds.length === 0) {
            alert('Please select at least one batch from the Multi-Select list');
            return;
        }

        const expDate = expiryDate || formData.expires_on || null;
        const targetInstituteId = institute?.id ? parseInt(institute.id) : 10;

        setSubmitting(true);
        try {
            // Assign user to all selected batches in parallel
            const results = await Promise.all(
                validBatchIds.map(bId =>
                    addMembersToBatch(
                        bId,
                        [parseInt(memberId)],
                        expDate,
                        targetInstituteId
                    )
                )
            );

            const failures = results.filter(r => !r.success);
            if (failures.length > 0) {
                console.error('Some batch assignments failed:', failures);
                alert(`Assigned ${results.length - failures.length} batch(es), but ${failures.length} failed: ${failures[0]?.error || ''}`);
            } else {
                alert(`Successfully assigned ${validBatchIds.length} batch(es) to ${selectedUser?.display_name || selectedUser?.name || selectedUser?.email || 'Student'}!`);
            }

            await fetchSubscriptions();
            setView('list');
            setSelectedUser(null);
            setSelectedBatchIds([]);
            setExpiryDate('');
            setUserSearchTerm('');
            setFormData({ member_id: '', batch_id: '', expires_on: '' });
        } catch (error) {
            console.error('Error creating subscriptions:', error);
            alert('Error creating subscription: ' + error.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleUnsubscribe = async (subscription) => {
        if (!window.confirm('This will unsubscribe the user and remove them from the batch. Continue?')) return;

        try {
            // 1. Delete from subscriptions table
            const { error: subError } = await supabase
                .from('subscriptions')
                .delete()
                .eq('id', subscription.id);

            if (subError) throw subError;

            // 2. Delete from batch_members table
            const { error: batchError } = await supabase
                .from('batch_members')
                .delete()
                .eq('batch_id', subscription.batch_id)
                .eq('member_id', subscription.member_id);

            if (batchError) {
                console.error('Error removing from batch:', batchError);
                // Continue anyway as subscription is already deleted
            }

            alert('User unsubscribed and removed from batch successfully');
            fetchSubscriptions();
            setActiveDropdown(null);
        } catch (error) {
            console.error('Error unsubscribing:', error);
            alert('Error unsubscribing user: ' + error.message);
        }
    };

    const handleExtendExpiry = (subscription) => {
        setSelectedSubscription(subscription);
        // Set current expiry date as default
        setNewExpiryDate(subscription.expires_on || '');
        setExtendModalOpen(true);
        setActiveDropdown(null);
    };

    const handleUpdateExpiry = async () => {
        if (!newExpiryDate) {
            alert('Please select a new expiry date');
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

            alert('Expiry date updated successfully!');
            fetchSubscriptions();
            setExtendModalOpen(false);
            setSelectedSubscription(null);
            setNewExpiryDate('');
        } catch (error) {
            console.error('Error updating expiry:', error);
            alert('Error updating expiry date: ' + error.message);
        }
    };

        const getUserName = (userId) => {
        if (!userId) return '';
        const user = users.find(u => u.user_id === userId || u.id == userId);
        if (user) {
            return String(user.name || user.display_name || user.email || userId);
        }
        return String(userId);
    };

        const filteredSubscriptions = subscriptions.filter(sub => {
        const memberFullName = (`${sub.member?.first_name || ''} ${sub.member?.last_name || ''}`).trim();
        const memberName = sub.member?.display_name || memberFullName || sub.member?.email || '';
        const rawUserName = memberName || (sub.member_id ? getUserName(sub.member_id) : '');
        const userName = String(rawUserName || '');
        const batchName = String(sub.batch?.name || '');
        const email = String(sub.member?.email || '');
        const query = String(searchQuery || '').toLowerCase().trim();

        if (!query) return true;

        const userNameLower = userName.toLowerCase();
        const batchNameLower = batchName.toLowerCase();
        const emailLower = email.toLowerCase();

        return userNameLower.includes(query) || batchNameLower.includes(query) || emailLower.includes(query);
    });

    // Pagination calculations
    const totalPages = Math.ceil(filteredSubscriptions.length / itemsPerPage);
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = filteredSubscriptions.slice(indexOfFirstItem, indexOfLastItem);

    // Pagination handlers
    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
    };

    const handlePrevPage = () => {
        if (currentPage > 1) setCurrentPage(currentPage - 1);
    };

    const handleNextPage = () => {
        if (currentPage < totalPages) setCurrentPage(currentPage + 1);
    };

    // Reset to page 1 when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);


    if (view === 'create') {
        const batchOptions = (allBatches.length > 0 ? allBatches : batches).map(b => ({
            value: b.id,
            label: b.name
        }));

        return (
            <div className="flex-1 p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-5 duration-300">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setView('list')}
                        className="p-2 -ml-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
                    >
                        <ArrowLeft size={24} />
                    </button>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Create Subscription</h2>
                        <p className="text-slate-500 text-sm mt-1">Assign batches to a user with optional expiry date (or Limited Validity)</p>
                    </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-visible max-w-2xl">
                    <form onSubmit={handleSubmit} className="p-8 space-y-6">
                        
                        {/* 1. Searchable User Selector */}
                        <div className="space-y-1.5" ref={userSearchRef}>
                            <label className="text-sm font-semibold text-slate-700 flex items-center justify-between">
                                <span>Select Student</span>
                                {selectedUser && (
                                    <span className="text-xs text-emerald-600 font-bold flex items-center gap-1">
                                        <Check size={13} /> Selected
                                    </span>
                                )}
                            </label>

                            {selectedUser ? (
                                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between gap-3 animate-in fade-in">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
                                            {(selectedUser.display_name || selectedUser.name || selectedUser.email || '?').charAt(0).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-sm font-bold text-slate-900 truncate">
                                                {selectedUser.display_name || selectedUser.name || 'Student'}
                                                {selectedUser.first_name && selectedUser.last_name && (
                                                    <span className="text-xs text-slate-500 font-normal ml-1">
                                                        ({selectedUser.first_name} {selectedUser.last_name})
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-500 truncate flex items-center gap-2">
                                                <span>{selectedUser.email}</span>
                                                {selectedUser.phone_number && <span>• {selectedUser.phone_number}</span>}
                                                <span className="bg-blue-100 text-blue-800 font-semibold px-1.5 py-0.2 rounded text-[10px]">ID: #{selectedUser.id}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedUser(null);
                                            setUserSearchTerm('');
                                        }}
                                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200 transition-colors shrink-0"
                                    >
                                        Change
                                    </button>
                                </div>
                            ) : (
                                <div className="relative">
                                    <div className="relative">
                                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        <input
                                            type="text"
                                            placeholder="Search student by name, email, or phone... (e.g. varun, 6369262267)"
                                            value={userSearchTerm}
                                            onChange={(e) => {
                                                setUserSearchTerm(e.target.value);
                                                setUserDropdownOpen(true);
                                            }}
                                            onFocus={() => setUserDropdownOpen(true)}
                                            className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm text-slate-900"
                                        />
                                        {searchingUsers && (
                                            <Loader2 size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-blue-600 animate-spin" />
                                        )}
                                    </div>

                                    {/* Dropdown search results */}
                                    {userDropdownOpen && (
                                        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100">
                                            {userSearchResults.length > 0 ? (
                                                userSearchResults.map(user => {
                                                    const rawName = user.display_name || user.name || `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'Student';
                                                    return (
                                                        <div
                                                            key={user.id}
                                                            onClick={() => {
                                                                setSelectedUser(user);
                                                                setUserDropdownOpen(false);
                                                            }}
                                                            className="p-3 hover:bg-blue-50/70 cursor-pointer transition-colors flex items-center justify-between gap-3 text-left"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="text-sm font-bold text-slate-900 truncate">
                                                                    {rawName}
                                                                </div>
                                                                <div className="text-xs text-slate-500 truncate flex items-center gap-2 mt-0.5">
                                                                    <span>{user.email}</span>
                                                                    {user.phone_number && <span>• {user.phone_number}</span>}
                                                                </div>
                                                            </div>
                                                            <span className="text-[11px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                                                                #{user.id}
                                                            </span>
                                                        </div>
                                                    );
                                                })
                                            ) : (
                                                <div className="p-4 text-center text-xs text-slate-500">
                                                    {userSearchTerm.length < 2 ? 'Type at least 2 characters to search students...' : 'No matching students found'}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* 2. Searchable Multi-Select Batches */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label className="text-sm font-semibold text-slate-700">Batches (Search & Multi-Select)</label>
                                {selectedBatchIds.length > 0 && (
                                    <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                        ✓ {selectedBatchIds.length} batch{selectedBatchIds.length > 1 ? 'es' : ''} selected
                                    </span>
                                )}
                            </div>
                            <MultiSelect
                                options={batchOptions}
                                value={selectedBatchIds}
                                onChange={setSelectedBatchIds}
                                placeholder="Search & select one or more batches..."
                                searchable={true}
                            />
                            <p className="text-[11px] text-slate-400">
                                Tip: You can select multiple batches at once (e.g. Test Series + ENotes + Revision Chart).
                            </p>
                        </div>

                        {/* 3. Expiry Date (Optional / Lifetime) */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label className="text-sm font-semibold text-slate-700">Expires on</label>
                                <span className="text-xs text-slate-400 font-medium">Leave blank for Limited Validity</span>
                            </div>
                            <div className="relative">
                                <Calendar size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                <input
                                    type="date"
                                    value={expiryDate}
                                    onChange={(e) => setExpiryDate(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm text-slate-900"
                                />
                            </div>
                        </div>

                        {/* 4. Submit Button */}
                        <div className="pt-2">
                            <button
                                type="submit"
                                disabled={submitting || !selectedUser || selectedBatchIds.length === 0}
                                className={`w-full font-bold py-3 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 text-sm ${
                                    submitting || !selectedUser || selectedBatchIds.length === 0
                                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md'
                                }`}
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        <span>Assigning ${selectedBatchIds.length} Batch(es)...</span>
                                    </>
                                ) : (
                                    <>
                                        <Plus size={16} />
                                        <span>
                                            {selectedBatchIds.length > 1
                                                ? `Create Subscriptions (${selectedBatchIds.length} Batches)`
                                                : 'Create Subscription'}
                                        </span>
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 p-8 max-w-[1400px] mx-auto space-y-8">
            <div className="flex justify-between items-start">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Subscriptions</h2>
                    <p className="text-slate-500 text-sm mt-1">
                        Manage user subscriptions and batch access
                    </p>
                </div>
                <button
                    onClick={() => setView('create')}
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:ring-4 focus:ring-blue-500/20 transition-all shadow-sm"
                >
                    <Plus size={18} /> Create Subscription
                </button>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-100 bg-slate-50/50">
                    <div className="relative max-w-sm">
                        <input
                            type="text"
                            placeholder="Search subscriptions..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm text-slate-900 placeholder:text-slate-400"
                        />
                        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                </div>

                <div className="overflow-x-auto min-h-[400px]">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/50 border-b border-slate-200">
                                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">User</th>
                                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Batch</th>
                                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Expires on</th>
                                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider w-16"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                <tr>
                                    <td colSpan="5" className="px-6 py-12 text-center text-slate-500">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                                            Loading subscriptions...
                                        </div>
                                    </td>
                                </tr>
                            ) : currentItems.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="px-6 py-12 text-center text-slate-500">
                                        No subscriptions found
                                    </td>
                                </tr>
                            ) : (
                                currentItems.map(sub => (
                                    <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors group">
                                        <td className="px-6 py-4">
                                            {sub.member_id ? (
                                                <Link
                                                    href={`/members/${sub.member_id}`}
                                                    className="font-semibold text-slate-900 hover:text-blue-600 transition-colors inline-flex items-center gap-1 group/user"
                                                    title="View member details"
                                                >
                                                    <span>{sub.member?.display_name || (`${sub.member?.first_name || ''} ${sub.member?.last_name || ''}`).trim() || (sub.member_id ? String(getUserName(sub.member_id)) : 'Unknown User')}</span>
                                                </Link>
                                            ) : (
                                                <div className="font-semibold text-slate-900">
                                                    {sub.member?.display_name || (`${sub.member?.first_name || ''} ${sub.member?.last_name || ''}`).trim() || (sub.member_id ? String(getUserName(sub.member_id)) : 'Unknown User')}
                                                </div>
                                            )}
                                            <div className="text-xs text-slate-500 mt-0.5">
                                                {sub.member?.email || ''}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-600">
                                            {sub.batch_id || sub.batch?.id ? (
                                                <Link
                                                    href={`/batches/${sub.batch_id || sub.batch?.id}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 hover:text-blue-900 hover:border-blue-300 transition-all cursor-pointer group/batch shadow-2xs"
                                                    title={`View batch: ${sub.batch?.name || 'Batch details'}`}
                                                >
                                                    <span>{sub.batch?.name || 'Unknown Batch'}</span>
                                                    <ExternalLink size={12} className="opacity-60 group-hover/batch:opacity-100 transition-opacity" />
                                                </Link>
                                            ) : (
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                                                    {sub.batch?.name || 'Unknown Batch'}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-600">
                                            {!sub.expires_on ? (
                                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                                    Limited Validity
                                                </span>
                                            ) : (
                                                <div className="flex items-center gap-2">
                                                    <Calendar size={14} className="text-slate-400" />
                                                    {new Date(sub.expires_on).toLocaleDateString()}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            {(() => {
                                                const todayStr = new Date().toISOString().split('T')[0];
                                                const isEffectivelyActive = sub.status === 'Active' || ((!sub.expires_on || sub.expires_on >= todayStr) && sub.status !== 'Inactive');
                                                const displayStatus = isEffectivelyActive ? 'Active' : (sub.status || 'Expired');
                                                return (
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${isEffectivelyActive
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                                            : 'bg-slate-100 text-slate-600 border-slate-200'
                                                        }`}>
                                                        {isEffectivelyActive ? <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div> : <Clock size={12} />}
                                                        {displayStatus}
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-6 py-4 text-right relative dropdown-container">
                                            <button
                                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                                onClick={() => setActiveDropdown(activeDropdown === sub.id ? null : sub.id)}
                                            >
                                                <MoreVertical size={18} />
                                            </button>

                                            {activeDropdown === sub.id && (
                                                <div className="absolute right-12 top-1/2 -translate-y-1/2 w-48 bg-white rounded-lg shadow-xl border border-slate-100 z-10 animate-in fade-in zoom-in-95 duration-200">
                                                    <div className="py-1">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleExtendExpiry(sub);
                                                            }}
                                                            className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                                        >
                                                            <Calendar size={16} className="text-slate-400" />
                                                            Extend Expiry
                                                        </button>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleUnsubscribe(sub);
                                                            }}
                                                            className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                                                        >
                                                            <X size={16} />
                                                            Unsubscribe
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls */}
                {filteredSubscriptions.length > 0 && (
                    <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-center gap-4">
                        {/* Items per page selector */}
                        <div className="flex items-center gap-3 text-sm text-slate-600">
                            <span>Show</span>
                            <select
                                value={itemsPerPage}
                                onChange={(e) => {
                                    setItemsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="px-2 py-1 bg-white border border-slate-300 rounded-md text-sm focus:outline-none focus:border-blue-500 cursor-pointer"
                            >
                                <option value={5}>5</option>
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>
                            <span>entries</span>
                            <span className="text-slate-400 hidden sm:inline">|</span>
                            <span className="hidden sm:inline">
                                Showing {indexOfFirstItem + 1}-{Math.min(indexOfLastItem, filteredSubscriptions.length)} of {filteredSubscriptions.length}
                            </span>
                        </div>

                        {/* Pagination buttons */}
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handlePrevPage}
                                disabled={currentPage === 1}
                                className="p-2 border border-slate-300 rounded-lg bg-white text-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed hover:bg-slate-50 transition-colors"
                            >
                                <ChevronLeft size={16} />
                            </button>

                            {/* Page numbers */}
                            <div className="flex items-center gap-1">
                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => {
                                    const showPage =
                                        pageNum === 1 ||
                                        pageNum === totalPages ||
                                        (pageNum >= currentPage - 1 && pageNum <= currentPage + 1);

                                    const showEllipsis =
                                        (pageNum === currentPage - 2 && currentPage > 3) ||
                                        (pageNum === currentPage + 2 && currentPage < totalPages - 2);

                                    if (showEllipsis) {
                                        return <span key={pageNum} className="px-2 text-slate-400">...</span>;
                                    }

                                    if (!showPage) return null;

                                    return (
                                        <button
                                            key={pageNum}
                                            onClick={() => handlePageChange(pageNum)}
                                            className={`
                                                w-8 h-8 rounded-lg text-sm font-medium transition-colors
                                                ${pageNum === currentPage
                                                    ? 'bg-blue-600 text-white shadow-sm'
                                                    : 'text-slate-600 hover:bg-slate-100'}
                                            `}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                onClick={handleNextPage}
                                disabled={currentPage === totalPages}
                                className="p-2 border border-slate-300 rounded-lg bg-white text-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed hover:bg-slate-50 transition-colors"
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Extend Expiry Modal */}
            {extendModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                            <h3 className="text-lg font-semibold text-slate-800">Extend Expiry Date</h3>
                            <button
                                onClick={() => setExtendModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            <div className="bg-blue-50 text-blue-800 text-sm p-4 rounded-lg">
                                Update expiry date for <span className="font-bold">{selectedSubscription?.member?.display_name || 'User'}</span> in <span className="font-bold">{selectedSubscription?.batch?.name || 'Batch'}</span>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-slate-700">New Expiry Date</label>
                                <div className="relative">
                                    <Calendar size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    <input
                                        type="date"
                                        value={newExpiryDate}
                                        onChange={(e) => setNewExpiryDate(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-sm text-slate-900"
                                        min={new Date().toISOString().split('T')[0]}
                                    />
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    Current Expiry: <span className="font-medium text-slate-700">{selectedSubscription?.expires_on ? new Date(selectedSubscription.expires_on).toLocaleDateString() : 'N/A'}</span>
                                </p>
                            </div>
                        </div>

                        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    setExtendModalOpen(false);
                                    setSelectedSubscription(null);
                                    setNewExpiryDate('');
                                }}
                                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-50 transition-colors text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleUpdateExpiry}
                                className="px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm text-sm"
                            >
                                Update Expiry
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SettingsSubscription;
