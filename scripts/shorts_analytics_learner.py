"""
Closed-Loop Shorts & Reels Analytics Learner for Mahesh IES Academy.

Fetches real performance metrics from:
  1. YouTube Data API v3 (views, likes, comments, duration, title, published_at)
  2. Instagram Graph API (Reels plays/views, reach, likes, comments, saved, shares)

Uses Gemini 2.5 Flash to extract winning hooks, topics, optimal durations, title rules,
and patterns to avoid, then:
  - Saves structured learnings to Supabase (`institute_settings.admin_dashboard_config.shorts_learnings`
    for `institute_id=10`) and local `shorts/learnings.json`
  - Sends an Admin Telegram Digest
  - Exposes `get_shorts_learnings_prompt(sb=None)` for automatic prompt injection into
    `yt_shorts_automation.py` and `yt_concept_shorts_automation.py`.

Usage:
  python scripts/shorts_analytics_learner.py
  python scripts/shorts_analytics_learner.py --dry-run
"""

import argparse
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

import requests
from dotenv import dotenv_values
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from supabase import create_client

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_LOCAL = ROOT_DIR / "next-app" / ".env.local"
LEARNINGS_PATH = ROOT_DIR / "shorts" / "learnings.json"
INSTITUTE_ID = 10


def _load_env_and_cfg() -> dict:
    """Load config via yt_shorts_automation.load_config() with standalone fallback."""
    try:
        from yt_shorts_automation import load_config

        cfg = load_config()
    except Exception:
        env = dotenv_values(ENV_LOCAL) if ENV_LOCAL.exists() else {}

        def _get(k: str) -> str:
            return os.environ.get(k) or env.get(k) or ""

        raw_keys = _get("GEMINI_API_KEYS") or _get("GEMINI_API_KEY")
        gemini_keys = [k.strip() for k in raw_keys.split(",") if k.strip()]
        cfg = {
            "supabase_url": _get("NEXT_PUBLIC_SUPABASE_URL"),
            "supabase_key": _get("SUPABASE_SERVICE_ROLE_KEY"),
            "gemini_api_keys": gemini_keys,
            "tg_token": _get("TELEGRAM_ADMIN_BOT_TOKEN"),
            "tg_chat": _get("TELEGRAM_ADMIN_CHAT_ID"),
        }

    env = dotenv_values(ENV_LOCAL) if ENV_LOCAL.exists() else {}
    cfg["ig_user_id"] = os.environ.get("IG_USER_ID") or env.get("IG_USER_ID") or ""
    cfg["ig_access_token"] = os.environ.get("IG_ACCESS_TOKEN") or env.get("IG_ACCESS_TOKEN") or ""
    return cfg


