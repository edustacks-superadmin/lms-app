"""
Automated Concept-Teaching YouTube Shorts Generator & Uploader for Mahesh IES Academy.

Completely separate from `yt_shorts_automation.py` (MCQs / Exam Alerts).
Generates 1080x1920 (9:16) 8-slide Tanglish Concept-Teaching Shorts (2 to 3 minutes) with:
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


def generate_concept_storyboard(gemini_keys, topic: str, subject_label: str, learnings_hint: str = "") -> dict:
    """Ask Gemini for a detailed 8-slide (2-3 minute) concept teaching storyboard + Tanglish narration."""
    prompt = (
        f"You are an expert {subject_label} teacher creating a detailed 2-to-3 minute (130-170 second) "
        f"educational YouTube Short / Instagram Reel in Tanglish (natural spoken Tamil + English technical terms) "
        f"for Mahesh IES Academy.\n"
        f"Topic: {topic}\n\n"
        "Return ONLY valid JSON (no markdown fences) with this exact 8-slide structure:\n"
        "{\n"
        '  "viral_title": "Catchy emoji + curiosity YouTube Shorts title <= 75 chars + #Shorts",\n'
        '  "slides": [\n'
        '    {\n'
        '      "stage": "01 • HOOK",\n'
        '      "headline": "Bold Hook Title (max 55 chars)",\n'
        '      "subhead": "Why 90% aspirants lose marks here (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "🎯", "title": "Why It Matters", "body": "Exam weightage in TNPSC/GATE/SSC (max 78 chars)"},\n'
        '        {"icon": "⚠️", "title": "The Common Trap", "body": "Exact mistake students make (max 78 chars)"}\n'
        '      ],\n'
        '      "caption": "2-Min Masterclass — Watch till the end! 🔥",\n'
        '      "speech": "Hook-first Tanglish intro starting IMMEDIATELY with a shocking exam trap or curiosity question (ZERO greetings like Vanakkam/Hello/Hey) (35-45 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "02 • BASICS",\n'
        '      "headline": "Core Concept & Meaning (max 55 chars)",\n'
        '      "subhead": "Build rock-solid fundamentals (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "📘", "title": "Definition", "body": "Clear physical definition (max 82 chars)"},\n'
        '        {"icon": "💡", "title": "Real-World Intuition", "body": "Simple practical example (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Understand the WHY behind the concept!",\n'
        '      "speech": "Detailed Tanglish explanation of the core definition and real-life engineering intuition (48-60 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "03 • FORMULA",\n'
        '      "headline": "Key Formula & IS Code Rule (max 55 chars)",\n'
        '      "subhead": "Units, symbols & standard values (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "📐", "title": "Main Formula / Law", "body": "Use KaTeX LaTeX in $...$ e.g. $\\\\sigma = \\\\frac{M y}{I}$ or $\\\\sqrt{2gh}$ (max 95 chars)"},\n'
        '        {"icon": "📏", "title": "Units & Limits", "body": "Standard units & IS code limits (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Note down every symbol & unit carefully!",\n'
        '      "speech": "Clear Tanglish breakdown of the formula, each term meaning, and standard IS code limits (48-60 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "04 • CASES",\n'
        '      "headline": "Special Cases & Comparison (max 55 chars)",\n'
        '      "subhead": "Where exam questions twist the rule (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "🔀", "title": "Case A vs Case B", "body": "Key contrast or boundary case (max 82 chars)"},\n'
        '        {"icon": "📊", "title": "Graph / Behavior", "body": "How value changes when parameter varies (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Comparison points = guaranteed 1 mark!",\n'
        '      "speech": "Tanglish walkthrough comparing Case A vs Case B and boundary conditions asked in exams (48-60 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "05 • EXAMPLE",\n'
        '      "headline": "Quick Solved Numerical (max 55 chars)",\n'
        '      "subhead": "Step-by-step application (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "🧮", "title": "Given Data", "body": "Crisp sample problem values (max 82 chars)"},\n'
        '        {"icon": "✅", "title": "2-Step Solution", "body": "Substitution & final answer with unit (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "See how fast the formula works in practice!",\n'
        '      "sympy_check": {"expr": "10*2", "expected": 20, "unit": "kN"},\n'
        '      "speech": "Step-by-step Tanglish narration solving this quick numerical example cleanly (48-60 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "06 • TRICK",\n'
        '      "headline": "5-Second Exam Hall Shortcut (max 55 chars)",\n'
        '      "subhead": "Memory trick & option elimination (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "⚡", "title": "Memory Trick", "body": "Easy recall mnemonic or rule (max 82 chars)"},\n'
        '        {"icon": "🚫", "title": "Elimination Hack", "body": "How to spot wrong options instantly (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Use this trick to save 40 seconds in exam!",\n'
        '      "speech": "Energetic Tanglish explanation of the memory shortcut and option elimination hack (42-55 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "07 • PYQ CHECK",\n'
        '      "headline": "How Exams Twist This Question (max 55 chars)",\n'
        '      "subhead": "TNPSC AE • GATE • SSC-JE Pattern (max 70 chars)",\n'
        '      "cards": [\n'
        '        {"icon": "📝", "title": "Direct Question Style", "body": "Typical 1-mark direct PYQ angle (max 82 chars)"},\n'
        '        {"icon": "🧠", "title": "Twisted Trap Style", "body": "How they flip units or assumptions (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Don\'t fall for unit & sign traps!",\n'
        '      "speech": "Tanglish explanation of how TNPSC, GATE, and SSC-JE frame tricky questions from this concept (45-55 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "08 • MINI QUIZ",\n'
        '      "headline": "5-Second Mini Quiz! 🧠 (max 55 chars)",\n'
        '      "subhead": "Test What You Just Learned — Comment Below!",\n'
        '      "cards": [\n'
        '        {"icon": "❓", "title": "Quick Exam Question", "body": "1 crisp MCQ directly testing the concept just taught (max 82 chars)"},\n'
        '        {"icon": "🔤", "title": "Options (Comment A/B/C/D!)", "body": "A) opt1  |  B) opt2  |  C) opt3  |  D) opt4 (max 85 chars)"}\n'
        '      ],\n'
        '      "answer": "A",\n'
        '      "caption": "Comment A, B, C, or D & Save for Revision! 👇",\n'
        '      "speech": "Tanglish mini-quiz: read the question and 4 options fast, challenge viewers to comment A, B, C, or D, and subscribe (35-45 words)"\n'
        '    }\n'
        '  ]\n'
        '}\n'
        "Rules:\n"
        "- Target total spoken length across all 8 slides: ~135-165 words (~45-55 seconds total audio for maximum Shorts retention — keep each slide speech crisp at 16-22 words).\n"
        "- Spoken TTS clarity: write 'I.E.S.' instead of 'IES', and write 'equals' instead of '=' or 'சமம்'.\n"
        "- CRITICAL HOOK RULE: Slide 1 `speech` MUST start immediately with a curiosity question or exam trap in the first 2 seconds (e.g. '90% students இந்த formula-ல 2 marks மிஸ் பண்றாங்க!'). NEVER start Slide 1 with greetings like 'வணக்கம்', 'Hello', 'Hey', or 'Welcome'.\n"
        "- Never put markdown (*, **, #) inside card texts or speech.\n"
        "- CRITICAL TTS RULE: Every Tamil word in `speech` MUST be written in Tamil Unicode script "
        "(e.g. 'இந்த dam கொஞ்சம் கூட mortar use பண்ணாம build பண்ணிருக்காங்க', 'என்னன்னு பாக்கலாம்', 'மறக்காதீங்க'). "
        "NEVER write Tamil words in Roman/English letters (NEVER write 'indha', 'pannunga', 'irukku', 'pakalam', 'sollunga', 'kudukuthu'). "
        "Only English technical terms, acronyms, and numbers should be in English letters.\n"
        "- For math & physics equations on screen (`cards` body), wrap formulas in KaTeX `$...$` (e.g. `$F = m a$`, `$\\\\tau = \\\\frac{V Q}{I b}$`, `$\\\\int_0^L M(x)\\\\,dx$`). NEVER put `$...$` or LaTeX backslashes inside spoken `speech`.\n"
        "- OPTIONAL VISUALS: On 1 or 2 slides (such as `03 • FORMULA`, `04 • CASES`, or `05 • EXAMPLE`), you may include an optional `\"visual\"` object to draw a crisp graph or hand-drawn engineering/physics diagram:\n"
        "  1) Chart.js graph: `{\"type\": \"chart\", \"chartType\": \"line\", \"title\": \"Stress-Strain Curve\", \"labels\": [\"0\", \"εy\", \"εu\"], \"data\": [0, 250, 410], \"yLabel\": \"Stress (MPa)\"}`\n"
        "  2) Rough.js whiteboard sketch (760x260 canvas): `{\"type\": \"sketch\", \"title\": \"Simply Supported Beam\", \"shapes\": [{\"kind\": \"line\", \"x1\": 80, \"y1\": 140, \"x2\": 680, \"y2\": 140, \"color\": \"#38bdf8\"}, {\"kind\": \"arrow\", \"x1\": 380, \"y1\": 40, \"x2\": 380, \"y2\": 135, \"color\": \"#facc15\", \"label\": \"W\"}]}` (supported `kind`: `line`, `arrow`, `rect`, `circle`, `text`).\n"
        f"{learnings_hint}"
    )

    keys = gemini_keys if isinstance(gemini_keys, list) else ([gemini_keys] if gemini_keys else [])
    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.6, "maxOutputTokens": 4096, "responseMimeType": "application/json"},
                },
                timeout=45,
            )
            if r.status_code == 200:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                data = json.loads(raw)
                if isinstance(data.get("slides"), list) and len(data["slides"]) == 8:
                    title = clean_text(data.get("viral_title", ""))
                    if "#shorts" not in title.lower():
                        title = f"{title[:82].strip()} #Shorts"
                    data["viral_title"] = title[:95]
                    return data
            elif r.status_code in (429, 403):
                continue
        except Exception as e:
            print(f"[Concept Gemini Warn]: {e}")

    # Deterministic 8-slide fallback if all keys fail
    t_short = topic[:48]
    return {
        "viral_title": f"🔥 {topic[:58]} | 2-Min Deep Concept #Shorts",
        "slides": [
            {
                "stage": "01 • HOOK",
                "headline": topic[:55],
                "subhead": f"High-Yield {subject_label} Masterclass",
                "cards": [
                    {"icon": "🎯", "title": "Why It Matters", "body": "Frequently tested in TNPSC AE, GATE & SSC-JE exams."},
                    {"icon": "⚠️", "title": "Common Trap", "body": "Students often confuse units, sign conventions & limits."},
                ],
                "caption": "2-Min Masterclass — Watch till the end! 🔥",
                "speech": f"90% students {t_short} question-ல 2 marks மிஸ் பண்றாங்க! இன்னைக்கு zero-ல இருந்து exam level வரைக்கும் ரெண்டு நிமிஷத்துல crystal clear-ஆ பாக்கலாம்!",
            },
            {
                "stage": "02 • BASICS",
                "headline": "Core Principle & Meaning",
                "subhead": "Build Rock-Solid Fundamentals",
                "cards": [
                    {"icon": "📘", "title": "Definition", "body": f"Core engineering definition of {t_short}."},
                    {"icon": "💡", "title": "Real-World Intuition", "body": "How this behaves in practical field structures."},
                ],
                "caption": "Understand the WHY behind the concept!",
                "speech": f"முதல்ல {t_short} ஓட basic definition என்னன்னு பாப்போம். Field engineering-ல இது எப்படி work ஆகுதுன்னு புரிஞ்சுகிட்டா formula மறக்கவே மறக்காது.",
            },
            {
                "stage": "03 • FORMULA",
                "headline": "Key Formula & Code Rules",
                "subhead": "Units, Symbols & Standard Values",
                "cards": [
                    {"icon": "📐", "title": "Main Equation", "body": f"Standard governing relation for {t_short}."},
                    {"icon": "📏", "title": "Units & Limits", "body": "Always verify SI units and IS code boundary limits."},
                ],
                "caption": "Note down every symbol & unit carefully!",
                "speech": "அடுத்ததா இதோட main formula மற்றும் ஒவ்வொரு term-ஓட unit-ஐயும் கவனமா note பண்ணிக்கோங்க. Exam-ல unit conversion-ல தான் நிறைய பேர் தப்பு பண்ணுவாங்க.",
            },
            {
                "stage": "04 • CASES",
                "headline": "Special Cases & Comparison",
                "subhead": "Where Questions Twist the Rule",
                "cards": [
                    {"icon": "🔀", "title": "Boundary Conditions", "body": "Compare minimum, maximum, and critical cases."},
                    {"icon": "📊", "title": "Parameter Effect", "body": "See how output changes when key inputs double or halve."},
                ],
                "caption": "Comparison points = guaranteed 1 mark!",
                "speech": "இப்ப special cases பாக்கலாம். Boundary conditions மாறும்போது result எப்படி மாறுதுன்ற comparison points direct-ஆ one mark கேள்வியா வரும்.",
            },
            {
                "stage": "05 • EXAMPLE",
                "headline": "Quick Solved Application",
                "subhead": "Step-by-Step Exam Approach",
                "cards": [
                    {"icon": "🧮", "title": "Given Values", "body": "Identify known parameters and convert to SI units first."},
                    {"icon": "✅", "title": "2-Step Solution", "body": "Substitute cleanly and verify order of magnitude."},
                ],
                "caption": "See how fast the formula works in practice!",
                "speech": "ஒரு சின்ன example வச்சு இதை apply பண்ணி பாப்போம். முதல்ல given data-வை SI units-ல மாத்தி formula-ல substitute பண்ணினா seconds-ல answer கிடைக்கும்.",
            },
            {
                "stage": "06 • TRICK",
                "headline": "5-Second Exam Hall Shortcut",
                "subhead": "Fast Recall & Elimination",
                "cards": [
                    {"icon": "⚡", "title": "Memory Trick", "body": "Link the keyword directly to standard limiting value."},
                    {"icon": "🚫", "title": "Elimination Hack", "body": "Check dimensional units first to cut 2 wrong options."},
                ],
                "caption": "Use this trick to save 40 seconds in exam!",
                "speech": "Exam hall shortcut என்னன்னா, options-ல dimensions மற்றும் standard limits check பண்ணினாலே ரெண்டு தப்பான options-ஐ உடனே eliminate பண்ணிரலாம்.",
            },
            {
                "stage": "07 • PYQ CHECK",
                "headline": "How Exams Twist This Topic",
                "subhead": "TNPSC AE • GATE • SSC-JE Pattern",
                "cards": [
                    {"icon": "📝", "title": "Direct PYQ Style", "body": "Asks exact definition, ratio, or code clause value."},
                    {"icon": "🧠", "title": "Twisted Trap Style", "body": "Changes units or asks 'NOT correct' statement."},
                ],
                "caption": "Don't fall for unit & sign traps!",
                "speech": "TNPSC, GATE, SSC-JE exams-ல இந்த topic-ல இருந்து direct-ஆ code value கேட்பாங்க, இல்லனா 'which is not true' னு twist பண்ணி கேட்பாங்க. கவனமா படிங்க.",
            },
            {
                "stage": "08 • MINI QUIZ",
                "headline": "5-Second Mini Quiz! 🧠",
                "subhead": "Test What You Just Learned — Comment Below!",
                "cards": [
                    {"icon": "❓", "title": "Quick Exam Question", "body": f"Which key parameter governs {t_short} in IS code design?"},
                    {"icon": "🔤", "title": "Options (Comment A/B/C/D!)", "body": "A) Limit State  |  B) Working Stress  |  C) Both  |  D) None"},
                ],
                "answer": "A",
                "caption": "Comment A, B, C, or D & Save for Revision! 👇",
                "speech": f"இப்ப ஒரு 5-second mini quiz! {t_short} design-ல எது ரொம்ப முக்கியம்? Option A Limit State, B Working Stress, C Both, D None. உங்க answer-ஐ உடனே comment பண்ணுங்க, subscribe பண்ணுங்க!",
            },
        ],
    }


def _wrap_concept_html(inner_html: str, track_key: str = "civil") -> str:
    themes = {
        "civil": ("#1e3a8a", "#0f172a", "#f59e0b", "#38bdf8"),
        "gate": ("#4c1d95", "#0f172a", "#06b6d4", "#a855f7"),
        "ssc_je": ("#115e59", "#0f172a", "#f59e0b", "#2dd4bf"),
        "tnpsc_gs": ("#065f46", "#0f172a", "#facc15", "#34d399"),
    }
    bg_top, bg_mid, accent1, accent2 = themes.get(track_key, themes["civil"])
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/roughjs@4.6.6/bundled/rough.js"></script>
<style>
  .katex {{ font-size: 1.08em; color: #ffffff; }}
  .katex-display {{ margin: 10px 0; }}
  .visual-box {{
    margin-top: 16px;
    background: rgba(7, 11, 20, 0.88);
    border: 2px solid rgba(56, 189, 248, 0.45);
    border-radius: 22px;
    padding: 14px 18px;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  }}
  .visual-title {{
    font-size: 21px;
    font-weight: 800;
    color: #38bdf8;
    margin-bottom: 6px;
    text-align: center;
  }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1080px;
    height: 1920px;
    overflow: hidden;
    font-family: 'Noto Sans Tamil', 'Lohit Tamil', 'DejaVu Sans', 'Noto Color Emoji', sans-serif;
    background: radial-gradient(circle at 80% 14%, {bg_top} 0%, {bg_mid} 48%, #070b14 100%);
    color: #f8fafc;
  }}
  .page {{
    position: relative;
    width: 1080px;
    height: 1920px;
    padding: 135px 195px 275px 56px;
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
    gap: 14px;
  }}
  .brand-pill {{
    background: rgba(15, 23, 42, 0.92);
    border: 2px solid {accent2};
    border-radius: 999px;
    padding: 10px 22px;
    font-size: 22px;
    font-weight: 900;
    letter-spacing: 0.8px;
    color: #f8fafc;
    box-shadow: 0 8px 24px rgba(0,0,0,0.4);
  }}
  .stage-pill {{
    background: linear-gradient(135deg, {accent1}, #ef4444);
    border-radius: 999px;
    padding: 10px 24px;
    font-size: 22px;
    font-weight: 900;
    letter-spacing: 0.8px;
    color: #ffffff;
    box-shadow: 0 8px 24px rgba(239,68,68,0.35);
  }}
  .topic-banner {{
    margin-top: 20px;
    background: rgba(250, 204, 21, 0.16);
    border: 2px solid {accent1};
    color: #fde047;
    padding: 12px 22px;
    border-radius: 16px;
    font-size: 27px;
    font-weight: 900;
    letter-spacing: 0.4px;
    line-height: 1.25;
  }}
  .hero {{
    margin-top: 18px;
  }}
  .headline {{
    font-size: 50px;
    font-weight: 900;
    line-height: 1.22;
    color: #ffffff;
    text-shadow: 0 4px 20px rgba(0,0,0,0.65);
  }}
  .subhead {{
    margin-top: 10px;
    font-size: 28px;
    font-weight: 700;
    line-height: 1.35;
    color: #cbd5e1;
  }}
  .cards {{
    display: flex;
    flex-direction: column;
    gap: 28px;
    margin-top: 28px;
  }}
  .glass-card {{
    background: rgba(15, 23, 42, 0.86);
    border: 2px solid rgba(255, 255, 255, 0.18);
    border-left: 10px solid {accent1};
    border-radius: 28px;
    padding: 36px 34px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
  }}
  .glass-card.blue {{
    border-left-color: {accent2};
  }}
  .card-title {{
    font-size: 34px;
    font-weight: 900;
    color: #fde047;
    margin-bottom: 14px;
    display: flex;
    align-items: center;
    gap: 12px;
  }}
  .card-body {{
    font-size: 33px;
    font-weight: 600;
    line-height: 1.44;
    color: #f1f5f9;
  }}
  .caption-box {{
    background: rgba(4, 8, 20, 0.92);
    border: 2px solid rgba(250, 204, 21, 0.8);
    border-radius: 22px;
    padding: 20px 24px;
    text-align: center;
    font-size: 28px;
    font-weight: 800;
    color: #facc15;
    box-shadow: 0 12px 32px rgba(0,0,0,0.6);
  }}
  .footer-pill {{
    margin-top: 16px;
    background: rgba(255, 255, 255, 0.96);
    color: #0f172a;
    border-radius: 18px;
    padding: 16px 22px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 22px;
    font-weight: 900;
  }}
  .footer-sub {{
    color: #1d4ed8;
    font-size: 20px;
    font-weight: 800;
  }}
  .progress-dots {{
    display: flex;
    gap: 10px;
    justify-content: center;
    margin-top: 14px;
  }}
  .dot {{
    width: 30px;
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


def render_concept_slides(track_badge: str, track_key: str, topic: str, storyboard: dict, out_dir: Path) -> list[Path]:
    html_list = []
    paths = []
    slides = storyboard["slides"]
    topic_short = topic[:54] + ("..." if len(topic) > 54 else "")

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

        visual_html = ""
        visual_script = ""
        vis = s.get("visual")
        if isinstance(vis, dict) and vis.get("type") in ("chart", "sketch"):
            vtitle = html.escape(str(vis.get("title", "")))
            vjson = json.dumps(vis, ensure_ascii=False)
            visual_html = f"""
            <div class="visual-box">
              {f'<div class="visual-title">{vtitle}</div>' if vtitle else ''}
              <canvas id="slide-visual" width="760" height="250"></canvas>
            </div>
            """
            visual_script = f"""
            <script>
            window.addEventListener('load', function() {{
              var vis = {vjson};
              var canvas = document.getElementById('slide-visual');
              if (!canvas || !vis) return;
              if (vis.type === 'chart' && window.Chart) {{
                new Chart(canvas.getContext('2d'), {{
                  type: vis.chartType === 'bar' ? 'bar' : 'line',
                  data: {{
                    labels: vis.labels || [],
                    datasets: [{{
                      label: vis.yLabel || vis.title || 'Value',
                      data: vis.data || [],
                      borderColor: '#facc15',
                      backgroundColor: 'rgba(56, 189, 248, 0.25)',
                      borderWidth: 4,
                      pointRadius: 5,
                      pointBackgroundColor: '#38bdf8',
                      tension: 0.25,
                      fill: true
                    }}]
                  }},
                  options: {{
                    animation: false,
                    responsive: false,
                    plugins: {{ legend: {{ labels: {{ color: '#f8fafc', font: {{ size: 18 }} }} }} }},
                    scales: {{
                      x: {{ ticks: {{ color: '#cbd5e1', font: {{ size: 16 }} }}, grid: {{ color: 'rgba(255,255,255,0.1)' }} }},
                      y: {{ ticks: {{ color: '#cbd5e1', font: {{ size: 16 }} }}, grid: {{ color: 'rgba(255,255,255,0.1)' }} }}
                    }}
                  }}
                }});
              }} else if (vis.type === 'sketch' && window.rough) {{
                var rc = rough.canvas(canvas);
                var ctx = canvas.getContext('2d');
                ctx.font = 'bold 20px sans-serif';
                (vis.shapes || []).forEach(function(sh) {{
                  var col = sh.color || '#facc15';
                  var opts = {{ stroke: col, strokeWidth: 3, roughness: 1.4 }};
                  if (sh.kind === 'line') {{
                    rc.line(sh.x1 || 0, sh.y1 || 0, sh.x2 || 100, sh.y2 || 100, opts);
                  }} else if (sh.kind === 'rect') {{
                    rc.rectangle(sh.x || 20, sh.y || 20, sh.w || 120, sh.h || 60, opts);
                  }} else if (sh.kind === 'circle') {{
                    rc.circle(sh.x || 100, sh.y || 100, sh.d || 60, opts);
                  }} else if (sh.kind === 'arrow') {{
                    var x1 = sh.x1 || 0, y1 = sh.y1 || 0, x2 = sh.x2 || 0, y2 = sh.y2 || 0;
                    rc.line(x1, y1, x2, y2, opts);
                    var ang = Math.atan2(y2 - y1, x2 - x1);
                    rc.line(x2, y2, x2 - 14 * Math.cos(ang - 0.45), y2 - 14 * Math.sin(ang - 0.45), opts);
                    rc.line(x2, y2, x2 - 14 * Math.cos(ang + 0.45), y2 - 14 * Math.sin(ang + 0.45), opts);
                    if (sh.label) {{ ctx.fillStyle = col; ctx.fillText(sh.label, x2 + 10, (y1 + y2) / 2); }}
                  }} else if (sh.kind === 'text' && sh.text) {{
                    ctx.fillStyle = col;
                    ctx.fillText(sh.text, sh.x || 20, sh.y || 30);
                  }}
                }});
              }}
            }});
            </script>
            """

        dots_html = "".join(
            f'<div class="dot {"active" if i == idx else ""}"></div>'
            for i in range(len(slides))
        )

        inner = f"""
        <div>
          <div class="top-bar">
            <div class="brand-pill">🎙️ {html.escape(track_badge)}</div>
            <div class="stage-pill">{html.escape(s.get("stage", f"0{idx+1}"))}</div>
          </div>
          <div class="topic-banner">📌 {html.escape(topic_short)}</div>
          <div class="hero">
            <div class="headline">{html.escape(s.get("headline", ""))}</div>
            <div class="subhead">{html.escape(s.get("subhead", ""))}</div>
          </div>
          <div class="cards">{cards_html}</div>
          {visual_html}
        </div>
        {visual_script}
        <div>
          <div class="caption-box">{html.escape(s.get("caption", ""))}</div>
          <div class="footer-pill">
            <span>📱 Mahesh IES Academy App</span>
            <span class="footer-sub">4,400+ PYQs &amp; E-Notes</span>
          </div>
          <div class="progress-dots">{dots_html}</div>
        </div>
        """
        html_list.append(_wrap_concept_html(inner, track_key=track_key))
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
    try:
        from shorts_analytics_learner import get_shorts_learnings_prompt

        learnings_hint = get_shorts_learnings_prompt(sb)
    except Exception:
        learnings_hint = ""

    track, key, topic = pick_concept_topic(uploaded, args.track, args.topic)
    print(f"[Concept Short] Track={track['key']} | Key={key} | Topic={topic}")

    storyboard = generate_concept_storyboard(cfg["gemini_api_keys"], topic, track["subject_label"], learnings_hint=learnings_hint)
    try:
        from shorts_sympy_verifier import verify_concept_storyboard_math

        storyboard = verify_concept_storyboard_math(storyboard)
    except Exception as e:
        print(f"[SymPy Verifier skipped]: {e}")
    try:
        from shorts_script_critic import review_and_approve_concept_storyboard

        storyboard = review_and_approve_concept_storyboard(cfg["gemini_api_keys"], storyboard, topic, max_words=175)
    except Exception as e:
        print(f"[Critic Gate skipped]: {e}")
    title = storyboard["viral_title"]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        slides = render_concept_slides(track["badge"], track["key"], topic, storyboard, tmp_dir)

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

        # Add 0.22s breathing pause between slides + 0.45s tail on the last slide
        for i in range(len(seg_durs) - 1):
            seg_durs[i] += 0.22
        seg_durs[-1] += 0.45

        audio_wav = tmp_dir / "concept_voice.wav"
        ffmpeg = _get_ffmpeg_bin()
        n_segs = len(seg_files)
        inputs = []
        for sf in seg_files:
            inputs.extend(["-i", str(sf)])
        norm_chains = "".join(
            f"[{i}:a]aresample=24000,aformat=channel_layouts=mono"
            + (",apad=pad_dur=0.22" if i < n_segs - 1 else "")
            + f"[a{i}];"
            for i in range(n_segs)
        )
        concat_inputs = "".join(f"[a{i}]" for i in range(n_segs))
        filter_complex = (
            f"{norm_chains}"
            f"{concat_inputs}concat=n={n_segs}:v=0:a=1[fg];"
            f"aevalsrc='0.022*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d=200[bgm];"
            f"[fg][bgm]amix=inputs=2:duration=first:dropout_transition=0[out]"
        )
        subprocess.run(
            [ffmpeg, "-y", *inputs, "-filter_complex", filter_complex, "-map", "[out]", str(audio_wav)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

        out_mp4 = tmp_dir / "concept_short.mp4"
        remotion_dir = Path(__file__).resolve().parent.parent / "remotion"
        used_remotion = False
        if (remotion_dir / "node_modules").exists():
            try:
                import shutil
                from shorts_enhancer import _mix_audio_with_sfx, build_karaoke_ass, ensure_sfx_pack

                sfx = ensure_sfx_pack(tmp_dir)
                mixed_wav = tmp_dir / "mixed_audio.wav"
                _mix_audio_with_sfx(ffmpeg, audio_wav, seg_durs, sfx, mixed_wav)

                pub_dir = remotion_dir / "public"
                pub_dir.mkdir(parents=True, exist_ok=True)
                shutil.copy2(mixed_wav, pub_dir / "voice_track.wav")

                props_file = tmp_dir / "remotion_props.json"
                props_file.write_text(
                    json.dumps(
                        {
                            "trackBadge": track["badge"],
                            "trackKey": track["key"],
                            "topic": topic,
                            "durations": seg_durs,
                            "slides": storyboard["slides"],
                            "audioFile": "voice_track.wav",
                        },
                        ensure_ascii=False,
                    ),
                    encoding="utf-8",
                )
                raw_remotion_mp4 = tmp_dir / "remotion_raw.mp4"
                npx_bin = "npx.cmd" if sys.platform == "win32" else "npx"
                subprocess.run(
                    [npx_bin, "remotion", "render", "src/index.ts", "ConceptShort", str(raw_remotion_mp4), f"--props={props_file}"],
                    cwd=str(remotion_dir),
                    check=True,
                )
                ass_path = tmp_dir / "karaoke.ass"
                build_karaoke_ass(seg_durs, [s.get("speech", "") for s in storyboard["slides"]], ass_path)
                escaped_ass = ass_path.as_posix().replace(":", "\\:")
                subprocess.run(
                    [ffmpeg, "-y", "-i", str(raw_remotion_mp4), "-vf", f"ass='{escaped_ass}'", "-c:a", "copy", str(out_mp4)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
                used_remotion = True
                print("[Renderer] Used Remotion animated 30fps pipeline.")
            except Exception as e:
                print(f"[Remotion fallback to Playwright+FFmpeg]: {e}")

        if not used_remotion:
            build_video(
                slides,
                seg_durs,
                audio_wav,
                out_mp4,
                slide_scripts=[s.get("speech", "") for s in storyboard["slides"]],
            )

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
            f"📄 Free Formula & PYQ PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material?utm_source=yt_shorts\n"
            f"📱 Download App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
            f"💬 Comment which concept you want next!"
        )

        if args.dry_run:
            sample_path = Path(__file__).resolve().parent.parent / "shorts" / "sample_concept_short.mp4"
            sample_path.parent.mkdir(parents=True, exist_ok=True)
            import shutil
            shutil.copy2(out_mp4, sample_path)
            print(f"[DRY RUN] Rendered Concept Short ({out_mp4.stat().st_size} bytes): {title}")
            print(f"[DRY RUN] Saved sample to: {sample_path}")
            return

        youtube = get_youtube_service()
        video_id = upload_short(youtube, out_mp4, title, desc, track["tags"], args.privacy)
        record_uploaded(sb, key, video_id)
        try:
            s8 = storyboard["slides"][-1]
            q_txt = (s8.get("cards") or [{}])[0].get("body", topic)
            ans_lbl = str(s8.get("answer") or "").strip().upper()[:1]
            if ans_lbl in ("A", "B", "C", "D"):
                sres = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
                dash = (sres.data or {}).get("admin_dashboard_config") or {}
                yt_cfg = dash.get("yt_shorts_config") or {}
                v_ans = yt_cfg.get("video_answers") or {}
                v_ans[video_id] = {"answer": ans_lbl, "question": q_txt[:120], "answer_text": ""}
                yt_cfg["video_answers"] = dict(list(v_ans.items())[-500:])
                dash["yt_shorts_config"] = yt_cfg
                sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()
        except Exception as e:
            print(f"[Concept Answer Map Warn]: {e}")
        yt_url = f"https://youtube.com/shorts/{video_id}"
        print(f"Uploaded Concept Short: {yt_url}")

        post_youtube_comment(youtube, video_id, first_comment)
        crosspost_video_to_telegram(
            sb,
            track["tg_channel"],
            out_mp4,
            f"🎓 <b>{html.escape(title)}</b>\n\n▶️ Watch 2-Min Concept: {yt_url}\n🛒 E-Notes &amp; PYQs: {track['store_url']}",
        )
        wa_msg = (
            f"🎓 *{title}*\n\n"
            f"📌 Topic: {topic}\n\n"
            f"▶️ Watch 2-Min Deep Concept: {yt_url}\n"
            f"🛒 E-Notes & PYQs: {track['store_url']}"
        )
        crosspost_to_whatsapp(cfg, track["wa_targets"], wa_msg)
        crosspost_to_instagram_reels(cfg, out_mp4, f"{title}\n\n{desc}")
        notify_telegram(cfg, f"🎓 <b>Concept Teaching Short Published!</b>\n\n📌 <b>{html.escape(title)}</b>\n🔗 {yt_url}")


if __name__ == "__main__":
    main()
