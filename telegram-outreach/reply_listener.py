import asyncio
import random
import re
from datetime import datetime, timedelta, timezone
import httpx
from telethon import TelegramClient, events
from telethon.errors import FloodWaitError, PeerFloodError, UserPrivacyRestrictedError
from telethon.tl.types import (
    ChannelParticipantsAdmins,
    InputPeerUser,
    MessageActionChatAddUser,
    MessageActionChatJoinedByLink,
    UserStatusLastMonth,
    UserStatusLastWeek,
    UserStatusOffline,
    UserStatusOnline,
    UserStatusRecently,
)
from config import (
    TG_API_ID,
    TG_API_HASH,
    SESSIONS_DIR,
    DEEPSEEK_API_KEY,
    GEMINI_API_KEY,
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_ADMIN_CHAT_IDS,
    INTERVAL_MINUTES,
    JITTER_MINUTES,
    build_followup_dm,
    build_personalized_dm,
    detect_pain_point,
    get_supabase,
    infer_exam_from_groups,
    validate_tg_creds,
)

HIGH_INTENT_RX = re.compile(
    r"\b(buy|pay|price|cost|fee|fees|discount|coupon|offer|enroll|join|call|sir|number|whatsapp|link|combo|test\s*series|notes)\b",
    re.I,
)
IST_TZ = timezone(timedelta(hours=5, minutes=30))


def get_warmup_daily_limit(account: dict) -> int:
    configured = int(account.get("daily_limit") or 15)
    created_raw = account.get("created_at")
    if not created_raw:
        return configured
    try:
        created_dt = datetime.fromisoformat(created_raw.replace("Z", "+00:00"))
        age_days = (datetime.now(timezone.utc) - created_dt).days
        if age_days < 3:
            return min(configured, 5)
        if age_days < 7:
            return min(configured, 10)
    except Exception:
        pass
    return configured


def classify_user_activity(user, is_recent_joiner: bool, has_chatted: bool):
    if is_recent_joiner:
        return "joined_recently", 100, False
    if has_chatted:
        return "chatted_recently", 95, False
    st = getattr(user, "status", None)
    if isinstance(st, (UserStatusOnline, UserStatusRecently)):
        return "online_recently", 60, False
    if isinstance(st, UserStatusLastWeek):
        return "within_week", 50, False
    if isinstance(st, UserStatusOffline):
        was_online = getattr(st, "was_online", None)
        if was_online:
            age = datetime.now(timezone.utc) - was_online.replace(tzinfo=timezone.utc)
            if age <= timedelta(days=7):
                return "within_week", 50, False
            if age > timedelta(days=30):
                return "inactive", 0, True
    if isinstance(st, UserStatusLastMonth):
        return "inactive", 0, True
    return "normal", 20, False


async def notify_admin_hot_reply(sb, lead: dict, student_msg: str, ai_reply: str):
    if not TELEGRAM_BOT_TOKEN:
        return
    chat_ids = set(TELEGRAM_ADMIN_CHAT_IDS)
    try:
        rows = sb.table("admin_preferences").select("chat_id").execute().data or []
        for r in rows:
            if r.get("chat_id"):
                chat_ids.add(str(r["chat_id"]).strip())
    except Exception:
        pass
    if not chat_ids:
        return

    uname = f"@{lead['username']}" if lead.get("username") else f"ID {lead['telegram_user_id']}"
    text = (
        "🔥 <b>Telegram Outreach Hot Reply!</b>\n"
        f"👤 <b>Student:</b> {lead.get('first_name') or 'Aspirant'} ({uname})\n"
        f"🎓 <b>Exam:</b> {lead.get('inferred_exam') or 'N/A'}\n"
        f"🎯 <b>Pain Point:</b> {lead.get('pain_point') or 'N/A'}\n\n"
        f"💬 <b>Student:</b> {student_msg[:220]}\n"
        f"🤖 <b>AI Replied:</b> {ai_reply[:220]}"
    )
    async with httpx.AsyncClient(timeout=10) as client:
        for cid in chat_ids:
            try:
                await client.post(
                    f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
                    json={"chat_id": cid, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True},
                )
            except Exception:
                pass