def _notify_telegram(cfg: dict, text: str) -> None:
    try:
        from yt_shorts_automation import notify_telegram

        notify_telegram(cfg, text)
    except Exception:
        token = cfg.get("tg_token", "")
        chat_id = cfg.get("tg_chat", "")
        if not token or not chat_id:
            return
        try:
            requests.post(
                f"https://api.telegram.org/bot{token}/sendMessage",
                json={"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True},
                timeout=15,
            )
        except Exception as e:
            print(f"[Telegram notify skipped]: {e}")


def _parse_iso_duration_sec(iso_dur: str) -> int:
    """Parse ISO 8601 duration like 'PT1M23S' or 'PT45S' into total seconds."""
    m = re.match(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$", iso_dur or "")
    if not m:
        return 0
    h = int(m.group(1) or 0)
    mins = int(m.group(2) or 0)
    secs = int(m.group(3) or 0)
    return h * 3600 + mins * 60 + secs


def _build_youtube_client():
    """Authorize YouTube Data API v3 using youtube_token.json or youtube_readonly_token.json."""
    candidates = [
        ROOT_DIR / "youtube_token.json",
        ROOT_DIR / "youtube_readonly_token.json",
    ]
    for path in candidates:
        if not path.exists():
            continue
        try:
            creds = Credentials.from_authorized_user_file(str(path))
            if creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
            if creds and creds.valid:
                return build("youtube", "v3", credentials=creds)
        except Exception as e:
            print(f"[YouTube auth warning ({path.name})]: {e}")
    return None


def fetch_youtube_shorts_metrics(max_videos: int = 30) -> list[dict]:
    """Fetch recent YouTube Shorts metrics from the authenticated channel."""
    youtube = _build_youtube_client()
    if not youtube:
        print("[YouTube] No valid OAuth token found; skipping YouTube metrics.")
        return []

    try:
        ch_resp = youtube.channels().list(part="contentDetails", mine=True).execute()
        items = ch_resp.get("items") or []
        if not items:
            print("[YouTube] No channel found for authenticated token.")
            return []
        uploads_id = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]

        pl_resp = youtube.playlistItems().list(
            part="contentDetails",
            playlistId=uploads_id,
            maxResults=min(max_videos, 50),
        ).execute()
        video_ids = [it["contentDetails"]["videoId"] for it in pl_resp.get("items", []) if it.get("contentDetails", {}).get("videoId")]
        if not video_ids:
            return []

        vid_resp = youtube.videos().list(
            part="snippet,contentDetails,statistics",
            id=",".join(video_ids),
        ).execute()

        shorts = []
        for v in vid_resp.get("items", []):
            snip = v.get("snippet", {})
            stats = v.get("statistics", {})
            dur_sec = _parse_iso_duration_sec(v.get("contentDetails", {}).get("duration", ""))
            title = snip.get("title", "")
            desc = snip.get("description", "")
            is_short = dur_sec <= 180 or "#shorts" in title.lower() or "#shorts" in desc.lower()
            if not is_short:
                continue

            views = int(stats.get("viewCount", 0) or 0)
            likes = int(stats.get("likeCount", 0) or 0)
            comments = int(stats.get("commentCount", 0) or 0)
            eng_rate = round(((likes + comments) / max(views, 1)) * 100, 2)
            shorts.append({
                "platform": "youtube",
                "id": v.get("id", ""),
                "title": title,
                "duration_sec": dur_sec,
                "views": views,
                "likes": likes,
                "comments": comments,
                "engagement_rate_pct": eng_rate,
                "published_at": snip.get("publishedAt", ""),
                "url": f"https://youtube.com/shorts/{v.get('id', '')}",
            })

        shorts.sort(key=lambda x: (x["views"], x["likes"]), reverse=True)
        return shorts
    except Exception as e:
        print(f"[YouTube metrics error]: {e}")
        return []


def fetch_instagram_reels_metrics(cfg: dict, max_reels: int = 25) -> list[dict]:
    """Fetch recent Instagram Reels metrics via Instagram Graph API."""
    ig_user_id = cfg.get("ig_user_id", "")
    ig_token = cfg.get("ig_access_token", "")
    if not ig_user_id or not ig_token:
        print("[Instagram] IG_USER_ID or IG_ACCESS_TOKEN missing; skipping IG Reels metrics.")
        return []

    try:
        r = requests.get(
            f"https://graph.facebook.com/v21.0/{ig_user_id}/media",
            params={
                "fields": "id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count",
                "limit": max_reels,
                "access_token": ig_token,
            },
            timeout=20,
        )
        if not r.ok:
            print(f"[Instagram media API error]: {r.status_code} {r.text[:200]}")
            return []

        reels = []
        for m in r.json().get("data", []):
            if m.get("media_product_type") != "REELS" and m.get("media_type") != "VIDEO":
                continue

            media_id = m["id"]
            views = 0
            reach = 0
            saved = 0
            shares = 0

            # Query insights; try newer 'views' metric first, fall back to 'plays'
            for metric_list in ("views,reach,saved,shares", "plays,reach,saved,shares"):
                ir = requests.get(
                    f"https://graph.facebook.com/v21.0/{media_id}/insights",
                    params={"metric": metric_list, "access_token": ig_token},
                    timeout=15,
                )
                if ir.ok:
                    for item in ir.json().get("data", []):
                        name = item.get("name", "")
                        val = (item.get("values") or [{}])[0].get("value", 0) or 0
                        if name in ("views", "plays"):
                            views = int(val)
                        elif name == "reach":
                            reach = int(val)
                        elif name == "saved":
                            saved = int(val)
                        elif name == "shares":
                            shares = int(val)
                    break

            likes = int(m.get("like_count", 0) or 0)
            comments = int(m.get("comments_count", 0) or 0)
            eng_rate = round(((likes + comments + saved + shares) / max(views or reach, 1)) * 100, 2)
            caption_first_line = (m.get("caption") or "").strip().splitlines()[0] if m.get("caption") else "(No caption)"
            reels.append({
                "platform": "instagram",
                "id": media_id,
                "title": caption_first_line[:100],
                "views": views,
                "reach": reach,
                "likes": likes,
                "comments": comments,
                "saved": saved,
                "shares": shares,
                "engagement_rate_pct": eng_rate,
                "published_at": m.get("timestamp", ""),
                "url": m.get("permalink", ""),
            })

        reels.sort(key=lambda x: (x["views"], x["likes"] + x["saved"] + x["shares"]), reverse=True)
        return reels
    except Exception as e:
        print(f"[Instagram metrics error]: {e}")
        return []


def _deterministic_fallback_learnings(yt_items: list[dict], ig_items: list[dict]) -> dict:
    """Fallback pattern summary if Gemini is unavailable or rate-limited."""
    top_yt = yt_items[:3]
    top_ig = ig_items[:3]
    top_titles = [x["title"] for x in (top_yt + top_ig) if x.get("title")]
    durs = [x["duration_sec"] for x in top_yt if x.get("duration_sec", 0) > 0]
    min_d = min(durs) if durs else 30
    max_d = max(durs) if durs else 90

    return {
        "winning_topics": top_titles[:3] or ["TNPSC AE Civil PYQs", "SSC-JE Quick Shortcuts", "IS Code Traps"],
        "winning_hooks": [
            "Start with a 90% fail exam trap or curiosity question in the first 2 seconds",
            "Highlight specific IS code numbers or unit traps in the title",
        ],
        "optimal_duration_sec": {
            "min": max(18, min_d),
            "max": min(150, max(45, max_d)),
            "reason": "Derived from top-performing video durations.",
        },
        "title_rules": [
            "Keep titles under 75 chars with 1-2 relevant emojis (❌ 🎯 🔥)",
            "Include exact exam/topic keyword + #Shorts",
        ],
        "avoid_patterns": [
            "Generic greetings like Vanakkam/Hello at the start",
            "Vague titles without the specific exam or technical concept",
        ],
        "next_video_ideas": [
            "Most Repeated IS 456 Concrete Grade & Cover Trap",
            "5-Second Shear Force & Bending Moment Sign Shortcut",
            "TNPSC AE Surveying Bearing Conversion Trap",
        ],
        "prompt_injection": (
            "- Open immediately in first 2s with a specific exam trap or curiosity hook (zero greetings).\n"
            "- Include exact IS code, formula, or exam keyword in the title (<=75 chars + 1-2 emojis + #Shorts).\n"
            "- Keep Tanglish crisp: Tamil words in Tamil Unicode script, technical terms in English."
        ),
        "summary": (
            f"Analyzed {len(yt_items)} YouTube Shorts and {len(ig_items)} Instagram Reels using statistical fallback."
        ),
    }


def analyze_performance_with_gemini(gemini_keys: list[str], yt_items: list[dict], ig_items: list[dict]) -> dict:
    """Ask Gemini 2.5 Flash to extract actionable content & hook learnings from real YT + IG data."""
    if not yt_items and not ig_items:
        return _deterministic_fallback_learnings([], [])

    yt_top = yt_items[:10]
    yt_low = yt_items[-5:] if len(yt_items) > 10 else []
    ig_top = ig_items[:10]
    ig_low = ig_items[-5:] if len(ig_items) > 10 else []

    prompt = (
        "You are a YouTube Shorts & Instagram Reels growth strategist for Mahesh IES Academy "
        "(TNPSC AE, GATE, SSC-JE Civil/Mech/EEE & Indian History/Polity coaching in Tanglish).\n"
        "Analyze the real performance data below and extract concrete rules to improve our NEXT automated Shorts & Reels.\n\n"
        f"YOUTUBE SHORTS TOP PERFORMERS ({len(yt_top)}):\n{json.dumps(yt_top, ensure_ascii=False, indent=2)}\n\n"
        f"YOUTUBE SHORTS LOWEST PERFORMERS ({len(yt_low)}):\n{json.dumps(yt_low, ensure_ascii=False, indent=2)}\n\n"
        f"INSTAGRAM REELS TOP PERFORMERS ({len(ig_top)}):\n{json.dumps(ig_top, ensure_ascii=False, indent=2)}\n\n"
        f"INSTAGRAM REELS LOWEST PERFORMERS ({len(ig_low)}):\n{json.dumps(ig_low, ensure_ascii=False, indent=2)}\n\n"
        "Return ONLY valid JSON (no markdown fences) with this exact schema:\n"
        "{\n"
        '  "winning_topics": ["3-5 specific topics/subjects getting highest views & saves"],\n'
        '  "winning_hooks": ["3-5 opening hook patterns that maximize retention"],\n'
        '  "optimal_duration_sec": {"min": 25, "max": 90, "reason": "short reason"},\n'
        '  "title_rules": ["3-4 specific title/caption rules based on winners vs losers"],\n'
        '  "avoid_patterns": ["2-3 specific patterns from low performers to avoid"],\n'
        '  "next_video_ideas": ["3 specific high-potential Short/Reel topics to generate next"],\n'
        '  "prompt_injection": "4-5 ultra-concise bullet lines (<550 chars total) ready to paste into a script/title generator prompt",\n'
        '  "summary": "2-sentence executive summary of what is working best right now"\n'
        "}"
    )

    for key in gemini_keys or []:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.3, "maxOutputTokens": 2048, "responseMimeType": "application/json"},
                },
                timeout=35,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                raw = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.MULTILINE).strip()
                parsed = json.loads(raw)
                if isinstance(parsed, dict) and parsed.get("prompt_injection"):
                    return parsed
        except Exception as e:
            print(f"[Gemini analysis warning]: {e}")

    return _deterministic_fallback_learnings(yt_items, ig_items)


