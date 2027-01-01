'use client';

import React, { useState, useRef } from 'react';
import lamejs from 'lamejs';
import {
    Volume2,
    Download,
    ClipboardPaste,
    Upload,
    Trash2,
    Loader2,
    CheckCircle2,
    AlertCircle,
} from 'lucide-react';

function extractAudioChunks(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) throw new Error('Paste a Gemini JSON response first.');

    const firstBracket = trimmed.indexOf('[');
    const firstBrace = trimmed.indexOf('{');
    let startIdx = -1;
    if (firstBracket !== -1 && firstBrace !== -1) {
        startIdx = Math.min(firstBracket, firstBrace);
    } else {
        startIdx = Math.max(firstBracket, firstBrace);
    }
    if (startIdx === -1) {
        throw new Error('No JSON array or object found in the pasted text.');
    }

    const parsed = JSON.parse(trimmed.slice(startIdx));
    const chunks = [];
    let sampleRate = 24000;
    let channels = 1;

    const parseMime = (mime) => {
        const rateMatch = /rate=(\d+)/i.exec(mime);
        const chMatch = /channels=(\d+)/i.exec(mime);
        if (rateMatch) sampleRate = Number(rateMatch[1]) || 24000;
        if (chMatch) channels = Number(chMatch[1]) || 1;
    };

    const walk = (node) => {
        if (Array.isArray(node)) {
            if (
                node.length === 2 &&
                typeof node[0] === 'string' &&
                node[0].toLowerCase().startsWith('audio/l16') &&
                typeof node[1] === 'string' &&
                node[1].length > 0
            ) {
                parseMime(node[0]);
                chunks.push(node[1]);
                return;
            }
            for (const item of node) walk(item);
            return;
        }
        if (node && typeof node === 'object') {
            const mime = node.mimeType || node.mime_type;
            const b64 = node.data;
            if (
                typeof mime === 'string' &&
                mime.toLowerCase().startsWith('audio/l16') &&
                typeof b64 === 'string' &&
                b64.length > 0
            ) {
                parseMime(mime);
                chunks.push(b64);
                return;
            }
            for (const val of Object.values(node)) walk(val);
        }
    };

    walk(parsed);

    if (chunks.length === 0) {
        throw new Error('No "audio/l16" base64 audio chunks were found in that JSON.');
    }

    // Decode all base64 strings into one Uint8Array
    const byteArrays = chunks.map((b64) => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
        }
        return bytes;
    });

    const totalBytes = byteArrays.reduce((acc, a) => acc + a.length, 0);
    const pcmBytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const arr of byteArrays) {
        pcmBytes.set(arr, offset);
        offset += arr.length;
    }

    return { pcmBytes, chunkCount: chunks.length, sampleRate, channels };
}

function buildWavBlob(pcmBytes, sampleRate, channels) {
    const buffer = new ArrayBuffer(44 + pcmBytes.length);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcmBytes.length, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true); // 16-bit
    writeStr(36, 'data');
    view.setUint32(40, pcmBytes.length, true);

    new Uint8Array(buffer, 44).set(pcmBytes);
    return new Blob([buffer], { type: 'audio/wav' });
}

function buildMp3Blob(pcmBytes, sampleRate, channels) {
    const Mp3Encoder = lamejs.Mp3Encoder;
    const encoder = new Mp3Encoder(channels, sampleRate, 128);
    const samples = new Int16Array(
        pcmBytes.buffer,
        pcmBytes.byteOffset,
        Math.floor(pcmBytes.byteLength / 2)
    );

    const mp3Parts = [];
    const blockSize = 1152;

    if (channels === 1) {
        for (let i = 0; i < samples.length; i += blockSize) {
            const slice = samples.subarray(i, i + blockSize);
            const buf = encoder.encodeBuffer(slice);
            if (buf.length > 0) mp3Parts.push(new Uint8Array(buf));
        }
    } else {
        const left = new Int16Array(Math.floor(samples.length / 2));
        const right = new Int16Array(Math.floor(samples.length / 2));
        for (let i = 0, j = 0; i + 1 < samples.length; i += 2, j++) {
            left[j] = samples[i];
            right[j] = samples[i + 1];
        }
        for (let i = 0; i < left.length; i += blockSize) {
            const l = left.subarray(i, i + blockSize);
            const r = right.subarray(i, i + blockSize);
            const buf = encoder.encodeBuffer(l, r);
            if (buf.length > 0) mp3Parts.push(new Uint8Array(buf));
        }
    }

    const endBuf = encoder.flush();
    if (endBuf.length > 0) mp3Parts.push(new Uint8Array(endBuf));
    return new Blob(mp3Parts, { type: 'audio/mpeg' });
}

