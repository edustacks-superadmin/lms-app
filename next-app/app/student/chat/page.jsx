'use client';

import React, { useState, useRef, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    Sparkles,
    Send,
    Trash2,
    AlertCircle,
    SlidersHorizontal,
    Copy,
    Check,
    ThumbsUp,
    ThumbsDown,
    ShoppingBag,
    ArrowRight,
} from 'lucide-react';
import { useInstitute } from '../../../context/InstituteContext';
import ChatMarkdownMessage from '../../../components/ChatMarkdownMessage';
import AIChatSettingsModal, { DEFAULT_AI_PREFS } from '../../../components/AIChatSettingsModal';
import TinyAsrMicButton from '../../../components/TinyAsrMicButton';

const CHAT_STORAGE_KEY = 'ai_chat_history_v1';
const PREFS_STORAGE_KEY = 'ai_chat_user_profile_v1';
const MAX_STORED_MESSAGES = 40;

const SUGGESTED_PROMPTS = [
    'Compaction vs Consolidation',
    'Which course fits my exam?',
    'Explain Terzaghi 1D consolidation',
    'Give me a Civil Engg practice MCQ',
    'Important IS 456:2000 limits',
];

const createWelcomeMessage = () => ({
    id: '1',
    text: "Hi! I'm your **AI Learning Assistant**. Ask me about Civil Engineering concepts, GATE/IES/TNPSC/AEE exam topics, formulas, or practice MCQs!",
    role: 'ai',
    timestamp: new Date().toISOString(),
});

