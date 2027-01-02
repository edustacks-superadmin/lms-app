"""
Multi-Channel Desktop App Upgrade Campaign (Email + WhatsApp + Mobile Push)
for Mahesh IES Academy students using the old Electron Desktop App.

Targets students found in `user_sessions` with Desktop App sessions (and/or all
active mobile `push_tokens` when `--all-mobile` is passed).

Usage:
  python scripts/notify_desktop_upgrade.py --dry-run
  python scripts/notify_desktop_upgrade.py --send
  python scripts/notify_desktop_upgrade.py --send --all-mobile
"""

import argparse
import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

import requests
from dotenv import dotenv_values
from supabase import create_client

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_LOCAL = ROOT_DIR / "next-app" / ".env.local"

WIN_URL = "https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-Setup-latest.exe"
MAC_URL = "https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/downloads/Mahesh-IES-Academy-latest-universal.dmg"
ANDROID_URL = "https://play.google.com/store/apps/details?id=com.maheshiesacademy.mobile"


def load_env() -> dict:
    env = dotenv_values(ENV_LOCAL) if ENV_LOCAL.exists() else {}

    def get(k: str) -> str:
        return os.environ.get(k) or env.get(k) or ""

    return {
        "supabase_url": get("NEXT_PUBLIC_SUPABASE_URL"),
        "supabase_key": get("SUPABASE_SERVICE_ROLE_KEY"),
        "openwa_url": get("OPENWA_GATEWAY_URL") or get("OPENWA_URL"),
        "openwa_key": get("OPENWA_API_KEY") or get("OPENWA_SECRET"),
        "openwa_session": get("OPENWA_SESSION_ID"),
        "smtp_host": get("SMTP_HOST") or "smtp.gmail.com",
        "smtp_port": int(get("SMTP_PORT") or 465),
        "smtp_user": get("SMTP_USER") or get("EMAIL_USER"),
        "smtp_pass": get("SMTP_PASS") or get("EMAIL_PASS"),
        "from_email": get("SMTP_FROM") or get("SMTP_USER") or "maheshiesacademy@gmail.com",
    }


