"""
Agent #44 (Telegram Part): Active Aspirant / Prime Lead Radar for External Telegram Groups.

Scans recent messages (last 400 per joined external study group) using your existing
Telethon session in `telegram-outreach/`, scores members who actively ask doubts and
discuss exam topics, and saves Prime Leads into Supabase `prime_group_leads`.

Usage:
  python telegram-outreach/active_leads_radar.py
  python telegram-outreach/active_leads_radar.py --dry-run
"""

import argparse
import asyncio
import json
import re
import time
from datetime import datetime, timezone

from supabase import create_client
from telethon import TelegramClient
from telethon.tl.types import MessageActionChatAddUser, MessageActionChatJoinedByLink

import config

QUESTION_RX = re.compile(
    r"(\?|doubt|anyone|how\s+to|which\s+book|cut-?off|cutoff|syllabus|formula|notes|pdf|answer|explain|suggest|help|previous\s+year|pyq)",
    re.I,
)
EXAM_RX = re.compile(
    r"\b(tnpsc|gate|ssc|rrb|ae|jdo|civil|eee|electrical|mech|mechanical|group\s*4|isro|ies|ese|surveyor|draftsman)\b",
    re.I,
)
CASUAL_RX = re.compile(
    r"^(ok|okay|k|kk|yes|no|hmm+|tq|tx|thx|thanks|thank\s*you|gm|gn|good\s*(morning|night)|nice|super|great|cool)[.!\s]*$",
    re.I,
)

OWN_TG_GROUPS = {"maheshiesacademy", "gateexam2026", "sscje_civilengg", "tnpsc_group4exam"}


def score_msg(text: str):
    clean = re.sub(r"\s+", " ", (text or "")).strip()
    if len(clean) < 12 or CASUAL_RX.match(clean) or re.match(r"^https?://\S+$", clean, re.I):
        return 0, False
    delta = 0
    is_q = bool(QUESTION_RX.search(clean))
    if is_q:
        delta += 3
    if EXAM_RX.search(clean):
        delta += 2
    if len(clean) >= 25:
        delta += 1
    return delta, is_q


