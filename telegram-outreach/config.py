import os
import re
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client, Client

BASE_DIR = Path(__file__).resolve().parent
SESSIONS_DIR = BASE_DIR / "sessions"
SESSIONS_DIR.mkdir(exist_ok=True)

# Load local .env first, then fall back to ../next-app/.env.local for Supabase keys
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / "next-app" / ".env.local", override=False)

TG_API_ID = int(os.getenv("TG_API_ID") or "0")
TG_API_HASH = (os.getenv("TG_API_HASH") or "").strip()

SUPABASE_URL = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
SUPABASE_KEY = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()

DAILY_LIMIT_PER_ACCOUNT = int(os.getenv("DAILY_LIMIT_PER_ACCOUNT") or "15")
INTERVAL_MINUTES = int(os.getenv("INTERVAL_MINUTES") or "30")
JITTER_MINUTES = int(os.getenv("JITTER_MINUTES") or "3")

DEEPSEEK_API_KEY = (os.getenv("DEEPSEEK_API_KEY") or "").strip()
GEMINI_API_KEY = (os.getenv("GEMINI_API_KEY") or "").strip()
TELEGRAM_BOT_TOKEN = (os.getenv("TELEGRAM_BOT_TOKEN") or "").strip()
TELEGRAM_ADMIN_CHAT_IDS = [s.strip() for s in (os.getenv("TELEGRAM_ADMIN_CHAT_IDS") or "").split(",") if s.strip()]

PAIN_POINT_RULES = [
    ("Paper-I (GS + Tamil / Aptitude)", re.compile(r"\b(gs|general\s*studies|tamil|aptitude|polity|history|economy|current\s*affairs)\b", re.I)),
    ("Needs Solved PYQs & Mock Tests", re.compile(r"\b(pyq|previous\s*year|mock|test\s*series|mcq|question\s*paper|practice)\b", re.I)),
    ("Needs E-Notes / Formula Revision", re.compile(r"\b(notes|e-?notes|pdf|formula|revision|material|book|chart)\b", re.I)),
    ("Needs Study Plan & Guidance", re.compile(r"\b(syllabus|cutoff|cut-?off|exam\s*date|notification|strategy|plan|how\s*to\s*prepare|doubt)\b", re.I)),
]


def detect_pain_point(text: str):
    if not text:
        return None
    for label, rx in PAIN_POINT_RULES:
        if rx.search(text):
            return label
    return None


def infer_exam_from_groups(groups_and_categories: list[str]) -> str:
    joined = " ".join(groups_and_categories).lower()
    if any(k in joined for k in ["mech", "399"]):
        return "TNPSC Mechanical (Code 399)"
    if any(k in joined for k in ["eee", "electrical", "400"]):
        return "TNPSC EEE (Code 400)"
    if any(k in joined for k in ["jdo", "diploma", "surveyor", "draftsman", "draughtsman", "443"]):
        return "TNPSC Diploma / JDO"
    if "gate" in joined and "ssc" in joined:
        return "GATE & SSC JE Civil"
    if "gate" in joined:
        return "GATE Engineering"
    if "ssc" in joined:
        return "SSC JE / RRB JE"
    if "appsc" in joined or "tspsc" in joined:
        return "APPSC / TSPSC AEE"
    if "civil" in joined or "ae" in joined or "398" in joined:
        return "TNPSC AE Civil (Code 398)"
    if "gs" in joined or "general" in joined:
        return "TNPSC General Studies & Aptitude"
    return "TNPSC / GATE / SSC JE"


def pick_bot_for_exam(exam: str = "", pain: str = "") -> tuple[str, str]:
    joined = f"{exam} {pain}".lower()
    if "appsc" in joined or "tspsc" in joined:
        return "@APTSPSC_MentorBot", "https://t.me/APTSPSC_MentorBot"
    if "physics" in joined or "trb" in joined:
        return "@MaheshTRBPhysicsBot", "https://t.me/MaheshTRBPhysicsBot"
    if "gate math" in joined or "mathematics" in joined:
        return "@MaheshGATEMathsBot", "https://t.me/MaheshGATEMathsBot"
    if any(k in joined for k in ["general studies", "group 4", "group 2", "group 1", "paper-i", "gs"]):
        return "@MaheshGSBot", "https://t.me/MaheshGSBot"
    return "@MaheshEnggBot", "https://t.me/MaheshEnggBot"


def build_personalized_dm(lead: dict) -> str:
    first_name = (lead.get("first_name") or "Friend").strip()
    exam = lead.get("inferred_exam") or lead.get("category") or "TNPSC / GATE / SSC JE"
    pain = lead.get("pain_point") or ""
    bot_handle, bot_url = pick_bot_for_exam(exam, pain)

    if pain == "Paper-I (GS + Tamil / Aptitude)":
        return (
            f"Hi {first_name}! Noticed you're preparing for {exam}.\n\n"
            "Most technical aspirants lose rank in Paper-I (General Studies, Tamil & Aptitude).\n"
            f"Practice free daily GS/Tamil PYQs & ask doubts 24/7 on our AI Mentor Bot ({bot_handle}):\n"
            f"🤖 Start Free Bot: {bot_url}\n"
            "📄 Free PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material"
        )
    if pain == "Needs Solved PYQs & Mock Tests":
        return (
            f"Hi {first_name}! Saw you're targeting {exam}.\n\n"
            f"Practice free topic-wise solved PYQs & ask doubts 24/7 on our AI Mentor Bot ({bot_handle}):\n"
            f"🤖 Start Free Bot: {bot_url}\n"
            "📚 Free Practice Bank: https://maheshiesacademy.edustacks.co.in/questions-bank"
        )
    if pain == "Needs E-Notes / Formula Revision":
        return (
            f"Hi {first_name}! Hope your {exam} prep is going strong.\n\n"
            f"Get formula charts, revision notes & instant doubt solving on our AI Mentor Bot ({bot_handle}):\n"
            f"🤖 Start Free Bot: {bot_url}\n"
            "📄 Free PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material"
        )

    return (
        f"Hi {first_name}! Preparing for {exam}?\n\n"
        f"Use our free 24/7 AI Study Mentor Bot ({bot_handle}) for daily MCQs, doubts & PYQs:\n"
        f"🤖 Start Free Bot: {bot_url}\n"
        "📄 Free PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material"
    )


def build_followup_dm(lead: dict) -> str:
    first_name = (lead.get("first_name") or "Friend").strip()
    exam = lead.get("inferred_exam") or lead.get("category") or "TNPSC / GATE / SSC JE"
    bot_handle, bot_url = pick_bot_for_exam(exam)
    return (
        f"Hey {first_name}, quick reminder for your {exam} prep — you can practice free PYQs & ask doubts anytime on our AI Mentor Bot ({bot_handle}):\n"
        f"🤖 {bot_url}\n"
        "All the best for your exam!"
    )


def get_supabase() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise RuntimeError("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env or ../next-app/.env.local")
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def validate_tg_creds():
    if not TG_API_ID or not TG_API_HASH:
        raise RuntimeError(
            "Missing TG_API_ID or TG_API_HASH. Get them free from https://my.telegram.org and add to telegram-outreach/.env"
        )