def detect_student_stated_exam(text: str) -> str | None:
    t = (text or "").lower()
    if re.search(r"\b(mech|mechanical)\b", t):
        return "TNPSC Mechanical (Code 399)"
    if re.search(r"\b(eee|electrical)\b", t):
        return "TNPSC EEE (Code 400)"
    if re.search(r"\bcivil\b", t):
        return "TNPSC AE Civil"
    if re.search(r"\b(jdo|diploma|surveyor|draftsman|draughtsman)\b", t):
        return "TNPSC Diploma / JDO"
    if re.search(r"\bgate\b", t):
        return "GATE Engineering"
    if re.search(r"\b(ssc|rrb)\b", t):
        return "SSC JE / RRB JE"
    if re.search(r"\b(group\s*4|group\s*2|group\s*1)\b", t):
        return "TNPSC Group 4 / GS"
    return None


def _clean_plain_dm(text: str) -> str:
    return re.sub(r"[*_`#]", "", text or "").strip()


async def generate_ai_dm_reply(sb, lead: dict, history: list[dict], user_text: str) -> str | None:
    stated_exam = detect_student_stated_exam(user_text)
    if stated_exam and stated_exam != lead.get("inferred_exam"):
        lead["inferred_exam"] = stated_exam
        try:
            if lead.get("id"):
                sb.table("telegram_outreach_leads").update({"inferred_exam": stated_exam}).eq("id", lead["id"]).execute()
        except Exception:
            pass

    raw_name = (lead.get("first_name") or "").strip()
    friendly_name = raw_name if (raw_name and not re.search(r"[\d_]", raw_name) and len(raw_name) >= 2) else "Friend"
    wants_paid = bool(HIGH_INTENT_RX.search(user_text or ""))

    catalog_lines = []
    if wants_paid:
        try:
            prods = (
                sb.table("products")
                .select("id,title,price")
                .eq("institute_id", 10)
                .eq("is_active", True)
                .gt("price", 0)
                .order("price")
                .limit(25)
                .execute()
                .data
                or []
            )
            for p in prods:
                catalog_lines.append(
                    f"- {p['title']} (Rs.{int(float(p['price']))}) -> https://maheshiesacademy.edustacks.co.in/student/checkout?productId={p['id']}"
                )
        except Exception:
            pass

    system_prompt = (
        "You are Mahesh Sir's friendly study mentor at Mahesh IES Academy (TNPSC AE/JDO, GATE, SSC JE, General Studies).\n"
        f"STUDENT PROFILE:\n"
        f"- Name: {friendly_name}\n"
        f"- Confirmed Target Exam/Branch: {lead.get('inferred_exam') or lead.get('category') or 'Engineering / TNPSC'}\n"
        f"- Pain Point: {lead.get('pain_point') or 'General preparation'}\n\n"
        "RULES:\n"
        "1. ALWAYS trust the student's own message about their branch/exam over any old group hint. Never pitch EEE products to a Mechanical or Civil student!\n"
        "2. Reply in 2-3 short, natural lines (max 45 words). Match their language (English, Tamil, or Tanglish). Plain text ONLY — NEVER use **bold**, *italics*, or markdown.\n"
        "3. VALUE FIRST: If they just shared their branch/exam and did NOT ask to buy or ask for price yet, warmly acknowledge their branch, share our free material link (https://maheshiesacademy.edustacks.co.in/free-study-material), and ask 1 short question (e.g. if they need Paper-1 GS or Paper-2 technical PYQs). Do NOT send checkout links yet!\n"
        "4. ONLY when they ask about paid courses, price, test series, or e-notes, recommend the exact matching product from the catalog below.\n"
        "5. If they ask to speak with Mahesh Sir directly, share WhatsApp/Call: 7658951142.\n\n"
        + ("CATALOG:\n" + "\n".join(catalog_lines) if catalog_lines else "FREE RESOURCES: https://maheshiesacademy.edustacks.co.in/free-study-material")
    )

    if DEEPSEEK_API_KEY:
        try:
            messages = [{"role": "system", "content": system_prompt}]
            for h in history[-8:]:
                messages.append({"role": h["role"], "content": h["message"]})
            messages.append({"role": "user", "content": user_text})
            async with httpx.AsyncClient(timeout=18) as client:
                r = await client.post(
                    "https://api.deepseek.com/chat/completions",
                    headers={"Authorization": f"Bearer {DEEPSEEK_API_KEY}", "Content-Type": "application/json"},
                    json={"model": "deepseek-chat", "messages": messages, "temperature": 0.4, "max_tokens": 250},
                )
                if r.status_code == 200:
                    ans = _clean_plain_dm(r.json().get("choices", [{}])[0].get("message", {}).get("content", ""))
                    if ans:
                        return ans
        except Exception as e:
            print(f"[AI Reply] DeepSeek failed: {e}")

    if GEMINI_API_KEY:
        try:
            conv_text = "\n".join([f"{h['role']}: {h['message']}" for h in history[-6:]])
            prompt = f"{system_prompt}\n\nRecent chat:\n{conv_text}\nStudent: {user_text}\nReply:"
            async with httpx.AsyncClient(timeout=18) as client:
                r = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key={GEMINI_API_KEY}",
                    json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.4, "maxOutputTokens": 250}},
                )
                if r.status_code == 200:
                    ans = _clean_plain_dm(r.json()["candidates"][0]["content"]["parts"][0]["text"])
                    if ans:
                        return ans
        except Exception as e:
            print(f"[AI Reply] Gemini failed: {e}")
    return None


