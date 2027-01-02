"""
Automated YouTube Shorts Generator & Uploader for Mahesh IES Academy.

Generates 1080x1920 (9:16) vertical Shorts from:
  1. Daily Civil / GATE / SSC-JE / TNPSC PYQs in Supabase (`questions` + `question_options`)
  2. Latest published Exam Alert posts in Supabase (`posts`)

Uses Edge-TTS (`en-IN-PrabhatNeural`) + Pillow + ffmpeg, uploads via YouTube Data API v3,
and notifies Admin Telegram with the live Shorts link.

Usage:
  python scripts/yt_shorts_automation.py --mode pyq --privacy public
  python scripts/yt_shorts_automation.py --mode post --privacy public
  python scripts/yt_shorts_automation.py --mode pyq --dry-run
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
import textwrap
from pathlib import Path

import edge_tts
import requests
from dotenv import dotenv_values
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from playwright.sync_api import sync_playwright
from supabase import create_client

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_LOCAL = ROOT_DIR / "next-app" / ".env.local"
TOKEN_PATH = ROOT_DIR / "youtube_token.json"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.force-ssl",
]

EXAM_PROFILES = [
    {
        "key": "tnpsc_ae",
        "badge": "DAILY TNPSC AE PYQ",
        "subject_label": "Civil",
        "folder_ids": [3817, 3819, 3902, 64],
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=TNPSC",
        "tg_channel": "@maheshiesacademy",
        "wa_targets": [
            "120363183930160697@newsletter",
            "120363319041451345@g.us",
            "120363323250085997@g.us",
            "120363304699939867@g.us",
        ],
        "tags": ["Shorts", "Civil Engineering", "TNPSC AE", "Tanglish", "Mahesh IES Academy"],
    },
    {
        "key": "gate_civil",
        "badge": "DAILY GATE CIVIL PYQ",
        "subject_label": "GATE Civil",
        "folder_ids": [3912, 3910, 3911, 3908],
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=GATE",
        "tg_channel": "@gateexam2026",
        "wa_targets": ["120363183930160697@newsletter"],
        "tags": ["Shorts", "GATE 2027", "GATE Civil", "Civil Engineering", "Mahesh IES Academy"],
    },
    {
        "key": "ssc_je",
        "badge": "DAILY SSC-JE CIVIL PYQ",
        "subject_label": "SSC-JE Civil",
        "folder_ids": [3817, 3819, 1045, 1521],
        "store_url": "https://maheshiesacademy.edustacks.co.in/store?search=SSC",
        "tg_channel": "@sscje_civilengg",
        "wa_targets": [
            "120363183930160697@newsletter",
            "120363319041451345@g.us",
            "120363323250085997@g.us",
        ],
        "tags": ["Shorts", "SSC JE", "RRB JE", "Civil Engineering", "Mahesh IES Academy"],
    },
    {
        "key": "tnpsc_gs",
        "badge": "TNPSC GROUP 4 & GS PYQ",
        "subject_label": "TNPSC GS",
        "folder_ids": [3885, 3884, 3883, 3882],
        "store_url": "https://maheshiesacademy.edustacks.co.in/store/product/84",
        "tg_channel": "@tnpsc_group4exam",
        "wa_targets": ["120363183930160697@newsletter"],
        "tags": ["Shorts", "TNPSC Group 4", "TNPSC GS", "Tanglish", "Mahesh IES Academy"],
    },
]

WIDTH, HEIGHT = 1080, 1920
VOICE = "ta-IN-PallaviNeural"

IMAGE_DEPENDENT_RX = re.compile(
    r"\b(shown below|given below|in the figure|given figure|diagram|following figure|circuit shown|above figure|figure shows)\b",
    re.IGNORECASE,
)
PLACEHOLDER_OPT_RX = re.compile(
    r"^(சரியான விடை|தவறான விடை|correct answer|wrong answer|option\s*[a-d])$",
    re.IGNORECASE,
)
PLACEHOLDER_Q_RX = re.compile(
    r"(கொடுக்கப்பட்டுள்ள\s+வினாவுக்கான|விடை\s+தெரியவில்லை\s+என்பதைக்\s+குறிக்கும்|பின்வரும்\s+வினாக்களுக்கு\s+\(A\)|^கீழ்க்கண்டவற்றுள்\s+சரியான\s+விடையைத்\s+தேர்ந்தெடுக்கவும்[.।]?$)",
    re.IGNORECASE,
)


def load_config():
    env = dotenv_values(ENV_LOCAL) if ENV_LOCAL.exists() else {}
    def get(k, default=""):
        return os.environ.get(k) or env.get(k) or default

    supabase_url = get("NEXT_PUBLIC_SUPABASE_URL") or get("SUPABASE_URL")
    supabase_key = get("SUPABASE_SERVICE_ROLE_KEY")
    if not supabase_url or not supabase_key:
        raise RuntimeError("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")

    return {
        "supabase_url": supabase_url,
        "supabase_key": supabase_key,
        "tg_bot_token": get("TELEGRAM_ADMIN_BOT_TOKEN") or get("TELEGRAM_BOT_TOKEN"),
        "tg_chat_id": get("TELEGRAM_ADMIN_CHAT_ID"),
        "gemini_api_key": (get("GEMINI_API_KEYS") or get("GEMINI_API_KEY") or "").split(",")[0].strip(),
        "gemini_api_keys": [k.strip() for k in (get("GEMINI_API_KEYS") or get("GEMINI_API_KEY") or "").split(",") if k.strip()],
        "openwa_url": get("OPENWA_GATEWAY_URL", "http://43.204.110.87:3000").rstrip("/"),
        "openwa_key": get("OPENWA_API_KEY", "owa_k1_d5c8a47d332844740fac710daf714c311b11edfd464de0b33905ad74ab7b0b4d"),
        "openwa_session": get("OPENWA_SESSION_ID", "345a5440-f70b-4a67-a75d-bd22c036a2cd"),
        "ig_user_id": get("IG_USER_ID"),
        "ig_access_token": get("IG_ACCESS_TOKEN"),
    }


def clean_text(raw: str = "") -> str:
    txt = html.unescape(str(raw or ""))
    sup_map = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
    sub_map = str.maketrans("0123456789+-", "₀₁₂₃₄₅₆₇₈₉₊₋")
    txt = re.sub(r"<\s*sup\s*>(.*?)<\s*/\s*sup\s*>", lambda m: re.sub(r"<[^>]+>", "", m.group(1)).translate(sup_map), txt, flags=re.IGNORECASE | re.DOTALL)
    txt = re.sub(r"<\s*sub\s*>(.*?)<\s*/\s*sub\s*>", lambda m: re.sub(r"<[^>]+>", "", m.group(1)).translate(sub_map), txt, flags=re.IGNORECASE | re.DOTALL)
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\$\$?([^$]+)\$\$?", r"\1", txt)
    txt = re.sub(r"\^\{([0-9+-]+)\}", lambda m: m.group(1).translate(sup_map), txt)
    txt = re.sub(r"\^([0-9])", lambda m: m.group(1).translate(sup_map), txt)
    txt = re.sub(r"_\{([0-9+-]+)\}", lambda m: m.group(1).translate(sub_map), txt)
    txt = re.sub(r"_([0-9])", lambda m: m.group(1).translate(sub_map), txt)
    replacements = {
        r"\times": "×",
        r"\div": "÷",
        r"\pm": "±",
        r"\leq": "≤",
        r"\geq": "≥",
        r"\neq": "≠",
        r"\approx": "≈",
        r"\circ": "°",
        r"\degree": "°",
        r"\pi": "π",
        r"\sigma": "σ",
        r"\tau": "τ",
        r"\alpha": "α",
        r"\beta": "β",
        r"\gamma": "γ",
        r"\theta": "θ",
        r"\lambda": "λ",
        r"\mu": "μ",
        r"\rho": "ρ",
        r"\Omega": "Ω",
        r"\sqrt": "√",
    }
    for k, v in replacements.items():
        txt = txt.replace(k, v)
    txt = re.sub(r"\\(?:frac|dfrac|tfrac)\{([^}]+)\}\{([^}]+)\}", r"\1/\2", txt)
    txt = re.sub(r"\\(?:text|mathrm|mathbf|textbf)\{([^}]+)\}", r"\1", txt)
    txt = re.sub(r"\\[a-zA-Z]+", "", txt)
    txt = re.sub(r"[{}]", "", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def render_html_slides(html_list: list[str], out_paths: list[Path]):
    """Render 1080x1920 HTML/CSS slides via Playwright Chromium for native emojis, Tamil, and studio UI."""
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True, channel="chrome")
        page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=1)
        for html_str, out_path in zip(html_list, out_paths):
            try:
                page.set_content(html_str, wait_until="networkidle", timeout=12000)
            except Exception:
                page.set_content(html_str, wait_until="load")
            try:
                page.evaluate(
                    """() => {
                        if (window.renderMathInElement) {
                            window.renderMathInElement(document.body, {
                                delimiters: [
                                    {left: '$$', right: '$$', display: true},
                                    {left: '$', right: '$', display: false},
                                    {left: '\\\\(', right: '\\\\)', display: false},
                                    {left: '\\\\[', right: '\\\\]', display: true}
                                ],
                                throwOnError: false
                            });
                        }
                    }"""
                )
            except Exception:
                pass
            page.screenshot(path=str(out_path))
        browser.close()


def _wrap_short_html(inner_html: str) -> str:
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<style>
  .katex {{ font-size: 1.06em; }}
  .katex-display {{ margin: 8px 0; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: {WIDTH}px;
    height: {HEIGHT}px;
    overflow: hidden;
    font-family: 'Segoe UI', 'Noto Sans', 'Nirmala UI', 'Lohit Tamil', 'Noto Color Emoji', 'Apple Color Emoji', sans-serif;
    background: radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.22), transparent 42%),
                radial-gradient(circle at 15% 75%, rgba(16, 185, 129, 0.20), transparent 45%),
                linear-gradient(165deg, #0f0c29 0%, #1b2559 50%, #0d3b4c 100%);
    color: #f8fafc;
    position: relative;
  }}
  .top-bar {{
    position: absolute; top: 0; left: 0; right: 0; height: 14px;
    background: linear-gradient(90deg, #facc15, #f59e0b, #38bdf8);
  }}
  .safe-area {{
    position: absolute;
    top: 170px;
    left: 56px;
    right: 205px;
    bottom: 460px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }}
  .brand-title {{
    font-size: 36px; font-weight: 900; letter-spacing: 0.6px; color: #ffffff;
    line-height: 1.1;
  }}
  .brand-sub {{
    font-size: 20px; font-weight: 700; color: #38bdf8; margin-top: 4px;
  }}
  .topic-pill {{
    background: linear-gradient(90deg, #2563eb, #1d4ed8);
    border: 2px solid #60a5fa;
    border-radius: 14px;
    padding: 11px 20px;
    font-size: 23px; font-weight: 800; color: #ffffff;
    box-shadow: 0 6px 18px rgba(37, 99, 235, 0.35);
  }}
  .hook-pill {{
    background: linear-gradient(90deg, #f59e0b, #fbbf24);
    border: 2px solid #fde047;
    border-radius: 14px;
    padding: 11px 20px;
    font-size: 26px; font-weight: 900; color: #181004;
    box-shadow: 0 6px 18px rgba(245, 158, 11, 0.30);
  }}
  .q-card {{
    background: #ffffff;
    color: #0f172a;
    border: 3px solid #38bdf8;
    border-radius: 20px;
    padding: 22px 24px;
    font-size: 31px; font-weight: 800; line-height: 1.32;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
  }}
  .opts {{
    display: flex;
    flex-direction: column;
    gap: 12px;
  }}
  .opt {{
    display: flex;
    align-items: center;
    gap: 16px;
    background: rgba(30, 41, 82, 0.92);
    border: 2px solid #475587;
    border-radius: 16px;
    padding: 14px 18px;
    font-size: 27px; font-weight: 700; color: #f8fafc;
    line-height: 1.25;
  }}
  .opt.correct {{
    background: linear-gradient(90deg, #059669, #10b981);
    border: 3px solid #a7f3d0;
    color: #ffffff;
    box-shadow: 0 8px 22px rgba(16, 185, 129, 0.45);
  }}
  .opt-badge {{
    min-width: 48px; height: 48px;
    border-radius: 12px;
    background: #38bdf8; color: #0c1834;
    display: flex; align-items: center; justify-content: center;
    font-size: 26px; font-weight: 900;
  }}
  .opt.correct .opt-badge {{
    background: #ffffff; color: #065f46;
  }}
  .status-card {{
    margin-top: auto;
    border-radius: 16px;
    padding: 16px 20px;
  }}
  .status-challenge {{
    background: #312e81; border: 2px solid #818cf8;
    font-size: 27px; font-weight: 800; color: #e0e7ff;
  }}
  .status-timer {{
    background: #9a3412; border: 3px solid #fbbf24;
    color: #fef3c7;
  }}
  .timer-row {{
    font-size: 27px; font-weight: 900; margin-bottom: 10px;
  }}
  .timer-track {{
    width: 100%; height: 22px; background: #451a03; border-radius: 11px; overflow: hidden;
  }}
  .timer-fill {{
    height: 100%; background: linear-gradient(90deg, #facc15, #f59e0b); border-radius: 11px;
  }}
  .status-answer {{
    background: #064e3b; border: 3px solid #34d399; color: #ecfdf5;
  }}
  .ans-title {{
    font-size: 27px; font-weight: 900; color: #a7f3d0; margin-bottom: 6px;
  }}
  .ans-exp {{
    font-size: 22px; font-weight: 500; color: #ffffff; line-height: 1.32;
  }}
  .cta-pill {{
    background: #ffffff;
    border: 3px solid #facc15;
    border-radius: 18px;
    padding: 14px 20px;
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.3);
  }}
  .cta-main {{
    font-size: 25px; font-weight: 900; color: #0f172a;
  }}
  .cta-sub {{
    font-size: 19px; font-weight: 700; color: #2563eb; margin-top: 2px;
  }}
</style>
</head>
<body>
  <div class="top-bar"></div>
  <div class="safe-area">
    <div>
      <div class="brand-title">🎓 MAHESH IES ACADEMY</div>
      <div class="brand-sub">GATE • ESE • SSC-JE • TNPSC AE • APPSC</div>
    </div>
    {inner_html}
    <div class="cta-pill">
      <div class="cta-main">📚 4,400+ Solved PYQs &amp; Mock Tests</div>
      <div class="cta-sub">👇 Link in First Comment • Subscribe Now!</div>
    </div>
  </div>
</body>
</html>"""


