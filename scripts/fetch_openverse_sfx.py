"""
Fetch real CC0 (Public Domain) sound effects from the Openverse Audio API,
trim leading silence, normalize loudness, and save 44.1 kHz mono WAVs to shorts/sfx/.

Usage:
  python scripts/fetch_openverse_sfx.py           # Populate missing SFX in shorts/sfx/
  python scripts/fetch_openverse_sfx.py --force   # Re-fetch and overwrite existing WAVs
  python scripts/fetch_openverse_sfx.py --dry-run # Preview matching CC0 SFX without writing
"""

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
SFX_DIR = ROOT_DIR / "shorts" / "sfx"
MANIFEST_PATH = SFX_DIR / "MANIFEST.json"
OPENVERSE_AUDIO_URL = "https://api.openverse.org/v1/audio/"
HEADERS = {"User-Agent": "MaheshIESAcademyShorts/1.0 (+https://maheshiesacademy.edustacks.co.in)"}

SFX_SPECS = {
    "impact_boom.wav": {
        "queries": ["cinematic boom impact", "deep impact hit", "bass boom"],
        "max_dur": 1.4,
        "fade_start": 1.0,
    },
    "silk_swish.wav": {
        "queries": ["whoosh transition", "fast swish", "whoosh"],
        "max_dur": 0.65,
        "fade_start": 0.42,
    },
    "chime.wav": {
        "queries": ["notification chime", "success chime", "bell ding"],
        "max_dur": 1.2,
        "fade_start": 0.85,
    },
}


def _get_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def search_openverse_cc0(query: str, page_size: int = 8) -> list[dict]:
    """Query Openverse Audio API for CC0 sound effects."""
    try:
        r = requests.get(
            OPENVERSE_AUDIO_URL,
            params={
                "q": query,
                "license": "cc0",
                "page_size": page_size,
            },
            headers=HEADERS,
            timeout=20,
        )
        if r.status_code == 429:
            wait_s = int(r.headers.get("Retry-After", "3") or 3)
            print(f"[Openverse HTTP 429] Waiting {wait_s}s before retry...")
            time.sleep(min(wait_s, 10))
            return []
        if not r.ok:
            print(f"[Openverse HTTP {r.status_code}] query={query!r}: {r.text[:160]}")
            return []
        results = r.json().get("results") or []
        # Prefer short clips (<= 10000 ms if duration is provided) with direct audio_url
        cleaned = []
        for item in results:
            if not item.get("url"):
                continue
            dur_ms = item.get("duration")
            if isinstance(dur_ms, (int, float)) and dur_ms > 15000:
                continue
            cleaned.append(item)
        return cleaned
    except Exception as e:
        print(f"[Openverse search error] query={query!r}: {e}")
        return []


def download_and_normalize_sfx(
    ffmpeg_bin: str,
    item: dict,
    out_wav: Path,
    max_dur: float,
    fade_start: float,
) -> bool:
    """Download an Openverse audio clip, trim silence, normalize loudness, and export 44.1kHz mono WAV."""
    audio_url = item["url"]
    with tempfile.TemporaryDirectory() as tmp:
        raw_path = Path(tmp) / "raw_sfx"
        try:
            resp = requests.get(audio_url, headers=HEADERS, timeout=25)
            if not resp.ok or len(resp.content) < 1024:
                return False
            raw_path.write_bytes(resp.content)
        except Exception as e:
            print(f"  [Download failed]: {e}")
            return False

        af = (
            f"silenceremove=start_periods=1:start_threshold=-45dB,"
            f"atrim=0:{max_dur:.2f},"
            f"afade=t=out:st={fade_start:.2f}:d={max(0.15, max_dur - fade_start):.2f},"
            f"loudnorm=I=-16:TP=-2:LRA=11"
        )
        try:
            subprocess.run(
                [
                    ffmpeg_bin, "-y",
                    "-i", str(raw_path),
                    "-af", af,
                    "-ar", "44100",
                    "-ac", "1",
                    "-c:a", "pcm_s16le",
                    str(out_wav),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            return out_wav.exists() and out_wav.stat().st_size > 4000
        except subprocess.CalledProcessError:
            return False


def main():
    parser = argparse.ArgumentParser(description="Fetch and normalize real CC0 SFX from Openverse into shorts/sfx/.")
    parser.add_argument("--force", action="store_true", help="Overwrite existing WAV files in shorts/sfx/.")
    parser.add_argument("--dry-run", action="store_true", help="Search Openverse and print candidates without writing.")
    args = parser.parse_args()

    SFX_DIR.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = _get_ffmpeg()
    manifest = {}
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}

    for filename, spec in SFX_SPECS.items():
        target = SFX_DIR / filename
        if target.exists() and not args.force and not args.dry_run:
            print(f"[Skip] {filename} already exists (pass --force to replace).")
            continue

        candidates: list[dict] = []
        for q in spec["queries"]:
            candidates.extend(search_openverse_cc0(q))
            if candidates:
                break
            time.sleep(2.0)

        if not candidates:
            print(f"[Warn] No CC0 Openverse candidates found for {filename}.")
            continue

        if args.dry_run:
            top = candidates[0]
            print(f"[DRY RUN] {filename} -> '{top.get('title')}' ({top.get('license')}) | {top.get('url')}")
            continue

        saved = False
        for item in candidates[:6]:
            print(f"[Trying] {filename} <- '{item.get('title')}' ({item.get('source')}, {item.get('license')})...")
            if download_and_normalize_sfx(ffmpeg_bin, item, target, spec["max_dur"], spec["fade_start"]):
                manifest[filename] = {
                    "title": item.get("title"),
                    "source": item.get("source"),
                    "license": item.get("license"),
                    "creator": item.get("creator"),
                    "audio_url": item.get("url"),
                    "foreign_landing_url": item.get("foreign_landing_url"),
                }
                print(f"[Saved] {target} ({target.stat().st_size} bytes)")
                saved = True
                break
        if not saved:
            print(f"[Warn] Could not download/normalize any candidate for {filename}.")

    if not args.dry_run and manifest:
        MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[Manifest] Saved {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