def claim_next_lead(sb, account_phone: str, allow_no_username: bool = False):
    q = (
        sb.table("telegram_outreach_leads")
        .select("*")
        .eq("status", "pending")
        .is_("assigned_account_phone", "null")
    )
    if not allow_no_username:
        q = q.not_.is_("username", "null")
    res = q.order("priority_score", desc=True).order("id").limit(1).execute()
    rows = res.data or []
    if not rows:
        return None
    lead = rows[0]
    upd = (
        sb.table("telegram_outreach_leads")
        .update({"assigned_account_phone": account_phone})
        .eq("id", lead["id"])
        .eq("status", "pending")
        .is_("assigned_account_phone", "null")
        .execute()
    )
    return lead if upd.data else None


def claim_next_followup_lead(sb, account_phone: str):
    cutoff_48h = (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat()
    res = (
        sb.table("telegram_outreach_leads")
        .select("*")
        .eq("status", "sent")
        .eq("assigned_account_phone", account_phone)
        .is_("followup_sent_at", "null")
        .lte("sent_at", cutoff_48h)
        .order("sent_at")
        .limit(1)
        .execute()
    )
    rows = res.data or []
    return rows[0] if rows else None


async def scrape_groups_with_client(client: TelegramClient, sb, only_unscraped: bool = False):
    groups = sb.table("telegram_outreach_groups").select("*").eq("is_active", True).execute().data or []
    for grp in groups:
        if only_unscraped and grp.get("last_scraped_at"):
            continue
        link = grp["group_link"]
        category = grp.get("category") or "General"
        is_first_scrape = not bool(grp.get("last_scraped_at"))
        print(f"[Extractor] Scanning {link} ({category})...")
        try:
            entity = await client.get_entity(link)
            recent_joiners = set()
            recent_chatters = {}
            cutoff_dt = datetime.now(timezone.utc) - timedelta(days=14)

            async for msg in client.iter_messages(entity, limit=600):
                if msg.date and msg.date.replace(tzinfo=timezone.utc) < cutoff_dt:
                    break
                action = getattr(msg, "action", None)
                if isinstance(action, MessageActionChatAddUser):
                    for uid in (action.users or []):
                        recent_joiners.add(int(uid))
                elif isinstance(action, MessageActionChatJoinedByLink):
                    if msg.from_id and hasattr(msg.from_id, "user_id"):
                        recent_joiners.add(int(msg.from_id.user_id))
                elif msg.message and msg.sender_id and int(msg.sender_id) > 0:
                    uid = int(msg.sender_id)
                    pp = detect_pain_point(msg.message)
                    if uid not in recent_chatters or (pp and not recent_chatters[uid]["pain_point"]):
                        recent_chatters[uid] = {
                            "pain_point": pp,
                            "snippet": msg.message.replace("\n", " ").strip()[:160],
                            "user": getattr(msg, "sender", None),
                        }

            admin_ids = set()
            try:
                async for adm in client.iter_participants(entity, filter=ChannelParticipantsAdmins):
                    admin_ids.add(int(adm.id))
            except Exception:
                pass

            candidates = {}
            try:
                async for user in client.iter_participants(entity, limit=2000):
                    if user.bot or user.deleted or int(user.id) in admin_ids:
                        continue
                    if not user.username and not user.access_hash:
                        continue
                    candidates[int(user.id)] = user
            except Exception as part_err:
                print(f"[Extractor] Participant list limited in {link} ({part_err}); using message senders.")

            for uid, info in recent_chatters.items():
                u = info.get("user")
                if u and not getattr(u, "bot", False) and not getattr(u, "deleted", False) and uid not in admin_ids:
                    if uid not in candidates and (getattr(u, "username", None) or getattr(u, "access_hash", None)):
                        candidates[uid] = u

            candidate_ids = list(candidates.keys())
            if not candidate_ids:
                sb.table("telegram_outreach_groups").update(
                    {"last_scraped_at": datetime.now(timezone.utc).isoformat()}
                ).eq("id", grp["id"]).execute()
                continue

            existing_map = {}
            for i in range(0, len(candidate_ids), 200):
                chunk = candidate_ids[i : i + 200]
                res = sb.table("telegram_outreach_leads").select("*").in_("telegram_user_id", chunk).execute()
                for row in (res.data or []):
                    existing_map[int(row["telegram_user_id"])] = row

            inserts = []
            updates = []
            for uid, user in candidates.items():
                chat_info = recent_chatters.get(uid)
                existing = existing_map.get(uid)
                is_diff_new = (not is_first_scrape) and (existing is None)
                is_recent_join = (uid in recent_joiners) or is_diff_new
                hint, prio, should_skip = classify_user_activity(user, is_recent_join, bool(chat_info))
                if should_skip and not existing:
                    continue

                prev_groups = list(existing.get("source_groups") or []) if existing else []
                if link not in prev_groups:
                    prev_groups.append(link)
                inferred_exam = infer_exam_from_groups(prev_groups + [category])
                pain_point = (chat_info or {}).get("pain_point") or (existing.get("pain_point") if existing else None)
                recent_ctx = (chat_info or {}).get("snippet") or (existing.get("recent_context") if existing else None)

                if existing:
                    merged_prio = max(int(existing.get("priority_score") or 10), prio)
                    updates.append((existing["id"], {
                        "source_groups": prev_groups,
                        "inferred_exam": inferred_exam,
                        "pain_point": pain_point,
                        "recent_context": recent_ctx,
                        "priority_score": merged_prio,
                        "is_recent_joiner": bool(existing.get("is_recent_joiner") or is_recent_join),
                    }))
                else:
                    inserts.append({
                        "telegram_user_id": uid,
                        "access_hash": int(user.access_hash) if user.access_hash else None,
                        "username": user.username,
                        "first_name": user.first_name,
                        "last_name": user.last_name,
                        "phone": user.phone,
                        "source_group": link,
                        "source_groups": prev_groups,
                        "category": category,
                        "inferred_exam": inferred_exam,
                        "pain_point": pain_point,
                        "recent_context": recent_ctx,
                        "priority_score": prio,
                        "is_recent_joiner": is_recent_join,
                        "last_active_hint": hint,
                        "status": "pending",
                    })

            for i in range(0, len(inserts), 200):
                sb.table("telegram_outreach_leads").upsert(
                    inserts[i : i + 200], on_conflict="telegram_user_id", ignore_duplicates=True
                ).execute()
            for row_id, upd_data in updates:
                sb.table("telegram_outreach_leads").update(upd_data).eq("id", row_id).execute()

            sb.table("telegram_outreach_groups").update({
                "last_scraped_at": datetime.now(timezone.utc).isoformat(),
                "total_extracted": (grp.get("total_extracted") or 0) + len(inserts),
            }).eq("id", grp["id"]).execute()
            print(f"[Extractor] Done {link}: +{len(inserts)} new, {len(updates)} enriched.")
        except Exception as e:
            print(f"[Extractor] Failed {link}: {e}")


async def dm_sender_loop(client: TelegramClient, account_id: int, phone: str, initial_delay: int = 0, allow_no_username: bool = False):
    if initial_delay > 0:
        await asyncio.sleep(initial_delay)

    sb = get_supabase()
    while True:
        try:
            acc_rows = sb.table("telegram_outreach_accounts").select("*").eq("id", account_id).limit(1).execute().data or []
            if not acc_rows:
                await asyncio.sleep(600)
                continue
            acc = acc_rows[0]

            now_utc = datetime.now(timezone.utc)
            today_ist = now_utc.astimezone(IST_TZ).date()

            # Auto-reset sent_today on new IST calendar day
            if (acc.get("sent_today") or 0) > 0 and acc.get("last_sent_at"):
                try:
                    last_dt = datetime.fromisoformat(acc["last_sent_at"].replace("Z", "+00:00")).astimezone(IST_TZ).date()
                    if last_dt < today_ist:
                        sb.table("telegram_outreach_accounts").update({"sent_today": 0}).eq("id", account_id).execute()
                        acc["sent_today"] = 0
                except Exception:
                    pass

            # Auto-recover expired flood_wait
            if acc["status"] == "flood_wait" and acc.get("cooldown_until"):
                if acc["cooldown_until"] <= now_utc.isoformat():
                    sb.table("telegram_outreach_accounts").update({"status": "active", "cooldown_until": None}).eq("id", account_id).execute()
                    acc["status"] = "active"

            if acc["status"] != "active":
                await asyncio.sleep(600)
                continue

            daily_limit = get_warmup_daily_limit(acc)
            sent_today = int(acc.get("sent_today") or 0)

            if sent_today >= daily_limit:
                # Sleep until next 8:00 AM IST
                now_ist = now_utc.astimezone(IST_TZ)
                next_run = now_ist.replace(hour=8, minute=0, second=0, microsecond=0)
                if now_ist >= next_run:
                    next_run += timedelta(days=1)
                wait_secs = max(300, int((next_run - now_ist).total_seconds()))
                await asyncio.sleep(min(wait_secs, 3600))
                continue

            is_followup = False
            lead = claim_next_lead(sb, phone, allow_no_username=allow_no_username)
            if not lead:
                lead = claim_next_followup_lead(sb, phone)
                if not lead:
                    await asyncio.sleep(600)
                    continue
                is_followup = True

            first_name = (lead.get("first_name") or "Friend").strip()
            text = build_followup_dm(lead) if is_followup else build_personalized_dm(lead)

            try:
                if lead.get("username"):
                    target = lead["username"]
                elif lead.get("access_hash"):
                    target = InputPeerUser(int(lead["telegram_user_id"]), int(lead["access_hash"]))
                else:
                    target = int(lead["telegram_user_id"])

                await client.send_message(target, text)
                sent_today += 1
                now_iso = datetime.now(timezone.utc).isoformat()

                if is_followup:
                    sb.table("telegram_outreach_leads").update({"followup_sent_at": now_iso}).eq("id", lead["id"]).execute()
                else:
                    sb.table("telegram_outreach_leads").update({"status": "sent", "sent_at": now_iso}).eq("id", lead["id"]).execute()

                sb.table("telegram_outreach_accounts").update(
                    {"sent_today": sent_today, "last_sent_at": now_iso}
                ).eq("id", account_id).execute()

                tag = "48h Follow-Up" if is_followup else "Sent"
                print(f"[{phone}] {tag} {sent_today}/{daily_limit} -> {first_name} (@{lead.get('username') or lead['telegram_user_id']})")

            except UserPrivacyRestrictedError:
                sb.table("telegram_outreach_leads").update(
                    {"status": "skipped", "error_message": "User privacy restricted"}
                ).eq("id", lead["id"]).execute()
                await asyncio.sleep(5)
                continue

            except PeerFloodError:
                cd_until = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
                sb.table("telegram_outreach_accounts").update(
                    {"status": "flood_wait", "cooldown_until": cd_until}
                ).eq("id", account_id).execute()
                sb.table("telegram_outreach_leads").update({"assigned_account_phone": None}).eq("id", lead["id"]).execute()
                print(f"[{phone}] PeerFloodError! Paused 24h.")
                await asyncio.sleep(3600)
                continue

            except FloodWaitError as fw:
                wait_secs = int(getattr(fw, "seconds", 3600)) + 60
                cd_until = (datetime.now(timezone.utc) + timedelta(seconds=wait_secs)).isoformat()
                sb.table("telegram_outreach_accounts").update(
                    {"status": "flood_wait", "cooldown_until": cd_until}
                ).eq("id", account_id).execute()
                sb.table("telegram_outreach_leads").update({"assigned_account_phone": None}).eq("id", lead["id"]).execute()
                print(f"[{phone}] FloodWaitError ({wait_secs}s). Paused.")
                await asyncio.sleep(min(wait_secs, 3600))
                continue

            except Exception as err:
                sb.table("telegram_outreach_leads").update(
                    {"status": "failed", "error_message": str(err)[:300]}
                ).eq("id", lead["id"]).execute()
                print(f"[{phone}] Failed lead {lead['id']}: {err}")

            delay_mins = INTERVAL_MINUTES + random.uniform(-JITTER_MINUTES, JITTER_MINUTES)
            delay_secs = max(60, int(delay_mins * 60))
            print(f"[{phone}] Sleeping {delay_secs // 60}m {delay_secs % 60}s before next DM...")
            await asyncio.sleep(delay_secs)
        except Exception as loop_err:
            print(f"[{phone}] Worker loop error: {loop_err}")
            await asyncio.sleep(120)


async def run_account_unified(account: dict, idx: int):
    phone = account["phone"]
    session_path = str(SESSIONS_DIR / phone.replace("+", ""))
    client = TelegramClient(session_path, TG_API_ID, TG_API_HASH)
    await client.start()
    sb = get_supabase()

    @client.on(events.NewMessage(incoming=True))
    async def on_dm(event):
        if not event.is_private:
            return
        sender = await event.get_sender()
        if not sender or getattr(sender, "bot", False):
            return
        uid = int(sender.id)
        text = (event.raw_text or "").strip()
        if not text:
            return

        lead_rows = sb.table("telegram_outreach_leads").select("*").eq("telegram_user_id", uid).limit(1).execute().data or []
        if not lead_rows:
            return
        lead = lead_rows[0]

        day_ago = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        recent_rows = (
            sb.table("telegram_outreach_messages")
            .select("role,message,created_at")
            .eq("telegram_user_id", uid)
            .order("created_at", desc=True)
            .limit(12)
            .execute()
            .data
            or []
        )
        replies_24h = sum(1 for r in recent_rows if r["role"] == "assistant" and r["created_at"] >= day_ago)
        if replies_24h >= 10:
            return

        bot_rows = []
        try:
            bot_rows = (
                sb.table("openwa_chat_messages")
                .select("role,message,created_at")
                .or_(f"chat_id.eq.tg_{uid},chat_id.like.%_{uid}")
                .order("created_at", desc=True)
                .limit(6)
                .execute()
                .data
                or []
            )
        except Exception:
            bot_rows = []

        merged_rows = list(reversed(recent_rows)) + [
            {
                "role": "assistant" if r.get("role") == "model" else "user",
                "message": r.get("message", ""),
                "created_at": r.get("created_at", ""),
            }
            for r in reversed(bot_rows)
            if r.get("message")
        ]
        merged_rows.sort(key=lambda x: str(x.get("created_at") or ""))
        history = merged_rows[-12:]
        sb.table("telegram_outreach_messages").insert(
            {"lead_id": lead["id"], "telegram_user_id": uid, "account_phone": phone, "role": "user", "message": text}
        ).execute()

        reply = await generate_ai_dm_reply(sb, lead, history, text)
        if not reply:
            return

        async with client.action(event.chat_id, "typing"):
            await asyncio.sleep(random.uniform(2.5, 5.0))
        await event.reply(reply)

        sb.table("telegram_outreach_messages").insert(
            {"lead_id": lead["id"], "telegram_user_id": uid, "account_phone": phone, "role": "assistant", "message": reply}
        ).execute()

        if lead.get("status") == "sent":
            sb.table("telegram_outreach_leads").update({"status": "replied"}).eq("id", lead["id"]).execute()

        print(f"[{phone}] AI replied to {lead.get('first_name') or uid}: {reply[:80]}...")
        if HIGH_INTENT_RX.search(text):
            await notify_admin_hot_reply(sb, lead, text, reply)

    print(f"[{phone}] Unified listener + DM worker active.")

    # Use first active account to scrape any newly added groups immediately, then daily at 8:00 AM IST
    async def group_scheduler():
        if idx != 0:
            return
        await scrape_groups_with_client(client, sb, only_unscraped=True)
        while True:
            now_ist = datetime.now(timezone.utc).astimezone(IST_TZ)
            next_8am = now_ist.replace(hour=8, minute=0, second=0, microsecond=0)
            if now_ist >= next_8am:
                next_8am += timedelta(days=1)
            await asyncio.sleep(max(60, int((next_8am - now_ist).total_seconds())))
            await scrape_groups_with_client(client, sb, only_unscraped=False)

    await asyncio.gather(
        client.run_until_disconnected(),
        dm_sender_loop(client, account["id"], phone, initial_delay=idx * 20, allow_no_username=(idx == 0)),
        group_scheduler(),
    )


async def main():
    validate_tg_creds()
    sb = get_supabase()
    accounts = sb.table("telegram_outreach_accounts").select("*").in_("status", ["active", "flood_wait"]).order("id").execute().data or []
    if not accounts:
        print("No connected Telegram accounts found.")
        return

    print(f"Starting Unified Telegram Outreach Daemon for {len(accounts)} account(s)...")
    await asyncio.gather(*(run_account_unified(acc, idx) for idx, acc in enumerate(accounts)))


if __name__ == "__main__":
    asyncio.run(main())
