"""
Telegram Quiz MCQ Analyzer & Importer (e.g. t.me/tnkuraltnpsc)

1. Connects via authorized Telethon session in telegram-outreach/sessions/
2. Extracts quiz polls with verified correct_idx + options + optional solution
3. Deduplicates against existing `questions` in Supabase
4. Uses Gemini 2.5 Flash to assign each missing MCQ to the best matching app subject_id
5. In --import mode, inserts into `questions` and `question_options`

Usage:
  python scripts/sync_telegram_quiz_mcqs.py --channel tnkuraltnpsc --limit 300 --dry-run
  python scripts/sync_telegram_quiz_mcqs.py --channel tnkuraltnpsc --limit 300 --import
"""

import argparse
import asyncio
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

import requests
from dotenv import dotenv_values
from supabase import create_client
from telethon import TelegramClient
from telethon.tl.types import InputMessagesFilterPoll, MessageMediaPoll

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "telegram-outreach"))
from config import (  # noqa: E402
    DEEPSEEK_API_KEY,
    GEMINI_API_KEY,
    SESSIONS_DIR,
    SUPABASE_KEY,
    SUPABASE_URL,
    TG_API_HASH,
    TG_API_ID,
)

TARGET_SUBJECTS = {
    578: "Tamil Eligibility Test",
    579: "General Studies: General Science",
    580: "General Studies: History & Culture of India",
    581: "General Studies: Geography of India & Tamil Nadu",
    582: "General Studies: Indian National Movement",
    583: "General Studies: Indian Polity",
    584: "General Studies: Current Affairs & GK",
    585: "General Studies: Indian Economy",
    586: "Aptitude and Mental Ability",
    812: "General Studies: TN History, Heritage & Dev Admin",
}


def clean_text(s: str) -> str:
    s = re.sub(r"^\s*\[\d+/\d+\]\s*", "", s or "")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def norm_key(s: str) -> str:
    s = re.sub(r"<[^>]+>", " ", s or "")
    s = clean_text(s).lower()
    s = re.sub(r"[^\w\u0B80-\u0BFF]+", "", s)
    return s


