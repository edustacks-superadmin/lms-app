'use client';

import { preprocessAudioForTinyAsr } from './audioVadPreprocessor';

const MODEL_CDN = 'https://dkaraush.github.io/tinyasr/models/';

export const TINYASR_LANGS = [
    { code: 'ta', label: 'Tamil (தமிழ்)', file: 'ta-te-kn-ml.tzf', mb: 37.0 },
    { code: 'en', label: 'English', file: 'en-ru-uk.tzf', mb: 33.4 },
    { code: 'te', label: 'Telugu (తెలుగు)', file: 'ta-te-kn-ml.tzf', mb: 37.0 },
    { code: 'kn', label: 'Kannada (ಕನ್ನಡ)', file: 'ta-te-kn-ml.tzf', mb: 37.0 },
    { code: 'ml', label: 'Malayalam (മലയാളം)', file: 'ta-te-kn-ml.tzf', mb: 37.0 },
    { code: 'hi', label: 'Hindi (हिन्दी)', file: 'hi-mr-ur.tzf', mb: 31.8 },
];

const WORKER_CODE = `
let MEM, x = null, vad = null;
const models = {};
const BEAM = 1;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(b) {
  const p = x.tinyasr_alloc(b.length);
  mem().set(b, p);
  return [p, b.length];
}
function cstr(s) { return put(new TextEncoder().encode(s + "\\0")); }
function free([p, n]) { x.tinyasr_dealloc(p, n); }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function loadModel(file, buf) {
  if (models[file]) return;
  const a = put(new Uint8Array(buf));
  const v = put(vad);
  const err = x.tinyasr_alloc(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a); free(v);
  const e = str(err);
  x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(e || ("Could not load " + file));
  models[file] = m;
}
function createFileSession(modelPtr, lang) {
  const l = cstr(lang || "");
  const err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = x.tinyasr_file_new(modelPtr, l[0], BEAM, err, 512);
  const e = str(err);
  free(l); x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(e || "Could not start transcription");
  return p;
}

onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      const ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), {
        env: { now: () => performance.now() / 1000 }
      }).exports;
      MEM = ex.memory;
      x = ex;
      postMessage({ type: "ready" });
    } else if (m.type === "model") {
      loadModel(m.file, m.buf);
      postMessage({ type: "loaded", file: m.file });
    } else if (m.type === "file") {
      const t0 = performance.now();
      const totalSec = m.x.length / 16000;
      const f = createFileSession(models[m.file], m.lang);
      const drain = () => {
        for (let r; (r = x.tinyasr_file_next(f)); ) {
          postMessage({ type: "words", words: JSON.parse(str(r)) });
          postMessage({ type: "progress", done: totalSec > 0 ? Math.min(1, x.tinyasr_file_position(f) / totalSec) : 1 });
        }
      };
      for (let off = 0; off < m.x.length; off += 80000) {
        const ch = m.x.subarray(off, Math.min(off + 80000, m.x.length));
        withPcm(ch, (p) => x.tinyasr_file_push(f, p, ch.length));
        drain();
      }
      x.tinyasr_file_finish(f);
      drain();
      x.tinyasr_file_free(f);
      const rtf = totalSec > 0 ? (performance.now() - t0) / 1000 / totalSec : 0;
      postMessage({ type: "done", rtf });
    }
  } catch (err) {
    postMessage({ type: "error", text: String((err && err.stack) || err) });
  }
};
`;

