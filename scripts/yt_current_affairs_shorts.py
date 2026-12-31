"""
Automated Daily Current Affairs YouTube Shorts Generator & Uploader for Mahesh IES Academy.

Completely separate from `yt_shorts_automation.py` (MCQs) and `yt_concept_shorts_automation.py` (Concepts).
Reads today's Current Affairs from Supabase `daily_scheduled_content` (`type = 'current_affairs'`),
or falls back to live Google News RSS (India Nation/Business/Science) if not yet generated.

Generates a 1080x1920 (9:16) 5-slide Tanglish News Briefing Short (~50s):
  - Slide 1: Today's Top Headlines Hook
  - Slides 2-4: Top 3 Exam-Relevant News (What Happened + Exam Angle)
  - Slide 5: Rapid-Fire Current Affairs Quiz + App CTA

Usage:
  python scripts/yt_current_affairs_shorts.py --privacy public
  python scripts/yt_current_affairs_shorts.py --date 2026-12-31 --dry-run
"""

import argparse
import asyncio
import html
import json
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from supabase import create_client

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

IST = timezone(timedelta(hours=5, minutes=30))

RSS_FEEDS = [
    "https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en",
    "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en",
    "https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-IN&gl=IN&ceid=IN:en",
]

CA_STORE_URL = "https://maheshiesacademy.edustacks.co.in/store/product/84"
CA_TG_CHANNELS = ["@maheshiesacademy", "@tnpsc_group4exam"]
CA_WA_TARGETS = [
    "120363183930160697@newsletter",
    "120363319041451345@g.us",
]
CA_TAGS = [
    "Shorts",
    "Current Affairs",
    "Daily Current Affairs",
    "TNPSC",
    "SSC",
    "RRB",
    "Tanglish",
    "Mahesh IES Academy",
]


def get_today_ist() -> str:
    return datetime.now(IST).strftime("%Y-%m-%d")


def format_date_badge(iso_date: str) -> str:
    try:
        dt = datetime.strptime(iso_date, "%Y-%m-%d")
        return dt.strftime("%d %b").upper()
    except Exception:
        return "TODAY"