def render_pyq_slides(pyq: dict, out_dir: Path, hook_text: str = "90% ASPIRANTS FAIL THIS TRAP!", badge_prefix: str = "DAILY CIVIL PYQ"):
    stages = ["question", "t5", "t4", "t3", "t2", "t1", "answer"]
    html_pages = []
    out_paths = []
    q_esc = html.escape(pyq["question"])
    hook_esc = html.escape(hook_text[:40])
    badge_esc = html.escape(badge_prefix)

    for stage in stages:
        opts_html = []
        for idx, opt in enumerate(pyq["options"][:4]):
            is_correct = (stage == "answer" and idx == pyq["correct_idx"])
            cls = "opt correct" if is_correct else "opt"
            lbl = html.escape(str(opt["label"]).upper())
            txt = html.escape(opt["text"])
            prefix = "✅ " if is_correct else ""
            opts_html.append(f'<div class="{cls}"><div class="opt-badge">{lbl}</div><div>{prefix}{txt}</div></div>')

        if stage == "question":
            status_html = '<div class="status-card status-challenge">⚡ 5-Second Challenge — Comment Below!</div>'
        elif stage.startswith("t"):
            sec = int(stage[1:])
            pct = int((sec / 5.0) * 100)
            status_html = (
                f'<div class="status-card status-timer">'
                f'<div class="timer-row">⏳ TIME LEFT: {sec}s • Comment A / B / C / D!</div>'
                f'<div class="timer-track"><div class="timer-fill" style="width:{pct}%"></div></div>'
                f'</div>'
            )
        else:
            ans_lbl = html.escape(str(pyq["answer_label"]).upper())
            ans_txt = html.escape(pyq["answer_text"][:45])
            exp_txt = html.escape((pyq.get("explanation") or "")[:155])
            exp_div = f'<div class="ans-exp">{exp_txt}</div>' if exp_txt else ""
            status_html = (
                f'<div class="status-card status-answer">'
                f'<div class="ans-title">✅ CORRECT: {ans_lbl}) {ans_txt}</div>'
                f'{exp_div}'
                f'</div>'
            )

        inner = (
            f'<div class="topic-pill">🎯 {badge_esc} • Q#{pyq["id"]}</div>'
            f'<div class="hook-pill">🔥 {hook_esc}</div>'
            f'<div class="q-card">{q_esc}</div>'
            f'<div class="opts">{"".join(opts_html)}</div>'
            f'{status_html}'
        )
        html_pages.append(_wrap_short_html(inner))
        out_paths.append(out_dir / f"slide_{stage}.png")

    render_html_slides(html_pages, out_paths)
    return out_paths