def load_existing_question_keys(sb) -> set[str]:
    keys = set()
    offset = 0
    page_size = 1000
    while True:
        res = (
            sb.table("questions")
            .select("id, question_text")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        rows = res.data or []
        for row in rows:
            k = norm_key(row.get("question_text") or "")
            if k:
                keys.add(k)
        if len(rows) < page_size:
            break
        offset += page_size
    return keys


async def fetch_quiz_polls(channel: str, limit: int, offset_id: int = 0) -> tuple[list[dict], int]:
    active_client = None
    for sess in sorted(SESSIONS_DIR.glob("*.session")):
        c = TelegramClient(str(sess), TG_API_ID, TG_API_HASH)
        await c.connect()
        if await c.is_user_authorized():
            active_client = c
            break
        await c.disconnect()

    if not active_client:
        raise RuntimeError("No authorized Telethon session found. Run telegram-outreach/connect_account.py first.")

    ent = await active_client.get_entity(channel)
    items = []
    seen_local = set()
    min_msg_id = offset_id

    iter_kwargs = {"limit": limit, "filter": InputMessagesFilterPoll()}
    if offset_id > 0:
        iter_kwargs["offset_id"] = offset_id

    async for msg in active_client.iter_messages(ent, **iter_kwargs):
        if min_msg_id == 0 or msg.id < min_msg_id:
            min_msg_id = msg.id
        if not isinstance(msg.media, MessageMediaPoll):
            continue
        poll = msg.media.poll
        if not getattr(poll, "quiz", False):
            continue
        q_raw = poll.question.text if hasattr(poll.question, "text") else str(poll.question)
        q_clean = clean_text(q_raw)
        if not q_clean:
            continue

        opts = [
            clean_text(a.text.text if hasattr(a.text, "text") else str(a.text))
            for a in poll.answers
        ]
        if len(opts) < 2 or len(opts) > 4:
            continue

        correct_idx = None
        if msg.media.results and msg.media.results.results:
            for i, r in enumerate(msg.media.results.results):
                if getattr(r, "correct", False):
                    correct_idx = i
                    break
        if correct_idx is None or correct_idx >= len(opts):
            continue

        k = norm_key(q_clean)
        if not k or k in seen_local:
            continue
        seen_local.add(k)

        solution = ""
        if msg.media.results and getattr(msg.media.results, "solution", None):
            solution = clean_text(msg.media.results.solution)

        items.append(
            {
                "msg_id": msg.id,
                "question": q_clean,
                "options": opts,
                "correct_idx": correct_idx,
                "solution": solution,
                "norm_key": k,
            }
        )

    await active_client.disconnect()
    return items, min_msg_id


def classify_batch_with_gemini(batch: list[dict], api_keys: list[str]) -> dict[int, dict]:
    if not api_keys or not batch:
        return {}

    subjects_list = "\n".join(f"- {sid}: {name}" for sid, name in TARGET_SUBJECTS.items())
    questions_payload = [
        {
            "msg_id": item["msg_id"],
            "question": item["question"],
            "answer": item["options"][item["correct_idx"]],
            "has_explanation": bool(item["solution"]),
        }
        for item in batch
    ]

    prompt = (
        "Classify each TNPSC MCQ into the single best matching subject_id from this list:\n"
        f"{subjects_list}\n\n"
        "Also, ONLY if has_explanation is false, provide a crisp 1-sentence explanation in the same language (Tamil or English).\n"
        "Return a valid JSON array of objects with keys: msg_id (int), subject_id (int), explanation (string).\n\n"
        f"Questions:\n{json.dumps(questions_payload, ensure_ascii=False)}"
    )

    txt = None
    for api_key in api_keys:
        for model in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"):
            try:
                resp = requests.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}",
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
                    },
                    timeout=60,
                )
                if resp.ok:
                    txt = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    break
            except Exception:
                pass
        if txt:
            break

    if not txt and DEEPSEEK_API_KEY:
        resp = requests.post(
            "https://api.deepseek.com/chat/completions",
            headers={"Authorization": f"Bearer {DEEPSEEK_API_KEY}", "Content-Type": "application/json"},
            json={
                "model": "deepseek-chat",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.1,
            },
            timeout=60,
        )
        resp.raise_for_status()
        txt = resp.json()["choices"][0]["message"]["content"]
        m = re.search(r"\[.*\]", txt, re.S)
        if m:
            txt = m.group(0)

    if not txt:
        return {}

    parsed = json.loads(txt)
    out = {}
    for row in parsed:
        mid = int(row["msg_id"])
        sid = int(row["subject_id"])
        if sid not in TARGET_SUBJECTS:
            sid = 584
        out[mid] = {
            "subject_id": sid,
            "explanation": clean_text(row.get("explanation") or ""),
        }
    return out


