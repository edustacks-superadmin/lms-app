"""
Automated Concept-Teaching YouTube Shorts Generator & Uploader for Mahesh IES Academy.

Completely separate from `yt_shorts_automation.py` (MCQs / Exam Alerts).
Generates 1080x1920 (9:16) 4-slide Tanglish Concept-Teaching Shorts with:
  - Top-right dynamic stage pill (HOOK -> CORE -> TRICK -> RECAP)
  - 2-card glass visual layout per slide (no walls of text)
  - Per-slide Gemini 2.5 Flash TTS audio + soft ambient pad for 100% slide-to-audio sync
  - Deduplication in Supabase `yt_shorts_history` using `concept:<slug>` keys
  - Auto-upload to YouTube Shorts + first comment + Telegram + WhatsApp + Instagram Reels

Usage:
  python scripts/yt_concept_shorts_automation.py --track auto --privacy public
  python scripts/yt_concept_shorts_automation.py --topic "IS 456 Minimum Reinforcement" --dry-run
"""

import argparse
import asyncio
import html
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import requests
from supabase import create_client

# Ensure sibling import works whether invoked from repo root or scripts/
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from yt_shorts_automation import (
    _get_ffmpeg_bin,
    build_video,
    clean_text,
    crosspost_to_instagram_reels,
    crosspost_to_whatsapp,
    crosspost_video_to_telegram,
    fetch_already_uploaded,
    get_audio_duration,
    get_youtube_service,
    load_config,
    notify_telegram,
    post_youtube_comment,
    record_uploaded,
    render_html_slides,
    synthesize_gemini_tts,
    synthesize_tts,
    upload_short,
)

