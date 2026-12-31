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
from PIL import Image, ImageDraw, ImageFont, features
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


def has_tamil(text: str = "") -> bool:
    return bool(re.search(r"[\u0B80-\u0BFF]", text or ""))


def get_font(size: int, bold: bool = False, text: str = ""):
    if has_tamil(text):
        tamil_candidates = [
            "/usr/share/fonts/truetype/noto/NotoSansTamil-Bold.ttf" if bold else "/usr/share/fonts/truetype/noto/NotoSansTamil-Regular.ttf",
            "/usr/share/fonts/truetype/lohit-tamil/Lohit-Tamil.ttf",
            "C:/Windows/Fonts/Nirmala.ttc",
        ]
        for path in tamil_candidates:
            if os.path.exists(path):
                return ImageFont.truetype(path, size)
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_wrapped(draw, text, x, y, max_chars, font, fill, line_gap=14):
    lines = textwrap.wrap(text, width=max_chars)
    cur_y = y
    for line in lines:
        draw.text((x, cur_y), line, font=font, fill=fill)
        bbox = draw.textbbox((x, cur_y), line, font=font)
        cur_y += (bbox[3] - bbox[1]) + line_gap
    return cur_y


def create_base_canvas(badge_text: str):
    img = Image.new("RGB", (WIDTH, HEIGHT), (15, 12, 41))
    draw = ImageDraw.Draw(img)

    # Smooth vertical studio gradient (deep indigo -> royal slate -> midnight teal)
    for y in range(0, HEIGHT, 4):
        t = y / HEIGHT
        r = int(18 + (12 - 18) * t)
        g = int(16 + (34 - 16) * t)
        b = int(58 + (74 - 58) * t)
        draw.rectangle([0, y, WIDTH, y + 4], fill=(r, g, b))

    # Subtle decorative glow circles (top-right & bottom-left)
    draw.ellipse([700, 120, 1180, 600], fill=(30, 41, 102))
    draw.ellipse([-140, 1150, 360, 1650], fill=(16, 55, 82))

    # Top accent bar
    draw.rectangle([0, 0, WIDTH, 14], fill=(250, 204, 21))

    # Brand header safely below YouTube Shorts top icons (y >= 175)
    f_brand = get_font(38, bold=True)
    f_sub = get_font(22, bold=True)
    draw.text((56, 174), "MAHESH IES ACADEMY", font=f_brand, fill=(255, 255, 255))
    draw.text((56, 222), "GATE • ESE • SSC-JE • TNPSC AE • APPSC", font=f_sub, fill=(56, 189, 248))

    # Topic pill (left of x=875 safe zone)
    f_badge = get_font(24, bold=True)
    draw.rounded_rectangle([56, 266, 875, 320], radius=16, fill=(37, 99, 235), outline=(96, 165, 250), width=2)
    draw.text((78, 280), badge_text, font=f_badge, fill=(255, 255, 255))

    # Crisp White CTA banner with Gold border cleanly separated from Answer box (y <= 1455)
    draw.rounded_rectangle([56, 1370, 875, 1458], radius=20, fill=(255, 255, 255), outline=(250, 204, 21), width=3)
    f_cta = get_font(27, bold=True)
    f_cta_sub = get_font(20, bold=True)
    draw.text((80, 1384), "4,400+ Solved PYQs & Mock Tests", font=f_cta, fill=(15, 23, 42))
    draw.text((80, 1422), "Link in Description  •  Subscribe Now!", font=f_cta_sub, fill=(37, 99, 235))

    return img, draw