def save_learnings(sb, payload: dict) -> None:
    """Persist learnings locally to shorts/learnings.json and to Supabase institute_settings."""
    LEARNINGS_PATH.parent.mkdir(parents=True, exist_ok=True)
    LEARNINGS_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[Saved local]: {LEARNINGS_PATH}")

    if not sb:
        return
    try:
        res = (
            sb.table("institute_settings")
            .select("admin_dashboard_config")
            .eq("institute_id", INSTITUTE_ID)
            .limit(1)
            .execute()
        )
        existing_cfg = {}
        if res.data and isinstance(res.data[0].get("admin_dashboard_config"), dict):
            existing_cfg = dict(res.data[0]["admin_dashboard_config"])

        existing_cfg["shorts_learnings"] = payload
        sb.table("institute_settings").update({"admin_dashboard_config": existing_cfg}).eq("institute_id", INSTITUTE_ID).execute()
        print(f"[Saved Supabase]: institute_settings.admin_dashboard_config.shorts_learnings (institute_id={INSTITUTE_ID})")
    except Exception as e:
        print(f"[Supabase save warning]: {e}")


def get_shorts_learnings_prompt(sb=None) -> str:
    """
    Return a concise prompt block of data-driven Shorts & Reels learnings.
    Safe to call from generation scripts; returns '' on any error or missing data.
    """
    data = None
    if sb is not None:
        try:
            res = (
                sb.table("institute_settings")
                .select("admin_dashboard_config")
                .eq("institute_id", INSTITUTE_ID)
                .limit(1)
                .execute()
            )
            if res.data:
                cfg = res.data[0].get("admin_dashboard_config") or {}
                data = cfg.get("shorts_learnings")
        except Exception:
            data = None

    if not data and LEARNINGS_PATH.exists():
        try:
            data = json.loads(LEARNINGS_PATH.read_text(encoding="utf-8"))
        except Exception:
            data = None

    if not isinstance(data, dict):
        return ""

    learnings = data.get("learnings") or {}
    injection = (learnings.get("prompt_injection") or "").strip()
    if not injection:
        return ""

    return (
        "\n\nDATA-DRIVEN LEARNINGS FROM PAST SHORTS & REELS (apply these to maximize views & retention):\n"
        f"{injection}\n"
    )


