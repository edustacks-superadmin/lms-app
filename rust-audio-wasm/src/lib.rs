use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SpeechSegment {
    pub start_sample: usize,
    pub end_sample: usize,
    pub avg_rms: f32,
}

/// Resample mono f32 PCM from `src_rate` (e.g. 48000 / 44100 Hz) to `target_rate` (16000 Hz).
pub fn resample_pcm(samples: &[f32], src_rate: u32, target_rate: u32) -> Vec<f32> {
    if samples.is_empty() || src_rate == 0 || target_rate == 0 {
        return Vec::new();
    }
    if src_rate == target_rate {
        return samples.to_vec();
    }
    let ratio = src_rate as f64 / target_rate as f64;
    let out_len = ((samples.len() as f64) / ratio).floor() as usize;
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let src_pos = (i as f64) * ratio;
        let idx = src_pos.floor() as usize;
        let frac = (src_pos - (idx as f64)) as f32;
        let s0 = samples[idx];
        let s1 = samples.get(idx + 1).copied().unwrap_or(s0);
        out.push(s0 + (s1 - s0) * frac);
    }
    out
}

/// Apply pre-emphasis filter, soft noise gate, and peak normalization (target peak 0.92).
pub fn preemphasize_and_normalize(samples: &mut [f32], coeff: f32, noise_floor: f32) {
    if samples.is_empty() {
        return;
    }
    let mut prev = 0.0_f32;
    let mut peak = 0.0_f32;
    for s in samples.iter_mut() {
        let cur = *s;
        let filtered = cur - coeff * prev;
        prev = cur;
        let gated = if filtered.abs() < noise_floor { 0.0 } else { filtered };
        *s = gated;
        if gated.abs() > peak {
            peak = gated.abs();
        }
    }
    if peak > 1e-4 {
        let scale = 0.92 / peak;
        for s in samples.iter_mut() {
            *s *= scale;
        }
    }
}

/// Energy-based Voice Activity Detection (VAD) returning active speech segments.
pub fn detect_speech_segments(
    samples: &[f32],
    sample_rate: u32,
    frame_ms: u32,
    rms_threshold: f32,
    hangover_ms: u32,
) -> Vec<SpeechSegment> {
    if samples.is_empty() || sample_rate == 0 || frame_ms == 0 {
        return Vec::new();
    }
    let frame_len = ((sample_rate as usize) * (frame_ms as usize)) / 1000;
    if frame_len == 0 {
        return Vec::new();
    }
    let hangover_frames = (hangover_ms / frame_ms).max(1) as usize;

    let mut segments = Vec::new();
    let mut in_speech = false;
    let mut seg_start = 0usize;
    let mut silence_frames = 0usize;
    let mut rms_sum = 0.0_f32;
    let mut active_frames = 0usize;

    let mut pos = 0usize;
    while pos < samples.len() {
        let end = (pos + frame_len).min(samples.len());
        let slice = &samples[pos..end];
        let sq_sum: f32 = slice.iter().map(|x| x * x).sum();
        let rms = (sq_sum / (slice.len() as f32)).sqrt();

        if rms >= rms_threshold {
            if !in_speech {
                in_speech = true;
                seg_start = pos.saturating_sub(frame_len);
                rms_sum = 0.0;
                active_frames = 0;
            }
            silence_frames = 0;
            rms_sum += rms;
            active_frames += 1;
        } else if in_speech {
            silence_frames += 1;
            if silence_frames >= hangover_frames {
                segments.push(SpeechSegment {
                    start_sample: seg_start,
                    end_sample: end,
                    avg_rms: rms_sum / (active_frames.max(1) as f32),
                });
                in_speech = false;
                silence_frames = 0;
            }
        }
        pos = end;
    }

    if in_speech {
        segments.push(SpeechSegment {
            start_sample: seg_start,
            end_sample: samples.len(),
            avg_rms: rms_sum / (active_frames.max(1) as f32),
        });
    }
    segments
}

/// Full WASM-exported pipeline: resample -> pre-emphasize/gate -> trim dead silence via VAD.
#[wasm_bindgen]
pub fn preprocess_for_tinyasr(
    raw_pcm: &[f32],
    src_sample_rate: u32,
    rms_threshold: f32,
) -> Vec<f32> {
    let mut resampled = resample_pcm(raw_pcm, src_sample_rate, 16_000);
    if resampled.is_empty() {
        return resampled;
    }
    preemphasize_and_normalize(&mut resampled, 0.95, 0.003);
    let segs = detect_speech_segments(&resampled, 16_000, 20, rms_threshold, 240);
    if segs.is_empty() {
        return Vec::new();
    }
    let mut trimmed = Vec::with_capacity(resampled.len());
    for seg in segs {
        trimmed.extend_from_slice(&resampled[seg.start_sample..seg.end_sample]);
    }
    trimmed
}

#[wasm_bindgen]
pub fn compute_rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sq: f32 = samples.iter().map(|x| x * x).sum();
    (sq / (samples.len() as f32)).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_resample_and_vad() {
        // 0.5s silence + 0.5s tone at 48kHz -> ~0.5s active speech at 16kHz
        let mut raw = vec![0.0_f32; 24_000];
        for i in 0..24_000 {
            raw.push((i as f32 * 0.05).sin() * 0.4);
        }
        let processed = preprocess_for_tinyasr(&raw, 48_000, 0.02);
        assert!(processed.len() > 6_000 && processed.len() < 14_000);
    }
}