async function gunzip(buf) {
    const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function fetchCachedBytes(url, onProgress) {
    const cache = typeof caches !== 'undefined' ? await caches.open('tinyasr-models-v1') : null;
    if (cache) {
        const hit = await cache.match(url);
        if (hit) return hit.arrayBuffer();
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    if (!res.body || !onProgress) {
        const buf = await res.arrayBuffer();
        if (cache) await cache.put(url, new Response(buf.slice(0)));
        return buf;
    }
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        onProgress(got, total);
    }
    const buf = await new Blob(parts).arrayBuffer();
    if (cache) await cache.put(url, new Response(buf.slice(0)));
    return buf;
}

let workerSingleton = null;
let workerInitPromise = null;
const loadedModels = new Set();

function getWorker() {
    if (workerSingleton) return workerSingleton;
    const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
    workerSingleton = new Worker(url);
    workerSingleton.addEventListener('message', () => URL.revokeObjectURL(url), { once: true });
    return workerSingleton;
}

async function ensureWorkerReady(onStatus) {
    if (workerInitPromise) return workerInitPromise;
    workerInitPromise = (async () => {
        onStatus?.('Loading TinyASR WASM engine...');
        const pickWasm = async () => {
            try {
                const rel = await fetch('/tinyasr/tinyasr-relaxed.wasm').then((r) => (r.ok ? r.arrayBuffer() : null));
                if (rel && WebAssembly.validate(rel)) return rel;
            } catch { /* fallback */ }
            const r = await fetch('/tinyasr/tinyasr.wasm');
            if (!r.ok) throw new Error(`Missing /tinyasr/tinyasr.wasm (${r.status})`);
            return r.arrayBuffer();
        };
        const [wasm, vadGz] = await Promise.all([
            pickWasm(),
            fetch('/tinyasr/silero_vad.onnx.gz').then((r) => {
                if (!r.ok) throw new Error(`Missing /tinyasr/silero_vad.onnx.gz (${r.status})`);
                return r.arrayBuffer();
            }),
        ]);
        const vad = await gunzip(vadGz);
        const w = getWorker();
        await new Promise((resolve, reject) => {
            const onMsg = (ev) => {
                if (ev.data.type === 'ready') {
                    w.removeEventListener('message', onMsg);
                    resolve();
                } else if (ev.data.type === 'error') {
                    w.removeEventListener('message', onMsg);
                    reject(new Error(ev.data.text));
                }
            };
            w.addEventListener('message', onMsg);
            w.postMessage({ type: 'init', wasm, vad }, [wasm, vad]);
        });
    })();
    return workerInitPromise;
}

async function ensureModelLoaded(langMeta, onStatus, onProgress) {
    if (loadedModels.has(langMeta.file)) return;
    const url = `${MODEL_CDN}${langMeta.file}.gz`;
    onStatus?.(`Downloading ${langMeta.label} model (~${langMeta.mb} MB, cached once)...`);
    const gzBuf = await fetchCachedBytes(url, (got, total) => {
        const denom = total || langMeta.mb * 1e6;
        onProgress?.(Math.min(0.95, got / denom));
    });
    onStatus?.(`Unpacking ${langMeta.label} model...`);
    const rawBuf = await gunzip(gzBuf);
    const w = getWorker();
    await new Promise((resolve, reject) => {
        const onMsg = (ev) => {
            if (ev.data.type === 'loaded' && ev.data.file === langMeta.file) {
                w.removeEventListener('message', onMsg);
                loadedModels.add(langMeta.file);
                resolve();
            } else if (ev.data.type === 'error') {
                w.removeEventListener('message', onMsg);
                reject(new Error(ev.data.text));
            }
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ type: 'model', file: langMeta.file, buf: rawBuf }, [rawBuf]);
    });
}

export function pcmBytesTo16kFloat32(pcmBytes, sampleRate, channels) {
    const int16 = new Int16Array(pcmBytes.buffer, pcmBytes.byteOffset, Math.floor(pcmBytes.byteLength / 2));
    const frameCount = Math.floor(int16.length / channels);
    const mono = new Float32Array(frameCount);
    if (channels === 1) {
        for (let i = 0; i < frameCount; i++) mono[i] = int16[i] / 32768;
    } else {
        for (let i = 0; i < frameCount; i++) {
            let sum = 0;
            for (let c = 0; c < channels; c++) sum += int16[i * channels + c];
            mono[i] = sum / (channels * 32768);
        }
    }
    if (sampleRate === 16000) return mono;
    const outLen = Math.max(1, Math.round((frameCount * 16000) / sampleRate));
    const out = new Float32Array(outLen);
    const ratio = sampleRate / 16000;
    for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const a = mono[idx] ?? 0;
        const b = mono[Math.min(idx + 1, frameCount - 1)] ?? a;
        out[i] = a + (b - a) * frac;
    }
    return out;
}