def build_telegram_digest(payload: dict, yt_items: list[dict], ig_items: list[dict]) -> str:
    """Format a clean HTML Telegram Admin Digest."""
    learnings = payload.get("learnings", {})
    top_yt = yt_items[0] if yt_items else None
    top_ig = ig_items[0] if ig_items else None

    lines = [
        "📊 <b>Shorts &amp; Reels Learning Agent Digest</b>",
        f"<i>{learnings.get('summary', '')}</i>",
        "",
        f"📺 <b>YouTube Shorts analyzed:</b> {len(yt_items)}",
    ]
    if top_yt:
        lines.append(
            f"   🏆 Top: <a href='{top_yt['url']}'>{top_yt['title'][:55]}</a> — "
            f"<b>{top_yt['views']}</b> views, {top_yt['likes']} likes ({top_yt['duration_sec']}s)"
        )

    lines.append(f"📱 <b>Instagram Reels analyzed:</b> {len(ig_items)}")
    if top_ig:
        lines.append(
            f"   🏆 Top: <a href='{top_ig['url']}'>{top_ig['title'][:55]}</a> — "
            f"<b>{top_ig['views']}</b> plays, {top_ig['likes']} likes, {top_ig['saved']} saves"
        )

    opt = learnings.get("optimal_duration_sec") or {}
    if opt:
        lines.append(f"\n⏱ <b>Optimal Duration:</b> {opt.get('min', '?')}s – {opt.get('max', '?')}s")

    hooks = learnings.get("winning_hooks") or []
    if hooks:
        lines.append("\n🪝 <b>Winning Hooks:</b>\n" + "\n".join(f"• {h}" for h in hooks[:3]))

    ideas = learnings.get("next_video_ideas") or []
    if ideas:
        lines.append("\n💡 <b>Next Recommended Topics:</b>\n" + "\n".join(f"• {i}" for i in ideas[:3]))

    lines.append("\n✅ <i>Auto-injected into next Shorts &amp; Concept Reels prompts.</i>")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Analyze YouTube Shorts & Instagram Reels performance and update prompt learnings.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch & analyze without writing to Supabase or sending Telegram.")
    args = parser.parse_args()

    cfg = _load_env_and_cfg()
    yt_items = fetch_youtube_shorts_metrics(max_videos=30)
    ig_items = fetch_instagram_reels_metrics(cfg, max_reels=25)
    print(f"[Metrics fetched] YouTube Shorts: {len(yt_items)} | Instagram Reels: {len(ig_items)}")

    learnings = analyze_performance_with_gemini(cfg.get("gemini_api_keys", []), yt_items, ig_items)
    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "counts": {"youtube_shorts": len(yt_items), "instagram_reels": len(ig_items)},
        "top_youtube": yt_items[:5],
        "top_instagram": ig_items[:5],
        "learnings": learnings,
    }

    digest = build_telegram_digest(payload, yt_items, ig_items)
    if args.dry_run:
        print("\n--- DRY RUN LEARNINGS JSON ---")
        print(json.dumps(payload["learnings"], ensure_ascii=False, indent=2))
        print("\n--- DRY RUN TELEGRAM DIGEST ---")
        print(digest)
        return

    sb = None
    if cfg.get("supabase_url") and cfg.get("supabase_key"):
        sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    save_learnings(sb, payload)
    _notify_telegram(cfg, digest)
    print("[Done] Shorts & Reels learnings updated and Telegram digest sent.")


if __name__ == "__main__":
    main()
