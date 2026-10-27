'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useBatches } from '../../../context/BatchContext';
import { useUsers } from '../../../context/UserContext';
import { getBatchByIdAction } from '../../../app/actions/batch';
import { ArrowLeft, User, Search, Trash2, Plus, X, Calendar, AlertTriangle, CheckCircle2 } from 'lucide-react';

const BatchDetailsPage = () => {
    const params = useParams();
    const router = useRouter();
    const { id } = params;
    const { batches, getBatchMembers, removeMembersFromBatch, addMembersToBatch } = useBatches();
    const { users, fetchUsers } = useUsers();

    const [batch, setBatch] = useState(null);
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');

    // Selection State for Bulk Actions
    const [selectedMemberIds, setSelectedMemberIds] = useState([]);
    const [removingBulk, setRemovingBulk] = useState(false);

    // Add Member Modal State
    const [openAddModal, setOpenAddModal] = useState(false);
    const [selectedUser, setSelectedUser] = useState('');
    const [expiryDate, setExpiryDate] = useState('');
    const [addingMember, setAddingMember] = useState(false);

    // Bulk Remove by Email Modal State
    const [openBulkRemoveModal, setOpenBulkRemoveModal] = useState(false);
    const [bulkEmailsInput, setBulkEmailsInput] = useState('');
    const [bulkRemovingByEmails, setBulkRemovingByEmails] = useState(false);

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
                    await fetchMembers(currentBatch.id);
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
            setLoading(true);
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
            console.error("Failed to fetch members", error);
        } finally {
            setLoading(false);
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

    const handleBulkRemoveByEmails = async () => {
        const rawEmails = bulkEmailsInput
            .split(/[\n,]+/)
            .map(e => e.trim().toLowerCase())
            .filter(Boolean);

        if (rawEmails.length === 0) {
            alert('Please enter at least one email address.');
            return;
        }

        const emailSet = new Set(rawEmails);
        const matchingMembers = members.filter(m => emailSet.has((m.email || '').toLowerCase().trim()));

        if (matchingMembers.length === 0) {
            alert('None of the entered emails are enrolled in this batch.');
            return;
        }

        if (confirm(`Found ${matchingMembers.length} enrolled member(s) matching your list. Do you want to remove them from this batch?`)) {
            try {
                setBulkRemovingByEmails(true);
                const idsToRemove = matchingMembers.map(m => m.id);
                await removeMembersFromBatch(id, idsToRemove);
                alert(`Successfully removed ${idsToRemove.length} member(s) from the batch.`);
                setOpenBulkRemoveModal(false);
                setBulkEmailsInput('');
                fetchMembers(id);
            } catch (error) {
                alert('Failed to remove members: ' + error.message);
            } finally {
                setBulkRemovingByEmails(false);
            }
        }
    };

    const handleAddMember = async (e) => {
        e.preventDefault();
        if (!selectedUser) return;

        try {
            setAddingMember(true);
            await addMembersToBatch(id, [selectedUser], expiryDate || null);
            setOpenAddModal(false);
            setSelectedUser('');
            setExpiryDate('');
            fetchMembers(id);
            alert('Member added successfully!');
        } catch (error) {
            console.error('Error adding member:', error);
            alert('Failed to add member: ' + error.message);
        } finally {
            setAddingMember(false);
        }
    };

    const filteredMembers = members.filter(member =>
        (member.display_name || member.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.email || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const availableUsers = users.filter(u => !members.some(m => m.id === u.id));

    if (loading && !batch) {
        return <div className="p-10 text-center text-slate-500">Loading...</div>;
    }

    if (!batch && !loading) {
        return (
            <div className="p-10 text-center">
                <h2 className="text-2xl font-semibold text-slate-900 mb-4">Batch not found</h2>
                <button
                    onClick={() => router.push('/batches')}
                    className="px-6 py-2.5 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition-colors font-medium"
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
                        className="flex items-center justify-center p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 m-0">{batch?.name}</h1>
                        <div className="text-sm text-slate-500 mt-1">
                            {members.length} Users Enrolled
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => setOpenBulkRemoveModal(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 rounded-lg transition-colors font-medium text-sm"
                        title="Paste email list to remove multiple users"
                    >
                        <Trash2 size={16} /> Bulk Remove by Emails
                    </button>
                    <button
                        onClick={() => setOpenAddModal(true)}
                        className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm font-medium text-sm"
                    >
                        <Plus size={18} /> Add Member
                    </button>
                </div>
            </div>

            {/* Content */}
            <div className="p-8 max-w-7xl mx-auto">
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
                                className="text-xs text-blue-600 hover:text-blue-800 underline font-medium"
                            >
                                Select All ({filteredMembers.length})
                            </button>
                            <button
                                onClick={() => setSelectedMemberIds([])}
                                className="text-xs text-slate-500 hover:text-slate-700 underline font-medium ml-2"
                            >
                                Clear Selection
                            </button>
                        </div>
                        <button
                            onClick={handleBulkRemoveSelected}
                            disabled={removingBulk}
                            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium text-sm transition-colors shadow-sm disabled:opacity-50"
                        >
                            <Trash2 size={16} />
                            {removingBulk ? 'Removing...' : `Remove Selected (${selectedMemberIds.length})`}
                        </button>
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
                                        <td className="px-5 py-4 text-right">
                                            <button
                                                onClick={() => handleRemoveMember(member.id)}
                                                className="p-1.5 text-red-500 hover:bg-red-50 rounded transition-colors"
                                                title="Remove from batch"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="6" className="px-10 py-16 text-center text-slate-500 text-sm">
                                        {members.length === 0 ? 'No users in this batch yet.' : 'No users match your search.'}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add Member Modal */}
            {openAddModal && (
                <div className="fixed inset-0 bg-black/50 z-[1000] flex items-center justify-center backdrop-blur-sm p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 animate-in zoom-in-95 duration-150">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold text-slate-900 m-0">Add Member to Batch</h3>
                            <button
                                onClick={() => setOpenAddModal(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAddMember}>
                            <div className="mb-4">
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Select User <span className="text-red-500">*</span>
                                </label>
                                <select
                                    value={selectedUser}
                                    onChange={(e) => setSelectedUser(e.target.value)}
                                    required
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white"
                                >
                                    <option value="">-- Choose a user --</option>
                                    {availableUsers.map(u => (
                                        <option key={u.id} value={u.id}>
                                            {u.display_name || u.name} ({u.email})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="mb-6">
                                <label className="block text-sm font-medium text-slate-700 mb-1">
                                    Expiry Date (Optional)
                                </label>
                                <input
                                    type="date"
                                    value={expiryDate}
                                    onChange={(e) => setExpiryDate(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                                />
                            </div>

                            <div className="flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setOpenAddModal(false)}
                                    className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={addingMember || !selectedUser}
                                    className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm shadow-sm disabled:opacity-50"
                                >
                                    {addingMember ? 'Adding...' : 'Add User'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Bulk Remove by Email Modal */}
            {openBulkRemoveModal && (
                <div className="fixed inset-0 bg-black/50 z-[1000] flex items-center justify-center backdrop-blur-sm p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-150">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-slate-900 m-0">Bulk Remove Users by Email</h3>
                            <button
                                onClick={() => setOpenBulkRemoveModal(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-full transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <p className="text-sm text-slate-600 mb-3">
                            Paste user emails below (separated by commas or new lines). Any matching enrolled members will be removed from this batch.
                        </p>

                        <textarea
                            value={bulkEmailsInput}
                            onChange={(e) => setBulkEmailsInput(e.target.value)}
                            placeholder="student1@example.com&#10;student2@example.com..."
                            rows={8}
                            className="w-full p-3 border border-slate-300 rounded-lg mb-4 font-mono text-xs focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                        />

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setOpenBulkRemoveModal(false)}
                                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleBulkRemoveByEmails}
                                disabled={bulkRemovingByEmails || !bulkEmailsInput.trim()}
                                className="px-5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium text-sm shadow-sm disabled:opacity-50 flex items-center gap-2"
                            >
                                <Trash2 size={16} />
                                {bulkRemovingByEmails ? 'Removing...' : 'Remove Matching Members'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BatchDetailsPage;