CONCEPT_TRACKS = {
    "civil": {
        "key": "civil",
        "badge": "TNPSC AE • CONCEPT",
        "subject_label": "Civil Engineering",
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=TNPSC",
        "tg_channel": "@maheshiesacademy",
        "wa_targets": [
            "120363183930160697@newsletter",
            "120363319041451345@g.us",
            "120363323250085997@g.us",
            "120363304699939867@g.us",
        ],
        "tags": ["Shorts", "Civil Engineering", "TNPSC AE", "Concept", "Tanglish", "Mahesh IES Academy"],
        "topics": [
            ("som-mohrs-circle", "Mohr's Circle & Principal Stresses"),
            ("rcc-is456-min-steel", "IS 456 Minimum & Maximum Reinforcement in Beams & Slabs"),
            ("soil-terzaghi-bearing", "Terzaghi's Bearing Capacity & Failure Modes"),
            ("fm-reynolds-froude", "Reynolds, Froude & Mach Numbers in Fluid Mechanics"),
            ("survey-compass-bearing", "WCB vs RB & Local Attraction in Compass Surveying"),
            ("highway-ssd-osd", "Stopping Sight Distance (SSD) & Overtaking Sight Distance"),
            ("env-bod-cod", "BOD vs COD & 5-Day BOD Formula at 20°C"),
            ("rcc-development-length", "Development Length (Ld) & Anchorage Bond Stress (IS 456)"),
            ("som-slenderness-euler", "Euler's Buckling Load & Effective Length of Columns"),
            ("soil-consolidation-cv", "Terzaghi 1D Consolidation & Time Factor (Tv)"),
            ("steel-bolt-pitch-edge", "IS 800 Bolt Pitch, Gauge & Edge Distance Rules"),
            ("fm-bernoulli-venturi", "Venturimeter vs Orificemeter Discharge Coefficient"),
        ],
    },
    "gate": {
        "key": "gate",
        "badge": "GATE CIVIL • CONCEPT",
        "subject_label": "GATE Civil",
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=GATE",
        "tg_channel": "@gateexam2026",
        "wa_targets": ["120363183930160697@newsletter"],
        "tags": ["Shorts", "GATE 2027", "GATE Civil", "Civil Engineering", "Concept", "Mahesh IES Academy"],
        "topics": [
            ("gate-influence-line-muller", "Müller-Breslau Principle for Influence Line Diagrams"),
            ("gate-mohr-coulomb-shear", "Mohr-Coulomb Shear Strength & Triaxial Test Cases"),
            ("gate-plastic-hinge-shape", "Shape Factor & Plastic Moment Capacity in Steel"),
            ("gate-hydraulic-jump-fr", "Hydraulic Jump Sequent Depth & Energy Loss"),
            ("gate-critical-path-pert", "PERT Expected Time & Variance vs CPM"),
            ("gate-effective-stress-quicksand", "Quicksand Condition & Critical Hydraulic Gradient"),
            ("gate-shear-center-channel", "Shear Center for Channel & Unsymmetrical Sections"),
            ("gate-unit-hydrograph-assumptions", "Unit Hydrograph Assumptions & S-Curve Method"),
        ],
    },
    "ssc_je": {
        "key": "ssc_je",
        "badge": "SSC-JE • CONCEPT",
        "subject_label": "SSC-JE & RRB Civil",
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=SSC",
        "tg_channel": "@sscje_civilengg",
        "wa_targets": [
            "120363183930160697@newsletter",
            "120363319041451345@g.us",
            "120363323250085997@g.us",
        ],
        "tags": ["Shorts", "SSC JE", "RRB JE", "Civil Engineering", "Concept", "Mahesh IES Academy"],
        "topics": [
            ("ssc-cement-bogues-compounds", "Bogues Compounds in Cement (C3S, C2S, C3A, C4AF)"),
            ("ssc-brick-tests-classes", "First Class Brick Tests & Water Absorption Limits"),
            ("ssc-concrete-slump-workability", "Slump Test Values for Different Concrete Works"),
            ("ssc-levelling-curvature-refraction", "Curvature & Refraction Correction in Levelling"),
            ("ssc-estimation-deduction-rules", "IS 1200 Plastering & Masonry Opening Deductions"),
            ("ssc-timber-defects-seasoning", "Timber Defects (Knots, Shakes) & Seasoning Methods"),
            ("ssc-bitumen-tests", "Penetration, Ductility & Softening Point of Bitumen"),
            ("ssc-canal-kennedy-lacey", "Kennedy's vs Lacey's Silt Theory Comparison"),
        ],
    },
    "tnpsc_gs": {
        "key": "tnpsc_gs",
        "badge": "TNPSC GS • CONCEPT",
        "subject_label": "TNPSC General Studies",
        "store_url": "https://maheshiesacademy.edustacks.co.in/store/product/84",
        "tg_channel": "@tnpsc_group4exam",
        "wa_targets": ["120363183930160697@newsletter"],
        "tags": ["Shorts", "TNPSC Group 4", "TNPSC GS", "Concept", "Tanglish", "Mahesh IES Academy"],
        "topics": [
            ("gs-fundamental-rights-articles", "Indian Polity: Fundamental Rights (Articles 12–35) Shortcut"),
            ("gs-sangam-literature-tinai", "TNPSC Unit 8: ஐந்திணை (Kurinji, Mullai, Marutham, Neithal, Palai)"),
            ("gs-acid-base-ph-scale", "Science: pH Scale Values & Daily Life Examples"),
            ("gs-five-year-plans", "Indian Economy: Five-Year Plans & Key Models"),
            ("gs-constitutional-amendments", "Polity: Must-Know Amendments (42nd, 44th, 73rd, 86th, 101st)"),
            ("gs-vitamins-deficiency", "Biology: Vitamins, Chemical Names & Deficiency Diseases"),
            ("gs-freedom-movement-1905-1947", "Modern History: 1905–1947 Key Chronology Trick"),
            ("gs-tn-rivers-dams", "Tamil Nadu Geography: Major Rivers & Dams"),
        ],
    },
}

TRACK_ORDER = ["civil", "gate", "ssc_je", "tnpsc_gs"]


def _slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:64] or "custom-concept"


