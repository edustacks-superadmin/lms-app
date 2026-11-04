'use client';

import React, { useState, useEffect } from 'react';
import {
    Compass,
    Plus,
    Trash2,
    Edit2,
    Save,
    ArrowUp,
    ArrowDown,
    ExternalLink,
    Eye,
    EyeOff,
    HelpCircle,
    CheckCircle2,
    ArrowLeft,
    Box,
    ShoppingBag,
    Home,
    FileText,
    Award,
    BookOpen,
    Image as ImageIcon,
    Building2,
    Loader2,
    X,
    Check
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useToast } from '../../../context/ToastContext';
import { useInstitute } from '../../../context/InstituteContext';

export default function NavigationSettingsPage() {
    const router = useRouter();
    const { showToast } = useToast();
    const { institute, fetchInstitute } = useInstitute();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Standard toggles
    const [standardMenu, setStandardMenu] = useState({
        showHome: true,
        showStore: true,
        show3dLab: false,
        showPosts: true,
        showSuccessStories: true,
        showResources: true,
        showGallery: true,
        showCompany: true
    });

    // Custom links
    const [customLinks, setCustomLinks] = useState([]);

    // Modal / form state for custom link
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingIndex, setEditingIndex] = useState(null);
    const [linkForm, setLinkForm] = useState({
        label: '',
        url: '',
        openNewTab: false,
        enabled: true
    });

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/settings/navigation');
            const data = await res.json();
            if (data.success && data.headerMenu) {
                const hm = data.headerMenu;
                setStandardMenu({
                    showHome: hm.showHome !== false,
                    showStore: hm.showStore !== false,
                    show3dLab: Boolean(hm.show3dLab),
                    showPosts: hm.showPosts !== false,
                    showSuccessStories: hm.showSuccessStories !== false,
                    showResources: hm.showResources !== false,
                    showGallery: hm.showGallery !== false,
                    showCompany: hm.showCompany !== false
                });
                setCustomLinks(Array.isArray(hm.customLinks) ? hm.customLinks : []);
            }
        } catch (error) {
            console.error('Error loading navigation settings:', error);
            showToast('Failed to load navigation settings', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = {
                headerMenu: {
                    ...standardMenu,
                    customLinks
                }
            };

            const res = await fetch('/api/admin/settings/navigation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) throw new Error('Failed to save settings');

            if (fetchInstitute) {
                await fetchInstitute();
            }

            showToast('Header navigation settings saved successfully!', 'success');
        } catch (error) {
            console.error('Error saving navigation:', error);
            showToast('Error saving navigation: ' + error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const toggleStandardItem = (key) => {
        setStandardMenu(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    // Custom Link Actions
    const handleOpenAddModal = () => {
        setEditingIndex(null);
        setLinkForm({
            label: '',
            url: '',
            openNewTab: false,
            enabled: true
        });
        setIsModalOpen(true);
    };

    const handleOpenEditModal = (index) => {
        setEditingIndex(index);
        setLinkForm({ ...customLinks[index] });
        setIsModalOpen(true);
    };

    const handleSaveLink = (e) => {
        e.preventDefault();
        if (!linkForm.label.trim() || !linkForm.url.trim()) {
            showToast('Please enter both Label and URL', 'error');
            return;
        }

        const updated = [...customLinks];
        if (editingIndex !== null) {
            updated[editingIndex] = {
                ...linkForm,
                id: updated[editingIndex].id || `link-${Date.now()}`
            };
        } else {
            updated.push({
                ...linkForm,
                id: `link-${Date.now()}`
            });
        }

        setCustomLinks(updated);
        setIsModalOpen(false);
        showToast(editingIndex !== null ? 'Link updated' : 'Link added', 'success');
    };

    const handleDeleteLink = (index) => {
        if (confirm('Are you sure you want to delete this custom menu item?')) {
            const updated = customLinks.filter((_, i) => i !== index);
            setCustomLinks(updated);
            showToast('Menu item removed', 'info');
        }
    };

    const handleMoveLink = (index, direction) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= customLinks.length) return;
        const updated = [...customLinks];
        const temp = updated[index];
        updated[index] = updated[targetIndex];
        updated[targetIndex] = temp;
        setCustomLinks(updated);
    };

    const handleToggleLinkActive = (index) => {
        const updated = [...customLinks];
        updated[index] = {
            ...updated[index],
            enabled: updated[index].enabled === false ? true : false
        };
        setCustomLinks(updated);
    };

    const standardItemsConfig = [
        { key: 'showHome', label: 'Home', icon: Home, desc: 'Public landing page link (/)' },
        { key: 'showStore', label: 'Store', icon: ShoppingBag, desc: 'Courses and store products (/store)' },
        { key: 'show3dLab', label: '3D Lab', icon: Box, desc: 'Interactive 3D model lab (/3d-lab). Only enable if relevant to your students.' },
        { key: 'showPosts', label: 'Posts & Blog', icon: FileText, desc: 'Public blog articles and notifications (/posts)' },
        { key: 'showSuccessStories', label: 'Success Stories', icon: Award, desc: 'Achievers, results & selfie booth dropdown' },
        { key: 'showResources', label: 'Free Resources', icon: BookOpen, desc: 'Syllabus, PYQs, and study materials dropdown' },
        { key: 'showGallery', label: 'Gallery', icon: ImageIcon, desc: 'Photo and video gallery dropdown (/gallery)' },
        { key: 'showCompany', label: 'Company Dropdown', icon: Building2, desc: 'About Us, Instructors, Careers, and FAQ links' },
    ];

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[450px]">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                    <p className="text-slate-500 font-medium">Loading navigation settings...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 md:p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in duration-300">
            {/* Header */}
            <div>
                <button
                    onClick={() => router.back()}
                    className="flex items-center gap-2 text-slate-500 bg-transparent border-none cursor-pointer mb-4 hover:text-slate-800 transition text-sm font-medium"
                >
                    <ArrowLeft size={16} /> Back
                </button>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
                            <Compass className="text-blue-600" size={28} />
                            Header & Navigation Menu
                        </h1>
                        <p className="text-slate-500 text-sm mt-1">
                            Customize the public header navigation links, toggle features, or add your own custom links.
                        </p>
                    </div>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium text-sm transition shadow-sm hover:shadow disabled:opacity-50"
                    >
                        {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                        Save Changes
                    </button>
                </div>
            </div>

            {/* Live Header Preview */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 overflow-hidden">
                <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Eye size={14} /> Live Header Preview
                    </span>
                    <span className="text-xs text-slate-400">Preview changes as you toggle below</span>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between overflow-x-auto">
                    {/* Logo Mock */}
                    <div className="flex items-center gap-2.5 shrink-0 pr-4">
                        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm">
                            {(institute?.name || 'E').charAt(0)}
                        </div>
                        <span className="font-bold text-sm text-slate-800">
                            {institute?.name || "Institute Name"}
                        </span>
                    </div>

                    {/* Nav Items Preview */}
                    <div className="flex items-center gap-2 shrink-0">
                        {standardMenu.showHome && (
                            <span className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 rounded-md">Home</span>
                        )}
                        {standardMenu.showStore && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Store</span>
                        )}
                        {standardMenu.show3dLab && (
                            <span className="px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 rounded-md border border-amber-200">3D Lab</span>
                        )}
                        {standardMenu.showPosts && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Posts</span>
                        )}
                        {standardMenu.showSuccessStories && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Success Stories ▾</span>
                        )}
                        {standardMenu.showResources && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Free Resources ▾</span>
                        )}
                        {standardMenu.showGallery && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Gallery ▾</span>
                        )}
                        {standardMenu.showCompany && (
                            <span className="px-2.5 py-1 text-xs font-medium text-slate-600">Company ▾</span>
                        )}
                        {customLinks.filter(l => l.enabled !== false).map((l, i) => (
                            <span key={i} className="px-2.5 py-1 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-md border border-indigo-100 flex items-center gap-1">
                                {l.label}
                                {l.openNewTab && <ExternalLink size={10} />}
                            </span>
                        ))}
                    </div>

                    {/* Right side mock */}
                    <div className="hidden sm:flex items-center gap-2 pl-4 shrink-0">
                        <span className="text-xs text-blue-600 font-semibold px-2 py-1 border border-blue-600 rounded">Sign Up</span>
                        <span className="text-xs bg-blue-600 text-white font-semibold px-2.5 py-1 rounded">Login</span>
                    </div>
                </div>
            </div>

            {/* Standard Nav Items */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                <div className="mb-5">
                    <h2 className="text-lg font-bold text-slate-900">Standard Navigation Menu</h2>
                    <p className="text-slate-500 text-xs mt-0.5">
                        Toggle default pages on or off to match your institute's offerings.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {standardItemsConfig.map((item) => {
                        const Icon = item.icon;
                        const isEnabled = Boolean(standardMenu[item.key]);
                        return (
                            <div
                                key={item.key}
                                onClick={() => toggleStandardItem(item.key)}
                                className={`
                                    p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between
                                    ${isEnabled
                                        ? 'border-blue-200 bg-blue-50/40 hover:bg-blue-50/60'
                                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/60 opacity-60'}
                                `}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                        isEnabled ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'
                                    }`}>
                                        <Icon size={18} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold text-sm text-slate-800">{item.label}</span>
                                            {item.key === 'show3dLab' && (
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                                    Engineering Only
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{item.desc}</p>
                                    </div>
                                </div>

                                <div className={`
                                    w-11 h-6 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0
                                    ${isEnabled ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'}
                                `}>
                                    <div className="bg-white w-4 h-4 rounded-full shadow-md transform transition-transform" />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Custom Links Manager */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">Custom Menu Links</h2>
                        <p className="text-slate-500 text-xs mt-0.5">
                            Add external links, specific test series, community channels (Telegram, YouTube), or custom pages.
                        </p>
                    </div>
                    <button
                        onClick={handleOpenAddModal}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-semibold transition border border-indigo-200"
                    >
                        <Plus size={15} /> Add Menu Item
                    </button>
                </div>

                {customLinks.length === 0 ? (
                    <div className="text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                        <Compass className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                        <h4 className="font-semibold text-slate-700 text-sm">No custom menu links yet</h4>
                        <p className="text-slate-400 text-xs mt-1 max-w-sm mx-auto">
                            Click "Add Menu Item" above to add custom links (e.g., Telegram group, YouTube playlist, or custom page).
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {customLinks.map((link, idx) => (
                            <div
                                key={link.id || idx}
                                className={`
                                    p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all
                                    ${link.enabled !== false ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-50 border-slate-200 opacity-60'}
                                `}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="flex flex-col gap-0.5 shrink-0">
                                        <button
                                            onClick={() => handleMoveLink(idx, -1)}
                                            disabled={idx === 0}
                                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded"
                                            title="Move Up"
                                        >
                                            <ArrowUp size={14} />
                                        </button>
                                        <button
                                            onClick={() => handleMoveLink(idx, 1)}
                                            disabled={idx === customLinks.length - 1}
                                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded"
                                            title="Move Down"
                                        >
                                            <ArrowDown size={14} />
                                        </button>
                                    </div>

                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-semibold text-sm text-slate-900 truncate">
                                                {link.label}
                                            </span>
                                            {link.openNewTab && (
                                                <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded flex items-center gap-0.5">
                                                    New Tab <ExternalLink size={9} />
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-400 truncate mt-0.5 font-mono">
                                            {link.url}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        onClick={() => handleToggleLinkActive(idx)}
                                        className={`p-2 rounded-lg text-xs font-medium transition ${
                                            link.enabled !== false ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'
                                        }`}
                                        title={link.enabled !== false ? 'Visible' : 'Hidden'}
                                    >
                                        {link.enabled !== false ? <Eye size={16} /> : <EyeOff size={16} />}
                                    </button>
                                    <button
                                        onClick={() => handleOpenEditModal(idx)}
                                        className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                                        title="Edit Link"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => handleDeleteLink(idx)}
                                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                        title="Delete Link"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Custom Link Add/Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                            <h3 className="font-bold text-base text-slate-900">
                                {editingIndex !== null ? 'Edit Custom Menu Link' : 'Add Custom Menu Link'}
                            </h3>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveLink} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                                    Menu Label *
                                </label>
                                <input
                                    type="text"
                                    value={linkForm.label}
                                    onChange={(e) => setLinkForm({ ...linkForm, label: e.target.value })}
                                    placeholder="e.g. TNPSC Test Series, Telegram, YouTube"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                                    Target URL *
                                </label>
                                <input
                                    type="text"
                                    value={linkForm.url}
                                    onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })}
                                    placeholder="e.g. /exams or https://t.me/yourchannel"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    required
                                />
                                <p className="text-[11px] text-slate-400 mt-1">
                                    Use relative paths (e.g. <code>/exams</code>) for internal pages, or full URLs (e.g. <code>https://...</code>) for external links.
                                </p>
                            </div>

                            <div className="pt-2 border-t border-slate-100 space-y-3">
                                <label className="flex items-center gap-2.5 cursor-pointer text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={linkForm.openNewTab}
                                        onChange={(e) => setLinkForm({ ...linkForm, openNewTab: e.target.checked })}
                                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                                    />
                                    <span>Open link in new browser tab</span>
                                </label>

                                <label className="flex items-center gap-2.5 cursor-pointer text-sm text-slate-700">
                                    <input
                                        type="checkbox"
                                        checked={linkForm.enabled !== false}
                                        onChange={(e) => setLinkForm({ ...linkForm, enabled: e.target.checked })}
                                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                                    />
                                    <span>Active (visible on website header)</span>
                                </label>
                            </div>

                            <div className="pt-4 flex items-center justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl transition shadow-sm"
                                >
                                    {editingIndex !== null ? 'Update Link' : 'Add Link'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
