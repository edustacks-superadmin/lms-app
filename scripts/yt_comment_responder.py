"""
YouTube Shorts Comment Auto-Responder Agent for Mahesh IES Academy.

Monitors comments on recent YouTube Shorts, skips comments already replied to
by the channel, and posts helpful replies for:
  1. Mini-Quiz answers (A / B / C / D) with quick explanation + Store/PYQ link
  2. PDF / Notes / Link / Course / App inquiries
  3. Subject doubts & general feedback (via Gemini 2.5 Flash)

Usage:
  python scripts/yt_comment_responder.py --dry-run
  python scripts/yt_comment_responder.py
"""

import argparse
import json
import re
from pathlib import Path

import requests
from supabase import create_client

from yt_shorts_automation import get_youtube_service, load_config, notify_telegram

INSTITUTE_ID = 10
FREE_PDF_URL = "https://maheshiesacademy.edustacks.co.in/free-study-material?utm_source=yt_comment"
STORE_URL = "https://maheshiesacademy.edustacks.co.in/store?utm_source=yt_comment"
APP_URL = "https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile"


def load_replied_ids(sb) -> set[str]:
    if not sb:
        return set()
    try:
        res = (
            sb.table("institute_settings")
            .select("admin_dashboard_config")
            .eq("institute_id", INSTITUTE_ID)
            .limit(1)
            .execute()
        )
        if res.data and isinstance(res.data[0].get("admin_dashboard_config"), dict):
            ids = res.data[0]["admin_dashboard_config"].get("yt_replied_comment_ids") or []
            return set(str(x) for x in ids)
    except Exception:
        pass
    return set()


def save_replied_ids(sb, ids: set[str]) -> None:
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
        cfg = {}
        if res.data and isinstance(res.data[0].get("admin_dashboard_config"), dict):
            cfg = dict(res.data[0]["admin_dashboard_config"])
        # Keep the latest 500 replied IDs to bound JSONB size
        cfg["yt_replied_comment_ids"] = sorted(ids)[-500:]
        sb.table("institute_settings").update({"admin_dashboard_config": cfg}).eq("institute_id", INSTITUTE_ID).execute()
    except Exception as e:
        print(f"[Supabase replied_ids save warning]: {e}")


def generate_comment_reply(gemini_keys: list[str], video_title: str, video_desc: str, comment_text: str) -> str:
    """Craft a concise, helpful reply for a YouTube Short comment."""
    low = comment_text.lower()
    if any(k in low for k in ("pdf", "link", "notes", "ebook", "book", "course", "fees", "price", "app", "join", "telegram")):
        return (
            f"Free Formula & PYQ PDFs: {FREE_PDF_URL}\n"
            f"Complete E-Notes & Test Series: {STORE_URL}\n"
            f"Android App: {APP_URL}\n"
            f"Need help? WhatsApp: 7658951142"
        )

    quiz_match = re.match(r"^\s*(?:option\s*|ans(?:wer)?\s*[:\-]?\s*)?([a-dA-D])\b", comment_text)
    prompt = (
        "You are Mahesh Sir's assistant replying to a student's YouTube Short comment for Mahesh IES Academy.\n"
        f"Video Title: {video_title}\n"
        f"Video Description: {video_desc[:600]}\n"
        f"Student Comment: {comment_text}\n\n"
        "Rules:\n"
        "- Keep it warm, encouraging, and under 45 words.\n"
        "- If the student guessed an MCQ option (A/B/C/D) and the description mentions the answer, confirm if they are right or gently give the right answer with a 1-line reason.\n"
        "- If it's a general/appreciation comment, thank them warmly and encourage them to practice free PYQs.\n"
        f"- End with: Practice 4,400+ PYQs: {STORE_URL}"
    )

    for key in gemini_keys or []:
        if not key:
            continue
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key={key}",
                json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.4, "maxOutputTokens": 180}},
                timeout=20,
            )
            if r.status_code == 429:
                continue
            if r.ok:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                if txt:
                    return txt[:480]
        except Exception:
            pass

    if quiz_match:
        return (
            f"Thanks for attempting Option {quiz_match.group(1).upper()}! Keep practicing daily PYQs!\n"
            f"Practice 4,400+ Solved PYQs: {STORE_URL}"
        )
    return f"Thank you for watching! Keep revising daily!\nFree PYQs & E-Notes: {FREE_PDF_URL}"