def fetch_app_current_affairs(sb, target_date: str) -> list[str]:
    """Fetch Current Affairs points from Supabase `daily_scheduled_content`."""
    try:
        res = (
            sb.table("daily_scheduled_content")
            .select("id,title,summary,content_data,publish_date")
            .eq("type", "current_affairs")
            .eq("publish_date", target_date)
            .order("id", desc=True)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if rows:
            cdata = rows[0].get("content_data") or {}
            pts = cdata.get("points") or []
            if isinstance(pts, list) and len(pts) >= 2:
                print(f"[CA Source] Loaded {len(pts)} points from Supabase daily_scheduled_content ({target_date}).")
                return [clean_text(str(p)) for p in pts if str(p).strip()]
    except Exception as e:
        print(f"[CA DB Warn]: {e}")
    return []


def fetch_google_news_rss(limit: int = 30) -> list[str]:
    """Fallback: fetch top India Nation/Business/Science headlines from Google News RSS."""
    headlines = []
    seen = set()
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
    for url in RSS_FEEDS:
        try:
            r = requests.get(url, headers=headers, timeout=15)
            if r.status_code != 200:
                continue
            root = ET.fromstring(r.text)
            for item in root.findall(".//item"):
                title_el = item.find("title")
                if title_el is None or not title_el.text:
                    continue
                t = re.sub(r"\s*-\s*[^-]+$", "", title_el.text).strip()
                if t and t not in seen:
                    seen.add(t)
                    headlines.append(t)
                    if len(headlines) >= limit:
                        return headlines
        except Exception as e:
            print(f"[CA RSS Warn] {url}: {e}")
    print(f"[CA Source] Loaded {len(headlines)} live headlines from Google News RSS.")
    return headlines


def generate_ca_storyboard(gemini_keys, source_items: list[str], target_date: str) -> dict:
    """Use Gemini to turn today's news into a 5-slide Tanglish Current Affairs Short."""
    date_badge = format_date_badge(target_date)
    joined_news = "\n".join(f"{i+1}. {item}" for i, item in enumerate(source_items[:25]))

    prompt = (
        f"You are an expert TNPSC, SSC, RRB & UPSC Current Affairs faculty creating a fast-paced "
        f"50-second Daily Current Affairs YouTube Short in Tanglish (natural spoken Tamil + English key terms) "
        f"for Mahesh IES Academy.\n"
        f"Date: {date_badge} ({target_date})\n\n"
        f"Source News / Points:\n{joined_news}\n\n"
        "Select the TOP 3 most exam-relevant National, Science/ISRO, Economy, Awards, or Tamil Nadu items "
        "(skip politics/crime/gossip) and return ONLY valid JSON (no markdown fences) with this exact structure:\n"
        "{\n"
        f'  "viral_title": "📰 {date_badge} Current Affairs 🔥 <catchy 2-4 word hook> #Shorts",\n'
        '  "slides": [\n'
        '    {\n'
        f'      "stage": "{date_badge} • TOP NEWS",\n'
        '      "headline": "Today\'s Top 3 Exam Updates (max 50 chars)",\n'
        '      "subhead": "TNPSC • SSC • RRB • Banking Special",\n'
        '      "cards": [\n'
        '        {"icon": "🔥", "title": "Biggest Update", "body": "Crisp 1-line teaser of News #1 (max 75 chars)"},\n'
        '        {"icon": "🚀", "title": "Also Covered", "body": "Crisp 1-line teaser of News #2 & #3 (max 75 chars)"}\n'
        '      ],\n'
        '      "caption": "50 Seconds Daily Current Affairs in Tanglish!",\n'
        '      "speech": "Hook-first Tanglish intro starting IMMEDIATELY with today\'s biggest exam headline (ZERO greetings like Vanakkam/Hello/Welcome) (16-22 words, no markdown)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "NEWS #1",\n'
        '      "headline": "Short News #1 Title (max 52 chars)",\n'
        '      "subhead": "Category e.g. National / ISRO / Scheme",\n'
        '      "cards": [\n'
        '        {"icon": "📰", "title": "What Happened", "body": "Exact factual summary (max 82 chars)"},\n'
        '        {"icon": "🎯", "title": "Exam Angle", "body": "Ministry / Org / Static GK fact (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Key 1-line takeaway for News #1 (max 72 chars)",\n'
        '      "speech": "Clear Tanglish explanation of News #1 and why exam asks this (22-28 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "NEWS #2",\n'
        '      "headline": "Short News #2 Title (max 52 chars)",\n'
        '      "subhead": "Category e.g. Economy / Science / TN",\n'
        '      "cards": [\n'
        '        {"icon": "📰", "title": "What Happened", "body": "Exact factual summary (max 82 chars)"},\n'
        '        {"icon": "🎯", "title": "Exam Angle", "body": "Key number / Index / Award fact (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Key 1-line takeaway for News #2 (max 72 chars)",\n'
        '      "speech": "Clear Tanglish explanation of News #2 with exam point (22-28 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "NEWS #3",\n'
        '      "headline": "Short News #3 Title (max 52 chars)",\n'
        '      "subhead": "Category e.g. Defence / Sports / International",\n'
        '      "cards": [\n'
        '        {"icon": "📰", "title": "What Happened", "body": "Exact factual summary (max 82 chars)"},\n'
        '        {"icon": "🎯", "title": "Exam Angle", "body": "Key name / Place / Year fact (max 82 chars)"}\n'
        '      ],\n'
        '      "caption": "Key 1-line takeaway for News #3 (max 72 chars)",\n'
        '      "speech": "Clear Tanglish explanation of News #3 with exam point (22-28 words)"\n'
        '    },\n'
        '    {\n'
        '      "stage": "QUIZ & CTA",\n'
        '      "headline": "Today\'s Quick Question! 🧠",\n'
        '      "subhead": "Comment Your Answer Below 👇",\n'
        '      "cards": [\n'
        '        {"icon": "❓", "title": "Rapid Fire Question", "body": "1 crisp question from News #1/#2/#3 (max 85 chars)"},\n'
        '        {"icon": "📱", "title": "Daily CA Quiz & PDF", "body": "Practice free daily in Mahesh IES Academy App!"}\n'
        '      ],\n'
        '      "caption": "Subscribe for Daily 7:30 AM Current Affairs!",\n'
        '      "speech": "Tanglish closing: ask viewers to comment answer to the question and subscribe for daily current affairs (18-24 words)"\n'
        '    }\n'
        '  ]\n'
        '}\n'
        "Rules:\n"
        "- Never put markdown (*, **, #) inside card texts or speech.\n"
        "- CRITICAL HOOK RULE: Slide 1 `speech` MUST start immediately with today's biggest news hook in the first 2 seconds. NEVER start with 'வணக்கம்', 'Hello', or 'Welcome'.\n"
        "- CRITICAL TTS RULE: Every Tamil word in `speech` MUST be written in Tamil Unicode script "
        "(e.g. 'இன்னைக்கு முக்கியமான 3 Current Affairs பாக்கலாம்', 'exam-ல கேக்க வாய்ப்பு இருக்கு'). "
        "NEVER write Tamil words in Roman/English letters (NEVER write 'indha', 'pannunga', 'irukku', 'pakalam', 'sollunga'). "
        "Only English nouns, acronyms, and numbers should be in English letters.\n"
    )

    keys = gemini_keys if isinstance(gemini_keys, list) else ([gemini_keys] if gemini_keys else [])
    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.5, "maxOutputTokens": 4096, "responseMimeType": "application/json"},
                },
                timeout=30,
            )
            if r.status_code == 200:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                data = json.loads(raw)
                if isinstance(data.get("slides"), list) and len(data["slides"]) == 5:
                    title = clean_text(data.get("viral_title", ""))
                    if "#shorts" not in title.lower():
                        title = f"{title[:82].strip()} #Shorts"
                    data["viral_title"] = title[:95]
                    return data
            elif r.status_code in (429, 403):
                continue
        except Exception as e:
            print(f"[CA Gemini Warn]: {e}")

    # Deterministic fallback
    p1 = (source_items[0] if len(source_items) > 0 else "National Governance & Policy Update")[:78]
    p2 = (source_items[1] if len(source_items) > 1 else "Indian Economy & RBI Update")[:78]
    p3 = (source_items[2] if len(source_items) > 2 else "Science, Space & Defence Update")[:78]
    return {
        "viral_title": f"📰 {date_badge} Daily Current Affairs 🔥 Top 3 Exam Updates #Shorts",
        "slides": [
            {
                "stage": f"{date_badge} • TOP NEWS",
                "headline": "Today's Top 3 Exam Updates",
                "subhead": "TNPSC • SSC • RRB • Banking Special",
                "cards": [
                    {"icon": "🔥", "title": "Headline #1", "body": p1},
                    {"icon": "🚀", "title": "Also Today", "body": p2},
                ],
                "caption": "50 Seconds Daily Current Affairs in Tanglish!",
                "speech": f"{date_badge} முக்கிய Current Affairs! {p1[:45]} — இது உள்பட top 3 exam updates-ஐ 50 seconds-ல பாக்கலாம்!",
            },
            {
                "stage": "NEWS #1",
                "headline": p1[:50],
                "subhead": "National & Governance",
                "cards": [
                    {"icon": "📰", "title": "Key Update", "body": p1},
                    {"icon": "🎯", "title": "Exam Focus", "body": "Note the ministry, scheme name & launch date for prelims."},
                ],
                "caption": "Important for TNPSC & SSC Prelims!",
                "speech": f"முதல் முக்கிய செய்தி: {p1}. இதோட ministry மற்றும் key facts-ஐ note பண்ணிக்கோங்க.",
            },
            {
                "stage": "NEWS #2",
                "headline": p2[:50],
                "subhead": "Economy & Reports",
                "cards": [
                    {"icon": "📰", "title": "Key Update", "body": p2},
                    {"icon": "🎯", "title": "Exam Focus", "body": "Remember key numbers, rankings, and releasing agency."},
                ],
                "caption": "High-yield Banking & SSC point!",
                "speech": f"இரண்டாவது செய்தி: {p2}. இதுல வர numbers மற்றும் agency name exam-ல கேக்க வாய்ப்பு இருக்கு.",
            },
            {
                "stage": "NEWS #3",
                "headline": p3[:50],
                "subhead": "Science & Defence",
                "cards": [
                    {"icon": "📰", "title": "Key Update", "body": p3},
                    {"icon": "🎯", "title": "Exam Focus", "body": "Check organization, location, and static GK connection."},
                ],
                "caption": "Must-know Science & Tech highlight!",
                "speech": f"மூன்றாவது செய்தி: {p3}. இந்த update-ஐ மறக்காம revise பண்ணுங்க.",
            },
            {
                "stage": "QUIZ & CTA",
                "headline": "Daily CA Practice Quiz! 🧠",
                "subhead": "Test Yourself in Our App 👇",
                "cards": [
                    {"icon": "❓", "title": "Quick Question", "body": "Which of today's 3 updates is most likely in your next exam?"},
                    {"icon": "📱", "title": "Daily CA Quiz & PDF", "body": "Practice free daily in Mahesh IES Academy App!"},
                ],
                "caption": "Subscribe for Daily 7:30 AM Current Affairs!",
                "speech": "தினமும் காலை Current Affairs video-க்கு நம்ம channel-ஐ subscribe பண்ணுங்க. App-ல free quiz practice பண்ணுங்க!",
            },
        ],
    }