def generate_post_slides_and_speech(gemini_keys, post: dict, learnings_hint: str = "") -> tuple[list[tuple[str, str]], list[str]]:
    """Use Gemini to craft 3 complete, non-truncated slide bullets + 3 matching Tanglish speech parts."""
    fallback_slides = [
        ("URGENT EXAM ALERT", post["point1"]),
        ("ACTION ITEMS", post["point2"]),
        ("NEXT STEP & PREP", post["point3"]),
    ]
    fallback_speech = [
        f"Important Exam Alert! {post['title']}. {post['point1']}",
        f"{post['point2']}",
        f"{post['point3']} Full details link description and first comment-ல இருக்கு, subscribe பண்ணுங்க!",
    ]

    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    prompt = (
        "Convert this exam news post into 3 concise, complete slides for a 22-second Tanglish YouTube Short.\n"
        "Return EXACTLY 6 parts separated by '|||':\n"
        "S1_TEXT ||| S2_TEXT ||| S3_TEXT ||| SPEECH_1 ||| SPEECH_2 ||| SPEECH_3\n"
        "Rules:\n"
        "- S1_TEXT, S2_TEXT, S3_TEXT: Clean English bullet points (max 150 chars each, complete sentences, NO mid-word cuts).\n"
        "- SPEECH_1, SPEECH_2, SPEECH_3: Natural Tanglish matching each slide (~6s each). CRITICAL: Write all Tamil words in Tamil Unicode script (NEVER Romanized Tamil like 'irukku/pannunga'), and end SPEECH_3 with 'Link first comment-ல இருக்கு, subscribe பண்ணுங்க!'.\n\n"
        f"Title: {post['title']}\nContent: {post['raw_body'][:1200]}"
        f"{learnings_hint}"
    )

    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=25,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                parts = [p.strip() for p in txt.split("|||")]
                if len(parts) == 6 and all(len(p) > 10 for p in parts):
                    slides_data = [
                        ("URGENT EXAM ALERT", parts[0][:175]),
                        ("KEY HIGHLIGHTS", parts[1][:175]),
                        ("NEXT STEP & PREP", parts[2][:175]),
                    ]
                    return slides_data, parts[3:6]
        except Exception as e:
            print(f"[Post Summary fallback]: {e}")

    return fallback_slides, fallback_speech