export default function TtsJsonDecoderPage() {
    const [rawJson, setRawJson] = useState('');
    const [fileName, setFileName] = useState('gemini-tts-audio');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const fileInputRef = useRef(null);

    const revokeUrls = (prev) => {
        if (prev?.mp3Url) URL.revokeObjectURL(prev.mp3Url);
        if (prev?.wavUrl) URL.revokeObjectURL(prev.wavUrl);
    };

    const handleConvert = (inputText = rawJson) => {
        setError('');
        setProcessing(true);
        try {
            const { pcmBytes, chunkCount, sampleRate, channels } = extractAudioChunks(inputText);
            const durationSec = pcmBytes.length / (sampleRate * channels * 2);
            const wavBlob = buildWavBlob(pcmBytes, sampleRate, channels);
            const mp3Blob = buildMp3Blob(pcmBytes, sampleRate, channels);

            setResult((prev) => {
                revokeUrls(prev);
                return {
                    chunkCount,
                    sampleRate,
                    channels,
                    durationSec,
                    mp3SizeKb: Math.round(mp3Blob.size / 1024),
                    wavSizeKb: Math.round(wavBlob.size / 1024),
                    mp3Url: URL.createObjectURL(mp3Blob),
                    wavUrl: URL.createObjectURL(wavBlob),
                };
            });
        } catch (err) {
            setError(err?.message || 'Failed to decode JSON audio.');
        } finally {
            setProcessing(false);
        }
    };

    const handlePasteClipboard = async () => {
        setError('');
        try {
            const clip = await navigator.clipboard.readText();
            setRawJson(clip);
            handleConvert(clip);
        } catch {
            setError('Clipboard read was blocked by browser. Paste directly into the box below (Ctrl+V).');
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const text = String(reader.result || '');
            setRawJson(text);
            handleConvert(text);
        };
        reader.readAsText(file);
    };

    const handleClear = () => {
        setRawJson('');
        setError('');
        setResult((prev) => {
            revokeUrls(prev);
            return null;
        });
    };

    const safeStem = (fileName || 'gemini-tts-audio').trim().replace(/[^a-zA-Z0-9_-]+/g, '-');

    return (
        <div className="p-6 max-w-4xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <Volume2 className="w-5 h-5 text-blue-600" />
                        Gemini TTS JSON to MP3 Converter
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Paste raw Gemini TTS / Live JSON (`audio/l16` base64 chunks) to preview and download as MP3 or WAV.
                    </p>
                </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handlePasteClipboard}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                        <ClipboardPaste className="w-4 h-4" />
                        Paste &amp; Convert from Clipboard
                    </button>

                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                    >
                        <Upload className="w-4 h-4" />
                        Upload .json / .txt
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,.txt,application/json,text/plain"
                        onChange={handleFileUpload}
                        className="hidden"
                    />

                    {rawJson && (
                        <button
                            type="button"
                            onClick={handleClear}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors ml-auto"
                        >
                            <Trash2 className="w-4 h-4" />
                            Clear
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Output File Name
                        </label>
                        <input
                            type="text"
                            value={fileName}
                            onChange={(e) => setFileName(e.target.value)}
                            placeholder="vellore-mutiny-tamil"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div className="flex items-end">
                        <button
                            type="button"
                            disabled={processing || !rawJson.trim()}
                            onClick={() => handleConvert()}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                        >
                            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
                            Generate MP3
                        </button>
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Raw Gemini JSON Response
                    </label>
                    <textarea
                        rows={7}
                        value={rawJson}
                        onChange={(e) => setRawJson(e.target.value)}
                        placeholder='Paste the JSON response containing "audio/l16; rate=24000; channels=1" chunks here...'
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 font-mono text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                {error && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {result && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-emerald-800 text-sm font-bold">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>
                                    Decoded {result.chunkCount} chunks • {result.durationSec.toFixed(2)}s ({result.sampleRate} Hz)
                                </span>
                            </div>
                        </div>

                        <audio controls src={result.mp3Url} className="w-full" />

                        <div className="flex flex-wrap gap-2.5">
                            <a
                                href={result.mp3Url}
                                download={`${safeStem}.mp3`}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                            >
                                <Download className="w-4 h-4" />
                                Download MP3 ({result.mp3SizeKb} KB)
                            </a>
                            <a
                                href={result.wavUrl}
                                download={`${safeStem}.wav`}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                            >
                                <Download className="w-4 h-4" />
                                Download WAV ({result.wavSizeKb} KB)
                            </a>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
