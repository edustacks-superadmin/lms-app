'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { transcribeWithTinyAsr } from '@/lib/tinyasrClient';

/**
 * Compact on-device TinyASR microphone dictation button (Tamil / English).
 * Captures mic audio in-browser, resamples to 16 kHz mono Float32Array,
 * and invokes `onTranscript(text)` without any server/API cost.
 */
export default function TinyAsrMicButton({
    onTranscript,
    defaultLang = 'ta',
    showLangToggle = true,
    disabled = false,
    className = '',
}) {
    const [lang, setLang] = useState(defaultLang);
    const [recording, setRecording] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const recRef = useRef(null);

    useEffect(() => {
        return () => {
            if (recRef.current) {
                try {
                    recRef.current.stream.getTracks().forEach((t) => t.stop());
                    recRef.current.ctx.close();
                } catch { /* ignore */ }
            }
        };
    }, []);

    const startRecording = async () => {
        if (busy || disabled) return;
        setStatus('');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const ctx = new AudioContext();
            const chunks = [];
            const src = ctx.createMediaStreamSource(stream);
            const proc = ctx.createScriptProcessor(4096, 1, 1);
            proc.onaudioprocess = (ev) => {
                chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
            };
            src.connect(proc);
            proc.connect(ctx.destination);
            recRef.current = { stream, ctx, src, proc, chunks, sampleRate: ctx.sampleRate };
            setRecording(true);
        } catch (err) {
            setStatus(err?.message || 'Microphone access denied');
        }
    };

    const stopAndTranscribe = async () => {
        const rec = recRef.current;
        if (!rec) return;
        recRef.current = null;
        setRecording(false);
        try {
            rec.proc.disconnect();
            rec.src.disconnect();
            rec.stream.getTracks().forEach((t) => t.stop());
            await rec.ctx.close();
        } catch { /* ignore */ }

        const total = rec.chunks.reduce((acc, c) => acc + c.length, 0);
        if (total < rec.sampleRate * 0.25) {
            setStatus('Speak a bit longer');
            return;
        }

        const mono = new Float32Array(total);
        let off = 0;
        for (const c of rec.chunks) {
            mono.set(c, off);
            off += c.length;
        }

        // Resample to 16 kHz mono
        let pcm16k = mono;
        if (rec.sampleRate !== 16000) {
            const outLen = Math.max(1, Math.round((mono.length * 16000) / rec.sampleRate));
            pcm16k = new Float32Array(outLen);
            const ratio = rec.sampleRate / 16000;
            for (let i = 0; i < outLen; i++) {
                const pos = i * ratio;
                const idx = Math.floor(pos);
                const frac = pos - idx;
                const a = mono[idx] ?? 0;
                const b = mono[Math.min(idx + 1, mono.length - 1)] ?? a;
                pcm16k[i] = a + (b - a) * frac;
            }
        }

        setBusy(true);
        try {
            const res = await transcribeWithTinyAsr({
                pcm16k,
                langCode: lang,
                onStatus: setStatus,
                trimSilence: true,
            });
            const text = (res.text || '').trim();
            if (text) {
                onTranscript?.(text);
                setStatus('');
            } else {
                setStatus('No speech detected');
            }
        } catch (err) {
            setStatus(err?.message || 'Transcription failed');
        } finally {
            setBusy(false);
        }
    };

    const toggleLang = (e) => {
        e.stopPropagation();
        if (recording || busy) return;
        setLang((prev) => (prev === 'ta' ? 'en' : 'ta'));
    };

    return (
        <div className={`inline-flex items-center gap-1 ${className}`} title={status || `Voice input (${lang === 'ta' ? 'Tamil' : 'English'})`}>
            {showLangToggle && (
                <button
                    type="button"
                    onClick={toggleLang}
                    disabled={recording || busy || disabled}
                    className="px-1.5 py-1 rounded-md text-[10px] font-bold uppercase bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 cursor-pointer disabled:opacity-50"
                    title="Switch voice language (Tamil / English)"
                >
                    {lang}
                </button>
            )}
            <button
                type="button"
                disabled={busy || disabled}
                onClick={recording ? stopAndTranscribe : startRecording}
                aria-label={recording ? 'Stop voice input' : 'Start voice input'}
                className={`p-2 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 ${
                    recording
                        ? 'bg-rose-600 text-white animate-pulse shadow-sm'
                        : 'bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600'
                }`}
            >
                {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                ) : recording ? (
                    <Square className="w-4 h-4 fill-current" />
                ) : (
                    <Mic className="w-4 h-4" />
                )}
            </button>
        </div>
    );
}