def load_checkpoint(path: Path) -> dict:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def save_checkpoint(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--channel", default="tnkuraltnpsc", help="Comma-separated Telegram channels/groups")
    parser.add_argument("--limit", type=int, default=300)
    parser.add_argument("--offset-id", type=int, default=0)
    parser.add_argument("--backfill", action="store_true", help="Resume from saved oldest_msg_id checkpoint")
    parser.add_argument("--import", dest="do_import", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    next_env = dotenv_values(ROOT / "next-app" / ".env.local")
    raw_keys = (
        next_env.get("GEMINI_API_KEYS")
        or next_env.get("GEMINI_API_KEY")
        or os.getenv("GEMINI_API_KEYS")
        or GEMINI_API_KEY
        or os.getenv("GEMINI_API_KEY", "")
    )
    api_keys = [k.strip() for k in raw_keys.split(",") if k.strip()]
    sb = create_client(SUPABASE_URL, SUPABASE_KEY)

    checkpoint_path = Path(__file__).resolve().parent / ".tg_quiz_checkpoint.json"
    checkpoints = load_checkpoint(checkpoint_path)

    print("Loading existing questions from Supabase for deduplication...")
    existing_keys = load_existing_question_keys(sb)
    print(f"Loaded {len(existing_keys)} existing question keys.")

    channels = [c.strip().lstrip("@") for c in args.channel.split(",") if c.strip()]
    for ch in channels:
        offset_id = args.offset_id
        if args.backfill and offset_id == 0:
            offset_id = int(checkpoints.get(ch, {}).get("oldest_msg_id", 0))

        print(f"\n=== Syncing t.me/{ch} (limit={args.limit}, offset_id={offset_id}) ===")
        polls, min_msg_id = asyncio.run(fetch_quiz_polls(ch, args.limit, offset_id))
        print(f"Extracted {len(polls)} valid quiz polls with verified answers (oldest msg_id={min_msg_id}).")

        new_items = [p for p in polls if p["norm_key"] not in existing_keys]
        dup_count = len(polls) - len(new_items)
        print(f"Duplicates already in app: {dup_count} | New MCQs to classify: {len(new_items)}")

        if new_items:
            classifications = {}
            batch_size = 20
            for i in range(0, len(new_items), batch_size):
                batch = new_items[i : i + batch_size]
                rotated_keys = api_keys[i % len(api_keys) :] + api_keys[: i % len(api_keys)] if api_keys else []
                try:
                    classifications.update(classify_batch_with_gemini(batch, rotated_keys))
                except Exception as e:
                    print(f"Gemini batch {i} warning: {e}")

            counts = Counter()
            for item in new_items:
                cls = classifications.get(item["msg_id"], {})
                item["subject_id"] = cls.get("subject_id", 584)
                if not item["solution"] and cls.get("explanation"):
                    item["solution"] = cls["explanation"]
                counts[item["subject_id"]] += 1

            print("Subject Breakdown of New MCQs:")
            for sid, cnt in counts.most_common():
                print(f"  {sid} ({TARGET_SUBJECTS.get(sid, 'Unknown')}): {cnt}")

            if not args.do_import:
                print("Dry run complete. Sample 5 new MCQs:")
                for item in new_items[:5]:
                    lbl = chr(97 + item["correct_idx"])
                    print(f"  - [{item['subject_id']}: {TARGET_SUBJECTS.get(item['subject_id'])}] {item['question'][:95]} (Ans: {lbl})")
            else:
                print(f"Importing {len(new_items)} new MCQs into Supabase...")
                imported = 0
                for item in new_items:
                    ans_label = chr(97 + item["correct_idx"])
                    q_row = {
                        "question_text": item["question"],
                        "question_type": "multiple_choice",
                        "subject_id": item["subject_id"],
                        "marks": 1,
                        "answer": ans_label,
                        "explanation": item["solution"] or None,
                        "institute_id": 10,
                    }
                    ins = sb.table("questions").insert(q_row).execute()
                    if not ins.data:
                        continue
                    qid = ins.data[0]["id"]
                    opt_rows = [
                        {
                            "question_id": qid,
                            "option_label": chr(97 + idx),
                            "option_text": opt_text,
                            "is_correct": idx == item["correct_idx"],
                            "option_order": idx + 1,
                            "institute_id": 10,
                        }
                        for idx, opt_text in enumerate(item["options"])
                    ]
                    sb.table("question_options").insert(opt_rows).execute()
                    existing_keys.add(item["norm_key"])
                    imported += 1
                print(f"Successfully imported {imported} new MCQs from t.me/{ch}!")

        if args.do_import and min_msg_id > 0:
            prev_oldest = int(checkpoints.get(ch, {}).get("oldest_msg_id", 0))
            if prev_oldest == 0 or min_msg_id < prev_oldest:
                checkpoints[ch] = {"oldest_msg_id": min_msg_id}
                save_checkpoint(checkpoint_path, checkpoints)
                print(f"Updated backfill checkpoint for t.me/{ch}: oldest_msg_id={min_msg_id}")


if __name__ == "__main__":
    main()
