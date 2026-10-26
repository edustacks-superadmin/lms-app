'use client';

import React, { useState, useEffect } from 'react';
import { X, Search, Check, Mail, Phone, Loader2 } from 'lucide-react';
import { recordCashPayment, searchMembersForPayment } from '../app/actions/order';

const RecordCashPaymentModal = ({ isOpen, onClose, product, users }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [isSearching, setIsSearching] = useState(false);
    const [selectedUser, setSelectedUser] = useState(null);
    const [amount, setAmount] = useState('');
    const [notes, setNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen && product) {
            setAmount(product.price || '');
            setSearchTerm('');
            setSearchResults([]);
            setSelectedUser(null);
            setNotes('');
        }
    }, [isOpen, product]);

    // Real-time debounced member search
    useEffect(() => {
        if (!isOpen || selectedUser) {
            setSearchResults([]);
            return;
        }

        const trimmed = searchTerm.trim();
        if (trimmed.length < 2) {
            setSearchResults([]);
            setIsSearching(false);
            return;
        }

        let isCancelled = false;
        setIsSearching(true);

        const timer = setTimeout(async () => {
            try {
                const res = await searchMembersForPayment({
                    search: trimmed,
                    instituteId: product?.institute_id || 10
                });

                if (!isCancelled) {
                    if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
                        setSearchResults(res.data);
                    } else if (users && users.length > 0) {
                        // Fallback to prop users if available
                        const filtered = users.filter(user =>
                            (user.displayName || user.name || '').toLowerCase().includes(trimmed.toLowerCase()) ||
                            (user.email || '').toLowerCase().includes(trimmed.toLowerCase()) ||
                            (user.phone_number || user.phone || '').includes(trimmed)
                        ).slice(0, 15);
                        setSearchResults(filtered);
                    } else {
                        setSearchResults([]);
                    }
                    setIsSearching(false);
                }
            } catch (err) {
                console.error('Error searching members:', err);
                if (!isCancelled) {
                    setIsSearching(false);
                }
            }
        }, 300);

        return () => {
            isCancelled = true;
            clearTimeout(timer);
        };
    }, [searchTerm, isOpen, selectedUser, product?.institute_id, users]);

    if (!isOpen || !product) return null;

    const handleSubmit = async () => {
        if (!selectedUser) {
            alert('Please select a user');
            return;
        }
        if (!amount || isNaN(amount) || Number(amount) < 0) {
            alert('Please enter a valid amount');
            return;
        }

        try {
            setIsSubmitting(true);
            const result = await recordCashPayment({
                productId: product.id,
                memberId: selectedUser.id,
                amount: amount,
                notes: notes,
                productName: product.title,
                userEmail: selectedUser.email,
                userId: selectedUser.auth_user_id || selectedUser.id,
                instituteId: product.institute_id || 10
            });

            if (result.success) {
                alert('Payment recorded successfully!');
                onClose();
            } else {
                alert('Error recording payment: ' + (result.error || 'Failed'));
            }
        } catch (error) {
            console.error('Submit error:', error);
            alert('An unexpected error occurred: ' + error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[2000] p-4">
            <div className="bg-white rounded-xl p-6 max-w-[500px] w-full max-h-[90vh] flex flex-col gap-4 shadow-2xl">
                <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                    <h3 className="m-0 text-lg font-semibold text-slate-900">Record Cash Payment</h3>
                    <button onClick={onClose} className="border-none bg-transparent cursor-pointer p-1 text-gray-400 hover:text-gray-600 rounded">
                        <X size={20} />
                    </button>
                </div>

                {/* Product Summary */}
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg">
                    <div className="text-xs text-slate-500 font-medium mb-0.5">Product Package</div>
                    <div className="font-semibold text-slate-900 text-sm truncate">{product.title}</div>
                </div>

                {/* User Search & Selection */}
                <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-700">Select User</label>
                    {selectedUser ? (
                        <div className="flex items-center justify-between p-3 border border-blue-200 bg-blue-50/70 rounded-lg">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                                    {(selectedUser.displayName || selectedUser.email || 'U').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 text-sm truncate">
                                        {selectedUser.displayName || 'No Name'}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-xs text-blue-700 font-mono truncate">
                                        <Mail size={12} className="shrink-0" />
                                        <span className="truncate">{selectedUser.email || 'No Email'}</span>
                                    </div>
                                    {selectedUser.phone && (
                                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                            <Phone size={11} className="shrink-0" />
                                            <span>{selectedUser.phone}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedUser(null);
                                    setSearchTerm('');
                                }}
                                className="p-1.5 hover:bg-blue-100 rounded-md text-slate-500 hover:text-slate-800 transition-colors shrink-0"
                                title="Change user"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    ) : (
                        <div className="relative">
                            <div className="flex items-center border border-gray-300 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 rounded-md py-2 px-3 bg-white">
                                <Search size={16} className="text-gray-400 mr-2 shrink-0" />
                                <input
                                    type="text"
                                    placeholder="Search by name, email, or phone..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    autoFocus
                                    className="border-none outline-none w-full text-sm bg-transparent"
                                />
                                {isSearching && (
                                    <Loader2 size={16} className="text-blue-500 animate-spin mr-1 shrink-0" />
                                )}
                                {searchTerm && !isSearching && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchTerm('')}
                                        className="border-none bg-transparent cursor-pointer p-0 text-gray-400 hover:text-gray-600"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Dropdown Results */}
                            {searchTerm.trim().length >= 2 && (
                                <div className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-lg mt-1 max-h-[220px] overflow-y-auto shadow-xl z-30">
                                    {isSearching ? (
                                        <div className="p-4 text-center text-gray-500 text-sm flex items-center justify-center gap-2">
                                            <Loader2 size={16} className="animate-spin text-blue-500" />
                                            <span>Searching users...</span>
                                        </div>
                                    ) : searchResults.length > 0 ? (
                                        searchResults.map(user => (
                                            <div
                                                key={user.id}
                                                onClick={() => {
                                                    setSelectedUser(user);
                                                    setSearchTerm('');
                                                    setSearchResults([]);
                                                }}
                                                className="p-2.5 px-3 cursor-pointer border-b border-gray-100 last:border-none hover:bg-blue-50/60 transition-colors flex items-center justify-between gap-2"
                                            >
                                                <div className="min-w-0 flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                                                        {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-medium text-sm text-slate-900 truncate">
                                                            {user.displayName || 'No Name'}
                                                        </div>
                                                        <div className="text-xs text-blue-600 flex items-center gap-1 font-mono truncate">
                                                            <Mail size={11} className="shrink-0" />
                                                            <span className="truncate">{user.email || 'No email'}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                {user.phone && (
                                                    <span className="text-xs text-gray-400 font-mono shrink-0 hidden sm:inline">
                                                        {user.phone}
                                                    </span>
                                                )}
                                            </div>
                                        ))
                                    ) : (
                                        <div className="p-4 text-center text-gray-400 text-sm">
                                            No users found for &quot;{searchTerm}&quot;
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Amount */}
                <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-700">Amount (₹)</label>
                    <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="Enter amount"
                        className="w-full p-2.5 border border-gray-300 rounded-md text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                </div>

                {/* Notes */}
                <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-700">Notes (Optional)</label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Add payment details..."
                        className="w-full p-2.5 border border-gray-300 rounded-md text-sm min-h-[70px] resize-y outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                </div>

                {/* Actions */}
                <div className="flex gap-3 justify-end mt-2 pt-2 border-t border-gray-100">
                    <button
                        type="button"
                        onClick={onClose}
                        className="py-2.5 px-5 rounded-lg border border-gray-300 bg-white cursor-pointer text-sm font-medium hover:bg-gray-50 text-slate-700"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting || !selectedUser || !amount}
                        className={`py-2.5 px-5 rounded-lg border-none text-white text-sm font-medium flex items-center gap-2 ${
                            isSubmitting
                                ? 'bg-green-400 cursor-not-allowed'
                                : 'bg-emerald-600 cursor-pointer hover:bg-emerald-700'
                        } disabled:opacity-50 disabled:cursor-not-allowed transition-colors`}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                <span>Recording...</span>
                            </>
                        ) : (
                            <>
                                <Check size={16} />
                                <span>Record Payment</span>
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default RecordCashPaymentModal;
