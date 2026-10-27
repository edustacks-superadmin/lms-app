'use client';

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useBatches } from '../context/BatchContext';
import { checkUsersByEmail } from '../app/actions/user';

// Add Existing Users Modal Component (Bulk Add by Email)
const AddExistingUsersModal = ({ isOpen, batch, onClose, onSuccess }) => {
    const { addMembersToBatch } = useBatches();
    const [emailInput, setEmailInput] = useState('');
    const [foundUsers, setFoundUsers] = useState([]);
    const [notFoundEmails, setNotFoundEmails] = useState([]);
    const [checking, setChecking] = useState(false);
    const [adding, setAdding] = useState(false);
    const [expiryDate, setExpiryDate] = useState('');

    useEffect(() => {
        if (isOpen) {
            setEmailInput('');
            setFoundUsers([]);
            setNotFoundEmails([]);
            setChecking(false);
            setExpiryDate('');
        }
    }, [isOpen]);

    if (!isOpen || !batch) return null;

    const handleCheckUsers = async () => {
        setChecking(true);
        setFoundUsers([]);
        setNotFoundEmails([]);

        const emails = emailInput
            .split(/[\n,]+/) // Split by newline or comma
            .map(e => e.trim())
            .filter(e => e.length > 0);

        if (emails.length === 0) {
            setChecking(false);
            return;
        }

        try {
            const result = await checkUsersByEmail(emails);
            if (result.success) {
                setFoundUsers(result.foundUsers);
                setNotFoundEmails(result.notFoundEmails);
            } else {
                alert('Error checking users: ' + result.error);
            }
        } catch (err) {
            console.error('Failed to check users:', err);
            alert('Failed to verify users');
        } finally {
            setChecking(false);
        }
    };

    const handleConfirm = async () => {
        if (foundUsers.length === 0) return;

        setAdding(true);
        try {
            const userIds = foundUsers.map(u => u.id);
            await addMembersToBatch(batch.id, userIds, expiryDate);
            alert(`Successfully added ${userIds.length} users to ${batch.name}`);
            if (onSuccess) {
                onSuccess();
            }
            onClose();
        } catch (err) {
            console.error('Error adding users to batch:', err);
            alert('Failed to add users: ' + err.message);
        } finally {
            setAdding(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl p-6 w-[600px] max-h-[85vh] flex flex-col w-[90%] animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="m-0 text-lg font-semibold text-slate-900">Add Users to {batch.name}</h3>
                    <button onClick={onClose} className="border-none bg-none cursor-pointer hover:bg-slate-100 p-1 rounded-full transition-colors">
                        <X size={20} className="text-slate-500" />
                    </button>
                </div>

                <p className="text-sm text-slate-500 mb-3">
                    Enter user emails below (separated by commas or new lines).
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
                    className="w-full p-3 border border-slate-300 rounded-lg mb-4 font-mono resize-y text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />

                <div className="flex justify-end mb-4">
                    <button
                        onClick={handleCheckUsers}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm border-none cursor-pointer disabled:opacity-50"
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
                                <div className="text-sm font-bold text-green-700 mb-1">
                                    ✅ Found {foundUsers.length} user(s):
                                </div>
                                <div className="text-xs text-slate-600 max-h-[100px] overflow-y-auto pl-2 space-y-1">
                                    {foundUsers.map(u => (
                                        <div key={u.id}>{u.email} ({u.name})</div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {notFoundEmails.length > 0 && (
                            <div>
                                <div className="text-sm font-bold text-red-700 mb-1">
                                    ❌ Not Found {notFoundEmails.length} email(s):
                                </div>
                                <div className="text-xs text-slate-600 max-h-[100px] overflow-y-auto pl-2 space-y-1">
                                    {notFoundEmails.map((e, i) => (
                                        <div key={i}>{e}</div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="mb-5">
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                        Expiry Date (Optional)
                    </label>
                    <input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="w-full p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm"
                    />
                </div>

                <div className="flex gap-3 justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium text-sm border-none cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConfirm}
                        className="px-4 py-2 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition-colors font-medium text-sm border-none cursor-pointer disabled:opacity-50"
                        disabled={adding || foundUsers.length === 0}
                    >
                        {adding ? 'Adding...' : `Add ${foundUsers.length} User(s)`}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AddExistingUsersModal;
