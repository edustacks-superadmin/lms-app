'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useBatches } from '../../../context/BatchContext';
import { useUsers } from '../../../context/UserContext';
import {
    getBatchByIdAction,
    getBatchCoursesAction,
    removeCourseFromBatchAction,
    updateBatchMemberExpiryAction
} from '../../../app/actions/batch';
import AddExistingUsersModal from '../../../components/AddExistingUsersModal';
import BulkRemoveUsersModal from '../../../components/BulkRemoveUsersModal';
import AssignCoursesToBatchModal from '../../../components/AssignCoursesToBatchModal';
import {
    ArrowLeft,
    User,
    Search,
    Trash2,
    Plus,
    X,
    Calendar,
    Users,
    BookOpen,
    ExternalLink,
    Edit2,
    Loader2,
    Check
} from 'lucide-react';

const BatchDetailsPage = () => {
    const params = useParams();
    const router = useRouter();
    const { id } = params;
    const { batches, getBatchMembers, removeMembersFromBatch } = useBatches();
    const { users, fetchUsers } = useUsers();

    // Active Tab State: 'users' | 'courses'
    const [activeTab, setActiveTab] = useState('users');

    const [batch, setBatch] = useState(null);
    const [members, setMembers] = useState([]);
    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingCourses, setLoadingCourses] = useState(false);

    // Filter queries
    const [searchQuery, setSearchQuery] = useState('');
    const [courseSearchQuery, setCourseSearchQuery] = useState('');

    // Selection State for Bulk User Actions
    const [selectedMemberIds, setSelectedMemberIds] = useState([]);
    const [removingBulk, setRemovingBulk] = useState(false);

    // Modal States
    const [openAddModal, setOpenAddModal] = useState(false);
    const [openBulkRemoveModal, setOpenBulkRemoveModal] = useState(false);
    const [openAssignCourseModal, setOpenAssignCourseModal] = useState(false);

    // Expiry Date Management States
    const [editingExpiryMember, setEditingExpiryMember] = useState(null);
    const [editingExpiryDate, setEditingExpiryDate] = useState('');
    const [savingExpiry, setSavingExpiry] = useState(false);
    const [openBulkExpiryModal, setOpenBulkExpiryModal] = useState(false);
    const [bulkExpiryDate, setBulkExpiryDate] = useState('');
    const [savingBulkExpiry, setSavingBulkExpiry] = useState(false);

    useEffect(() => {
        if (!id) return;

        const loadBatchData = async () => {
            setLoading(true);
            try {
                // 1. Check if batch is already in batches context
                let currentBatch = batches.find(b => b.id.toString() === id.toString());

                // 2. If not found in context (e.g. hard refresh), fetch directly by ID from server
                if (!currentBatch) {
                    const res = await getBatchByIdAction(id);
                    if (res?.success && res.data) {
                        currentBatch = res.data;
                    }
                }

                if (currentBatch) {
                    setBatch(currentBatch);
                    await Promise.all([
                        fetchMembers(currentBatch.id),
                        fetchCourses(currentBatch.id)
                    ]);
                } else {
                    setBatch(null);
                }
            } catch (err) {
                console.error('Error loading batch:', err);
                setBatch(null);
            } finally {
                setLoading(false);
            }
        };

        loadBatchData();
    }, [id]);

    useEffect(() => {
        fetchUsers();
    }, []);

    const fetchMembers = async (batchId) => {
        try {
            const data = await getBatchMembers(batchId);
            // Sort by joined_at descending (newest enrolled first)
            const sorted = (data || []).sort((a, b) => {
                const dateA = a.joined_at ? new Date(a.joined_at).getTime() : 0;
                const dateB = b.joined_at ? new Date(b.joined_at).getTime() : 0;
                return dateB - dateA;
            });
            setMembers(sorted);
            setSelectedMemberIds([]);
        } catch (error) {
            console.error('Failed to fetch members', error);
        }
    };

    const fetchCourses = async (batchId) => {
        try {
            setLoadingCourses(true);
            const res = await getBatchCoursesAction(batchId);
            if (res?.success) {
                setCourses(res.data || []);
            } else {
                console.error('Failed to fetch batch courses:', res?.error);
            }
        } catch (err) {
            console.error('Error fetching batch courses:', err);
        } finally {
            setLoadingCourses(false);
        }
    };

    const handleRemoveMember = async (memberId) => {
        if (confirm('Are you sure you want to remove this user from the batch?')) {
            try {
                await removeMembersFromBatch(id, [memberId]);
                fetchMembers(id);
            } catch (error) {
                alert('Failed to remove member: ' + error.message);
            }
        }
    };

    const handleToggleSelectMember = (memberId) => {
        setSelectedMemberIds(prev =>
            prev.includes(memberId) ? prev.filter(x => x !== memberId) : [...prev, memberId]
        );
    };

    const handleToggleSelectAll = () => {
        if (selectedMemberIds.length === filteredMembers.length) {
            setSelectedMemberIds([]);
        } else {
            setSelectedMemberIds(filteredMembers.map(m => m.id));
        }
    };

    const handleSaveMemberExpiry = async (e) => {
        if (e) e.preventDefault();
        if (!editingExpiryMember) return;
        try {
            setSavingExpiry(true);
            const res = await updateBatchMemberExpiryAction(id, [editingExpiryMember.id], editingExpiryDate || null);
            if (res?.success) {
                await fetchMembers(id);
                setEditingExpiryMember(null);
            } else {
                alert('Failed to update expiry: ' + (res?.error || 'Unknown error'));
            }
        } catch (error) {
            alert('Failed to update expiry: ' + error.message);
        } finally {
            setSavingExpiry(false);
        }
    };

    const handleBulkUpdateExpiry = async (e) => {
        if (e) e.preventDefault();
        if (selectedMemberIds.length === 0) return;
        try {
            setSavingBulkExpiry(true);
            const res = await updateBatchMemberExpiryAction(id, selectedMemberIds, bulkExpiryDate || null);
            if (res?.success) {
                await fetchMembers(id);
                setOpenBulkExpiryModal(false);
                setSelectedMemberIds([]);
                alert(`Successfully updated expiry for ${selectedMemberIds.length} user(s).`);
            } else {
                alert('Failed to update bulk expiry: ' + (res?.error || 'Unknown error'));
            }
        } catch (error) {
            alert('Failed to update bulk expiry: ' + error.message);
        } finally {
            setSavingBulkExpiry(false);
        }
    };

    const handleBulkRemoveSelected = async () => {
        if (selectedMemberIds.length === 0) return;
        if (confirm(`Are you sure you want to remove all ${selectedMemberIds.length} selected user(s) from this batch?`)) {
            try {
                setRemovingBulk(true);
                await removeMembersFromBatch(id, selectedMemberIds);
                alert(`Successfully removed ${selectedMemberIds.length} user(s) from the batch.`);
                fetchMembers(id);
            } catch (error) {
                alert('Failed to remove selected members: ' + error.message);
            } finally {
                setRemovingBulk(false);
            }
        }
    };

    const handleRemoveCourse = async (courseId, courseTitle) => {
        if (confirm(`Are you sure you want to remove "${courseTitle || 'this course'}" from this batch?`)) {
            try {
                const res = await removeCourseFromBatchAction(id, courseId);
                if (res?.success) {
                    await fetchCourses(id);
                } else {
                    alert('Failed to remove course: ' + (res?.error || 'Unknown error'));
                }
            } catch (error) {
                alert('Failed to remove course: ' + error.message);
            }
        }
    };

    const filteredMembers = members.filter(member =>
        (member.display_name || member.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.email || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filteredCourses = courses.filter(course =>
        (course.title || '').toLowerCase().includes(courseSearchQuery.toLowerCase())
    );

    if (loading && !batch) {
        return <div className="p-10 text-center text-slate-500">Loading...</div>;
    }

    if (!batch && !loading) {
        return (
            <div className="p-10 text-center">
                <h2 className="text-2xl font-semibold text-slate-900 mb-4">Batch not found</h2>
                <button
                    onClick={() => router.push('/batches')}
                    className="px-6 py-2.5 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition-colors font-medium cursor-pointer"
                >
                    Back to Batches
                </button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50">
            {/* Header */}
            <div className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => router.push('/batches')}
                        className="flex items-center justify-center p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                        title="Back to Batches"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 m-0">{batch?.name}</h1>
                        <div className="text-sm text-slate-500 mt-1 flex items-center gap-2">
                            <span>{members.length} Users Enrolled</span>
                            <span>•</span>
                            <span>{courses.length} Courses Assigned</span>
                        </div>
                    </div>
                </div>

                {/* Contextual Action Buttons */}
                <div className="flex items-center gap-3">
                    {activeTab === 'users' ? (
                        <>
                            <button
                                onClick={() => setOpenBulkRemoveModal(true)}
                                className="flex items-center gap-2 px-4 py-2.5 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 rounded-lg transition-colors font-medium text-sm cursor-pointer"
                                title="Paste email list to remove multiple users"
                            >
                                <Trash2 size={16} /> Bulk Remove by Emails
                            </button>
                            <button
                                onClick={() => setOpenAddModal(true)}
                                className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm cursor-pointer"
                            >
                                <Plus size={18} /> Add Member
                            </button>
                        </>
                    ) : (
                        <button
                            onClick={() => setOpenAssignCourseModal(true)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm cursor-pointer"
                        >
                            <Plus size={18} /> Assign Course
                        </button>
                    )}
                </div>
            </div>

            {/* Tab Navigation */}
            <div className="bg-white border-b border-slate-200 px-8">
                <div className="max-w-7xl mx-auto flex gap-8">
                    <button
                        onClick={() => setActiveTab('users')}
                        className={`flex items-center gap-2 py-3.5 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer bg-transparent border-t-0 border-l-0 border-r-0 ${
                            activeTab === 'users'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        <Users size={18} />
                        <span>Users</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                            activeTab === 'users' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                            {members.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('courses')}
                        className={`flex items-center gap-2 py-3.5 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer bg-transparent border-t-0 border-l-0 border-r-0 ${
                            activeTab === 'courses'
                                ? 'border-blue-600 text-blue-600'
                                : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                    >
                        <BookOpen size={18} />
                        <span>Courses</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                            activeTab === 'courses' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                            {courses.length}
                        </span>
                    </button>
                </div>
            </div>

            {/* Main Tab Content */}
            <div className="p-8 max-w-7xl mx-auto">
                {activeTab === 'users' && (
                    <div>
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-semibold text-slate-900 m-0">Enrolled Users</h3>
                            <div className="relative w-80">
                                <input
                                    type="text"
                                    placeholder="Search users..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none text-sm transition-all"
                                />
                                <Search size={18} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            </div>
                        </div>

                        {/* Bulk Actions Banner */}
                        {selectedMemberIds.length > 0 && (
                            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl px-5 py-3 mb-4 shadow-sm animate-in fade-in duration-150">
                                <div className="flex items-center gap-3">
                                    <span className="font-semibold text-blue-900 text-sm">
                                        {selectedMemberIds.length} user(s) selected
                                    </span>
                                    <button
                                        onClick={() => setSelectedMemberIds(filteredMembers.map(m => m.id))}
                                        className="text-xs text-blue-600 hover:text-blue-800 underline font-medium cursor-pointer bg-transparent border-none p-0"
                                    >
                                        Select All ({filteredMembers.length})
                                    </button>
                                    <button
                                        onClick={() => setSelectedMemberIds([])}
                                        className="text-xs text-slate-500 hover:text-slate-700 underline font-medium ml-2 cursor-pointer bg-transparent border-none p-0"
                                    >
                                        Clear Selection
                                    </button>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => {
                                            setBulkExpiryDate('');
                                            setOpenBulkExpiryModal(true);
                                        }}
                                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors shadow-sm cursor-pointer"
                                    >
                                        <Calendar size={16} />
                                        Update Expiry ({selectedMemberIds.length})
                                    </button>
                                    <button
                                        onClick={handleBulkRemoveSelected}
                                        disabled={removingBulk}
                                        className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium text-sm transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                    >
                                        <Trash2 size={16} />
                                        {removingBulk ? 'Removing...' : `Remove Selected (${selectedMemberIds.length})`}
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                            <table className="w-full border-collapse">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-10">
                                            <input
                                                type="checkbox"
                                                checked={filteredMembers.length > 0 && selectedMemberIds.length === filteredMembers.length}
                                                onChange={handleToggleSelectAll}
                                                className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                                title="Select all visible users"
                                            />
                                        </th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">User</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Email</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Contact</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Enrolled At</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Expiry Date</th>
                                        <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredMembers.length > 0 ? (
                                        filteredMembers.map(member => (
                                            <tr
                                                key={member.id}
                                                className={`hover:bg-slate-50 transition-colors ${selectedMemberIds.includes(member.id) ? 'bg-blue-50/50' : ''}`}
                                            >
                                                <td className="px-4 py-4 w-10">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedMemberIds.includes(member.id)}
                                                        onChange={() => handleToggleSelectMember(member.id)}
                                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                                    />
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                                                            {member.photo_url ? (
                                                                <img src={member.photo_url} alt="" className="w-full h-full object-cover" />
                                                            ) : (
                                                                <User size={16} className="text-slate-500" />
                                                            )}
                                                        </div>
                                                        <span className="font-medium text-slate-900 text-sm">
                                                            {member.display_name || member.name || 'Unknown User'}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-sm text-slate-600">{member.email}</td>
                                                <td className="px-5 py-4 text-sm text-slate-600">{member.phone_number || member.mobile || '--'}</td>
                                                <td className="px-5 py-4 text-sm text-slate-500 whitespace-nowrap">
                                                    {member.joined_at ? new Date(member.joined_at).toLocaleString('en-IN', {
                                                        day: '2-digit',
                                                        month: 'short',
                                                        year: 'numeric',
                                                        hour: '2-digit',
                                                        minute: '2-digit'
                                                    }) : '--'}
                                                </td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        {member.expires_at ? (
                                                            new Date(member.expires_at) < new Date() ? (
                                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700">
                                                                    <Calendar size={13} />
                                                                    Expired ({new Date(member.expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })})
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                    <Calendar size={13} />
                                                                    {new Date(member.expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                                                                Lifetime / No Expiry
                                                            </span>
                                                        )}
                                                        <button
                                                            onClick={() => {
                                                                setEditingExpiryMember(member);
                                                                setEditingExpiryDate(member.expires_at ? new Date(member.expires_at).toISOString().split('T')[0] : '');
                                                            }}
                                                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                                            title="Edit Expiry Date"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <button
                                                        onClick={() => handleRemoveMember(member.id)}
                                                        className="p-1.5 text-red-500 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                                        title="Remove from batch"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="7" className="px-10 py-16 text-center text-slate-500 text-sm">
                                                {members.length === 0 ? 'No users in this batch yet.' : 'No users match your search.'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'courses' && (
                    <div>
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
                            <div>
                                <h3 className="text-lg font-semibold text-slate-900 m-0">Assigned Courses</h3>
                                <p className="text-xs text-slate-500 mt-1 m-0">
                                    Students in this batch get instant access to all assigned courses.
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="relative w-72">
                                    <input
                                        type="text"
                                        placeholder="Search assigned courses..."
                                        value={courseSearchQuery}
                                        onChange={(e) => setCourseSearchQuery(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm transition-all"
                                    />
                                    <Search size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                </div>
                                <button
                                    onClick={() => setOpenAssignCourseModal(true)}
                                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm whitespace-nowrap cursor-pointer"
                                >
                                    <Plus size={16} /> Assign Course
                                </button>
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                            <table className="w-full border-collapse">
                                <thead className="bg-slate-50 border-b border-slate-200">
                                    <tr>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Course</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Description</th>
                                        <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Assigned Date</th>
                                        <th className="px-5 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {loadingCourses ? (
                                        <tr>
                                            <td colSpan="4" className="px-10 py-16 text-center text-slate-500 text-sm">
                                                Loading assigned courses...
                                            </td>
                                        </tr>
                                    ) : filteredCourses.length > 0 ? (
                                        filteredCourses.map(course => (
                                            <tr key={course.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3.5">
                                                        <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                                                            {course.image ? (
                                                                <img
                                                                    src={course.image}
                                                                    alt={course.title}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            ) : (
                                                                <BookOpen size={20} className="text-slate-400" />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <div className="font-semibold text-slate-900 text-sm">
                                                                {course.title}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-0.5">
                                                                ID: #{course.id}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-sm text-slate-600 max-w-md">
                                                    <p className="line-clamp-2 m-0 text-xs text-slate-500">
                                                        {course.description ? course.description.replace(/<[^>]*>/g, '') : '--'}
                                                    </p>
                                                </td>
                                                <td className="px-5 py-4 text-sm text-slate-500 whitespace-nowrap">
                                                    {course.assigned_at ? new Date(course.assigned_at).toLocaleDateString('en-IN', {
                                                        day: '2-digit',
                                                        month: 'short',
                                                        year: 'numeric'
                                                    }) : '--'}
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            onClick={() => router.push(`/courses/${course.id}`)}
                                                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
                                                        >
                                                            <span>View Course</span>
                                                            <ExternalLink size={12} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleRemoveCourse(course.id, course.title)}
                                                            className="p-1.5 text-red-500 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                                            title="Remove course from batch"
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="4" className="px-10 py-16 text-center text-slate-500 text-sm">
                                                {courses.length === 0 ? (
                                                    <div className="flex flex-col items-center justify-center gap-3">
                                                        <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center text-blue-500">
                                                            <BookOpen size={28} />
                                                        </div>
                                                        <div className="font-semibold text-slate-800 text-base">
                                                            No courses assigned to this batch yet
                                                        </div>
                                                        <p className="text-xs text-slate-400 max-w-sm m-0">
                                                            Assign courses so that all members in this batch automatically receive full access.
                                                        </p>
                                                        <button
                                                            onClick={() => setOpenAssignCourseModal(true)}
                                                            className="mt-2 flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors shadow-sm cursor-pointer"
                                                        >
                                                            <Plus size={16} /> Assign Course
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span>No courses match &quot;{courseSearchQuery}&quot;</span>
                                                )}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            {/* Add Existing Users Modal (Bulk Add by Email) */}
            <AddExistingUsersModal
                isOpen={openAddModal}
                batch={batch}
                onClose={() => setOpenAddModal(false)}
                onSuccess={() => fetchMembers(id)}
            />

            {/* Bulk Remove by Email Modal */}
            <BulkRemoveUsersModal
                isOpen={openBulkRemoveModal}
                batch={batch}
                onClose={() => setOpenBulkRemoveModal(false)}
                onSuccess={() => fetchMembers(id)}
            />

            {/* Assign Courses to Batch Modal */}
            <AssignCoursesToBatchModal
                isOpen={openAssignCourseModal}
                batch={batch}
                onClose={() => setOpenAssignCourseModal(false)}
                onSuccess={() => fetchCourses(id)}
            />

            {/* Single Member Expiry Edit Modal */}
            {editingExpiryMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 m-0">Edit Expiry Date</h3>
                                <p className="text-xs text-slate-500 mt-1 m-0">
                                    {editingExpiryMember.display_name || editingExpiryMember.email}
                                </p>
                            </div>
                            <button
                                onClick={() => setEditingExpiryMember(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveMemberExpiry} className="mt-4 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                                    Valid Till / Expiry Date
                                </label>
                                <input
                                    type="date"
                                    value={editingExpiryDate}
                                    onChange={(e) => setEditingExpiryDate(e.target.value)}
                                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                                <p className="text-xs text-slate-400 mt-1.5 m-0">
                                    Leave blank for lifetime / unlimited access.
                                </p>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setEditingExpiryMember(null)}
                                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingExpiry}
                                    className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    {savingExpiry ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                                    {savingExpiry ? 'Saving...' : 'Save Expiry'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Bulk Expiry Update Modal */}
            {openBulkExpiryModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="text-lg font-bold text-slate-900 m-0">Update Expiry for Selected Users</h3>
                                <p className="text-xs text-slate-500 mt-1 m-0">
                                    Updating {selectedMemberIds.length} user(s) in this batch
                                </p>
                            </div>
                            <button
                                onClick={() => setOpenBulkExpiryModal(false)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleBulkUpdateExpiry} className="mt-4 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                                    New Expiry Date
                                </label>
                                <input
                                    type="date"
                                    value={bulkExpiryDate}
                                    onChange={(e) => setBulkExpiryDate(e.target.value)}
                                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                                <p className="text-xs text-slate-400 mt-1.5 m-0">
                                    Leave blank to grant lifetime / unlimited access to all selected users.
                                </p>
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setOpenBulkExpiryModal(false)}
                                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingBulkExpiry}
                                    className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    {savingBulkExpiry ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                                    {savingBulkExpiry ? 'Updating...' : 'Update Expiry'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BatchDetailsPage;
