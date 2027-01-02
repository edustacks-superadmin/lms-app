"""
Shared Shorts & Reels enhancement pipeline for Mahesh IES Academy:
  1. Ensures SFX pack (impact_boom, silk_swish, chime) — uses shorts/sfx/ if present,
     or synthesizes clean WAVs on the fly in CI/headless runners.
  2. Mixes subtle SFX hits/swishes/chime into the narration track via ffmpeg.
  3. Generates word-level karaoke-highlighted .ass captions (active word in #fbbf24 gold)
     synced to each slide's exact audio duration (or TinyASR CLI if configured).
  4. Renders 1080x1920 30fps MP4 with subtle Ken Burns zoom motion + burned-in karaoke captions.
"""

import os
import subprocess
import tempfile
import wave
from pathlib import Path
import numpy as np


REPO_ROOT = Path(__file__).resolve().parent.parent
LOCAL_SFX_DIR = REPO_ROOT / "shorts" / "sfx"


def _write_wav(path: Path, samples: np.ndarray, sr: int = 44100, peak: float = 0.58):
    samples = samples / (np.max(np.abs(samples)) + 1e-6) * peak
    pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def ensure_sfx_pack(work_dir: Path) -> dict[str, Path]:
    """Return paths to impact_boom.wav, silk_swish.wav, and chime.wav."""
    sr = 44100
    rng = np.random.default_rng(108)
    out = {}

    for name in ("impact_boom.wav", "silk_swish.wav", "chime.wav"):
        existing = LOCAL_SFX_DIR / name
        if existing.exists() and existing.stat().st_size > 1000:
            out[name] = existing
            continue
        target = work_dir / name
        if name == "impact_boom.wav":
            t = np.linspace(0, 1.2, int(sr * 1.2), endpoint=False)
            f_env = 110 * np.exp(-t * 6.5) + 38
            sub = np.sin(2 * np.pi * np.cumsum(f_env) / sr) * np.exp(-t * 3.2)
            click = np.convolve(rng.standard_normal(len(t)), np.ones(25) / 25.0, mode="same") * np.exp(-t * 18.0)
            _write_wav(target, 0.85 * sub + 0.25 * click, sr=sr, peak=0.62)
        elif name == "silk_swish.wav":
            t = np.linspace(0, 0.55, int(sr * 0.55), endpoint=False)
            n = rng.standard_normal(len(t))
            bp = np.convolve(n, np.ones(12) / 12.0, mode="same") - np.convolve(n, np.ones(60) / 60.0, mode="same")
            env = np.sin(np.pi * (t / 0.55)) ** 2.2
            _write_wav(target, bp * env, sr=sr, peak=0.55)
        elif name == "chime.wav":
            t = np.linspace(0, 1.2, int(sr * 1.2), endpoint=False)
            def bell(dt, f0):
                e = (1 - np.exp(-dt * 90.0)) * np.exp(-dt * 3.8)
                return (0.7 * np.sin(2 * np.pi * f0 * dt) + 0.22 * np.sin(2 * np.pi * 2 * f0 * dt) * np.exp(-dt * 2.5)) * e
            y = bell(t, 523.25)
            sh = int(0.16 * sr)
            y[sh:] += 0.85 * bell(t[:len(t) - sh], 783.99)
            _write_wav(target, y, sr=sr, peak=0.50)
        out[name] = target
    return out


def _fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    cs = int(round(sec * 100))
    h = cs // 360000
    m = (cs % 360000) // 6000
    s = (cs % 6000) // 100
    rem = cs % 100
    return f"{h}:{m:02d}:{s:02d}.{rem:02d}"


