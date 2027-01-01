import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const TINYASR_BIN = process.env.TINYASR_BIN || '/opt/tinyasr/tinyasr';
const TINYASR_MODEL = process.env.TINYASR_MODEL || '/opt/tinyasr/ta-te-kn-ml.tzf';
const TINYASR_VAD = process.env.TINYASR_VAD || '/opt/tinyasr/silero_vad.onnx';
const TINYASR_LANG = process.env.TINYASR_LANG || 'ta';

/**
 * Transcribe an incoming audio buffer (e.g. WhatsApp audio/ogg) locally on the server
 * using native tinyasr CLI + ffmpeg, if installed on the host VM.
 * Returns trimmed transcript string, or null if tinyasr is not installed / fails.
 */
export async function transcribeAudioWithTinyAsr(base64Data, mimeType = 'audio/ogg') {
    if (!base64Data) return null;
    if (!fs.existsSync(TINYASR_BIN) || !fs.existsSync(TINYASR_MODEL)) {
        return null;
    }

    const tmpId = `tinyasr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ext = String(mimeType).split('/')[1]?.split('+')[0] || 'ogg';
    const inPath = path.join(os.tmpdir(), `${tmpId}.${ext}`);
    const wavPath = path.join(os.tmpdir(), `${tmpId}_16k.wav`);

    try {
        await fs.promises.writeFile(inPath, Buffer.from(base64Data, 'base64'));
        await execFileAsync('ffmpeg', [
            '-y', '-i', inPath,
            '-ar', '16000', '-ac', '1', '-f', 'wav', wavPath,
        ], { timeout: 15000 });

        const args = ['-m', TINYASR_MODEL, '-l', TINYASR_LANG];
        if (fs.existsSync(TINYASR_VAD)) args.push('-v', TINYASR_VAD);
        args.push(wavPath);

        const { stdout } = await execFileAsync(TINYASR_BIN, args, { timeout: 30000 });
        const transcript = String(stdout || '').trim();
        return transcript || null;
    } catch (err) {
        console.warn('[serverTinyAsr] Fallback to Gemini media:', err?.message);
        return null;
    } finally {
        fs.promises.unlink(inPath).catch(() => {});
        fs.promises.unlink(wavPath).catch(() => {});
    }
}