def render_pyq_slides(pyq: dict, out_dir: Path, hook_text: str = "90% ASPIRANTS FAIL THIS TRAP!", badge_prefix: str = "DAILY CIVIL PYQ"):
    f_hook = get_font(29, bold=True)
    f_q = get_font(35, bold=True)
    f_opt = get_font(30, bold=True)
    f_badge_lbl = get_font(28, bold=True)
    f_timer = get_font(31, bold=True)
    f_ans_hdr = get_font(30, bold=True)
    f_exp = get_font(25, bold=False)

    slides = []
    stages = ["question", "t5", "t4", "t3", "t2", "t1", "answer"]
    for stage in stages:
        img, draw = create_base_canvas(f"{badge_prefix}  •  Q#{pyq['id']}")

        # Bold high-contrast yellow/orange Hook Banner
        draw.rounded_rectangle([56, 338, 875, 396], radius=16, fill=(245, 158, 11), outline=(253, 224, 71), width=2)
        draw.text((80, 351), hook_text[:36], font=f_hook, fill=(24, 16, 4))

        # Crisp White Question Card for maximum scroll-stopping contrast
        q_font = get_font(35, bold=True, text=pyq["question"])
        q_lines = textwrap.wrap(pyq["question"], width=34)
        q_box_h = max(145, len(q_lines) * 46 + 46)
        q_top = 414
        q_bottom = min(q_top + q_box_h, 710)
        draw.rounded_rectangle([56, q_top, 875, q_bottom], radius=22, fill=(255, 255, 255), outline=(56, 189, 248), width=3)
        draw_wrapped(draw, pyq["question"], 84, q_top + 24, max_chars=34, font=q_font, fill=(15, 23, 42), line_gap=10)

        # Modern Option Pills with circular/rounded A/B/C/D badges
        opt_y = q_bottom + 20
        for idx, opt in enumerate(pyq["options"][:4]):
            is_correct = (idx == pyq["correct_idx"])
            if stage == "answer" and is_correct:
                bg, border, txt_color = (5, 150, 105), (167, 243, 208), (255, 255, 255)
                badge_bg, badge_fg = (255, 255, 255), (5, 122, 85)
            else:
                bg, border, txt_color = (30, 41, 82), (71, 85, 135), (248, 250, 252)
                badge_bg, badge_fg = (56, 189, 248), (12, 24, 52)

            draw.rounded_rectangle([56, opt_y, 875, opt_y + 92], radius=18, fill=bg, outline=border, width=3 if (stage == "answer" and is_correct) else 2)
            label = str(opt["label"]).upper()
            draw.rounded_rectangle([72, opt_y + 18, 128, opt_y + 74], radius=14, fill=badge_bg)
            draw.text((90, opt_y + 28), label, font=f_badge_lbl, fill=badge_fg)

            text = opt["text"]
            opt_font = get_font(30, bold=True, text=text)
            draw_wrapped(draw, text, 146, opt_y + 24, max_chars=32, font=opt_font, fill=txt_color, line_gap=6)
            opt_y += 108

        # Status / Timer / Answer card cleanly above CTA (y <= 1350)
        card_top = max(opt_y + 8, 1145)
        if stage == "question":
            draw.rounded_rectangle([56, card_top, 875, card_top + 95], radius=18, fill=(49, 46, 129), outline=(129, 140, 248), width=2)
            draw.text((84, card_top + 28), "5-Second Challenge — Comment Below!", font=f_timer, fill=(224, 231, 255))
        elif stage.startswith("t"):
            sec = int(stage[1:])
            draw.rounded_rectangle([56, card_top, 875, card_top + 125], radius=18, fill=(154, 52, 18), outline=(251, 191, 36), width=3)
            draw.text((84, card_top + 18), f"TIME LEFT: {sec}s  •  Comment A/B/C/D!", font=f_timer, fill=(254, 243, 199))
            bar_w = int((sec / 5.0) * 740)
            draw.rounded_rectangle([84, card_top + 74, 824, card_top + 100], radius=10, fill=(69, 26, 3))
            if bar_w > 10:
                draw.rounded_rectangle([84, card_top + 74, 84 + bar_w, card_top + 100], radius=10, fill=(250, 204, 21))
        else:
            draw.rounded_rectangle([56, card_top, 875, 1340], radius=18, fill=(6, 78, 59), outline=(52, 211, 153), width=3)
            ans_lbl = str(pyq["answer_label"]).upper()
            ans_line = f"CORRECT: {ans_lbl}) {pyq['answer_text'][:34]}"
            draw.text((80, card_top + 16), ans_line, font=get_font(30, bold=True, text=ans_line), fill=(167, 243, 208))
            if pyq.get("explanation"):
                exp_txt = pyq["explanation"][:135]
                draw_wrapped(draw, exp_txt, 80, card_top + 60, max_chars=42, font=get_font(25, bold=False, text=exp_txt), fill=(255, 255, 255), line_gap=8)

        p = out_dir / f"slide_{stage}.png"
        img.save(p)
        slides.append(p)
    return slides


