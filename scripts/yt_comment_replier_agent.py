"""
Agent #35: YouTube Comment Auto-Replier Agent for Mahesh IES Academy.

Scans recent channel Shorts/videos for unanswered student comments (A/B/C/D quiz
answers, doubts, appreciation) and posts helpful Tanglish/English replies with
a soft CTA to Free Study Materials / Store.

Usage:
  python scripts/yt_comment_replier_agent.py
  python scripts/yt_comment_replier_agent.py --dry-run
"""

import argparse
import re
import sys
from pathlib import Path

import requests
from supabase import create_client

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from yt_shorts_automation import get_youtube_service, load_config, notify_telegram

FREE_MATERIAL_URL = "https://maheshiesacademy.edustacks.co.in/free-study-material?utm_source=yt_comment"
STORE_URL = "https://maheshiesacademy.edustacks.co.in/store"


def extract_option_guess(comment_text: str) -> str | None:
    """Detect if a student's comment is an MCQ option answer (A/B/C/D)."""
    txt = comment_text.strip()
    if len(txt) > 30:
        return None
    m = re.match(r"^(?:option|opt|ans(?:wer)?|my ans(?:wer)?\s*(?:is)?)?[\s:=-]*([A-D])\b[).!]*$", txt, re.IGNORECASE)
    return m.group(1).upper() if m else None


def parse_answer_from_description(desc: str) -> dict | None:
    """Fallback: extract '✅ Answer: B) ...' from MCQ Short description."""
    m = re.search(r"Answer:\s*([A-D])\)?\s*([^\n]*)", desc or "", re.IGNORECASE)
    if not m:
        return None
    return {"answer": m.group(1).upper(), "answer_text": m.group(2).strip()[:80], "question": ""}


def generate_comment_reply(gemini_keys, video_title: str, commenter: str, comment_text: str, answer_info: dict | None = None) -> str:
    guess = extract_option_guess(comment_text)
    correct = (answer_info or {}).get("answer", "").upper()
    correct_txt = (answer_info or {}).get("answer_text", "")

    if guess and correct in ("A", "B", "C", "D"):
        if guess == correct:
            detail = f" ({correct_txt})" if correct_txt else ""
            return (
                f"Spot on, {commenter}! 🎯 Option {correct}{detail} is 100% correct! "
                f"Keep practicing Free PYQ & Formula PDFs: {FREE_MATERIAL_URL}"
            )[:260]
        detail = f" ({correct_txt})" if correct_txt else ""
        return (
            f"Good try, {commenter}! 👍 The correct answer is Option {correct}{detail} ✅ "
            f"Grab Free Formula & PYQ PDFs: {FREE_MATERIAL_URL}"
        )[:260]

    ans_ctx = f"Known Correct Answer: Option {correct} {correct_txt}\n" if correct else ""
    prompt = (
        f"You are Mahesh IES Academy's friendly mentor replying to a student's YouTube Short comment.\n"
        f"Video Title: {video_title}\n"
        f"{ans_ctx}"
        f"Student ({commenter}) wrote: {comment_text}\n\n"
        "Write a short, warm, encouraging reply (max 210 chars, plain text, no markdown):\n"
        "- If they asked a technical/exam doubt, give a crisp 1-line helpful answer.\n"
        "- Include this exact link at the end: https://maheshiesacademy.edustacks.co.in/free-study-material\n"
    )
    keys = gemini_keys if isinstance(gemini_keys, list) else ([gemini_keys] if gemini_keys else [])
    for key in keys:
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={key}",
                json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.5}},
                timeout=20,
            )
            if r.status_code == 200:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                txt = re.sub(r"[*_`#]", "", txt).strip()
                if txt:
                    return txt[:260]
        except Exception:
            continue
    return (
        f"Thanks for watching, {commenter}! Keep practicing daily 💪 "
        f"Free Formula & PYQ PDFs: {FREE_MATERIAL_URL}"
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-replies", type=int, default=8)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    cfg = load_config()
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    youtube = get_youtube_service()

    ch_res = youtube.channels().list(part="id,contentDetails", mine=True).execute()
    items = ch_res.get("items") or []
    if not items:
        print("[Comment Replier] No YouTube channel found.")
        return

    my_channel_id = items[0]["id"]
    uploads_pl = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]

    pl_res = youtube.playlistItems().list(part="snippet", playlistId=uploads_pl, maxResults=10).execute()
    videos = [
        (it["snippet"]["resourceId"]["videoId"], it["snippet"]["title"])
        for it in (pl_res.get("items") or [])
    ]

    sres = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
    dash = (sres.data or {}).get("admin_dashboard_config") or {}
    yt_cfg = dash.get("yt_shorts_config") or {}
    replied_ids = set(str(x) for x in yt_cfg.get("replied_comment_ids", []))
    video_answers = yt_cfg.get("video_answers") or {}

    # Batch-fetch video descriptions so MCQ Shorts already have their exact Answer: X parsed
    desc_by_vid = {}
    if videos:
        try:
            v_res = youtube.videos().list(part="snippet", id=",".join(vid for vid, _ in videos)).execute()
            for v in v_res.get("items") or []:
                desc_by_vid[v["id"]] = (v.get("snippet") or {}).get("description", "")
        except Exception as e:
            print(f"[Video Snippets Warn]: {e}")

    replies_sent = 0
    for vid, vtitle in videos:
        if replies_sent >= args.max_replies:
            break
        try:
            threads = youtube.commentThreads().list(
                part="snippet,replies",
                videoId=vid,
                maxResults=20,
                order="time",
            ).execute()
        except Exception as e:
            print(f"[Comment Replier Warn] {vid}: {e}")
            continue

        for th in threads.get("items") or []:
            if replies_sent >= args.max_replies:
                break
            th_id = th["id"]
            if th_id in replied_ids:
                continue

            top = th["snippet"]["topLevelComment"]["snippet"]
            author_ch = (top.get("authorChannelId") or {}).get("value")
            if author_ch == my_channel_id:
                continue

            existing_replies = (th.get("replies") or {}).get("comments") or []
            if any(((c["snippet"].get("authorChannelId") or {}).get("value") == my_channel_id) for c in existing_replies):
                replied_ids.add(th_id)
                continue

            commenter = top.get("authorDisplayName", "Aspirant")
            comment_text = top.get("textOriginal", "").strip()
            if not comment_text:
                continue

            answer_info = video_answers.get(vid) or parse_answer_from_description(desc_by_vid.get(vid, ""))
            reply_text = generate_comment_reply(cfg["gemini_api_keys"], vtitle, commenter, comment_text, answer_info=answer_info)
            if args.dry_run:
                print(f"[DRY RUN] Would reply to {commenter} on {vid} ('{comment_text[:50]}'): {reply_text}")
                replies_sent += 1
                continue

            try:
                youtube.comments().insert(
                    part="snippet",
                    body={"snippet": {"parentId": th_id, "textOriginal": reply_text}},
                ).execute()
                replied_ids.add(th_id)
                replies_sent += 1
                print(f"Replied to {commenter} on {vid}")
            except Exception as e:
                print(f"[Reply Insert Warn] {th_id}: {e}")

    if not args.dry_run:
        yt_cfg["replied_comment_ids"] = list(replied_ids)[-1000:]
        dash["yt_shorts_config"] = yt_cfg
        sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()
        if replies_sent > 0:
            notify_telegram(cfg, f"💬 <b>YouTube Comment Replier</b> posted <b>{replies_sent}</b> replies today!")


if __name__ == "__main__":
    main()