export async function audioFileTo16kFloat32(file) {
    const ctx = new AudioContext();
    try {
        const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
        const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
        const src = off.createBufferSource();
        src.buffer = decoded;
        src.connect(off.destination);
        src.start();
        const rendered = await off.startRendering();
        return rendered.getChannelData(0).slice();
    } finally {
        await ctx.close();
    }
}

function fmtSrtTime(sec) {
    const ms = Math.max(0, Math.round(sec * 1000));
    const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
    const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
    const rem = String(ms % 1000).padStart(3, '0');
    return `${h}:${m}:${s},${rem}`;
}

function fmtVttTime(sec) {
    return fmtSrtTime(sec).replace(',', '.');
}

export function formatTinyAsrOutputs(rawWords) {
    const cleaned = [];
    for (let i = 0; i < rawWords.length; i++) {
        const w = rawWords[i];
        const t = String(w.text || '').trim();
        if (!t) continue;
        const start = Number(w.start ?? 0);
        const nextStart = i + 1 < rawWords.length ? Number(rawWords[i + 1].start ?? start + 0.35) : start + 0.4;
        const end = Math.max(start + 0.08, Number(w.end ?? nextStart));
        if (w.join && cleaned.length > 0) {
            cleaned[cleaned.length - 1].text += t;
            cleaned[cleaned.length - 1].end = Math.max(cleaned[cleaned.length - 1].end, end);
        } else {
            cleaned.push({ text: t, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)) });
        }
    }

    const cues = [];
    let cur = [];
    for (const w of cleaned) {
        cur.push(w);
        const endsSentence = /[.!?।]$/.test(w.text);
        if (cur.length >= 5 || (endsSentence && cur.length >= 2)) {
            cues.push({
                at: cur[0].start,
                end: cur[cur.length - 1].end,
                text: cur.map((x) => x.text).join(' '),
                words: cur,
            });
            cur = [];
        }
    }
    if (cur.length > 0) {
        cues.push({
            at: cur[0].start,
            end: cur[cur.length - 1].end,
            text: cur.map((x) => x.text).join(' '),
            words: cur,
        });
    }

    const srt = cues
        .map((c, idx) => `${idx + 1}\n${fmtSrtTime(c.at)} --> ${fmtSrtTime(c.end)}\n${c.text}\n`)
        .join('\n');
    const vtt = 'WEBVTT\n\n' + cues
        .map((c) => `${fmtVttTime(c.at)} --> ${fmtVttTime(c.end)}\n${c.text}\n`)
        .join('\n');
    const text = cleaned.map((w) => w.text).join(' ');

    return { words: cleaned, cues, text, srt, vtt };
}

export async function transcribeWithTinyAsr({ pcm16k, langCode = 'ta', onStatus, onProgress, trimSilence = false }) {
    const langMeta = TINYASR_LANGS.find((l) => l.code === langCode) || TINYASR_LANGS[0];
    let audioInput = pcm16k;
    if (trimSilence && pcm16k?.length) {
        const trimmed = await preprocessAudioForTinyAsr(pcm16k, 16000, 0.01);
        if (!trimmed || trimmed.length === 0) {
            return { words: [], cues: [], text: '', srt: '', vtt: '', rtf: 0, lang: langMeta.code };
        }
        audioInput = trimmed;
    }

    await ensureWorkerReady(onStatus);
    await ensureModelLoaded(langMeta, onStatus, onProgress);

    onStatus?.(`Transcribing in ${langMeta.label}...`);
    onProgress?.(0);
    const w = getWorker();
    const collected = [];
    const copy = audioInput.slice();

    const rtf = await new Promise((resolve, reject) => {
        const onMsg = (ev) => {
            const d = ev.data;
            if (d.type === 'words') collected.push(...d.words);
            else if (d.type === 'progress') onProgress?.(d.done);
            else if (d.type === 'done') {
                w.removeEventListener('message', onMsg);
                resolve(d.rtf);
            } else if (d.type === 'error') {
                w.removeEventListener('message', onMsg);
                reject(new Error(d.text));
            }
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ type: 'file', file: langMeta.file, lang: langMeta.code, x: copy }, [copy.buffer]);
    });

    return { ...formatTinyAsrOutputs(collected), rtf, lang: langMeta.code };
}
