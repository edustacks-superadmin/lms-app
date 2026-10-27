'use client';

import React, { useState, useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { useBatches } from '../context/BatchContext';

// Bulk Remove Users Modal Component (Bulk Remove by Email)
const BulkRemoveUsersModal = ({ isOpen, batch, onClose, onSuccess }) => {
    const { getBatchMembers, removeMembersFromBatch } = useBatches();
    const [emailInput, setEmailInput] = useState('');
    const [foundUsers, setFoundUsers] = useState([]);
    const [notFoundEmails, setNotFoundEmails] = useState([]);
    const [checking, setChecking] = useState(false);
    const [removing, setRemoving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setEmailInput('');
            setFoundUsers([]);
            setNotFoundEmails([]);
            setChecking(false);
            setRemoving(false);
        }
    }, [isOpen]);

    if (!isOpen || !batch) return null;

    const handleCheckUsers = async () => {
        setChecking(true);
        setFoundUsers([]);
        setNotFoundEmails([]);

        const emails = emailInput
            .split(/[\n,]+/) // Split by newline or comma
            .map(e => e.trim().toLowerCase())
            .filter(e => e.length > 0);

        if (emails.length === 0) {
            setChecking(false);
            return;
        }

        try {
            // Fetch enrolled members of this batch
            const batchMembers = await getBatchMembers(batch.id);
            const memberByEmail = new Map();
            (batchMembers || []).forEach(m => {
                if (m.email) {
                    memberByEmail.set(m.email.trim().toLowerCase(), m);
                }
            });

            const found = [];
            const notFound = [];
            const seen = new Set();

            emails.forEach(email => {
                if (seen.has(email)) return;
                seen.add(email);

                const member = memberByEmail.get(email);
                if (member) {
                    found.push({
                        id: member.id,
                        email: member.email,
                        name: member.display_name || member.name || 'User'
                    });
                } else {
                    notFound.push(email);
                }
            });

            setFoundUsers(found);
            setNotFoundEmails(notFound);
        } catch (err) {
            console.error('Failed to verify members:', err);
            alert('Failed to verify batch members: ' + err.message);
        } finally {
            setChecking(false);
        }
    };

    const handleConfirm = async () => {
        if (foundUsers.length === 0) return;

        if (!confirm(`Are you sure you want to remove ${foundUsers.length} user(s) from "${batch.name}"?`)) {
            return;
        }

        setRemoving(true);
        try {
            const userIds = foundUsers.map(u => u.id);
            await removeMembersFromBatch(batch.id, userIds);
            alert(`Successfully removed ${userIds.length} user(s) from ${batch.name}`);
            if (onSuccess) {
                onSuccess();
            }
            onClose();
        } catch (err) {
            console.error('Error removing users from batch:', err);
            alert('Failed to remove users: ' + err.message);
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl p-6 w-[600px] max-h-[85vh] flex flex-col w-[90%] animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="m-0 text-lg font-semibold text-slate-900">Remove Users from {batch.name}</h3>
                    <button onClick={onClose} className="border-none bg-none cursor-pointer hover:bg-slate-100 p-1 rounded-full transition-colors">
                        <X size={20} className="text-slate-500" />
                    </button>
                </div>

                <p className="text-sm text-slate-500 mb-3">
                    Enter user emails below (separated by commas or new lines) to verify and remove from this batch.
                </p>

                <textarea
                    value={emailInput}
                    onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (foundUsers.length > 0 || notFoundEmails.length > 0) {
                            setFoundUsers([]);
                            setNotFoundEmails([]);
                        }
                    }}
                    placeholder="student1@example.com, student2@example.com..."
                    rows={6}
                    className="w-full p-3 border border-slate-300 rounded-lg mb-4 font-mono resize-y text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                />

                <div className="flex justify-end mb-4">
                    <button
                        onClick={handleCheckUsers}
                        className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-900 transition-colors font-medium text-sm border-none cursor-pointer disabled:opacity-50"
                        disabled={!emailInput.trim() || checking}
                    >
                        {checking ? 'Checking...' : 'Check & Verify'}
                    </button>
                </div>

                {/* Results Area */}
                {(foundUsers.length > 0 || notFoundEmails.length > 0) && (
                    <div className="flex-1 overflow-y-auto border-t border-slate-100 pt-4 mb-4">
                        {foundUsers.length > 0 && (
                            <div className="mb-3">
                                <div className="text-sm font-bold text-red-700 mb-1 flex items-center gap-1.5">
                                    <AlertTriangle size={16} /> Found {foundUsers.length} enrolled user(s) to remove:
                                </div>
                                <div className="text-xs text-slate-600 max-h-[120px] overflow-y-auto pl-2 space-y-1">
                                    {foundUsers.map(u => (
                                        <div key={u.id} className="font-mono">{u.email} <span className="font-sans text-slate-500">({u.name})</span></div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {notFoundEmails.length > 0 && (
                            <div>
                                <div className="text-sm font-bold text-amber-700 mb-1">
                                    ℹ️ Not enrolled in this batch ({notFoundEmails.length} email(s)):
                                </div>
                                <div className="text-xs text-slate-500 max-h-[100px] overflow-y-auto pl-2 space-y-1">
                                    {notFoundEmails.map((e, i) => (
                                        <div key={i} className="font-mono">{e}</div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="flex gap-3 justify-end mt-2">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium text-sm border-none cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConfirm}
                        className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium text-sm border-none cursor-pointer disabled:opacity-50"
                        disabled={removing || foundUsers.length === 0}
                    >
                        {removing ? 'Removing...' : `Remove ${foundUsers.length} User(s)`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BulkRemoveUsersModal;