def main():
    parser = argparse.ArgumentParser(description="Auto-reply to new YouTube Shorts comments.")
    parser.add_argument("--dry-run", action="store_true", help="Print draft replies without posting.")
    parser.add_argument("--max-videos", type=int, default=12)
    parser.add_argument("--max-replies", type=int, default=10)
    args = parser.parse_args()

    cfg = load_config()
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"]) if cfg.get("supabase_url") and cfg.get("supabase_key") else None
    replied_ids = load_replied_ids(sb)

    yt = get_youtube_service()
    ch = yt.channels().list(part="id,contentDetails", mine=True).execute()
    items = ch.get("items") or []
    if not items:
        print("[YT Comment Responder] No channel found.")
        return

    my_channel_id = items[0]["id"]
    uploads_id = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]
    pl = yt.playlistItems().list(part="contentDetails", playlistId=uploads_id, maxResults=min(args.max_videos, 25)).execute()
    video_ids = [it["contentDetails"]["videoId"] for it in pl.get("items", []) if it.get("contentDetails", {}).get("videoId")]
    if not video_ids:
        print("[YT Comment Responder] No videos found.")
        return

    vids = yt.videos().list(part="snippet", id=",".join(video_ids)).execute().get("items", [])
    replies_posted = []

    for v in vids:
        if len(replies_posted) >= args.max_replies:
            break
        vid = v["id"]
        title = v["snippet"].get("title", "")
        desc = v["snippet"].get("description", "")

        try:
            threads = yt.commentThreads().list(part="snippet,replies", videoId=vid, maxResults=25, order="time").execute()
        except Exception as e:
            print(f"[Skip video {vid}]: {e}")
            continue

        for th in threads.get("items", []):
            if len(replies_posted) >= args.max_replies:
                break
            cid = th["id"]
            if cid in replied_ids:
                continue
            top_snip = th["snippet"]["topLevelComment"]["snippet"]
            author_ch = (top_snip.get("authorChannelId") or {}).get("value", "")
            if author_ch == my_channel_id:
                continue

            # Check if channel already replied in thread
            existing_replies = (th.get("replies") or {}).get("comments") or []
            if any((rc["snippet"].get("authorChannelId") or {}).get("value") == my_channel_id for rc in existing_replies):
                replied_ids.add(cid)
                continue

            ctext = (top_snip.get("textOriginal") or top_snip.get("textDisplay") or "").strip()
            if not ctext:
                continue

            reply_text = generate_comment_reply(cfg.get("gemini_api_keys", []), title, desc, ctext)
            if args.dry_run:
                print(f"[DRY RUN] Video={vid} | Comment={ctext[:70]!r} -> Reply={reply_text[:100]!r}")
                replies_posted.append((vid, ctext, reply_text))
                continue

            try:
                yt.comments().insert(
                    part="snippet",
                    body={"snippet": {"parentId": cid, "textOriginal": reply_text}},
                ).execute()
                replied_ids.add(cid)
                replies_posted.append((vid, ctext, reply_text))
                print(f"[Replied] {vid} ({cid}): {ctext[:50]}")
            except Exception as e:
                print(f"[Reply error {cid}]: {e}")

    print(f"[YT Comment Responder] {'Drafted' if args.dry_run else 'Posted'}: {len(replies_posted)} replies.")
    if not args.dry_run and replies_posted:
        save_replied_ids(sb, replied_ids)
        summary = "\n".join(f"• <b>{v}</b>: {c[:45]} → <i>{r[:60]}</i>" for v, c, r in replies_posted[:5])
        notify_telegram(cfg, f"💬 <b>YouTube Comment Responder ({len(replies_posted)} replied)</b>\n\n{summary}")


if __name__ == "__main__":
    main()