async def scan_groups(limit_per_group: int = 400, dry_run: bool = False):
    sessions = sorted(config.SESSIONS_DIR.glob("*.session"))
    if not sessions:
        print("[TG Radar] No Telethon .session found in telegram-outreach/sessions/. Run connect_account.py first.")
        return

    client = TelegramClient(str(sessions[0]), config.TG_API_ID, config.TG_API_HASH)
    await client.connect()
    if not await client.is_user_authorized():
        print("[TG Radar] Telethon session is not authorized.")
        await client.disconnect()
        return

    sb = create_client(config.SUPABASE_URL, config.SUPABASE_KEY)
    sres = sb.table("institute_settings").select("admin_dashboard_config").eq("institute_id", 10).maybe_single().execute()
    dash = (sres.data or {}).get("admin_dashboard_config") or {}
    leads = list(dash.get("prime_group_leads") or [])
    lead_map = {l["key"]: l for l in leads if l.get("key")}

    snap_path = config.SESSIONS_DIR / "member_snapshots.json"
    try:
        snapshots = json.loads(snap_path.read_text(encoding="utf-8")) if snap_path.exists() else {}
    except Exception:
        snapshots = {}

    now_iso = datetime.now(timezone.utc).isoformat()
    spotted = 0

    def upsert_joiner(sender, gname: str):
        nonlocal spotted
        if not sender or getattr(sender, "bot", False):
            return
        s_uname = getattr(sender, "username", None) or ""
        s_phone = getattr(sender, "phone", None) or ""
        s_name = " ".join(
            x for x in [getattr(sender, "first_name", ""), getattr(sender, "last_name", "")] if x
        ).strip() or s_uname or "Aspirant"
        key = f"telegram:{s_uname or s_phone or sender.id}"
        exam = config.infer_exam_from_groups([gname])
        if key in lead_map:
            cur = lead_map[key]
            cur.setdefault("lead_type", "new_joiner")
            if int(cur.get("score") or 0) < 6:
                cur["score"] = 6
            cur["is_prime"] = True
            cur["last_active_at"] = now_iso
        else:
            lead_map[key] = {
                "key": key,
                "platform": "telegram",
                "lead_type": "new_joiner",
                "name": s_name,
                "phone": s_phone,
                "username": s_uname,
                "group_name": gname,
                "detected_exam": exam,
                "score": 6,
                "msg_count": 0,
                "question_count": 0,
                "sample_question": f"New Joiner in {gname}"[:180],
                "is_prime": True,
                "first_seen_at": now_iso,
                "last_active_at": now_iso,
            }
            spotted += 1

    async for dialog in client.iter_dialogs():
        if not (dialog.is_group or getattr(dialog.entity, "megagroup", False)):
            continue
        uname = (getattr(dialog.entity, "username", None) or "").lower()
        if uname in OWN_TG_GROUPS:
            continue

        gname = dialog.name or uname or str(dialog.id)
        gid = str(dialog.id)
        print(f"[TG Radar] Scanning '{gname}'...")

        # 1. Scan messages + join service actions (works even in admin-only restricted groups)
        async for msg in client.iter_messages(dialog.entity, limit=limit_per_group):
            if isinstance(msg.action, (MessageActionChatAddUser, MessageActionChatJoinedByLink)):
                try:
                    sender = await msg.get_sender()
                    upsert_joiner(sender, gname)
                except Exception:
                    pass
                continue
            if not msg.text or not msg.sender_id:
                continue
            delta, is_q = score_msg(msg.text)
            if delta <= 0:
                continue

            sender = await msg.get_sender()
            if not sender or getattr(sender, "bot", False):
                continue

            s_uname = getattr(sender, "username", None) or ""
            s_phone = getattr(sender, "phone", None) or ""
            s_name = " ".join(
                x for x in [getattr(sender, "first_name", ""), getattr(sender, "last_name", "")] if x
            ).strip() or s_uname or "Aspirant"

            key = f"telegram:{s_uname or s_phone or sender.id}"
            exam = config.infer_exam_from_groups([gname, msg.text])
            clean_txt = re.sub(r"\s+", " ", msg.text).strip()[:180]

            if key in lead_map:
                cur = lead_map[key]
                cur["score"] = int(cur.get("score") or 0) + delta
                cur["msg_count"] = int(cur.get("msg_count") or 0) + 1
                if is_q:
                    cur["question_count"] = int(cur.get("question_count") or 0) + 1
                    cur["sample_question"] = clean_txt
                cur["is_prime"] = cur["score"] >= 5 and int(cur.get("question_count") or 0) >= 1
                cur["last_active_at"] = now_iso
            else:
                qc = 1 if is_q else 0
                lead_map[key] = {
                    "key": key,
                    "platform": "telegram",
                    "lead_type": "active_doubt" if is_q else "active_chat",
                    "name": s_name,
                    "phone": s_phone,
                    "username": s_uname,
                    "group_name": gname,
                    "detected_exam": exam,
                    "score": delta,
                    "msg_count": 1,
                    "question_count": qc,
                    "sample_question": clean_txt,
                    "is_prime": delta >= 5 and qc >= 1,
                    "first_seen_at": now_iso,
                    "last_active_at": now_iso,
                }
                spotted += 1

        # 2. Member-diff snapshot for restricted groups where join service messages are hidden
        try:
            participants = await client.get_participants(dialog.entity, limit=250)
            prev_ids = set(str(x) for x in snapshots.get(gid, []))
            curr_ids = [str(p.id) for p in participants if not getattr(p, "bot", False)]
            if prev_ids:
                for p in participants:
                    if not getattr(p, "bot", False) and str(p.id) not in prev_ids:
                        upsert_joiner(p, gname)
            snapshots[gid] = curr_ids[-1000:]
        except Exception:
            pass

    await client.disconnect()
    if not dry_run:
        try:
            snap_path.write_text(json.dumps(snapshots), encoding="utf-8")
        except Exception:
            pass

    merged = sorted(lead_map.values(), key=lambda x: int(x.get("score") or 0), reverse=True)[:500]
    prime_count = sum(1 for x in merged if x.get("is_prime"))
    print(f"[TG Radar] Done! {spotted} new active users, {prime_count} total Prime Leads.")

    if not dry_run:
        dash["prime_group_leads"] = merged
        sb.table("institute_settings").update({"admin_dashboard_config": dash}).eq("institute_id", 10).execute()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=400)
    parser.add_argument("--watch", action="store_true", help="Continuously monitor every N minutes")
    parser.add_argument("--interval-minutes", type=int, default=120)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if args.watch:
        while True:
            try:
                asyncio.run(scan_groups(limit_per_group=args.limit, dry_run=args.dry_run))
            except Exception as e:
                print(f"[TG Radar Watch Warn]: {e}")
            print(f"[TG Radar] Sleeping {args.interval_minutes} minutes...")
            time.sleep(max(15, args.interval_minutes) * 60)
    else:
        asyncio.run(scan_groups(limit_per_group=args.limit, dry_run=args.dry_run))


if __name__ == "__main__":
    main()