def pick_concept_topic(uploaded: set[str], track_arg: str, custom_topic: str | None):
    if custom_topic and custom_topic.strip():
        track_key = track_arg if track_arg in CONCEPT_TRACKS else "civil"
        track = CONCEPT_TRACKS[track_key]
        slug = _slugify(custom_topic.strip())
        return track, f"concept:{slug}", custom_topic.strip()

    concept_count = sum(1 for k in uploaded if k.startswith("concept:"))
    if track_arg in CONCEPT_TRACKS:
        candidate_tracks = [track_arg]
    else:
        start = concept_count % len(TRACK_ORDER)
        candidate_tracks = TRACK_ORDER[start:] + TRACK_ORDER[:start]

    for tk in candidate_tracks:
        track = CONCEPT_TRACKS[tk]
        for slug, title in track["topics"]:
            key = f"concept:{slug}"
            if key not in uploaded:
                return track, key, title

    # Fallback: cycle if all curated topics are exhausted
    track = CONCEPT_TRACKS[candidate_tracks[0]]
    slug, title = track["topics"][concept_count % len(track["topics"])]
    return track, f"concept:{slug}-v{concept_count}", title


def generate_concept_storyboard(gemini_keys, topic: str, subject_label: str) -> dict:
    """Ask Gemini for a crisp 4-slide concept teaching storyboard + Tanglish narration."""
    prompt = (
        f"You are an expert {subject_label} teacher creating a 45-second YouTube Short in Tanglish "
        f"(natural spoken Tamil + English technical terms) for Mahesh IES Academy.\n"
        f"Topic: {topic}\n\n"
        "Return ONLY valid JSON (no markdown fences) with this exact structure:\n"
        "{\n"
        '  "viral_title": "Catchy emoji + curiosity YouTube Shorts title <= 75 chars + #Shorts",\n'
        '  "slides": [\n'
        '    {\n'
        '      "stage": "01 • HOOK",\n'
        '      "headline": "Short bold hook title (max 55 chars)",\n'
        '      "subhead": "Why 90% aspirants lose marks here (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "🎯", "title": "Card 1 Title (max 32 chars)", "body": "Crisp point 1 (max 75 chars)"},\n'
        '        {"icon": "⚠️", "title": "Card 2 Title (max 32 chars)", "body": "Common exam trap (max 75 chars)"}\n'
        '      ],\n'
        '      "caption": "Key 1-line takeaway shown at bottom (max 75 chars)",\n'
        '      "speech": "Tanglish spoken narration for slide 1 (18-24 words, energetic hook, no markdown)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "02 • CORE",\n'
        '      "headline": "Core Concept / Formula (max 55 chars)",\n'
        '      "subhead": "Must-remember rule (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "📐", "title": "Formula / Law", "body": "Use clean Unicode like ², ³, ×, ≤, ≥ (max 80 chars)"},\n'
        '        {"icon": "💡", "title": "Physical Meaning", "body": "Simple intuitive meaning (max 80 chars)"}\n'
        '      ],\n'
        '      "caption": "Core formula/rule summary (max 75 chars)",\n'
        '      "speech": "Tanglish spoken narration explaining the core concept clearly (22-30 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "03 • TRICK",\n'
        '      "headline": "Exam Shortcut & Comparison (max 55 chars)",\n'
        '      "subhead": "Solve in 5 seconds in exam hall (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "⚡", "title": "Memory Trick", "body": "Fast recall shortcut (max 80 chars)"},\n'
        '        {"icon": "✅", "title": "PYQ Value / Limit", "body": "Exact code value or exam case (max 80 chars)"}\n'
        '      ],\n'
        '      "caption": "Exam trick summary (max 75 chars)",\n'
        '      "speech": "Tanglish spoken narration giving the shortcut or exam value (20-28 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "04 • RECAP",\n'
        '      "headline": "1-Second Revision! (max 55 chars)",\n'
        '      "subhead": "Save & Subscribe for Daily Concepts",\n'
        '      "cards": [\n'
        '        {"icon": "🔥", "title": "Final Takeaway", "body": "One-line golden rule (max 80 chars)"},\n'
        '        {"icon": "📱", "title": "Practice 4,400+ PYQs", "body": "Link in Description & First Comment!"}\n'
        '      ],\n'
        '      "caption": "Comment your next topic below! 👇",\n'
        '      "speech": "Tanglish spoken recap + call to save, comment next topic, and check pinned link (16-22 words)"\n'
        '    }\n'
        '  ]\n'
        '}\n'
        "Rules:\n"
        "- Never put markdown (*, **, #) inside card texts or speech.\n"
        "- CRITICAL TTS RULE: Every Tamil word in `speech` MUST be written in Tamil Unicode script "
        "(e.g. 'இந்த dam கொஞ்சம் கூட mortar use பண்ணாம build பண்ணிருக்காங்க', 'என்னன்னு பாக்கலாம்', 'மறக்காதீங்க'). "
        "NEVER write Tamil words in Roman/English letters (NEVER write 'indha', 'pannunga', 'irukku', 'pakalam', 'sollunga', 'kudukuthu'). "
        "Only English technical terms, acronyms, and numbers should be in English letters.\n"
        "- Use clean Unicode math symbols (², ³, ×, ÷, ≤, ≥, σ, τ, π) instead of LaTeX.\n"
    )

    keys = gemini_keys if isinstance(gemini_keys, list) else ([gemini_keys] if gemini_keys else [])
    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.6, "responseMimeType": "application/json"},
                },
                timeout=30,
            )
            if r.status_code == 200:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                data = json.loads(raw)
                if isinstance(data.get("slides"), list) and len(data["slides"]) == 4:
                    title = clean_text(data.get("viral_title", ""))
                    if "#shorts" not in title.lower():
                        title = f"{title[:82].strip()} #Shorts"
                    data["viral_title"] = title[:95]
                    return data
            elif r.status_code in (429, 403):
                continue
        except Exception as e:
            print(f"[Concept Gemini Warn]: {e}")

    # Deterministic fallback if all keys fail
    return {
        "viral_title": f"🔥 {topic[:62]} | 45-Sec Concept #Shorts",
        "slides": [
            {
                "stage": "01 • HOOK",
                "headline": topic[:55],
                "subhead": f"High-Yield {subject_label} Concept",
                "cards": [
                    {"icon": "🎯", "title": "Why It Matters", "body": "Frequently asked in TNPSC AE, GATE & SSC-JE exams."},
                    {"icon": "⚠️", "title": "Common Trap", "body": "Students often confuse units and boundary conditions."},
                ],
                "caption": "Watch 45 seconds to master this forever!",
                "speech": f"வணக்கம்! இன்னைக்கு {topic} concept-ஐ 45 seconds-ல crystal clear-ஆ பார்க்கலாம்!",
            },
            {
                "stage": "02 • CORE",
                "headline": "Core Principle & Formula",
                "subhead": "Understand the Physical Concept",
                "cards": [
                    {"icon": "📐", "title": "Key Concept", "body": f"Master the standard definition & formula of {topic[:42]}."},
                    {"icon": "💡", "title": "Exam Focus", "body": "Pay attention to standard assumptions and sign conventions."},
                ],
                "caption": "Focus on units & assumptions!",
                "speech": "இதோட core formula மற்றும் assumptions-ஐ சரியா புரிஞ்சுகிட்டா direct mark வாங்கலாம்.",
            },
            {
                "stage": "03 • TRICK",
                "headline": "5-Second Exam Shortcut",
                "subhead": "Fast Recall in Exam Hall",
                "cards": [
                    {"icon": "⚡", "title": "Quick Elimination", "body": "Check dimensional units first to eliminate wrong options."},
                    {"icon": "✅", "title": "Standard Limit", "body": "Memorize IS code & standard boundary values."},
                ],
                "caption": "Use unit check to solve in 5 seconds!",
                "speech": "Exam hall-ல units மற்றும் standard code values check பண்ணினாலே options-ஐ ஈஸியா eliminate பண்ணலாம்.",
            },
            {
                "stage": "04 • RECAP",
                "headline": "1-Second Revision!",
                "subhead": "Save & Subscribe for Daily Concepts",
                "cards": [
                    {"icon": "🔥", "title": "Golden Rule", "body": f"Revise {topic[:50]} before every mock test."},
                    {"icon": "📱", "title": "Practice 4,400+ PYQs", "body": "Link in Description & First Comment!"},
                ],
                "caption": "Comment your next topic below! 👇",
                "speech": "இந்த concept பிடிச்சிருந்தா save பண்ணிக்கோங்க. Next என்ன topic வேணும்னு comment பண்ணுங்க!",
            },
        ],
    }