def generate_post_slides_and_speech(gemini_keys, post: dict) -> tuple[list[tuple[str, str]], list[str]]:
    """Use Gemini to craft 3 complete, non-truncated slide bullets + 3 matching Tanglish speech parts."""
    fallback_slides = [
        ("URGENT EXAM ALERT", post["point1"]),
        ("ACTION ITEMS", post["point2"]),
        ("NEXT STEP & PREP", post["point3"]),
    ]
    fallback_speech = [
        f"Important Exam Alert! {post['title']}. {post['point1']}",
        f"{post['point2']}",
        f"{post['point3']} Full details link description and first comment la irukku, subscribe pannunga!",
    ]

    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    prompt = (
        "Convert this exam news post into 3 concise, complete slides for a 22-second Tanglish YouTube Short.\n"
        "Return EXACTLY 6 parts separated by '|||':\n"
        "S1_TEXT ||| S2_TEXT ||| S3_TEXT ||| SPEECH_1 ||| SPEECH_2 ||| SPEECH_3\n"
        "Rules:\n"
        "- S1_TEXT, S2_TEXT, S3_TEXT: Clean English bullet points (max 150 chars each, complete sentences, NO mid-word cuts).\n"
        "- SPEECH_1, SPEECH_2, SPEECH_3: Natural Tanglish (Tamil+English in simple Roman letters) matching each slide (~6s each). End SPEECH_3 with 'Link first comment la irukku, subscribe pannunga!'.\n\n"
        f"Title: {post['title']}\nContent: {post['raw_body'][:1200]}"
    )

    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={key}",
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
    f_title = get_font(34, bold=True)
    f_body = get_font(31, bold=True)
    f_cta = get_font(29, bold=True)

    slides = []
    title_lines = textwrap.wrap(post["title"], width=30)[:3]
    title_clean = "\n".join(title_lines)
    title_h = max(140, len(title_lines) * 44 + 44)
    title_top = 342
    title_bottom = title_top + title_h

    for i, (badge, body) in enumerate(slides_data):
        img, draw = create_base_canvas(badge)

        # Bold Amber/Gold Title Card
        draw.rounded_rectangle([56, title_top, 875, title_bottom], radius=20, fill=(245, 158, 11), outline=(253, 224, 71), width=2)
        cur_y = title_top + 22
        for line in title_lines:
            draw.text((82, cur_y), line, font=get_font(34, bold=True, text=line), fill=(24, 16, 4))
            cur_y += 44

        # Crisp White Content Card (auto-sized, high-contrast)
        body_top = title_bottom + 24
        body_lines = textwrap.wrap(body, width=33)
        body_h = max(240, len(body_lines) * 44 + 60)
        body_bottom = min(body_top + body_h, 1270)
        draw.rounded_rectangle([56, body_top, 875, body_bottom], radius=22, fill=(255, 255, 255), outline=(56, 189, 248), width=3)
        draw_wrapped(draw, body, 84, body_top + 30, max_chars=33, font=get_font(31, bold=True, text=body), fill=(15, 23, 42), line_gap=12)

        # Step indicator pill
        draw.rounded_rectangle([56, 1290, 875, 1348], radius=16, fill=(49, 46, 129), outline=(129, 140, 248), width=2)
        draw.text((82, 1304), f"Point {i + 1} of 3  •  Link in First Comment!", font=f_cta, fill=(224, 231, 255))

        p = out_dir / f"slide_post_{i}.png"
        img.save(p)
        slides.append(p)
    return slides


def generate_hook_and_shortcut(gemini_keys, pyq: dict) -> tuple[str, str]:
    """Ask Gemini only for a short dynamic hook banner and a 1-line Tanglish shortcut (never altering question/options/answer)."""
    fallback_hooks = [
        "90% ASPIRANTS FAIL THIS TRAP!",
        "MOST REPEATED CIVIL PYQ!",
        "ONLY 10% GET THIS RIGHT!",
        "5-SECOND EXAM HALL CHALLENGE!",
        "DON'T MISS THIS 2-MARK TRAP!",
    ]
    default_hook = fallback_hooks[pyq["id"] % len(fallback_hooks)]
    default_shortcut = "Indha standard concept exam-la romba mukkiyam, nalla note pannikonga."

    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    if not keys:
        return default_hook, default_shortcut

    prompt = (
        "Return TWO short lines separated by '|||' for a Civil Engineering YouTube Short:\n"
        "Line 1: A punchy 4-5 word ALL-CAPS hook banner (e.g. 'MOST REPEATED SSC-JE PYQ!' or 'ONLY 10% SOLVE THIS!').\n"
        "Line 2: A 1-sentence Tanglish (Tamil + English in simple Roman letters) exam-hall shortcut explaining why the answer is right.\n"
        "Output ONLY Line 1 ||| Line 2.\n\n"
        f"Question: {pyq['question']}\nCorrect Answer: {pyq['answer_label']}) {pyq['answer_text']}\n"
        f"Explanation: {pyq.get('explanation', '')[:200]}"
    )

    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key={key}",
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=25,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                if "|||" in txt:
                    h, s = [x.strip() for x in txt.split("|||", 1)]
                    return (h[:36] or default_hook), (s[:180] or default_shortcut)
        except Exception as e:
            print(f"[Hook/Shortcut fallback]: {e}")

    return default_hook, default_shortcut