def _wrap_ca_html(inner_html: str) -> str:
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
    background: radial-gradient(circle at 20% 12%, #7f1d1d 0%, #0f172a 45%, #070b14 100%);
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
  .top-bar {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }}
  .brand-pill {{
    background: rgba(15, 23, 42, 0.92);
    border: 2px solid rgba(248, 113, 113, 0.7);
    border-radius: 999px;
    padding: 12px 24px;
    font-size: 24px;
    font-weight: 900;
    color: #f8fafc;
  }}
  .stage-pill {{
    background: linear-gradient(135deg, #dc2626, #f59e0b);
    border-radius: 999px;
    padding: 12px 26px;
    font-size: 24px;
    font-weight: 900;
    letter-spacing: 0.8px;
    color: #ffffff;
    box-shadow: 0 8px 24px rgba(220,38,38,0.4);
  }}
  .live-tag {{
    margin-top: 20px;
    background: rgba(220, 38, 38, 0.25);
    border: 2px solid rgba(248, 113, 113, 0.7);
    color: #fde047;
    padding: 12px 22px;
    border-radius: 16px;
    font-size: 27px;
    font-weight: 900;
    letter-spacing: 0.6px;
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
    border-left: 10px solid #ef4444;
    border-radius: 28px;
    padding: 36px 34px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
  }}
  .glass-card.gold {{
    border-left-color: #facc15;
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
    color: #b91c1c;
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
    width: 40px;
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
    {inner_html}
  </div>
</body>
</html>"""


def render_ca_slides(date_badge: str, storyboard: dict, out_dir: Path) -> list[Path]:
    html_list = []
    paths = []
    slides = storyboard["slides"]

    for idx, s in enumerate(slides):
        cards = s.get("cards", [])
        cards_html = ""
        for ci, c in enumerate(cards[:2]):
            cls = "glass-card gold" if ci == 1 else "glass-card"
            icon = html.escape(c.get("icon", "📰"))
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
          <div class="live-tag">📰 {html.escape(date_badge)} CURRENT AFFAIRS • TANGLISH</div>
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
            <span class="footer-sub">Daily CA Quiz &amp; PYQs</span>
          </div>
          <div class="progress-dots">{dots_html}</div>
        </div>
        """
        html_list.append(_wrap_ca_html(inner))
        paths.append(out_dir / f"ca_slide_{idx+1}.png")

    render_html_slides(html_list, paths)
    return paths


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", type=str, default="", help="Target YYYY-MM-DD (defaults to today IST)")
    parser.add_argument("--privacy", choices=["public", "unlisted", "private"], default="public")
    parser.add_argument("--force", action="store_true", help="Ignore deduplication for target date")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    target_date = args.date.strip() or get_today_ist()
    key = f"ca:{target_date}"

    cfg = load_config()
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    uploaded = fetch_already_uploaded(sb)

    if not args.dry_run and not args.force and key in uploaded:
        print(f"[Current Affairs Short] Already uploaded for {target_date} ({key}). Skipping.")
        return

    source_items = fetch_app_current_affairs(sb, target_date)
    if not source_items:
        source_items = fetch_google_news_rss()

    if not source_items:
        print("[Current Affairs Short] No news items found. Aborting.")
        return

    storyboard = generate_ca_storyboard(cfg["gemini_api_keys"], source_items, target_date)
    title = storyboard["viral_title"]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        slides = render_ca_slides(format_date_badge(target_date), storyboard, tmp_dir)

        seg_files = []
        seg_durs = []
        for idx, s in enumerate(storyboard["slides"]):
            speech = s["speech"]
            sw, sm = tmp_dir / f"ca_s{idx}.wav", tmp_dir / f"ca_s{idx}.mp3"
            if synthesize_gemini_tts(cfg["gemini_api_keys"], speech, sw):
                sf = sw
            else:
                asyncio.run(synthesize_tts(speech, sm))
                sf = sm
            seg_files.append(sf)
            seg_durs.append(get_audio_duration(sf))

        seg_durs[-1] += 0.45

        audio_wav = tmp_dir / "ca_voice.wav"
        ffmpeg = _get_ffmpeg_bin()
        subprocess.run(
            [
                ffmpeg, "-y",
                "-i", str(seg_files[0]), "-i", str(seg_files[1]),
                "-i", str(seg_files[2]), "-i", str(seg_files[3]),
                "-i", str(seg_files[4]),
                "-filter_complex",
                "[0:a]aresample=24000,aformat=channel_layouts=mono[a0];"
                "[1:a]aresample=24000,aformat=channel_layouts=mono[a1];"
                "[2:a]aresample=24000,aformat=channel_layouts=mono[a2];"
                "[3:a]aresample=24000,aformat=channel_layouts=mono[a3];"
                "[4:a]aresample=24000,aformat=channel_layouts=mono[a4];"
                "[a0][a1][a2][a3][a4]concat=n=5:v=0:a=1[fg];"
                "aevalsrc='0.020*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d=95[bgm];"
                "[fg][bgm]amix=inputs=2:duration=first:dropout_transition=0[out]",
                "-map", "[out]", str(audio_wav),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )

        out_mp4 = tmp_dir / "ca_short.mp4"
        build_video(slides, seg_durs, audio_wav, out_mp4)

        date_badge = format_date_badge(target_date)
        ca_page_url = f"https://maheshiesacademy.edustacks.co.in/current-affairs/daily/{target_date}"
        desc = (
            f"📰 Daily Current Affairs ({date_badge}) in Tanglish — Mahesh IES Academy\n\n"
            f"🎯 Useful for TNPSC Group 1/2/4, AE, SSC, RRB & UPSC Exams!\n\n"
            f"📖 Read Full Notes & Daily Quiz: {ca_page_url}\n"
            f"📱 Practice Free Daily CA Quiz in App:\n"
            f"👉 https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
            f"🛒 Courses & Test Series: {CA_STORE_URL}\n"
            f"✈️ Telegram: https://t.me/maheshiesacademy\n\n"
            f"#Shorts #CurrentAffairs #DailyCurrentAffairs #TNPSC #SSC #RRB #Tanglish #MaheshIESAcademy"
        )
        first_comment = (
            f"📖 Read Today's Full Current Affairs & Quiz:\n"
            f"👉 {ca_page_url}\n"
            f"📱 Download App: https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile\n"
            f"💬 Comment your answer to Slide 5's question!"
        )

        if args.dry_run:
            print(f"[DRY RUN] Rendered Current Affairs Short ({out_mp4.stat().st_size} bytes): {title}")
            return

        youtube = get_youtube_service()
        video_id = upload_short(youtube, out_mp4, title, desc, CA_TAGS, args.privacy)
        record_uploaded(sb, key, video_id)
        try:
            sres = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
            dash = (sres.data or {}).get("admin_dashboard_config") or {}
            yt_cfg = dash.get("yt_shorts_config") or {}
            ca_vids = yt_cfg.get("ca_videos") or {}
            ca_vids[target_date] = video_id
            yt_cfg["ca_videos"] = dict(list(ca_vids.items())[-90:])
            dash["yt_shorts_config"] = yt_cfg
            sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()
        except Exception as e:
            print(f"[CA Video Map Warn]: {e}")
        yt_url = f"https://youtube.com/shorts/{video_id}"
        print(f"Uploaded Current Affairs Short: {yt_url}")

        post_youtube_comment(youtube, video_id, first_comment)
        for tg_ch in CA_TG_CHANNELS:
            crosspost_video_to_telegram(
                sb,
                tg_ch,
                out_mp4,
                f"📰 <b>{html.escape(title)}</b>\n\n▶️ Watch 50s CA Briefing: {yt_url}\n📖 Read Full Notes &amp; Quiz: {ca_page_url}",
            )

        wa_msg = (
            f"📰 *{title}*\n\n"
            f"▶️ Watch 50-Sec Tanglish Current Affairs: {yt_url}\n"
            f"📖 Read Full Notes & Daily Quiz: {ca_page_url}"
        )
        crosspost_to_whatsapp(cfg, CA_WA_TARGETS, wa_msg)
        crosspost_to_instagram_reels(cfg, out_mp4, f"{title}\n\n{desc}")
        notify_telegram(cfg, f"📰 <b>Daily Current Affairs Short Published!</b>\n\n📌 <b>{html.escape(title)}</b>\n🔗 {yt_url}")


if __name__ == "__main__":
    main()