def render_post_slides(post: dict, slides_data: list[tuple[str, str]], out_dir: Path):
    html_pages = []
    out_paths = []
    raw_title = clean_text(post.get("title") or "Exam Alert")
    short_title = raw_title if len(raw_title) <= 68 else raw_title[:65].rsplit(" ", 1)[0] + "..."
    title_esc = html.escape(short_title)
    icons = ["🚨", "📌", "🚀"]
    stages = ["ALERT • 1/3", "DETAILS • 2/3", "ACTION • 3/3"]
    ctas = [
        ("📅 Check Official Dates", "Full schedule, eligibility & PDF link posted on our website."),
        ("⚡ Don't Wait for Last Date", "Save this update & start practicing PYQs + Mock Tests today."),
        ("📥 Read Full Post & Free PDFs", "Direct blog link & Free Study Material in First Comment 👇"),
    ]

    for i, (badge, body) in enumerate(slides_data):
        body_esc = html.escape(clean_text(body))
        cta_title, cta_body = ctas[i % len(ctas)]
        dots_html = "".join(
            f'<div style="width:{"44px" if j == i else "24px"};height:8px;border-radius:999px;background:{"#facc15" if j == i else "rgba(255,255,255,0.22)"};"></div>'
            for j in range(len(slides_data))
        )
        page = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@500;700;900&family=Inter:wght@600;800;900&display=swap" rel="stylesheet"/>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1080px; height: 1920px; overflow: hidden;
    font-family: 'Inter', 'Noto Sans Tamil', sans-serif;
    background: radial-gradient(circle at 18% 12%, #1e3a8a 0%, #091124 46%, #040814 100%);
    color: #f8fafc;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 78px 62px 92px 62px;
  }}
</style>
</head>
<body>
  <div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
      <div style="background:rgba(15,23,42,0.92);border:2px solid #38bdf8;border-radius:999px;padding:10px 22px;font-size:22px;font-weight:900;color:#f8fafc;">
        {icons[i % 3]} {html.escape(badge[:28])}
      </div>
      <div style="background:linear-gradient(135deg,#facc15,#ef4444);border-radius:999px;padding:10px 24px;font-size:22px;font-weight:900;color:#0f172a;">
        {stages[i % 3]}
      </div>
    </div>

    <div style="margin-top:24px;background:rgba(250,204,21,0.14);border:2px solid #facc15;color:#fde047;padding:14px 22px;border-radius:16px;font-size:26px;font-weight:900;line-height:1.3;">
      📢 {title_esc}
    </div>

    <div style="display:flex;flex-direction:column;gap:28px;margin-top:34px;">
      <div style="background:rgba(15,23,42,0.88);border:2px solid rgba(255,255,255,0.18);border-left:10px solid #facc15;border-radius:28px;padding:38px 34px;box-shadow:0 18px 44px rgba(0,0,0,0.5);">
        <div style="font-size:32px;font-weight:900;color:#fde047;margin-bottom:14px;">📌 Key Highlight</div>
        <div style="font-size:34px;font-weight:600;line-height:1.45;color:#f1f5f9;">{body_esc}</div>
      </div>

      <div style="background:rgba(15,23,42,0.88);border:2px solid rgba(255,255,255,0.18);border-left:10px solid #38bdf8;border-radius:28px;padding:34px 34px;box-shadow:0 18px 44px rgba(0,0,0,0.5);">
        <div style="font-size:30px;font-weight:900;color:#38bdf8;margin-bottom:10px;">{cta_title}</div>
        <div style="font-size:29px;font-weight:600;line-height:1.42;color:#cbd5e1;">{cta_body}</div>
      </div>
    </div>
  </div>

  <div>
    <div style="background:rgba(4,8,20,0.92);border:2px solid rgba(250,204,21,0.8);border-radius:22px;padding:20px 24px;text-align:center;font-size:27px;font-weight:800;color:#facc15;">
      👉 Full Details &amp; Official Link in First Comment!
    </div>
    <div style="margin-top:16px;background:rgba(255,255,255,0.96);color:#0f172a;border-radius:18px;padding:16px 22px;display:flex;align-items:center;justify-content:space-between;font-size:22px;font-weight:900;">
      <span>📱 Mahesh IES Academy App</span>
      <span style="color:#1d4ed8;font-size:20px;font-weight:800;">4,400+ PYQs &amp; Alerts</span>
    </div>
    <div style="display:flex;gap:10px;justify-content:center;margin-top:14px;">{dots_html}</div>
  </div>