def normalize_phone(raw: str) -> str:
    digits = "".join(ch for ch in str(raw or "") if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def build_whatsapp_text(first_name: str) -> str:
    return (
        f"Hi {first_name} 👋\n\n"
        "⚡ *New Lightweight Mahesh IES Academy Desktop App (v1.1.0 — ~10 MB) is Live!*\n"
        "It is 10x faster, uses much less RAM, and includes offline PYQ search.\n\n"
        f"💻 *Windows (.exe):* {WIN_URL}\n"
        f"🍎 *Mac (.dmg):* {MAC_URL}\n\n"
        "🛠 *Quick Install Guide (If Blocked):*\n"
        "1. Double-click the downloaded `.exe`.\n"
        "2. If Windows shows *\"Windows protected your PC\"* -> click *More info* -> *Run anyway*.\n"
        "3. If Quick Heal / McAfee / Defender blocks it -> open Antivirus -> *Quarantine / Protection History* -> *Restore & Allow*.\n"
        "4. Log in with your registered email/phone to access all courses!\n\n"
        "Need help? Reply here or call/WhatsApp *7658951142*."
    )


def build_email_html(first_name: str) -> str:
    return f"""
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
      <h2 style="color: #1e3a8a;">⚡ Upgrade to the New Lightweight Desktop App (~10 MB)</h2>
      <p>Hi <b>{first_name}</b>,</p>
      <p>We replaced the older heavy Desktop App with a brand-new <b>10x faster, lightweight Desktop App</b> for Windows and Mac.</p>
      <p style="margin: 20px 0;">
        <a href="{WIN_URL}" style="background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block;margin-right:10px;">Download for Windows (.exe)</a>
        <a href="{MAC_URL}" style="background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block;">Download for Mac (.dmg)</a>
      </p>
      <div style="background:#f8fafc;border-left:4px solid #f59e0b;padding:14px 16px;border-radius:6px;">
        <b>If Windows or Antivirus blocks the installer:</b>
        <ol style="margin:8px 0 0 18px;padding:0;">
          <li><b>Windows SmartScreen ("Windows protected your PC"):</b> Click <b>More info</b> → <b>Run anyway</b>.</li>
          <li><b>Antivirus (Quick Heal / McAfee / Windows Defender):</b> Open Antivirus → <b>Quarantine / Protection History</b> → <b>Restore &amp; Allow</b> (or pause protection for 5 mins during install).</li>
          <li>Open <b>Mahesh IES Academy</b> from your Desktop and log in with your registered email/phone.</li>
        </ol>
      </div>
      <p style="margin-top:18px;font-size:14px;color:#475569;">
        Also available on Android: <a href="{ANDROID_URL}">Google Play Store</a><br/>
        Need help? Call or WhatsApp <b>7658951142</b>.
      </p>
    </div>
    """


def send_expo_push_batch(tokens: list[str], title: str, body: str) -> int:
    sent = 0
    for t in tokens:
        try:
            r = requests.post(
                "https://exp.host/--/api/v2/push/send",
                headers={"Accept": "application/json", "Content-Type": "application/json"},
                json={
                    "to": t,
                    "sound": "default",
                    "title": title,
                    "body": body,
                    "data": {"type": "desktop_upgrade", "url": WIN_URL},
                },
                timeout=15,
            )
            if r.ok:
                sent += 1
        except Exception as e:
            print(f"[Expo Push error]: {e}")
    return sent


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Count targets without sending.")
    parser.add_argument("--send", action="store_true", help="Actually send Push, Email, and WhatsApp.")
    parser.add_argument("--all-mobile", action="store_true", help="Send Mobile Push to all active push_tokens, not only desktop users.")
    parser.add_argument("--whatsapp-only", action="store_true", help="Send only WhatsApp messages (skip Email & Push).")
    args = parser.parse_args()

    cfg = load_env()
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])

    # 1. Find members who have used the Desktop App in `user_sessions`
    sess_res = (
        sb.table("user_sessions")
        .select("*")
        .limit(5000)
        .execute()
    )
    desktop_member_ids = set()
    for row in sess_res.data or []:
        b = str(row.get("browser_name") or row.get("browser") or row.get("user_agent") or "").lower()
        dt = str(row.get("device_type") or "").lower()
        if "desktop" in b or "electron" in b or "maheshiesdesktopapp" in b:
            mid = row.get("user_id")
            if mid:
                desktop_member_ids.add(mid)

    members = []
    if desktop_member_ids:
        m_res = (
            sb.table("members")
            .select("id, auth_user_id, email, phone_number, first_name, display_name")
            .in_("auth_user_id", list(desktop_member_ids)[:1000])
            .execute()
        )
        members = m_res.data or []
    member_int_ids = [m["id"] for m in members if m.get("id") is not None]

    # 2. Fetch active mobile Expo push tokens
    pt_query = sb.table("push_tokens").select("member_id, expo_push_token").eq("is_active", True)
    if not args.all_mobile:
        if member_int_ids:
            pt_query = pt_query.in_("member_id", member_int_ids[:1000])
        else:
            pt_query = None
    pt_res_data = pt_query.limit(5000).execute().data if pt_query is not None else []
    push_tokens = list({r["expo_push_token"] for r in (pt_res_data or []) if r.get("expo_push_token")})

    emails = [m for m in members if m.get("email")]
    phones = [m for m in members if len(normalize_phone(m.get("phone_number"))) >= 10]

    print(
        f"[Targets] Old Desktop Users: {len(members)} | "
        f"Emails: {len(emails)} | WhatsApp Phones: {len(phones)} | "
        f"Mobile Push Tokens: {len(push_tokens)}"
    )

    if not args.send or args.dry_run:
        print("[DRY RUN] Pass `--send` (after R2 upload finishes) to dispatch notifications.")
        return

    # Dispatch Mobile Push
    if push_tokens and not args.whatsapp_only:
        n_push = send_expo_push_batch(
            push_tokens,
            "⚡ New Lightweight Desktop App Ready (10 MB)!",
            "10x faster Windows & Mac app is live. Download now from the footer or maheshiesacademy.edustacks.co.in",
        )
        print(f"[Mobile Push] Sent to {n_push} devices.")

    # Dispatch WhatsApp via OpenWA (auto-resolve active 'ready' session if needed)
    wa_sent = 0
    if cfg["openwa_url"]:
        headers = {"Content-Type": "application/json"}
        if cfg["openwa_key"]:
            headers["X-Api-Key"] = cfg["openwa_key"]
        active_sid = cfg["openwa_session"]
        try:
            sr = requests.get(f"{cfg['openwa_url'].rstrip('/')}/api/sessions", headers=headers, timeout=10)
            if sr.ok:
                for sess in sr.json() or []:
                    if sess.get("status") == "ready" and sess.get("id"):
                        active_sid = sess["id"]
                        break
        except Exception:
            pass
        if active_sid:
            wa_endpoint = f"{cfg['openwa_url'].rstrip('/')}/api/sessions/{active_sid}/messages/send-text"
            for m in phones:
                first_name = (m.get("first_name") or m.get("display_name") or "Aspirant").strip().split()[0]
                chat_id = f"{normalize_phone(m['phone_number'])}@c.us"
                try:
                    r = requests.post(
                        wa_endpoint,
                        headers=headers,
                        json={"chatId": chat_id, "text": build_whatsapp_text(first_name)},
                        timeout=20,
                    )
                    if r.ok:
                        wa_sent += 1
                except Exception:
                    pass
    print(f"[WhatsApp] Sent: {wa_sent}/{len(phones)}")

    if args.whatsapp_only:
        return

    # Dispatch Email via SMTP (fall back to institute_settings in Supabase)
    if not cfg["smtp_user"] or not cfg["smtp_pass"]:
        try:
            s_res = (
                sb.table("institute_settings")
                .select("smtp_host, smtp_port, smtp_user, smtp_password, smtp_from_email, gmail_app_credentials")
                .eq("institute_id", 10)
                .limit(1)
                .execute()
            )
            if s_res.data:
                st = s_res.data[0]
                creds = st.get("gmail_app_credentials") or {}
                if isinstance(creds, list) and creds:
                    creds = creds[0]
                cfg["smtp_host"] = st.get("smtp_host") or cfg["smtp_host"]
                cfg["smtp_port"] = int(st.get("smtp_port") or cfg["smtp_port"] or 465)
                cfg["smtp_user"] = (creds.get("email") if isinstance(creds, dict) else None) or st.get("smtp_user") or cfg["smtp_user"]
                cfg["smtp_pass"] = (creds.get("app_password") or creds.get("password") if isinstance(creds, dict) else None) or st.get("smtp_password") or cfg["smtp_pass"]
                cfg["from_email"] = st.get("smtp_from_email") or cfg["smtp_user"] or cfg["from_email"]
        except Exception as e:
            print(f"[SMTP settings lookup warning]: {e}")

    em_sent = 0
    if cfg["smtp_user"] and cfg["smtp_pass"] and emails:
        try:
            smtp_cls = smtplib.SMTP_SSL if cfg["smtp_port"] == 465 else smtplib.SMTP
            with smtp_cls(cfg["smtp_host"], cfg["smtp_port"], timeout=25) as srv:
                if cfg["smtp_port"] != 465:
                    srv.starttls()
                srv.login(cfg["smtp_user"], cfg["smtp_pass"])
                for m in emails:
                    first_name = (m.get("first_name") or m.get("display_name") or "Aspirant").strip().split()[0]
                    msg = MIMEMultipart("alternative")
                    msg["Subject"] = "⚡ Upgrade to the New Lightweight Mahesh IES Desktop App (~10 MB)"
                    msg["From"] = cfg["from_email"]
                    msg["To"] = m["email"]
                    msg.attach(MIMEText(build_email_html(first_name), "html"))
                    srv.sendmail(cfg["from_email"], [m["email"]], msg.as_string())
                    em_sent += 1
        except Exception as e:
            print(f"[Email error]: {e}")
    print(f"[Email] Sent: {em_sent}/{len(emails)}")


if __name__ == "__main__":
    main()