function StudentChatContent() {
    const { institute } = useInstitute();
    const searchParams = useSearchParams();
    const initialQuery = searchParams.get('q') || '';

    const [messages, setMessages] = useState([createWelcomeMessage()]);
    const [prefs, setPrefs] = useState(DEFAULT_AI_PREFS);
    const [hydrated, setHydrated] = useState(false);
    const [inputText, setInputText] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isPrefsOpen, setIsPrefsOpen] = useState(false);
    const [copiedId, setCopiedId] = useState(null);

    const messagesEndRef = useRef(null);
    const messagesContainerRef = useRef(null);
    const autoSentRef = useRef(false);

    useEffect(() => {
        if (typeof window === 'undefined') {
            setHydrated(true);
            return;
        }
        let mounted = true;
        let clearedAt = null;
        try {
            clearedAt = localStorage.getItem('ai_chat_cleared_at_v1');
            const rawHistory = localStorage.getItem(CHAT_STORAGE_KEY);
            if (rawHistory) {
                const parsed = JSON.parse(rawHistory);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setMessages(parsed);
                }
            }
            const rawPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
            if (rawPrefs) {
                setPrefs({ ...DEFAULT_AI_PREFS, ...JSON.parse(rawPrefs) });
            }
        } catch {}
        setHydrated(true);

        const historyUrl = clearedAt
            ? `/api/student/chat/history?since=${encodeURIComponent(clearedAt)}`
            : '/api/student/chat/history';
        fetch(historyUrl)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!mounted || autoSentRef.current) return;
                if (data?.success && Array.isArray(data.messages) && data.messages.length > 0) {
                    setMessages([createWelcomeMessage(), ...data.messages]);
                }
            })
            .catch(() => {});

        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (!hydrated || typeof window === 'undefined') return;
        try {
            localStorage.setItem(
                CHAT_STORAGE_KEY,
                JSON.stringify(messages.slice(-MAX_STORED_MESSAGES))
            );
        } catch {}
    }, [messages, hydrated]);

    useEffect(() => {
        if (!hydrated) return;
        const container = messagesContainerRef.current;
        if (!container) return;
        const raf = requestAnimationFrame(() => {
            container.scrollTo({
                top: container.scrollHeight,
                behavior: messages.length <= 2 ? 'auto' : 'smooth',
            });
        });
        return () => cancelAnimationFrame(raf);
    }, [messages, isLoading, hydrated]);

    const sendChatMessage = async (textOverride) => {
        const userMessage = String(textOverride ?? inputText).trim();
        if (!userMessage || isLoading) return;

        if (!textOverride) setInputText('');

        const newUserMessage = {
            id: Date.now().toString(),
            text: userMessage,
            role: 'user',
            timestamp: new Date().toISOString(),
        };

        const historySnapshot = messages.slice(-10).map((msg) => ({
            role: msg.role === 'user' ? 'user' : 'ai',
            text: msg.text,
        }));

        setMessages((prev) => [...prev, newUserMessage]);
        setIsLoading(true);

        try {
            const res = await fetch('/api/student/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: userMessage,
                    history: historySnapshot,
                    instituteId: institute?.id || 10,
                    userPreferences: prefs,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || 'Failed to get AI response.');
            }

            const newAIMessage = {
                id: (Date.now() + 1).toString(),
                text: data.text,
                role: 'ai',
                timestamp: new Date().toISOString(),
                recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
                modelUsed: data.modelUsed || null,
                logId: data.logId || null,
                feedback: null,
            };

            setMessages((prev) => [...prev, newAIMessage]);
        } catch (error) {
            console.error('Chat error:', error);
            setMessages((prev) => [
                ...prev,
                {
                    id: (Date.now() + 1).toString(),
                    text: error.message || "I'm having trouble connecting right now. Please try again.",
                    role: 'ai',
                    timestamp: new Date().toISOString(),
                    isError: true,
                },
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (!hydrated || !initialQuery || autoSentRef.current) return;
        autoSentRef.current = true;
        sendChatMessage(initialQuery);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hydrated, initialQuery]);

    const handleSavePrefs = (nextPrefs) => {
        setPrefs(nextPrefs);
        try {
            localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(nextPrefs));
        } catch {}
    };

    const handleCopy = async (msg) => {
        try {
            await navigator.clipboard.writeText(msg.text);
            setCopiedId(msg.id);
            setTimeout(() => setCopiedId(null), 1800);
        } catch {}
    };

    const handleFeedback = async (msg, nextFeedback) => {
        const value = msg.feedback === nextFeedback ? null : nextFeedback;
        setMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, feedback: value } : m))
        );
        if (!msg.logId) return;
        try {
            await fetch('/api/student/chat', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ logId: msg.logId, feedback: value }),
            });
        } catch {}
    };

    const handleProductClick = (logId, productId) => {
        if (!logId) return;
        fetch('/api/student/chat', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ logId, clickedProductId: productId }),
        }).catch(() => {});
    };

    const clearChat = () => {
        if (!confirm('Are you sure you want to clear the conversation?')) return;
        const fresh = [createWelcomeMessage()];
        setMessages(fresh);
        try {
            localStorage.setItem('ai_chat_cleared_at_v1', new Date().toISOString());
            localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(fresh));
        } catch {}
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendChatMessage();
        }
    };

    const hasActivePrefs =
        prefs.targetExams?.length > 0 ||
        Boolean(prefs.qualification) ||
        prefs.responseStyle !== 'concise' ||
        Boolean(prefs.customInstructions);

    return (
        <div className="flex flex-col h-[calc(100dvh-76px)] overflow-hidden bg-slate-50">
            {/* Top Bar */}
            <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                        <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                            AI Learning Assistant
                        </h1>
                        <p className="text-xs text-slate-500">
                            {hasActivePrefs
                                ? `Personalized${prefs.targetExams?.length ? ` • ${prefs.targetExams.slice(0, 2).join(', ')}` : ''}`
                                : 'Exam doubts, formulas, PYQs & course guidance'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setIsPrefsOpen(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            hasActivePrefs
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Preferences</span>
                    </button>

                    <button
                        type="button"
                        onClick={clearChat}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Clear</span>
                    </button>
                </div>
            </div>

            {/* Messages Area */}
            <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
                <div className="max-w-4xl mx-auto space-y-4">
                    {messages.map((msg) => {
                        const isUser = msg.role === 'user';
                        return (
                            <div
                                key={msg.id}
                                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                            >
                                <div
                                    className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-3 shadow-xs ${
                                        isUser
                                            ? 'bg-indigo-600 text-white rounded-br-xs'
                                            : msg.isError
                                            ? 'bg-red-50 text-red-700 border border-red-200 rounded-bl-xs'
                                            : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs'
                                    }`}
                                >
                                    {msg.isError && (
                                        <div className="flex items-center gap-1.5 mb-1.5 text-red-600 font-semibold text-xs">
                                            <AlertCircle className="w-4 h-4" />
                                            <span>Error</span>
                                        </div>
                                    )}

                                    {isUser ? (
                                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                                    ) : (
                                        <ChatMarkdownMessage text={msg.text} />
                                    )}

                                    {/* Recommended Store Products */}
                                    {!isUser && Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                                        <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                                            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1">
                                                <ShoppingBag className="w-3.5 h-3.5" />
                                                Recommended Study Material
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {msg.recommendations.map((rec) => {
                                                    const price = Number(rec.price);
                                                    const priceLabel =
                                                        price === 0
                                                            ? 'Free'
                                                            : !Number.isNaN(price)
                                                            ? `₹${price.toLocaleString('en-IN')}`
                                                            : '';
                                                    return (
                                                        <Link
                                                            key={rec.productId}
                                                            href={`/store/product/${rec.productId}`}
                                                            onClick={() => handleProductClick(msg.logId, rec.productId)}
                                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50/50 hover:border-indigo-300 transition-colors"
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-bold text-slate-900 line-clamp-1">
                                                                    {rec.title}
                                                                </p>
                                                                {rec.reason && (
                                                                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                                                                        {rec.reason}
                                                                    </p>
                                                                )}
                                                                {priceLabel && (
                                                                    <span className="inline-block text-[11px] font-bold text-emerald-700 mt-1">
                                                                        {priceLabel}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0" />
                                                        </Link>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Footer: timestamp + copy/feedback */}
                                    <div
                                        className={`flex items-center justify-between gap-3 mt-2 pt-1.5 text-[11px] ${
                                            isUser ? 'text-indigo-200' : 'text-slate-400 border-t border-slate-100'
                                        }`}
                                    >
                                        <span>
                                            {new Date(msg.timestamp).toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </span>

                                        {!isUser && !msg.isError && msg.id !== '1' && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopy(msg)}
                                                    className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                                                    title="Copy response"
                                                >
                                                    {copiedId === msg.id ? (
                                                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                    ) : (
                                                        <Copy className="w-3.5 h-3.5" />
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleFeedback(msg, 'up')}
                                                    className={`p-1 rounded hover:bg-slate-100 transition-colors cursor-pointer ${
                                                        msg.feedback === 'up'
                                                            ? 'text-emerald-600'
                                                            : 'text-slate-400 hover:text-slate-700'
                                                    }`}
                                                    title="Helpful"
                                                >
                                                    <ThumbsUp className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleFeedback(msg, 'down')}
                                                    className={`p-1 rounded hover:bg-slate-100 transition-colors cursor-pointer ${
                                                        msg.feedback === 'down'
                                                            ? 'text-red-500'
                                                            : 'text-slate-400 hover:text-slate-700'
                                                    }`}
                                                    title="Not helpful"
                                                >
                                                    <ThumbsDown className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-xs px-4 py-3 shadow-xs flex items-center gap-2">
                                <div className="flex space-x-1">
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                    <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                </div>
                                <span className="text-xs font-medium text-slate-500">Thinking...</span>
                            </div>
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>
            </div>

            {/* Suggested Prompts + Input Area */}
            <div className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 shrink-0">
                <div className="max-w-4xl mx-auto space-y-2.5">
                    {messages.length <= 2 && (
                        <div className="flex flex-wrap gap-1.5">
                            {SUGGESTED_PROMPTS.map((prompt) => (
                                <button
                                    key={prompt}
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => sendChatMessage(prompt)}
                                    className="px-3 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium border border-slate-200 hover:border-indigo-200 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    {prompt}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="flex items-end gap-2">
                        <div className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-transparent transition-all">
                            <textarea
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Ask an exam doubt, formula, or course question..."
                                className="w-full bg-transparent border-none focus:outline-none resize-none max-h-32 text-sm text-slate-900 placeholder-slate-400"
                                rows={1}
                                style={{ minHeight: '24px' }}
                            />
                        </div>
                        <TinyAsrMicButton
                            disabled={isLoading}
                            onTranscript={(text) =>
                                setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                            }
                        />
                        <button
                            type="button"
                            onClick={() => sendChatMessage()}
                            disabled={!inputText.trim() || isLoading}
                            className={`p-3 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                inputText.trim() && !isLoading
                                    ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                            aria-label="Send message"
                        >
                            <Send className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>

            {isPrefsOpen && (
                <AIChatSettingsModal
                    visible={isPrefsOpen}
                    onClose={() => setIsPrefsOpen(false)}
                    initialPrefs={prefs}
                    onSave={handleSavePrefs}
                />
            )}
        </div>
    );
}

export default function ChatPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading AI Assistant...</div>}>
            <StudentChatContent />
        </Suspense>
    );
}