</body>
</html>"""
        html_pages.append(page)
        out_paths.append(out_dir / f"slide_post_{i}.png")

    render_html_slides(html_pages, out_paths)
    return out_paths


def generate_hook_and_shortcut(gemini_keys, pyq: dict, subject_label: str = "Civil", learnings_hint: str = "") -> tuple[str, str, str]:
    """Ask Gemini for a dynamic hook banner, 1-line Tanglish shortcut, and catchy emoji YouTube title."""
    fallback_hooks = [
        "90% ASPIRANTS FAIL THIS TRAP!",
        "MOST REPEATED CIVIL PYQ!",
        "ONLY 10% GET THIS RIGHT!",
        "5-SECOND EXAM HALL CHALLENGE!",
        "DON'T MISS THIS 2-MARK TRAP!",
    ]
    default_hook = fallback_hooks[pyq["id"] % len(fallback_hooks)]
    default_shortcut = "இந்த standard concept exam-ல ரொம்ப முக்கியம், நல்லா note பண்ணிக்கோங்க."
    q_short = pyq["question"].rstrip("?.: ")
    if len(q_short) > 48:
        q_short = q_short[:45].rsplit(" ", 1)[0] + "..."
    default_title = f"1-Mark {subject_label} Trap! ❌ {q_short} #Shorts"

    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    if not keys:
        return default_hook, default_shortcut, default_title

    prompt = (
        "Return THREE short lines separated by '|||' for an Engineering/TNPSC YouTube Short:\n"
        "Line 1: A punchy 4-5 word ALL-CAPS hook banner (e.g. 'MOST REPEATED SSC-JE PYQ!' or 'ONLY 10% SOLVE THIS!').\n"
        "Line 2: A 1-sentence Tanglish exam-hall shortcut explaining why the answer is right. CRITICAL: Write all Tamil words in Tamil Unicode script (e.g. 'இந்த formula-ல unit check பண்ணினாலே answer கிடைக்கும்'), NEVER Romanized Tamil like 'indha/pannunga', and keep English technical terms in English.\n"
        f"Line 3: A viral YouTube Shorts title (max 78 chars, include 1-2 emojis like ❌ 🔥 🎯, curiosity + exact topic + '{subject_label}', NO database IDs, end with '#Shorts'). Example: '90% Fail This IS 4031 Vicat Trap! ❌ | {subject_label} #Shorts'.\n"
        "Output ONLY Line 1 ||| Line 2 ||| Line 3.\n\n"
        f"Question: {pyq['question']}\nCorrect Answer: {pyq['answer_label']}) {pyq['answer_text']}\n"
        f"Explanation: {pyq.get('explanation', '')[:200]}"
        f"{learnings_hint}"
    )

    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=25,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                parts = [x.strip() for x in txt.split("|||")]
                if len(parts) >= 3:
                    h, s, t = parts[0], parts[1], parts[2]
                    if "#shorts" not in t.lower():
                        t = f"{t[:85]} #Shorts"
                    return (h[:36] or default_hook), (s[:180] or default_shortcut), (t[:95] or default_title)
        except Exception as e:
            print(f"[Hook/Shortcut fallback]: {e}")

    return default_hook, default_shortcut, default_title


def build_exact_tanglish_parts(pyq: dict, shortcut: str, subject_label: str = "Civil") -> tuple[str, str]:
    """Deterministic speech parts so spoken options, subject, and answer ALWAYS match the screen 100%."""
    opts = pyq["options"]
    p1 = (
        f"இந்த {subject_label} question-க்கு 5 seconds-ல answer சொல்லுங்க! "
        f"{pyq['question']} "
        f"Option A, {opts[0]['text']}. "
        f"Option B, {opts[1]['text']}. "
        f"Option C, {opts[2]['text']}. "
        f"Option D, {opts[3]['text']}. "
        f"Comment-ல உங்க answer போடுங்க!"
    )
    p2 = (
        f"Correct answer Option {pyq['answer_label']}, {pyq['answer_text']}. "
        f"{shortcut} "
        f"More solved PYQs link description-ல இருக்கு, subscribe பண்ணுங்க!"
    )
    return p1, p2


def concat_audio_with_pause(part1: Path, pause_sec: float, part2: Path, out_audio: Path):
    """Concatenate part1 + 5s countdown tick SFX + answer-reveal chime + part2 with soft ambient pad."""
    ffmpeg = _get_ffmpeg_bin()
    # 5 crisp 90ms countdown ticks + bright reveal ding + subtle -26dB warm ambient study pad
    filter_complex = (
        f"[0:a]aresample=24000,aformat=channel_layouts=mono[a0];"
        f"aevalsrc='0.24*sin(2*PI*880*t)*exp(-28*mod(t,1))*lt(mod(t,1),0.09)':s=24000:c=mono:d={pause_sec:.2f}[ticks];"
        f"aevalsrc='0.28*(sin(2*PI*523.25*t)+0.8*sin(2*PI*659.25*t)+0.6*sin(2*PI*783.99*t))*exp(-7*t)':s=24000:c=mono:d=0.45[ding];"
        f"[1:a]aresample=24000,aformat=channel_layouts=mono[a1_raw];"
        f"[ding][a1_raw]concat=n=2:v=0:a=1[a1];"
        f"[a0][ticks][a1]concat=n=3:v=0:a=1[fg];"
        f"aevalsrc='0.025*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d=60[bgm];"
        f"[fg][bgm]amix=inputs=2:duration=first:dropout_transition=0[out]"
    )
    subprocess.run(
        [
            ffmpeg, "-y",
            "-i", str(part1),
            "-i", str(part2),
            "-filter_complex", filter_complex,
            "-map", "[out]",
            str(out_audio),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


_GEMINI_TTS_EXHAUSTED = False


def synthesize_gemini_tts(gemini_keys, text: str, out_audio: Path) -> bool:
    global _GEMINI_TTS_EXHAUSTED
    if _GEMINI_TTS_EXHAUSTED:
        return False
    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    for key in keys:
        if not key:
            continue
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": text}]}],
                    "generationConfig": {
                        "responseModalities": ["AUDIO"],
                        "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Kore"}}},
                    },
                },
                timeout=45,
            )
            if r.status_code == 429:
                print("[Gemini TTS HTTP 429]: Trying next API key...")
                continue
            if not r.ok:
                print(f"[Gemini TTS HTTP {r.status_code}]: {r.text[:200]}")
                continue
            import base64, wave
            part = r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
            raw_bytes = base64.b64decode(part["data"])
            if raw_bytes[:4] == b"RIFF":
                out_audio.write_bytes(raw_bytes)
            else:
                mime = part.get("mimeType", "")
                rate_m = re.search(r"rate=(\d+)", mime)
                sr = int(rate_m.group(1)) if rate_m else 24000
                with wave.open(str(out_audio), "wb") as wf:
                    wf.setnchannels(1)
                    wf.setsampwidth(2)
                    wf.setframerate(sr)
                    wf.writeframes(raw_bytes)
            return True
        except Exception as e:
            print(f"[Gemini TTS fallback]: {e}")
    _GEMINI_TTS_EXHAUSTED = True
    return False


async def synthesize_tts(text: str, out_mp3: Path):
    communicate = edge_tts.Communicate(text, VOICE, rate="+8%")
    await communicate.save(str(out_mp3))


def _get_ffmpeg_bin() -> str:
    import shutil
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return "ffmpeg"


def get_audio_duration(audio_path: Path) -> float:
    if audio_path.suffix.lower() == ".wav":
        import wave
        with wave.open(str(audio_path), "rb") as w:
            return w.getnframes() / float(w.getframerate())
    import shutil
    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        out = subprocess.check_output(
            [
                ffprobe, "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(audio_path),
            ],
            text=True,
        ).strip()
        return float(out)
    # Fallback via ffmpeg stderr duration
    res = subprocess.run([_get_ffmpeg_bin(), "-i", str(audio_path)], stderr=subprocess.PIPE, stdout=subprocess.DEVNULL, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr or "")
    if m:
        return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
    return 18.0


def build_video(
    slides: list[Path],
    durations: list[float],
    audio_path: Path,
    out_mp4: Path,
    slide_scripts: list[str] | None = None,
):
    from shorts_enhancer import build_enhanced_short

    build_enhanced_short(_get_ffmpeg_bin(), slides, durations, audio_path, out_mp4, slide_scripts=slide_scripts)


def get_youtube_service():
    if not TOKEN_PATH.exists():
        raise FileNotFoundError(f"YouTube token file not found at {TOKEN_PATH}")
    raw = json.loads(TOKEN_PATH.read_text(encoding="utf-8"))
    token_scopes = raw.get("scopes") or ["https://www.googleapis.com/auth/youtube.upload"]
    creds = Credentials.from_authorized_user_file(str(TOKEN_PATH), token_scopes)
    if not creds.valid:
        if creds.expired and creds.refresh_token:
            creds.refresh(Request())
            TOKEN_PATH.write_text(creds.to_json(), encoding="utf-8")
        else:
            raise RuntimeError("YouTube OAuth token invalid and cannot refresh.")
    return build("youtube", "v3", credentials=creds)


def post_youtube_comment(youtube, video_id: str, comment_text: str):
    """Auto-post Store/App link as first comment (requires youtube.force-ssl scope)."""
    try:
        youtube.commentThreads().insert(
            part="snippet",
            body={
                "snippet": {
                    "videoId": video_id,
                    "topLevelComment": {"snippet": {"textOriginal": comment_text}},
                }
            },
        ).execute()
        print(f"Posted first comment on {video_id}")
    except Exception as e:
        print(f"[YouTube Comment Skipped]: {e}")


def crosspost_video_to_telegram(sb, channel_id: str, video_path: Path, caption: str):
    """Cross-post the rendered 9:16 MP4 directly to the matching Telegram channel."""
    try:
        res = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
        bot_token = (((res.data or {}).get("admin_dashboard_config") or {}).get("telegram_config") or {}).get("bot_token")
        if not bot_token or not channel_id:
            return
        with open(video_path, "rb") as vf:
            r = requests.post(
                f"https://api.telegram.org/bot{bot_token.strip()}/sendVideo",
                data={
                    "chat_id": channel_id,
                    "caption": caption[:1020],
                    "parse_mode": "HTML",
                    "supports_streaming": "true",
                },
                files={"video": ("short.mp4", vf, "video/mp4")},
                timeout=60,
            )
        if r.ok:
            print(f"Cross-posted Short MP4 to Telegram {channel_id}")
        else:
            print(f"[Telegram Crosspost Warn {channel_id}]: {r.text[:200]}")
    except Exception as e:
        print(f"[Telegram Crosspost Error]: {e}")


def crosspost_to_whatsapp(cfg: dict, targets: list[str], message_text: str):
    """Cross-post YouTube Short link + question preview to WhatsApp Channel and Communities via OpenWA."""
    if not targets or not cfg.get("openwa_url") or not cfg.get("openwa_key"):
        return
    try:
        session_id = cfg["openwa_session"]
        try:
            s_res = requests.get(
                f"{cfg['openwa_url']}/api/sessions",
                headers={"X-Api-Key": cfg["openwa_key"]},
                timeout=10,
            )
            if s_res.ok and isinstance(s_res.json(), list) and s_res.json():
                sessions = s_res.json()
                ready = next((s for s in sessions if s.get("status") in ("ready", "connected")), sessions[0])
                session_id = ready.get("id") or session_id
        except Exception:
            pass

        import time
        for idx, chat_id in enumerate(targets):
            if idx > 0:
                time.sleep(3)
            try:
                r = requests.post(
                    f"{cfg['openwa_url']}/api/sessions/{session_id}/messages/send-text",
                    headers={"Content-Type": "application/json", "X-Api-Key": cfg["openwa_key"]},
                    json={"chatId": chat_id, "text": message_text},
                    timeout=60,
                )
                if r.ok:
                    print(f"Cross-posted Short to WhatsApp {chat_id}")
                else:
                    print(f"[WhatsApp Crosspost Warn {chat_id}]: {r.text[:150]}")
            except Exception as e:
                print(f"[WhatsApp Crosspost Error {chat_id}]: {e}")
    except Exception as e:
        print(f"[WhatsApp Crosspost Fatal]: {e}")


def format_instagram_caption(caption: str) -> str:
    """Convert YouTube Shorts captions into clean Instagram Reels-native captions."""
    txt = str(caption or "").strip()
    txt = re.sub(r"#(?:youtube)?shorts?\b", "", txt, flags=re.I)
    txt = re.sub(r"\b(?:link\s+in\s+(?:description|first\s+comment)|first\s+comment\s+for\s+link)\b", "Tap Link in Bio", txt, flags=re.I)
    txt = re.sub(r"\bsubscribe\s*(?:now|for\s+more)?!*", "Follow @maheshiesacademy", txt, flags=re.I)
    txt = re.sub(r"https?://\S+", "", txt)
    txt = re.sub(r"[ \t]+", " ", txt)
    txt = re.sub(r"\n{3,}", "\n\n", txt).strip()
    footer = (
        "\n\n🔗 Tap Link in Bio for Free PDFs, PYQs & Test Series!"
        "\n💾 Save this Reel & Follow @maheshiesacademy"
        "\n#TNPSC #SSCJE #GATE2027 #RRBJE #CivilEngineering #MaheshIESAcademy"
    )
    if "#maheshiesacademy" not in txt.lower():
        txt = f"{txt}{footer}"
    return txt[:2100]


def crosspost_to_instagram_reels(cfg: dict, video_path: Path, caption: str):
    """Upload the rendered 9:16 MP4 directly to Instagram Reels via Meta Graph resumable upload."""
    ig_id = cfg.get("ig_user_id")
    token = cfg.get("ig_access_token")
    if not ig_id or not token:
        return
    try:
        import time
        ig_caption = format_instagram_caption(caption)
        file_size = video_path.stat().st_size
        init_res = requests.post(
            f"https://graph.facebook.com/v24.0/{ig_id}/media",
            data={
                "media_type": "REELS",
                "upload_type": "resumable",
                "caption": ig_caption,
                "share_to_feed": "true",
                "access_token": token,
            },
            timeout=30,
        ).json()
        container_id = init_res.get("id")
        upload_uri = init_res.get("uri")
        if not container_id or not upload_uri:
            print(f"[IG Reels Init Warn]: {init_res}")
            return

        with open(video_path, "rb") as vf:
            up_res = requests.post(
                upload_uri,
                headers={
                    "Authorization": f"OAuth {token}",
                    "offset": "0",
                    "file_size": str(file_size),
                    "Content-Type": "application/octet-stream",
                },
                data=vf,
                timeout=120,
            ).json()
        if not up_res.get("success"):
            print(f"[IG Reels Upload Warn]: {up_res}")
            return

        for _ in range(36):
            time.sleep(5)
            st = requests.get(
                f"https://graph.facebook.com/v24.0/{container_id}",
                params={"fields": "status_code", "access_token": token},
                timeout=15,
            ).json()
            code = st.get("status_code")
            if code == "FINISHED":
                break
            if code == "ERROR":
                print(f"[IG Reels Processing Error]: {st}")
                return

        pub = requests.post(
            f"https://graph.facebook.com/v24.0/{ig_id}/media_publish",
            data={"creation_id": container_id, "access_token": token},
            timeout=30,
        ).json()
        if pub.get("id"):
            print(f"Published Instagram Reel: {pub['id']}")
        else:
            print(f"[IG Reels Publish Warn]: {pub}")
    except Exception as e:
        print(f"[IG Reels Error]: {e}")


def upload_short(youtube, video_path: Path, title: str, description: str, tags: list[str], privacy: str):
    body = {
        "snippet": {
            "title": title[:100],
            "description": description[:4900],
            "tags": tags[:15],
            "categoryId": "27",
        },
        "status": {
            "privacyStatus": privacy,
            "selfDeclaredMadeForKids": False,
        },
    }
    media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=-1, resumable=True)
    req = youtube.videos().insert(part="snippet,status", body=body, media_body=media)
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    return resp["id"]


def fetch_already_uploaded(sb) -> set[str]:
    res = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
    cfg = ((res.data or {}).get("admin_dashboard_config") or {}).get("yt_shorts_config") or {}
    return set(str(x) for x in cfg.get("uploaded_keys", []))


def record_uploaded(sb, key: str, video_id: str):
    res = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
    dash = (res.data or {}).get("admin_dashboard_config") or {}
    yt_cfg = dash.get("yt_shorts_config") or {}
    keys = [str(x) for x in yt_cfg.get("uploaded_keys", [])]
    if key not in keys:
        keys.append(key)
    yt_cfg["uploaded_keys"] = keys[-2000:]
    yt_cfg["last_video_id"] = video_id
    dash["yt_shorts_config"] = yt_cfg
    sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()


def pick_pyq(sb, uploaded: set[str], folder_ids: list[int] | None = None, skip_ga: bool = True):
    target_folders = folder_ids or [3817, 3819, 3902, 3912, 3910, 64]
    items = sb.table("question_folder_items").select("question_id").in_("folder_id", target_folders).limit(400).execute()
    q_ids = [r["question_id"] for r in (items.data or []) if f"q:{r['question_id']}" not in uploaded]
    if not q_ids:
        return None
    qs = sb.table("questions").select("id, question_text, explanation").in_("id", q_ids[:80]).execute()
    for q in qs.data or []:
        raw = q.get("question_text") or ""
        if "<img" in raw.lower():
            continue
        txt = clean_text(raw)
        if skip_ga and re.match(r"^\[GA\s+Q", txt, re.IGNORECASE):
            continue
        if len(txt) < 25 or len(txt) > 210 or IMAGE_DEPENDENT_RX.search(txt) or PLACEHOLDER_Q_RX.search(txt):
            continue
        opts_res = sb.table("question_options").select("option_label, option_text, is_correct").eq("question_id", q["id"]).order("option_order").execute()
        opts = opts_res.data or []
        if len(opts) < 4:
            continue
        labels = ["A", "B", "C", "D"]
        cleaned_opts = [{"label": labels[i], "text": clean_text(o["option_text"]), "is_correct": o["is_correct"]} for i, o in enumerate(opts[:4])]
        if any(not o["text"] or len(o["text"]) > 70 or PLACEHOLDER_OPT_RX.match(o["text"]) for o in cleaned_opts):
            continue
        if len(set(o["text"].lower() for o in cleaned_opts)) < 4:
            continue
        correct_idx = next((i for i, o in enumerate(cleaned_opts) if o["is_correct"]), -1)
        if correct_idx < 0:
            continue
        exp_clean = clean_text(q.get("explanation") or "")
        exp_clean = re.sub(r"^Correct Answer:\s*[A-Da-d]\s*\([^)]*\)\s*(?:Explanation:)?\s*", "", exp_clean, flags=re.IGNORECASE).strip()
        return {
            "id": q["id"],
            "question": txt,
            "options": cleaned_opts,
            "correct_idx": correct_idx,
            "answer_label": cleaned_opts[correct_idx]["label"],
            "answer_text": cleaned_opts[correct_idx]["text"],
            "explanation": exp_clean,
        }
    return None


def pick_post(sb, uploaded: set[str]):
    res = sb.table("posts").select("id, title, slug, content").eq("status", "published").order("created_at", desc=True).limit(15).execute()
    for p in res.data or []:
        if f"post:{p['id']}" in uploaded:
            continue
        body = clean_text(p.get("content") or "")
        if len(body) < 60:
            continue
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", body) if len(s.strip()) > 20]
        def trim_word(s: str, limit: int = 165) -> str:
            if len(s) <= limit:
                return s
            return s[:limit - 3].rsplit(" ", 1)[0].rstrip(".,;:") + "..."
        return {
            "id": p["id"],
            "title": trim_word(clean_text(p["title"]), 92),
            "slug": p.get("slug") or str(p["id"]),
            "raw_body": body,
            "point1": trim_word(sentences[0] if len(sentences) > 0 else body, 165),
            "point2": trim_word(sentences[1] if len(sentences) > 1 else body[165:], 165),
            "point3": "Check full details, eligibility & test series on Mahesh IES Academy.",
        }
    return None


def notify_telegram(cfg: dict, msg: str):
    if not cfg["tg_bot_token"] or not cfg["tg_chat_id"]:
        return
    try:
        requests.post(
            f"https://api.telegram.org/bot{cfg['tg_bot_token']}/sendMessage",
            json={"chat_id": cfg["tg_chat_id"], "text": msg, "parse_mode": "HTML"},
            timeout=15,
        )
    except Exception as e:
        print(f"[Telegram Notify Warn]: {e}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["pyq", "post", "auto"], default="auto")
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

    profile = EXAM_PROFILES[len(uploaded) % len(EXAM_PROFILES)]
    mode = args.mode
    post = pick_post(sb, uploaded) if mode in ("post", "auto") else None
    pyq = None
    if mode == "pyq" or (mode == "auto" and not post):
        pyq = pick_pyq(sb, uploaded, profile["folder_ids"]) or pick_pyq(sb, uploaded)
        mode = "pyq"
    elif post:
        mode = "post"

    if not pyq and not post:
        print("No new PYQ or Post found to turn into a Short.")
        return

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        audio_wav = tmp_dir / "voice.wav"
        audio_mp3 = tmp_dir / "voice.mp3"
        out_mp4 = tmp_dir / "short.mp4"

        if mode == "pyq":
            hook_banner, shortcut_line, viral_title = generate_hook_and_shortcut(cfg["gemini_api_keys"], pyq, subject_label=profile["subject_label"], learnings_hint=learnings_hint)
            slides = render_pyq_slides(pyq, tmp_dir, hook_text=hook_banner, badge_prefix=profile["badge"])
            q_speech, a_speech = build_exact_tanglish_parts(pyq, shortcut_line, subject_label=profile["subject_label"])
            try:
                from shorts_script_critic import review_and_approve_speeches

                q_speech, a_speech = review_and_approve_speeches(
                    cfg["gemini_api_keys"], [q_speech, a_speech], context_label=f"PYQ #{pyq['id']}", max_words=115
                )
            except Exception as e:
                print(f"[Critic Gate skipped]: {e}")

            p1_wav, p1_mp3 = tmp_dir / "p1.wav", tmp_dir / "p1.mp3"
            p2_wav, p2_mp3 = tmp_dir / "p2.wav", tmp_dir / "p2.mp3"
            if synthesize_gemini_tts(cfg["gemini_api_keys"], q_speech, p1_wav):
                p1_file = p1_wav
            else:
                asyncio.run(synthesize_tts(q_speech, p1_mp3))
                p1_file = p1_mp3

            if synthesize_gemini_tts(cfg["gemini_api_keys"], a_speech, p2_wav):
                p2_file = p2_wav
            else:
                asyncio.run(synthesize_tts(a_speech, p2_mp3))
                p2_file = p2_mp3

            d1 = get_audio_duration(p1_file)
            d2 = get_audio_duration(p2_file)
            concat_audio_with_pause(p1_file, 5.0, p2_file, audio_wav)
            durations = [d1, 1.0, 1.0, 1.0, 1.0, 1.0, d2 + 0.45]
            build_video(slides, durations, audio_wav, out_mp4, slide_scripts=[q_speech, "", "", "", "", "", a_speech])

            key = f"q:{pyq['id']}"
            title = viral_title
            desc = (
                f"🔥 {profile['badge']} (Tanglish) — Mahesh IES Academy\n\n"
                f"Q: {pyq['question']}\n"
                f"✅ Answer: {pyq['answer_label']}) {pyq['answer_text']}\n\n"
                f"📚 Practice 4,400+ Solved PYQs & Mock Tests:\n"
                f"👉 {profile['store_url']}\n"
                f"📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
                f"✈️ Telegram: https://t.me/{profile['tg_channel'].lstrip('@')}\n\n"
                f"#Shorts #CivilEngineering #TNPSCAE #GATE2027 #SSCJE #Tanglish #MaheshIESAcademy"
            )
            tags = profile["tags"]
            first_comment = (
                f"📚 Practice 4,400+ Solved PYQs & Mock Tests:\n"
                f"👉 {profile['store_url']}\n"
                f"📄 Free Formula & PYQ PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material?utm_source=yt_shorts\n"
                f"📱 Download App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile"
            )
            tg_target = profile["tg_channel"]
            tg_caption = (
                f"🎬 <b>{html.escape(title)}</b>\n\n"
                f"▶️ Watch on YouTube: {{yt_url}}\n"
                f"🛒 Practice More: {profile['store_url']}"
            )
            wa_targets = profile["wa_targets"]
            wa_msg_tpl = (
                f"🎬 *{title}*\n\n"
                f"❓ {pyq['question']}\n\n"
                f"▶️ Watch & Solve in 5 Seconds: {{yt_url}}\n"
                f"🛒 Practice 4,400+ PYQs: {profile['store_url']}"
            )
        else:
            slides_data, speeches = generate_post_slides_and_speech(cfg["gemini_api_keys"], post, learnings_hint=learnings_hint)
            try:
                from shorts_script_critic import review_and_approve_speeches

                speeches = review_and_approve_speeches(
                    cfg["gemini_api_keys"], speeches, context_label=f"Post #{post['id']}", max_words=105
                )
            except Exception as e:
                print(f"[Critic Gate skipped]: {e}")
            slides = render_post_slides(post, slides_data, tmp_dir)

            seg_files = []
            seg_durs = []
            for idx, sp in enumerate(speeches):
                sw, sm = tmp_dir / f"post_s{idx}.wav", tmp_dir / f"post_s{idx}.mp3"
                if synthesize_gemini_tts(cfg["gemini_api_keys"], sp, sw):
                    sf = sw
                else:
                    asyncio.run(synthesize_tts(sp, sm))
                    sf = sm
                seg_files.append(sf)
                seg_durs.append(get_audio_duration(sf))

            # Concatenate the 3 speech clips + soft ambient pad for 100% slide-to-audio sync
            ffmpeg = _get_ffmpeg_bin()
            subprocess.run(
                [
                    ffmpeg, "-y",
                    "-i", str(seg_files[0]), "-i", str(seg_files[1]), "-i", str(seg_files[2]),
                    "-filter_complex",
                    "[0:a]aresample=24000,aformat=channel_layouts=mono[a0];"
                    "[1:a]aresample=24000,aformat=channel_layouts=mono[a1];"
                    "[2:a]aresample=24000,aformat=channel_layouts=mono[a2];"
                    "[a0][a1][a2]concat=n=3:v=0:a=1[fg];"
                    "aevalsrc='0.025*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d=60[bgm];"
                    "[fg][bgm]amix=inputs=2:duration=first:dropout_transition=0[out]",
                    "-map", "[out]", str(audio_wav),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            build_video(slides, seg_durs, audio_wav, out_mp4, slide_scripts=speeches)

            key = f"post:{post['id']}"
            title = f"{post['title'][:78]} #Shorts"
            desc = (
                f"📢 {post['title']}\n\n"
                f"👉 Read Full Update: https://maheshiesacademy.edustacks.co.in/posts/{post['slug']}\n"
                f"🛒 Courses & Test Series: https://maheshiesacademy.edustacks.co.in/store\n"
                f"📱 App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n\n"
                f"#Shorts #ExamAlert #TNPSC #GATE2027 #RRB #MaheshIESAcademy"
            )
            tags = ["Shorts", "Exam Alert", "TNPSC", "GATE 2027", "SSC JE", "Mahesh IES Academy"]
            first_comment = (
                f"📢 Read Full Update: https://maheshiesacademy.edustacks.co.in/posts/{post['slug']}\n"
                f"🛒 Store: https://maheshiesacademy.edustacks.co.in/store"
            )
            tg_target = "@maheshiesacademy"
            tg_caption = (
                f"📢 <b>{html.escape(title)}</b>\n\n"
                f"▶️ Watch Quick Summary: {{yt_url}}\n"
                f"👉 Full Details: https://maheshiesacademy.edustacks.co.in/posts/{post['slug']}"
            )
            wa_targets = ["120363183930160697@newsletter"]
            wa_msg_tpl = (
                f"📢 *{post['title']}*\n\n"
                f"▶️ Watch Quick Summary: {{yt_url}}\n"
                f"👉 Full Details: https://maheshiesacademy.edustacks.co.in/posts/{post['slug']}"
            )

        if args.dry_run:
            print(f"[DRY RUN] Rendered {mode} Short ({out_mp4.stat().st_size} bytes): {title}")
            return

        youtube = get_youtube_service()
        video_id = upload_short(youtube, out_mp4, title, desc, tags, args.privacy)
        record_uploaded(sb, key, video_id)
        if mode == "pyq":
            try:
                sres = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
                dash = (sres.data or {}).get("admin_dashboard_config") or {}
                yt_cfg = dash.get("yt_shorts_config") or {}
                v_ans = yt_cfg.get("video_answers") or {}
                v_ans[video_id] = {
                    "answer": str(pyq["answer_label"]).upper(),
                    "answer_text": pyq["answer_text"][:80],
                    "question": pyq["question"][:120],
                }
                yt_cfg["video_answers"] = dict(list(v_ans.items())[-500:])
                dash["yt_shorts_config"] = yt_cfg
                sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()
            except Exception as e:
                print(f"[Video Answer Map Warn]: {e}")
        yt_url = f"https://youtube.com/shorts/{video_id}"
        print(f"Uploaded YouTube Short: {yt_url}")
        post_youtube_comment(youtube, video_id, first_comment)
        crosspost_video_to_telegram(
            sb,
            tg_target,
            out_mp4,
            tg_caption.replace("{yt_url}", yt_url),
        )
        crosspost_to_whatsapp(cfg, wa_targets, wa_msg_tpl.replace("{yt_url}", yt_url))
        crosspost_to_instagram_reels(cfg, out_mp4, f"{title}\n\n{desc}")
        notify_telegram(cfg, f"🎬 <b>Auto YouTube Short Published!</b>\n\n📌 <b>{html.escape(title)}</b>\n🔗 {yt_url}")


if __name__ == "__main__":
    main()
