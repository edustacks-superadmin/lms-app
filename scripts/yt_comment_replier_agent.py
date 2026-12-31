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

DEMAND_INTENT_RX = re.compile(
    r"\b(test\s*series|mock\s*test|e-?notes|notes|pyq|booklet|course|batch|classes|coaching|syllabus|material|pdf|chart|available|irukka|venum|launch|start\s*pannunga|need\s*for|looking\s*for)\b",
    re.I,
)
EXAM_DEMAND_RULES = [
    ("rrb je mechanical", "RRB JE Mechanical", re.compile(r"\brrb\s*je\b.*\bmech", re.I)),
    ("rrb je electrical", "RRB JE Electrical", re.compile(r"\brrb\s*je\b.*\b(eee|elec)", re.I)),
    ("rrb je civil", "RRB JE Civil", re.compile(r"\brrb\s*je\b.*\bcivil", re.I)),
    ("rrb sse", "RRB Senior Section Engineer (SSE)", re.compile(r"\b(rrb\s*sse|senior\s*section\s*engineer)\b", re.I)),
    ("ssc je mechanical", "SSC-JE Mechanical", re.compile(r"\bssc[\s-]*je\b.*\bmech", re.I)),
    ("ssc je electrical", "SSC-JE Electrical", re.compile(r"\bssc[\s-]*je\b.*\b(eee|elec)", re.I)),
    ("trb civil", "TN TRB Civil / Polytechnic", re.compile(r"\b(trb|polytechnic)\b.*\bcivil", re.I)),
    ("trb eee", "TN TRB Electrical / Polytechnic", re.compile(r"\b(trb|polytechnic)\b.*\b(eee|elec)", re.I)),
    ("tneb ae", "TNEB / TANGEDCO AE", re.compile(r"\b(tneb|tangedco)\b", re.I)),
    ("tnpsc group 2 mains", "TNPSC Group 2 Mains", re.compile(r"\bgroup\s*(2|ii)\s*mains?\b", re.I)),
    ("tnpsc ae mechanical", "TNPSC AE Mechanical", re.compile(r"\btnpsc\b.*\bmech", re.I)),
    ("tnpsc ae eee", "TNPSC AE Electrical (EEE)", re.compile(r"\btnpsc\b.*\b(eee|electrical)", re.I)),
    ("gate mechanical", "GATE Mechanical", re.compile(r"\bgate\b.*\bmech", re.I)),
    ("gate eee", "GATE Electrical (EE)", re.compile(r"\bgate\b.*\b(ee|eee|electrical)", re.I)),
]


def log_yt_unmet_demand(sb, active_titles: list[str], comment_id: str, commenter: str, comment_text: str):
    if not comment_text or not DEMAND_INTENT_RX.search(comment_text):
        return
    for topic_key, topic_label, rx in EXAM_DEMAND_RULES:
        if not rx.search(comment_text):
            continue
        tokens = [t for t in topic_key.split() if len(t) >= 2]
        if any(all(tok in t for tok in tokens) for t in active_titles):
            return
        try:
            existing = (
                sb.table("course_demand_requests")
                .select("id")
                .eq("institute_id", 10)
                .eq("contact_id", comment_id)
                .eq("topic_key", topic_key)
                .limit(1)
                .execute()
            )
            if not existing.data:
                sb.table("course_demand_requests").insert({
                    "institute_id": 10,
                    "topic_key": topic_key,
                    "topic_label": topic_label,
                    "channel": "youtube",
                    "contact_id": comment_id,
                    "contact_name": commenter[:120],
                    "raw_message": comment_text[:500],
                    "status": "waiting",
                }).execute()
        except Exception as e:
            print(f"[YT Demand Radar Warn]: {e}")
        return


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

    prod_res = sb.table("products").select("title").eq("institute_id", 10).eq("is_active", True).execute()
    active_titles = [str(p.get("title") or "").lower() for p in (prod_res.data or [])]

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

            log_yt_unmet_demand(sb, active_titles, th_id, commenter, comment_text)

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

    # Also reply to YouTube waitlist requests whose matched product has now launched
    if not args.dry_run:
        try:
            yt_wait = (
                sb.table("course_demand_requests")
                .select("id, contact_id, contact_name, topic_label, matched_product_id")
                .eq("institute_id", 10)
                .eq("channel", "youtube")
                .eq("status", "notified")
                .not_.is_("matched_product_id", "null")
                .limit(10)
                .execute()
            )
            for req in yt_wait.data or []:
                cid = str(req.get("contact_id") or "")
                pid = req.get("matched_product_id")
                if not cid or not pid or cid in replied_ids:
                    continue
                msg = (
                    f"🚀 Great news, {req.get('contact_name') or 'Aspirant'}! "
                    f"The {req.get('topic_label')} course you asked for is now LIVE! "
                    f"Enroll / Preview here: https://maheshiesacademy.edustacks.co.in/store/product/{pid}"
                )
                youtube.comments().insert(
                    part="snippet",
                    body={"snippet": {"parentId": cid, "textOriginal": msg}},
                ).execute()
                replied_ids.add(cid)
                replies_sent += 1
                sb.table("course_demand_requests").update({"status": "converted"}).eq("id", req["id"]).execute()
        except Exception as e:
            print(f"[YT Launch Waitlist Reply Warn]: {e}")

    if not args.dry_run:
        yt_cfg["replied_comment_ids"] = list(replied_ids)[-1000:]
        dash["yt_shorts_config"] = yt_cfg
        sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()
        if replies_sent > 0:
            notify_telegram(cfg, f"💬 <b>YouTube Comment Replier</b> posted <b>{replies_sent}</b> replies today!")


if __name__ == "__main__":
    main()