def build_karaoke_ass(durations: list[float], slide_scripts: list[str], out_ass: Path):
    """Generate .ass subtitles with word-by-word gold (#fbbf24) karaoke highlight."""
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Karaoke,Lohit Tamil,46,&H0024BFFB,&H00FFFFFF,&H00000000,&HAA0A0E1A,1,0,0,0,100,100,0,0,3,14,0,2,70,70,220,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    t_cursor = 0.0
    for dur, raw_text in zip(durations, slide_scripts):
        speech = " ".join(str(raw_text or "").split())
        if speech and dur > 0.4:
            words = speech.split(" ")
            # Group into 4-word cues so text stays 1-2 crisp lines
            chunks = [words[i:i + 4] for i in range(0, len(words), 4)]
            usable_dur = max(0.3, dur - 0.25)
            total_chars = sum(max(1, len(" ".join(c))) for c in chunks)
            c_cursor = t_cursor + 0.10
            for chunk in chunks:
                c_chars = max(1, len(" ".join(chunk)))
                c_dur = usable_dur * (c_chars / total_chars)
                w_total = sum(max(1, len(w)) for w in chunk)
                k_parts = []
                for idx, w in enumerate(chunk):
                    w_cs = max(8, int(round((c_dur * 100) * (max(1, len(w)) / w_total))))
                    safe_w = w.replace("{", "(").replace("}", ")")
                    k_parts.append(f"{{\\kf{w_cs}}}{safe_w}" + (" " if idx < len(chunk) - 1 else ""))
                lines.append(
                    f"Dialogue: 0,{_fmt_ass_time(c_cursor)},{_fmt_ass_time(c_cursor + c_dur)},Karaoke,,0,0,0,,{''.join(k_parts)}"
                )
                c_cursor += c_dur
        t_cursor += dur

    out_ass.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _mix_audio_with_sfx(
    ffmpeg_bin: str,
    audio_path: Path,
    durations: list[float],
    sfx: dict[str, Path],
    out_audio: Path,
):
    """Mix impact_boom at 0s, silk_swish at slide transitions, and chime on last slide."""
    inputs = ["-i", str(audio_path)]
    sfx_events: list[tuple[Path, float, float]] = [(sfx["impact_boom.wav"], 0.0, 0.20)]

    t = 0.0
    n = len(durations)
    for idx, dur in enumerate(durations[:-1]):
        t += dur
        # Skip rapid 1.0s countdown ticks in PYQ mode; place swish on real slide transitions
        if dur >= 1.5 or idx == 0 or idx == n - 2:
            sfx_events.append((sfx["silk_swish.wav"], max(0.0, t - 0.18), 0.18))

    if n >= 2:
        last_start = sum(durations[:-1])
        sfx_events.append((sfx["chime.wav"], last_start + 0.05, 0.20))

    filter_parts = ["[0:a]aresample=44100,aformat=channel_layouts=mono,volume=1.0[voice]"]
    mix_labels = ["[voice]"]
    for i, (spath, delay_s, vol) in enumerate(sfx_events, start=1):
        inputs.extend(["-i", str(spath)])
        delay_ms = max(0, int(round(delay_s * 1000)))
        filter_parts.append(
            f"[{i}:a]aresample=44100,aformat=channel_layouts=mono,adelay={delay_ms}|{delay_ms},volume={vol}[s{i}]"
        )
        mix_labels.append(f"[s{i}]")

    n_inputs = len(mix_labels)
    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={n_inputs}:duration=first:dropout_transition=0:normalize=0[out]"
    )
    subprocess.run(
        [ffmpeg_bin, "-y", *inputs, "-filter_complex", ";".join(filter_parts), "-map", "[out]", str(out_audio)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def _build_animated_xfade_video(
    ffmpeg_bin: str,
    slides: list[Path],
    durations: list[float],
    mixed_wav: Path,
    out_mp4: Path,
    ass_path: Path | None = None,
):
    """Render 1080x1920 30fps MP4 with subtle breathing pan motion and smooth xfade transitions."""
    n = len(slides)
    tx = 0.28 if all(d >= 1.2 for d in durations) else 0.15
    transitions = ["slideleft", "wipeup", "smoothleft", "slidedown", "fade"]

    inputs: list[str] = []
    filter_parts: list[str] = []
    for i, (slide, dur) in enumerate(zip(slides, durations)):
        clip_dur = dur + (tx if i < n - 1 else 0.0)
        inputs.extend(["-loop", "1", "-t", f"{clip_dur:.3f}", "-i", str(slide)])
        filter_parts.append(
            f"[{i}:v]scale=1112:1976:force_original_aspect_ratio=increase,"
            f"crop=1080:1920:'(iw-ow)/2 + 6*sin(t*1.1)':'(ih-oh)/2 + 10*cos(t*0.9)',"
            f"setsar=1,fps=30,format=yuv420p[v{i}]"
        )

    prev = "[v0]"
    offset = 0.0
    for i in range(n - 1):
        offset += durations[i]
        trans = transitions[i % len(transitions)]
        nxt = f"[xf{i}]" if (i < n - 2 or ass_path is not None) else "[vout]"
        filter_parts.append(
            f"{prev}[v{i + 1}]xfade=transition={trans}:duration={tx:.3f}:offset={offset:.3f}{nxt}"
        )
        prev = nxt

    if ass_path is not None:
        escaped_ass = ass_path.as_posix().replace(":", "\\:")
        filter_parts.append(f"{prev}ass='{escaped_ass}'[vout]")

    audio_idx = n
    inputs.extend(["-i", str(mixed_wav)])
    subprocess.run(
        [
            ffmpeg_bin, "-y",
            *inputs,
            "-filter_complex", ";".join(filter_parts),
            "-map", "[vout]", "-map", f"{audio_idx}:a",
            "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-r", "30", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "128k",
            "-shortest", str(out_mp4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def build_enhanced_short(
    ffmpeg_bin: str,
    slides: list[Path],
    durations: list[float],
    audio_path: Path,
    out_mp4: Path,
    slide_scripts: list[str] | None = None,
):
    """Render 1080x1920 30fps MP4 with smooth xfade transitions, breathing pan, mixed SFX, and karaoke captions."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        sfx = ensure_sfx_pack(tmp_dir)
        mixed_wav = tmp_dir / "mixed_audio.wav"
        _mix_audio_with_sfx(ffmpeg_bin, audio_path, durations, sfx, mixed_wav)

        ass_path = None
        if slide_scripts and any(str(s or "").strip() for s in slide_scripts):
            ass_path = tmp_dir / "karaoke.ass"
            build_karaoke_ass(durations, slide_scripts, ass_path)

        if len(slides) >= 2 and all(d >= 0.75 for d in durations):
            try:
                _build_animated_xfade_video(ffmpeg_bin, slides, durations, mixed_wav, out_mp4, ass_path=ass_path)
                return
            except subprocess.CalledProcessError as e:
                print(f"[xfade fallback to concat]: {e}")

        # Fallback: direct concat
        concat_file = tmp_dir / "slides.txt"
        lines = []
        for slide, dur in zip(slides, durations):
            lines.append(f"file '{slide.as_posix()}'")
            lines.append(f"duration {dur:.2f}")
        lines.append(f"file '{slides[-1].as_posix()}'")
        concat_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

        vf_parts = ["scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920"]
        if ass_path is not None:
            escaped_ass = ass_path.as_posix().replace(":", "\\:")
            vf_parts.append(f"ass='{escaped_ass}'")

        subprocess.run(
            [
                ffmpeg_bin, "-y",
                "-f", "concat", "-safe", "0", "-i", str(concat_file),
                "-i", str(mixed_wav),
                "-vf", ",".join(vf_parts),
                "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                "-r", "30", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k",
                "-shortest", str(out_mp4),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