def _wrap_concept_html(inner_html: str) -> str:
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    font-family: 'Noto Sans Tamil', 'Lohit Tamil', 'DejaVu Sans', 'Noto Color Emoji', sans-serif;
    background: radial-gradient(circle at 80% 14%, #1e3a8a 0%, #0f172a 48%, #090d1a 100%);
    color: #f8fafc;
  }}
  .page {{
    position: relative;
    width: 1080px;
    height: 1920px;
    padding: 72px 58px 250px 58px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }}
  .glow-top {{
    position: absolute; top: -120px; right: -100px;
    width: 520px; height: 520px; border-radius: 50%;
    background: radial-gradient(circle, rgba(59,130,246,0.28), transparent 70%);
    pointer-events: none;
  }}
  .glow-bot {{
    position: absolute; bottom: -140px; left: -120px;
    width: 540px; height: 540px; border-radius: 50%;
    background: radial-gradient(circle, rgba(245,158,11,0.18), transparent 70%);
    pointer-events: none;
  }}
  .top-bar {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }}
  .brand-pill {{
    background: rgba(15, 23, 42, 0.9);
    border: 2px solid rgba(56, 189, 248, 0.65);
    border-radius: 999px;
    padding: 12px 24px;
    font-size: 24px;
    font-weight: 900;
    letter-spacing: 0.8px;
    color: #f8fafc;
    box-shadow: 0 8px 24px rgba(0,0,0,0.4);
  }}
  .stage-pill {{
    background: linear-gradient(135deg, #f59e0b, #ef4444);
    border-radius: 999px;
    padding: 12px 26px;
    font-size: 24px;
    font-weight: 900;
    letter-spacing: 1px;
    color: #ffffff;
    box-shadow: 0 8px 24px rgba(239,68,68,0.35);
  }}
  .track-tag {{
    margin-top: 22px;
    align-self: flex-start;
    background: rgba(37, 99, 235, 0.28);
    border: 2px solid rgba(96, 165, 250, 0.55);
    color: #93c5fd;
    padding: 8px 22px;
    border-radius: 999px;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: 0.8px;
  }}
  .hero {{
    margin-top: 24px;
  }}
  .headline {{
    font-size: 54px;
    font-weight: 900;
    line-height: 1.24;
    color: #fde047;
    text-shadow: 0 4px 20px rgba(0,0,0,0.65);
  }}
  .subhead {{
    margin-top: 14px;
    font-size: 31px;
    font-weight: 700;
    line-height: 1.38;
    color: #cbd5e1;
  }}
  .cards {{
    display: flex;
    flex-direction: column;
    gap: 28px;
    margin-top: 32px;
  }}
  .glass-card {{
    background: rgba(15, 23, 42, 0.82);
    border: 2px solid rgba(255, 255, 255, 0.16);
    border-left: 10px solid #f59e0b;
    border-radius: 28px;
    padding: 32px 34px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
  }}
  .glass-card.blue {{
    border-left-color: #38bdf8;
  }}
  .card-title {{
    font-size: 34px;
    font-weight: 900;
    color: #ffffff;
    margin-bottom: 14px;
    display: flex;
    align-items: center;
    gap: 14px;
  }}
  .card-body {{
    font-size: 32px;
    font-weight: 600;
    line-height: 1.48;
    color: #e2e8f0;
  }}
  .caption-box {{
    background: rgba(4, 8, 20, 0.92);
    border: 2px solid rgba(250, 204, 21, 0.8);
    border-radius: 22px;
    padding: 22px 28px;
    text-align: center;
    font-size: 32px;
    font-weight: 800;
    color: #facc15;
    box-shadow: 0 12px 32px rgba(0,0,0,0.6);
  }}
  .footer-pill {{
    margin-top: 18px;
    background: rgba(255, 255, 255, 0.96);
    color: #0f172a;
    border-radius: 18px;
    padding: 18px 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 25px;
    font-weight: 900;
  }}
  .footer-sub {{
    color: #1d4ed8;
    font-size: 23px;
    font-weight: 800;
  }}
  .progress-dots {{
    display: flex;
    gap: 10px;
    justify-content: center;
    margin-top: 14px;
  }}
  .dot {{
    width: 44px;
    height: 8px;
    border-radius: 999px;
    background: rgba(255,255,255,0.2);
  }}
  .dot.active {{
    background: #facc15;
  }}
</style>
</head>
<body>
  <div class="page">
    <div class="glow-top"></div>
    <div class="glow-bot"></div>
    {inner_html}
  </div>
</body>
</html>"""


def render_concept_slides(track_badge: str, storyboard: dict, out_dir: Path) -> list[Path]:
    html_list = []
    paths = []
    slides = storyboard["slides"]

    for idx, s in enumerate(slides):
        cards = s.get("cards", [])
        cards_html = ""
        for ci, c in enumerate(cards[:2]):
            cls = "glass-card blue" if ci == 1 else "glass-card"
            icon = html.escape(c.get("icon", "💡"))
            ctitle = html.escape(c.get("title", ""))
            cbody = html.escape(c.get("body", ""))
            cards_html += f"""
            <div class="{cls}">
              <div class="card-title"><span>{icon}</span><span>{ctitle}</span></div>
              <div class="card-body">{cbody}</div>
            </div>
            """

        dots_html = "".join(
            f'<div class="dot {"active" if i == idx else ""}"></div>'
            for i in range(len(slides))
        )

        inner = f"""
        <div>
          <div class="top-bar">
            <div class="brand-pill">🎙️ MAHESH IES ACADEMY</div>
            <div class="stage-pill">{html.escape(s.get("stage", f"0{idx+1}"))}</div>
          </div>
          <div class="track-tag">{html.escape(track_badge)}</div>
          <div class="hero">
            <div class="headline">{html.escape(s.get("headline", ""))}</div>
            <div class="subhead">{html.escape(s.get("subhead", ""))}</div>
          </div>
          <div class="cards">{cards_html}</div>
        </div>
        <div>
          <div class="caption-box">{html.escape(s.get("caption", ""))}</div>
          <div class="footer-pill">
            <span>📱 Mahesh IES Academy App</span>
            <span class="footer-sub">4,400+ PYQs &amp; E-Notes</span>
          </div>
          <div class="progress-dots">{dots_html}</div>
        </div>
        """
        html_list.append(_wrap_concept_html(inner))
        paths.append(out_dir / f"concept_slide_{idx+1}.png")

    render_html_slides(html_list, paths)
    return paths


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--track", choices=["auto", "civil", "gate", "ssc_je", "tnpsc_gs"], default="auto")
    parser.add_argument("--topic", type=str, default="", help="Optional custom concept topic")
    parser.add_argument("--privacy", choices=["public", "unlisted", "private"], default="public")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    cfg = load_config()
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    uploaded = fetch_already_uploaded(sb)

    track, key, topic = pick_concept_topic(uploaded, args.track, args.topic)
    print(f"[Concept Short] Track={track['key']} | Key={key} | Topic={topic}")

    storyboard = generate_concept_storyboard(cfg["gemini_api_keys"], topic, track["subject_label"])
    title = storyboard["viral_title"]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        slides = render_concept_slides(track["badge"], storyboard, tmp_dir)

        seg_files = []
        seg_durs = []
        for idx, s in enumerate(storyboard["slides"]):
            speech = s["speech"]
            sw, sm = tmp_dir / f"c_s{idx}.wav", tmp_dir / f"c_s{idx}.mp3"
            if synthesize_gemini_tts(cfg["gemini_api_keys"], speech, sw):
                sf = sw
            else:
                asyncio.run(synthesize_tts(speech, sm))
                sf = sm
            seg_files.append(sf)
            seg_durs.append(get_audio_duration(sf))

        # Add 0.45s tail on the last slide so ending doesn't clip abruptly
        seg_durs[-1] += 0.45

        audio_wav = tmp_dir / "concept_voice.wav"
        ffmpeg = _get_ffmpeg_bin()
        subprocess.run(
            [
                ffmpeg, "-y",
                "-i", str(seg_files[0]), "-i", str(seg_files[1]),
                "-i", str(seg_files[2]), "-i", str(seg_files[3]),
                "-filter_complex",
                "[0:a]aresample=24000,aformat=channel_layouts=mono[a0];"
                "[1:a]aresample=24000,aformat=channel_layouts=mono[a1];"
                "[2:a]aresample=24000,aformat=channel_layouts=mono[a2];"
                "[3:a]aresample=24000,aformat=channel_layouts=mono[a3];"
                "[a0][a1][a2][a3]concat=n=4:v=0:a=1[fg];"
                "aevalsrc='0.022*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d=90[bgm];"
                "[fg][bgm]amix=inputs=2:duration=first:dropout_transition=0[out]",
                "-map", "[out]", str(audio_wav),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

        out_mp4 = tmp_dir / "concept_short.mp4"
        build_video(slides, seg_durs, audio_wav, out_mp4)

        desc = (
            f"🎓 {track['badge']} (Tanglish) — Mahesh IES Academy\n\n"
            f"📌 Concept: {topic}\n\n"
            f"📚 Complete E-Notes, 4,400+ Solved PYQs & Mock Tests:\n"
            f"👉 {track['store_url']}\n"
            f"📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
            f"✈️ Telegram: https://t.me/{track['tg_channel'].lstrip('@')}\n\n"
            f"#Shorts #CivilEngineering #TNPSCAE #GATE2027 #SSCJE #Tanglish #MaheshIESAcademy"
        )
        first_comment = (
            f"📚 Master {track['subject_label']} with E-Notes & 4,400+ Solved PYQs:\n"
            f"👉 {track['store_url']}\n"
            f"📱 Download App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
            f"💬 Comment which concept you want next!"
        )

        if args.dry_run:
            print(f"[DRY RUN] Rendered Concept Short ({out_mp4.stat().st_size} bytes): {title}")
            return

        youtube = get_youtube_service()
        video_id = upload_short(youtube, out_mp4, title, desc, track["tags"], args.privacy)
        record_uploaded(sb, key, video_id)
        yt_url = f"https://youtube.com/shorts/{video_id}"
        print(f"Uploaded Concept Short: {yt_url}")

        post_youtube_comment(youtube, video_id, first_comment)
        crosspost_video_to_telegram(
            sb,
            track["tg_channel"],
            out_mp4,
            f"🎓 <b>{html.escape(title)}</b>\n\n▶️ Watch Concept (45s): {yt_url}\n🛒 E-Notes &amp; PYQs: {track['store_url']}",
        )
        wa_msg = (
            f"🎓 *{title}*\n\n"
            f"📌 Topic: {topic}\n\n"
            f"▶️ Watch 45-Sec Concept: {yt_url}\n"
            f"🛒 E-Notes & PYQs: {track['store_url']}"
        )
        crosspost_to_whatsapp(cfg, track["wa_targets"], wa_msg)
        crosspost_to_instagram_reels(cfg, out_mp4, f"{title}\n\n{desc}")
        notify_telegram(cfg, f"🎓 <b>Concept Teaching Short Published!</b>\n\n📌 <b>{html.escape(title)}</b>\n🔗 {yt_url}")


if __name__ == "__main__":
    main()
