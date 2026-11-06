'use client';

import React, { useState, useEffect } from 'react';
import {
    Send,
    Bot,
    Plus,
    Trash2,
    CheckCircle,
    XCircle,
    RefreshCw,
    ExternalLink,
    AlertCircle,
    Eye,
    EyeOff,
    Sparkles,
    ShieldCheck,
    Radio,
    Repeat,
    Clock,
    Play,
    HelpCircle,
    BookOpen,
    Brain,
    Award
} from 'lucide-react';

export default function TelegramBroadcastTab() {
    const [loading, setLoading] = useState(true);
    const [savingConfig, setSavingConfig] = useState(false);
    const [testingBot, setTestingBot] = useState(false);
    const [botInfo, setBotInfo] = useState(null);
    const [showToken, setShowToken] = useState(false);

    // Config state
    const [botToken, setBotToken] = useState('');
    const [channels, setChannels] = useState([]);
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [websiteUrl, setWebsiteUrl] = useState('https://maheshiesacademy.edustacks.co.in');
    const [history, setHistory] = useState([]);

    // Loop mode scheduler state
    const [autoSchedule, setAutoSchedule] = useState({ enabled: true, frequency: '3x_daily' });
    const [lastLoopIndex, setLastLoopIndex] = useState(-1);
    const [lastLoopProductTitle, setLastLoopProductTitle] = useState(null);
    const [lastLoopSentAt, setLastLoopSentAt] = useState(null);
    const [channelLoopState, setChannelLoopState] = useState({});
    const [runningLoop, setRunningLoop] = useState(false);

    // Quiz Automation state
    const [quizConfig, setQuizConfig] = useState({ enabled: true, history: [] });
    const [runningQuizTopic, setRunningQuizTopic] = useState(null);

    // Channel Form modal / state
    const [showChannelModal, setShowChannelModal] = useState(false);
    const [newChannel, setNewChannel] = useState({
        name: '',
        chat_id: '',
        default_hashtags: '#MIAcademy',
        category_ids: []
    });

    // Broadcast Composer state
    const [selectedProductId, setSelectedProductId] = useState('');
    const [selectedChannelChatIds, setSelectedChannelChatIds] = useState([]);
    const [customCaption, setCustomCaption] = useState('');
    const [customButtonText, setCustomButtonText] = useState('🚀 View & Enrol');
    const [customHashtags, setCustomHashtags] = useState('#MIAcademy');
    const [broadcasting, setBroadcasting] = useState(false);
    const [testingChannelId, setTestingChannelId] = useState(null);

    useEffect(() => {
        fetchInitialData();
    }, []);

    const fetchInitialData = async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/admin/telegram?instituteId=10');
            const data = await res.json();
            if (data.success) {
                setBotToken(data.config?.bot_token || '');
                setChannels(data.config?.channels || []);
                setHistory(data.config?.history || []);
                setCategories(data.categories || []);
                setProducts(data.products || []);
                if (data.websiteUrl) setWebsiteUrl(data.websiteUrl);

                setAutoSchedule(data.config?.auto_schedule || { enabled: true, frequency: '3x_daily' });
                setLastLoopIndex(typeof data.config?.last_loop_index === 'number' ? data.config.last_loop_index : -1);
                setLastLoopProductTitle(data.config?.last_loop_product_title || null);
                setLastLoopSentAt(data.config?.last_loop_sent_at || null);
                setChannelLoopState(data.config?.channel_loop_state || {});
                if (data.quiz_config) setQuizConfig(data.quiz_config);

                // If token exists, test it
                if (data.config?.bot_token) {
                    testBotToken(data.config.bot_token);
                }

                // Default select first product if available
                if (data.products && data.products.length > 0) {
                    selectProduct(data.products[0], data.config?.channels || []);
                }
            }
        } catch (err) {
            console.error('Error fetching Telegram data:', err);
        }
        setLoading(false);
    };

    const testBotToken = async (tokenToTest) => {
        const token = tokenToTest || botToken;
        if (!token.trim()) return;
        setTestingBot(true);
        try {
            const res = await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'test_bot', bot_token: token.trim() })
            });
            const data = await res.json();
            if (data.success) {
                setBotInfo(data.bot);
            } else {
                setBotInfo(null);
                alert(`Bot token error: ${data.error}`);
            }
        } catch (err) {
            alert(`Error testing bot: ${err.message}`);
        }
        setTestingBot(false);
    };

    const handleSaveBotToken = async () => {
        setSavingConfig(true);
        try {
            const res = await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'save_config',
                    instituteId: 10,
                    bot_token: botToken,
                    channels
                })
            });
            const data = await res.json();
            if (data.success) {
                alert('Telegram Bot Token saved successfully!');
                testBotToken(botToken);
            } else {
                alert('Save failed: ' + data.error);
            }
        } catch (err) {
            alert('Error saving token: ' + err.message);
        }
        setSavingConfig(false);
    };

    const handleToggleAutoSchedule = async () => {
        const nextState = !autoSchedule.enabled;
        const updated = { ...autoSchedule, enabled: nextState, frequency: '3x_daily' };
        setAutoSchedule(updated);

        try {
            await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'save_config',
                    instituteId: 10,
                    bot_token: botToken,
                    channels,
                    auto_schedule: updated
                })
            });
        } catch (err) {
            console.error('Error toggling auto schedule:', err);
        }
    };

    // Helper: Filter products belonging to a specific channel
    const getChannelProductList = (channel, allChannels, allProducts) => {
        if (!channel || !allProducts) return [];
        const hasCategoryIds = Array.isArray(channel.category_ids) && channel.category_ids.length > 0;

        if (hasCategoryIds) {
            const matching = allProducts.filter(p => channel.category_ids.includes(p.category_id));
            if (matching.length > 0) return matching;
        }

        const otherChannelsClaimedCategoryIds = new Set(
            allChannels
                .filter(c => c.id !== channel.id && Array.isArray(c.category_ids) && c.category_ids.length > 0)
                .flatMap(c => c.category_ids)
        );

        const unclaimedProducts = allProducts.filter(p => !otherChannelsClaimedCategoryIds.has(p.category_id));
        if (unclaimedProducts.length > 0) return unclaimedProducts;

        return allProducts;
    };

        const handleToggleQuizAutoSchedule = async () => {
        const nextState = !quizConfig.enabled;
        const updated = { ...quizConfig, enabled: nextState };
        setQuizConfig(updated);

        try {
            await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'save_quiz_config',
                    instituteId: 10,
                    quiz_config: updated
                })
            });
        } catch (err) {
            console.error('Error toggling quiz auto schedule:', err);
        }
    };

    const handleTriggerQuiz = async (topic = 'all') => {
        if (!botToken.trim()) {
            alert('Please configure your Telegram Bot Token first.');
            return;
        }
        if (channels.length === 0) {
            alert('Please add at least one Telegram Channel first.');
            return;
        }

        setRunningQuizTopic(topic);
        try {
            const res = await fetch(`/api/cron/telegram-quiz?force=true&instituteId=10&topic=${topic}`);
            const data = await res.json();
            if (data.success) {
                const summary = data.dispatches && data.dispatches.length > 0
                    ? data.dispatches.map(d => `• ${d.channel_name} [${d.topic}]: ${d.success ? '✅ Quiz Poll Sent' : '❌ ' + d.error}`).join('\n')
                    : 'Dispatched successfully!';
                alert(`🎉 Telegram Daily Quiz Dispatched Across Channels!\n\n${summary}`);
                fetchInitialData();
            } else {
                alert('Quiz dispatch failed: ' + (data.message || data.error));
            }
        } catch (err) {
            alert('Error dispatching quiz: ' + err.message);
        }
        setRunningQuizTopic(null);
    };

    const handleTriggerLoopNow = async () => {
        if (!botToken.trim()) {
            alert('Please enter and save your Telegram Bot Token first.');
            return;
        }
        if (channels.length === 0) {
            alert('Please add at least one Telegram Channel first.');
            return;
        }

        setRunningLoop(true);
        try {
            const res = await fetch('/api/cron/telegram-broadcast?force=true&instituteId=10');
            const data = await res.json();
            if (data.success) {
                const summary = data.dispatches && data.dispatches.length > 0
                    ? data.dispatches.map(d => `• ${d.channel_name}:\n  [#${d.index + 1}/${d.total_channel_products}] ${d.product_title} -> ${d.success ? '✅ Delivered' : '❌ ' + d.error}`).join('\n\n')
                    : (data.product?.title || 'Slot executed');
                alert(`🎉 Automated Slot Dispatched Across Channels!\n\n${summary}`);
                fetchInitialData();
            } else {
                alert('Loop execution failed: ' + (data.message || data.error));
            }
        } catch (err) {
            alert('Error running loop: ' + err.message);
        }
        setRunningLoop(false);
    };

    const handleAddChannel = async (e) => {
        e.preventDefault();
        if (!newChannel.name.trim() || !newChannel.chat_id.trim()) {
            alert('Please provide Channel Name and Chat ID (e.g. @channelusername)');
            return;
        }

        const cleanChatId = newChannel.chat_id.trim().startsWith('@') || newChannel.chat_id.trim().startsWith('-100')
            ? newChannel.chat_id.trim()
            : `@${newChannel.chat_id.trim()}`;

        const updatedChannels = [
            ...channels,
            {
                id: 'ch_' + Date.now(),
                name: newChannel.name.trim(),
                chat_id: cleanChatId,
                default_hashtags: newChannel.default_hashtags.trim() || '#MIAcademy',
                category_ids: newChannel.category_ids || []
            }
        ];

        setChannels(updatedChannels);
        setShowChannelModal(false);
        setNewChannel({ name: '', chat_id: '', default_hashtags: '#MIAcademy', category_ids: [] });

        // Save immediately
        try {
            await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'save_config',
                    instituteId: 10,
                    bot_token: botToken,
                    channels: updatedChannels
                })
            });
        } catch (err) {
            console.error('Error saving channel:', err);
        }
    };

    const handleDeleteChannel = async (channelId) => {
        if (!confirm('Are you sure you want to remove this channel mapping?')) return;
        const updated = channels.filter(c => c.id !== channelId);
        setChannels(updated);
        try {
            await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'save_config',
                    instituteId: 10,
                    bot_token: botToken,
                    channels: updated
                })
            });
        } catch (err) {
            console.error('Error deleting channel:', err);
        }
    };

    const handleTestChannel = async (chatId) => {
        if (!botToken.trim()) {
            alert('Please enter and save your Bot Token first.');
            return;
        }
        setTestingChannelId(chatId);
        try {
            const res = await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'test_channel',
                    bot_token: botToken,
                    chat_id: chatId
                })
            });
            const data = await res.json();
            if (data.success) {
                alert(`Success! Test message delivered to ${chatId}`);
            } else {
                alert(`Failed: ${data.error}`);
            }
        } catch (err) {
            alert('Error sending test message: ' + err.message);
        }
        setTestingChannelId(null);
    };

    // When selecting a product, automatically select the matching channel
    const selectProduct = (product, currentChannels = channels) => {
        setSelectedProductId(String(product.id));

        // Auto-select channels mapped to this product's category
        const matchingChannels = currentChannels.filter(c =>
            c.category_ids && c.category_ids.includes(product.category_id)
        );

        if (matchingChannels.length > 0) {
            setSelectedChannelChatIds(matchingChannels.map(c => c.chat_id));
            if (matchingChannels[0].default_hashtags) {
                setCustomHashtags(matchingChannels[0].default_hashtags);
            }
        } else if (currentChannels.length > 0) {
            // Default to first channel
            setSelectedChannelChatIds([currentChannels[0].chat_id]);
        }
    };

    const handleBroadcast = async () => {
        if (!selectedProductId) {
            alert('Please select a product to promote');
            return;
        }
        if (!selectedChannelChatIds || selectedChannelChatIds.length === 0) {
            alert('Please select at least one channel to receive this promotion');
            return;
        }

        const selectedProd = products.find(p => String(p.id) === String(selectedProductId));
        const confirmMsg = `Send promotion for "${selectedProd?.title}" to ${selectedChannelChatIds.join(', ')}?`;
        if (!confirm(confirmMsg)) return;

        setBroadcasting(true);
        try {
            const res = await fetch('/api/admin/telegram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'broadcast_product',
                    instituteId: 10,
                    productId: selectedProductId,
                    channelChatIds: selectedChannelChatIds,
                    customCaption: customCaption.trim() || undefined,
                    customButtonText: customButtonText.trim() || '🚀 View & Enrol',
                    hashtags: customHashtags.trim() || undefined
                })
            });

            const data = await res.json();
            if (data.success) {
                alert('🎉 Broadcast successfully delivered to all selected Telegram channels!');
                fetchInitialData();
            } else {
                alert(`Broadcast finished with issues:\n${data.results?.map(r => `${r.chat_id}: ${r.success ? 'Sent' : r.error}`).join('\n') || data.error}`);
                fetchInitialData();
            }
        } catch (err) {
            alert('Error during broadcast: ' + err.message);
        }
        setBroadcasting(false);
    };

    const activeProduct = products.find(p => String(p.id) === String(selectedProductId));
    const activeCategory = categories.find(c => c.id === activeProduct?.category_id);

    if (loading) {
        return (
            <div className="p-12 text-center text-slate-500 flex items-center justify-center gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                Loading Telegram settings & products...
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header info banner */}
            <div className="bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 border border-sky-200 rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-[#229ED9] text-white flex items-center justify-center shadow-sm">
                        <Send className="w-6 h-6" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            Telegram Product Automation & Broadcast
                            <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                                Multi-Channel
                            </span>
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                            Automatically promote your courses, test series, and e-notes with photos, pricing, and 1-click enroll buttons.
                        </p>
                    </div>
                </div>

                {botInfo ? (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        Connected as: <span className="font-bold">@{botInfo.username}</span>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                        Bot Token Not Verified
                    </div>
                )}
            </div>

            {/* Grid: Credentials & Channels (Top Row) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Bot Credentials Card */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                            <Bot className="w-4 h-4 text-blue-600" />
                            Telegram Bot Credentials
                        </h3>
                        <a
                            href="https://t.me/BotFather"
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-medium"
                        >
                            Get token from @BotFather <ExternalLink className="w-3 h-3" />
                        </a>
                    </div>

                    <div className="space-y-3">
                        <div>
                            <label className="text-xs font-semibold text-slate-700 block mb-1">
                                Bot API Token
                            </label>
                            <div className="relative">
                                <input
                                    type={showToken ? 'text' : 'password'}
                                    value={botToken}
                                    onChange={(e) => setBotToken(e.target.value)}
                                    placeholder="e.g. 7123456789:AAFdE-xyz..."
                                    className="w-full text-xs font-mono px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 pr-20"
                                />
                                <div className="absolute right-2 top-2 flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setShowToken(!showToken)}
                                        className="p-1 text-slate-400 hover:text-slate-600"
                                        title={showToken ? 'Hide token' : 'Show token'}
                                    >
                                        {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">
                                Created via Telegram @BotFather using <code>/newbot</code>.
                            </p>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                            <button
                                onClick={handleSaveBotToken}
                                disabled={savingConfig || !botToken.trim()}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50 transition"
                            >
                                {savingConfig ? 'Saving...' : 'Save Token'}
                            </button>

                            <button
                                onClick={() => testBotToken(botToken)}
                                disabled={testingBot || !botToken.trim()}
                                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                            >
                                {testingBot ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
                                Test Connection
                            </button>
                        </div>
                    </div>
                </div>

                {/* 2. Channel Manager Card */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <div>
                                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                    <Send className="w-4 h-4 text-sky-500" />
                                    Connected Telegram Channels ({channels.length})
                                </h3>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Bot must be an <b>Administrator</b> with "Post Messages" enabled.
                                </p>
                            </div>
                            <button
                                onClick={() => setShowChannelModal(true)}
                                className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-sm transition"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Add Channel
                            </button>
                        </div>

                        {channels.length === 0 ? (
                            <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-xl my-2">
                                <Send className="w-6 h-6 text-slate-300 mx-auto mb-1.5" />
                                <p className="text-xs font-medium text-slate-600">No channels added yet</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Add your channels (e.g. @maheshiesacademy, @gate2026, @sscje) to map specific products.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                {channels.map((ch) => {
                                    const mappedCategoryNames = (ch.category_ids || [])
                                        .map(catId => categories.find(c => c.id === catId)?.name)
                                        .filter(Boolean);

                                    return (
                                        <div
                                            key={ch.id}
                                            className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2"
                                        >
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-xs text-slate-900 truncate">
                                                        {ch.name}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                                                        {ch.chat_id}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {mappedCategoryNames.length > 0 ? (
                                                        mappedCategoryNames.map(cn => (
                                                            <span key={cn} className="text-[9px] font-medium bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded">
                                                                {cn}
                                                            </span>
                                                        ))
                                                    ) : (
                                                        <span className="text-[9px] text-slate-400 italic">
                                                            All Products
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    onClick={() => handleTestChannel(ch.chat_id)}
                                                    disabled={testingChannelId === ch.chat_id}
                                                    className="px-2 py-1 text-[10px] font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg transition"
                                                    title="Send a quick test message"
                                                >
                                                    {testingChannelId === ch.chat_id ? 'Testing...' : 'Test Send'}
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteChannel(ch.id)}
                                                    className="p-1 text-slate-400 hover:text-rose-600 transition"
                                                    title="Delete channel"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* 3. Automated 3x Daily Loop Scheduler Card (Per-Channel Queues) */}
            <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-rose-500/10 border border-amber-300/80 rounded-2xl p-5 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
                            <Repeat className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-bold text-slate-900 text-sm">
                                    Automated 3x Daily Loop Scheduler (Separate Channel Queues)
                                </h3>
                                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${autoSchedule.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                                    {autoSchedule.enabled ? `● Active (3 posts/day × ${channels.length} channels = ${channels.length * 3} posts/day)` : '○ Paused'}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                Each connected channel has an independent round-robin queue. Every slot (9 AM, 4 PM, 8 PM IST), 1 product is sent to Chennai and 1 product to APPSC (<b>total {channels.length * 3} per day</b>). APPSC products run immediately without waiting behind TNPSC products.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        {/* Run Now Test Button */}
                        <button
                            onClick={handleTriggerLoopNow}
                            disabled={runningLoop || channels.length === 0}
                            className="px-3.5 py-2 bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                            {runningLoop ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-amber-700" />}
                            Run Next Slot Now
                        </button>

                        {/* Toggle Switch */}
                        <button
                            onClick={handleToggleAutoSchedule}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer ${autoSchedule.enabled
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-800 hover:bg-slate-900 text-white'
                                }`}
                        >
                            {autoSchedule.enabled ? 'Enabled' : 'Enable Loop'}
                        </button>
                    </div>
                </div>

                {/* Schedule Slots & Per-Channel Queue Status Cards */}
                <div className={`grid grid-cols-1 ${channels.length > 0 ? (channels.length === 1 ? 'md:grid-cols-2' : 'md:grid-cols-3') : 'md:grid-cols-1'} gap-3 pt-3 border-t border-amber-200/60`}>
                    {/* Time Slots Card */}
                    <div className="bg-white/90 p-3.5 rounded-xl border border-amber-200/80 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-600" />
                                Daily Schedule Slots (IST)
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mb-2">
                                <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                                    🌅 9:00 AM
                                </span>
                                <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                                    ☀️ 4:00 PM
                                </span>
                                <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-md">
                                    🌙 8:00 PM
                                </span>
                            </div>
                        </div>
                        <div className="text-[11px] text-slate-600 pt-1.5 border-t border-slate-100 font-medium">
                            ⚡ <b>3 posts/day per channel</b> ({channels.length * 3} posts/day total)
                        </div>
                    </div>

                    {/* Dynamic Cards for Each Channel Queue */}
                    {channels.map((ch, idx) => {
                        const chProds = getChannelProductList(ch, channels, products);
                        const chState = channelLoopState[ch.id] || {};
                        const lastIdx = typeof chState.last_index === 'number' ? chState.last_index : -1;
                        const nextIdx = chProds.length > 0 ? (lastIdx + 1) % chProds.length : 0;
                        const nextProduct = chProds[nextIdx];

                        return (
                            <div key={ch.id || idx} className="bg-white/90 p-3.5 rounded-xl border border-amber-200/80 shadow-xs flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between gap-1 mb-1.5">
                                        <span className="text-xs font-bold text-slate-900 truncate max-w-[190px]" title={ch.name}>
                                            📢 {ch.name}
                                        </span>
                                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                                            {chProds.length} Products
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 mb-1">
                                        <span className="text-slate-400 font-semibold text-[10px] uppercase block mb-0.5">Next Up in Queue:</span>
                                        {nextProduct ? (
                                            <span className="font-semibold text-slate-800 line-clamp-1 block" title={nextProduct.title}>
                                                [#{nextIdx + 1} of {chProds.length}] {nextProduct.title}
                                            </span>
                                        ) : (
                                            <span className="text-slate-400 italic">No products matched</span>
                                        )}
                                    </div>
                                </div>
                                <div className="text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                                    <span className="text-slate-400 text-[10px] uppercase block">Last Dispatch:</span>
                                    {chState.last_product_title ? (
                                        <div className="font-medium text-slate-700 line-clamp-1" title={chState.last_product_title}>
                                            <span>{chState.last_product_title}</span>
                                            {chState.last_sent_at && (
                                                <span className="text-[10px] text-slate-400 block font-normal">
                                                    {new Date(chState.last_sent_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}
                                                </span>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-slate-400 italic">None yet (Click 'Run Next Slot Now')</span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            
            {/* 3b. Automated Daily Quiz Automation Card (Civil, Aptitude, GS Interactive Polls) */}
            <div className="bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-blue-300/80 rounded-2xl p-5 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                            <HelpCircle className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-bold text-slate-900 text-sm">
                                    Telegram Daily Quiz Automation (Civil, Aptitude, General Studies)
                                </h3>
                                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${quizConfig.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                                    {quizConfig.enabled ? '● Active (3 Quizzes/Day per Channel · 6 Total Daily)' : '○ Paused'}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                Sends interactive native Telegram Quiz Polls (with instant confetti, explanations, and course enroll links) to both channels. Sourced directly from respective Civil, GS, and Aptitude Test Series &amp; E-Booklet question banks.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {/* Run All 3 Quizzes Now */}
                        <button
                            onClick={() => handleTriggerQuiz('all')}
                            disabled={!!runningQuizTopic || channels.length === 0}
                            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            title="Dispatches Civil, Aptitude, and GS quizzes to both channels right now"
                        >
                            {runningQuizTopic === 'all' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                            Run All 3 Quizzes
                        </button>

                        {/* Toggle Switch */}
                        <button
                            onClick={handleToggleQuizAutoSchedule}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer ${quizConfig.enabled
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-800 hover:bg-slate-900 text-white'
                                }`}
                        >
                            {quizConfig.enabled ? 'Enabled' : 'Enable Quiz'}
                        </button>
                    </div>
                </div>

                {/* Quick Topic Triggers */}
                <div className="flex items-center gap-2 mb-3.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quick Trigger:</span>
                    <button
                        onClick={() => handleTriggerQuiz('civil')}
                        disabled={!!runningQuizTopic}
                        className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg text-xs font-semibold text-blue-700 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                        {runningQuizTopic === 'civil' ? <RefreshCw className="w-3 h-3 animate-spin" /> : '🏛️'}
                        <span>Post Civil Quiz</span>
                    </button>
                    <button
                        onClick={() => handleTriggerQuiz('aptitude')}
                        disabled={!!runningQuizTopic}
                        className="px-2.5 py-1 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg text-xs font-semibold text-indigo-700 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                        {runningQuizTopic === 'aptitude' ? <RefreshCw className="w-3 h-3 animate-spin" /> : '🧠'}
                        <span>Post Aptitude Quiz</span>
                    </button>
                    <button
                        onClick={() => handleTriggerQuiz('general_studies')}
                        disabled={!!runningQuizTopic}
                        className="px-2.5 py-1 bg-white hover:bg-purple-50 border border-purple-200 rounded-lg text-xs font-semibold text-purple-700 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                        {runningQuizTopic === 'general_studies' ? <RefreshCw className="w-3 h-3 animate-spin" /> : '📚'}
                        <span>Post GS Quiz</span>
                    </button>
                </div>

                {/* Schedule Slots & Channel Mapping Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-blue-200/60">
                    {/* Time Slots */}
                    <div className="bg-white/90 p-3.5 rounded-xl border border-blue-200/80 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-blue-600" />
                                Quiz Slots (IST)
                            </div>
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-xs bg-blue-50 text-blue-900 px-2 py-1 rounded-md font-medium">
                                    <span>🏛️ Civil Engineering</span>
                                    <span className="font-bold">10:00 AM</span>
                                </div>
                                <div className="flex items-center justify-between text-xs bg-indigo-50 text-indigo-900 px-2 py-1 rounded-md font-medium">
                                    <span>🧠 Aptitude &amp; Mental Ability</span>
                                    <span className="font-bold">2:00 PM</span>
                                </div>
                                <div className="flex items-center justify-between text-xs bg-purple-50 text-purple-900 px-2 py-1 rounded-md font-medium">
                                    <span>📚 General Studies</span>
                                    <span className="font-bold">6:00 PM</span>
                                </div>
                            </div>
                        </div>
                        <div className="text-[11px] text-slate-600 pt-2 border-t border-slate-100 font-medium">
                            ⚡ <b>3 quiz polls/day per channel</b> (6 polls/day total)
                        </div>
                    </div>

                    {/* Channel 1 Mapping */}
                    <div className="bg-white/90 p-3.5 rounded-xl border border-blue-200/80 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between gap-1 mb-2">
                                <span className="text-xs font-bold text-slate-900">
                                    📢 Mahesh IES Academy Chennai
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    TNPSC Active
                                </span>
                            </div>
                            <div className="space-y-1.5 text-xs text-slate-700">
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">🏛️</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">Civil:</span>{' '}
                                        <span className="text-slate-600">TNPSC JDO 509 &amp; 443 Test Series (2,000+ Qs)</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">🧠</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">Aptitude:</span>{' '}
                                        <span className="text-slate-600">TNPSC Aptitude &amp; Mental Ability E-Booklet</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">📚</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">GS:</span>{' '}
                                        <span className="text-slate-600">TNPSC CCSE-I &amp; CTS General Studies</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100">
                            Automatic non-repeating queue tracking active
                        </div>
                    </div>

                    {/* Channel 2 Mapping */}
                    <div className="bg-white/90 p-3.5 rounded-xl border border-blue-200/80 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between gap-1 mb-2">
                                <span className="text-xs font-bold text-slate-900">
                                    📢 APPSC Channel
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    APPSC Active
                                </span>
                            </div>
                            <div className="space-y-1.5 text-xs text-slate-700">
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">🏛️</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">Civil:</span>{' '}
                                        <span className="text-slate-600">APPSC AEE/AE Civil &amp; Draughtsman Test Series</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">🧠</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">Aptitude:</span>{' '}
                                        <span className="text-slate-600">APPSC Mental Ability &amp; Aptitude</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-1.5">
                                    <span className="text-[11px]">📚</span>
                                    <div>
                                        <span className="font-semibold text-slate-800">GS:</span>{' '}
                                        <span className="text-slate-600">APPSC AEE / Poly Lecturer / Group IV GS</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100">
                            Automatic non-repeating queue tracking active
                        </div>
                    </div>
                </div>
            </div>

            {/* Broadcast Composer & Live Preview (Main Section) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-5 border-b border-slate-100 pb-4">
                    <div>
                        <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-amber-500" />
                            Promote Product to Telegram
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Pick a course or e-note, preview the high-converting post format, and send it directly.
                        </p>
                    </div>

                    <button
                        onClick={handleBroadcast}
                        disabled={broadcasting || !selectedProductId || selectedChannelChatIds.length === 0}
                        className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50 transition flex items-center gap-2"
                    >
                        {broadcasting ? (
                            <>
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                Broadcasting...
                            </>
                        ) : (
                            <>
                                <Send className="w-4 h-4" />
                                Send to Telegram Now
                            </>
                        )}
                    </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Form: Selectors (7 Cols) */}
                    <div className="lg:col-span-7 space-y-4">
                        {/* 1. Product Picker */}
                        <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1.5">
                                1. Select Product to Promote
                            </label>
                            <select
                                value={selectedProductId}
                                onChange={(e) => {
                                    const p = products.find(prod => String(prod.id) === e.target.value);
                                    if (p) selectProduct(p);
                                }}
                                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                            >
                                {products.map((p) => {
                                    const catName = categories.find(c => c.id === p.category_id)?.name;
                                    return (
                                        <option key={p.id} value={p.id}>
                                            {p.title} • ₹{p.price} {catName ? `(${catName})` : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>

                        {/* 2. Target Channels */}
                        <div>
                            <label className="text-xs font-bold text-slate-700 block mb-1.5">
                                2. Target Telegram Channels ({selectedChannelChatIds.length} selected)
                            </label>
                            {channels.length === 0 ? (
                                <p className="text-xs text-rose-500 bg-rose-50 p-2.5 rounded-xl">
                                    No channels added yet. Please add a channel above first!
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {channels.map((ch) => {
                                        const isChecked = selectedChannelChatIds.includes(ch.chat_id);
                                        return (
                                            <label
                                                key={ch.id}
                                                className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition text-xs ${isChecked
                                                    ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                                    }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setSelectedChannelChatIds([...selectedChannelChatIds, ch.chat_id]);
                                                        } else {
                                                            setSelectedChannelChatIds(selectedChannelChatIds.filter(id => id !== ch.chat_id));
                                                        }
                                                    }}
                                                    className="w-4 h-4 text-blue-600 rounded border-slate-300"
                                                />
                                                <div className="truncate">
                                                    <div>{ch.name}</div>
                                                    <div className="text-[10px] font-mono text-slate-500">{ch.chat_id}</div>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* 3. Button Text & Hashtags */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    CTA Button Text
                                </label>
                                <input
                                    type="text"
                                    value={customButtonText}
                                    onChange={(e) => setCustomButtonText(e.target.value)}
                                    placeholder="e.g. 🚀 View & Enrol"
                                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    Hashtags
                                </label>
                                <input
                                    type="text"
                                    value={customHashtags}
                                    onChange={(e) => setCustomHashtags(e.target.value)}
                                    placeholder="e.g. #MIAcademy #TNPSC"
                                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                                />
                            </div>
                        </div>

                        {/* 4. Optional Custom Caption Override */}
                        <div>
                            <div className="flex justify-between items-center mb-1">
                                <label className="text-xs font-bold text-slate-700">
                                    Custom Caption (Optional)
                                </label>
                                <span className="text-[10px] text-slate-400">
                                    Leave blank to use the standard high-converting template
                                </span>
                            </div>
                            <textarea
                                value={customCaption}
                                onChange={(e) => setCustomCaption(e.target.value)}
                                rows={3}
                                placeholder="Write custom promo text or offer details..."
                                className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800"
                            />
                        </div>
                    </div>

                    {/* Right: Live Telegram Post Preview (5 Cols) */}
                    <div className="lg:col-span-5 flex flex-col items-center">
                        <div className="w-full max-w-sm">
                            <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                                <Eye className="w-4 h-4 text-sky-500" />
                                Telegram In-App Live Preview
                            </div>

                            {/* Telegram Message Bubble */}
                            <div className="bg-[#549776]/10 p-3 rounded-2xl border border-emerald-100">
                                <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden text-xs">
                                    {/* Cover Image */}
                                    {activeProduct?.image ? (
                                        <img
                                            src={activeProduct.image}
                                            alt={activeProduct.title}
                                            className="w-full h-44 object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-36 bg-slate-100 flex items-center justify-center text-slate-400">
                                            No cover image
                                        </div>
                                    )}

                                    {/* Caption Box */}
                                    <div className="p-3.5 space-y-1.5 text-slate-800">
                                        <p className="font-bold text-sm text-slate-900 leading-snug">
                                            {activeProduct?.title || 'Product Title'}
                                        </p>
                                        {activeCategory?.name && (
                                            <p className="text-[11px] text-slate-600">
                                                Category: <span className="font-semibold">{activeCategory.name}</span>
                                            </p>
                                        )}
                                        {activeProduct?.price !== undefined && (
                                            <p className="text-[11px] text-slate-800 font-semibold">
                                                Price: ₹{activeProduct.price}{' '}
                                                {activeProduct.strikethrough_price && Number(activeProduct.strikethrough_price) > Number(activeProduct.price) && (
                                                    <span className="line-through text-slate-400 font-normal">
                                                        ₹{activeProduct.strikethrough_price}
                                                    </span>
                                                )}{' '}
                                                🔥
                                            </p>
                                        )}

                                        <p className="pt-1 text-[11px]">
                                            <span className="text-blue-600 font-semibold hover:underline">
                                                View &amp; Enrol
                                            </span>
                                        </p>

                                        {customHashtags && (
                                            <p className="text-[11px] text-blue-600 font-medium pt-0.5">
                                                {customHashtags}
                                            </p>
                                        )}
                                    </div>

                                    {/* Telegram Inline Button */}
                                    <div className="p-2 bg-slate-50 border-t border-slate-100">
                                        <div className="w-full py-2 bg-[#24A1DE] text-white rounded-xl text-center font-bold text-xs shadow-sm flex items-center justify-center gap-1.5">
                                            {customButtonText || '🚀 View & Enrol'}
                                            <ExternalLink className="w-3 h-3" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Broadcast History Table */}
            {history.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="font-bold text-slate-900 text-sm mb-3">
                        Recent Telegram Broadcasts ({history.length})
                    </h3>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                                <tr>
                                    <th className="px-3 py-2 text-left">Product</th>
                                    <th className="px-3 py-2 text-left">Channels Sent</th>
                                    <th className="px-3 py-2 text-left">Status</th>
                                    <th className="px-3 py-2 text-right">Sent Time</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {history.map((h) => (
                                    <tr key={h.id} className="hover:bg-slate-50/70">
                                        <td className="px-3 py-2.5 font-bold text-slate-800">
                                            {h.product_title}
                                        </td>
                                        <td className="px-3 py-2.5 text-slate-600 font-mono">
                                            {(h.targets || []).map(t => t.chat_id).join(', ')}
                                        </td>
                                        <td className="px-3 py-2.5">
                                            {(h.targets || []).every(t => t.success) ? (
                                                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold text-[10px]">
                                                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                                                    Delivered
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded font-semibold text-[10px]">
                                                    <XCircle className="w-3 h-3 text-rose-600" />
                                                    Partial / Failed
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 text-right text-slate-400">
                                            {new Date(h.sent_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Add Channel Modal */}
            {showChannelModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
                        <h3 className="font-bold text-slate-900 text-base mb-1">
                            Connect New Telegram Channel
                        </h3>
                        <p className="text-xs text-slate-500 mb-4">
                            Map specific products and exam categories to this channel.
                        </p>

                        <form onSubmit={handleAddChannel} className="space-y-3.5">
                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    Channel Display Name *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={newChannel.name}
                                    onChange={(e) => setNewChannel({ ...newChannel, name: e.target.value })}
                                    placeholder="e.g. Mahesh IES Academy Chennai"
                                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    Channel Username or Chat ID *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={newChannel.chat_id}
                                    onChange={(e) => setNewChannel({ ...newChannel, chat_id: e.target.value })}
                                    placeholder="e.g. @maheshiesacademy or -100123456789"
                                    className="w-full text-xs font-mono px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                                <p className="text-[10px] text-slate-400 mt-1">
                                    For public channels, enter <code>@yourchannelname</code>. Bot must be an Admin!
                                </p>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    Default Hashtags
                                </label>
                                <input
                                    type="text"
                                    value={newChannel.default_hashtags}
                                    onChange={(e) => setNewChannel({ ...newChannel, default_hashtags: e.target.value })}
                                    placeholder="e.g. #MIAcademy #TNPSC #Civil"
                                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-700 block mb-1">
                                    Auto-Map Categories (Optional)
                                </label>
                                <div className="max-h-28 overflow-y-auto border border-slate-200 rounded-xl p-2 space-y-1">
                                    {categories.map((cat) => {
                                        const isChecked = newChannel.category_ids.includes(cat.id);
                                        return (
                                            <label key={cat.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={isChecked}
                                                    onChange={(e) => {
                                                        if (e.target.checked) {
                                                            setNewChannel({
                                                                ...newChannel,
                                                                category_ids: [...newChannel.category_ids, cat.id]
                                                            });
                                                        } else {
                                                            setNewChannel({
                                                                ...newChannel,
                                                                category_ids: newChannel.category_ids.filter(id => id !== cat.id)
                                                            });
                                                        }
                                                    }}
                                                    className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300"
                                                />
                                                {cat.name}
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowChannelModal(false)}
                                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
                                >
                                    Add Channel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