def build_exact_tanglish_parts(pyq: dict, shortcut: str, subject_label: str = "Civil") -> tuple[str, str]:
    """Deterministic speech parts so spoken options, subject, and answer ALWAYS match the screen 100%."""
    opts = pyq["options"]
    p1 = (
        f"Indha {subject_label} question-ku 5 seconds la answer sollunga! "
        f"{pyq['question']} "
        f"Option A, {opts[0]['text']}. "
        f"Option B, {opts[1]['text']}. "
        f"Option C, {opts[2]['text']}. "
        f"Option D, {opts[3]['text']}. "
        f"Comment la unga answer podunga!"
    )
    p2 = (
        f"Correct answer Option {pyq['answer_label']}, {pyq['answer_text']}. "
        f"{shortcut} "
        f"More solved PYQs link description la irukku, subscribe pannunga!"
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


def synthesize_gemini_tts(gemini_keys, text: str, out_audio: Path) -> bool:
    keys = [gemini_keys] if isinstance(gemini_keys, str) else list(gemini_keys or [])
    for key in keys:
        if not key:
            continue
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent?key={key}",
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
            import base64
            part = r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]
            out_audio.write_bytes(base64.b64decode(part["data"]))
            return True
        except Exception as e:
            print(f"[Gemini TTS fallback]: {e}")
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


def build_video(slides: list[Path], durations: list[float], audio_path: Path, out_mp4: Path):
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as f:
        for slide, dur in zip(slides, durations):
            f.write(f"file '{slide.as_posix()}'\n")
            f.write(f"duration {dur:.2f}\n")
        f.write(f"file '{slides[-1].as_posix()}'\n")
        concat_file = Path(f.name)

    try:
        subprocess.run(
            [
                _get_ffmpeg_bin(), "-y",
                "-f", "concat", "-safe", "0", "-i", str(concat_file),
                "-i", str(audio_path),
                "-c:v", "libx264", "-r", "30", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "128k",
                "-shortest", str(out_mp4),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    finally:
        concat_file.unlink(missing_ok=True)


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


def crosspost_to_instagram_reels(cfg: dict, video_path: Path, caption: str):
    """Upload the rendered 9:16 MP4 directly to Instagram Reels via Meta Graph resumable upload."""
    ig_id = cfg.get("ig_user_id")
    token = cfg.get("ig_access_token")
    if not ig_id or not token:
        return
    try:
        import time
        file_size = video_path.stat().st_size
        init_res = requests.post(
            f"https://graph.facebook.com/v24.0/{ig_id}/media",
            data={
                "media_type": "REELS",
                "upload_type": "resumable",
                "caption": caption[:2100],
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

        for _ in range(18):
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
    yt_cfg["uploaded_keys"] = keys[-200:]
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
        if not features.check("raqm") and (has_tamil(txt) or any(has_tamil(o["text"]) for o in cleaned_opts)):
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
            hook_banner, shortcut_line = generate_hook_and_shortcut(cfg["gemini_api_keys"], pyq)
            slides = render_pyq_slides(pyq, tmp_dir, hook_text=hook_banner, badge_prefix=profile["badge"])
            q_speech, a_speech = build_exact_tanglish_parts(pyq, shortcut_line, subject_label=profile["subject_label"])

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
            build_video(slides, durations, audio_wav, out_mp4)

            key = f"q:{pyq['id']}"
            q_short = pyq["question"].rstrip("?.: ")
            if len(q_short) > 54:
                q_short = q_short[:51].rsplit(" ", 1)[0] + "..."
            title = f"{q_short} | {profile['subject_label']} PYQ #{pyq['id']} #Shorts"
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
                f"📱 Download App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile"
            )
            tg_target = profile["tg_channel"]
            wa_targets = profile["wa_targets"]
            wa_msg_tpl = (
                f"🎬 *{title}*\n\n"
                f"❓ {pyq['question']}\n\n"
                f"▶️ Watch & Solve in 5 Seconds: {{yt_url}}\n"
                f"🛒 Practice 4,400+ PYQs: {profile['store_url']}"
            )
        else:
            slides_data, speeches = generate_post_slides_and_speech(cfg["gemini_api_keys"], post)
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
            build_video(slides, seg_durs, audio_wav, out_mp4)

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
        yt_url = f"https://youtube.com/shorts/{video_id}"
        print(f"Uploaded YouTube Short: {yt_url}")
        post_youtube_comment(youtube, video_id, first_comment)
        crosspost_video_to_telegram(
            sb,
            tg_target,
            out_mp4,
            f"🎬 <b>{html.escape(title)}</b>\n\n▶️ Watch on YouTube: {yt_url}\n🛒 Practice More: {profile['store_url']}",
        )
        crosspost_to_whatsapp(cfg, wa_targets, wa_msg_tpl.replace("{yt_url}", yt_url))
        crosspost_to_instagram_reels(cfg, out_mp4, f"{title}\n\n{desc}")
        notify_telegram(cfg, f"🎬 <b>Auto YouTube Short Published!</b>\n\n📌 <b>{html.escape(title)}</b>\n🔗 {yt_url}")


if __name__ == "__main__":
    main()
