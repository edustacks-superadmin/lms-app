-- Multi-Bot Telegram AI Registry & Lead Capture Tables
CREATE TABLE IF NOT EXISTS public.telegram_bots (
    id BIGSERIAL PRIMARY KEY,
    institute_id INTEGER NOT NULL DEFAULT 10,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    bot_username TEXT,
    bot_token TEXT NOT NULL,
    webhook_secret TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    state TEXT NOT NULL DEFAULT 'All India',
    exam_category TEXT NOT NULL DEFAULT 'General',
    subject_stream TEXT NOT NULL DEFAULT 'General',
    language_mode TEXT NOT NULL DEFAULT 'English',
    ai_model TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    system_prompt TEXT,
    quiz_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
    start_buttons JSONB NOT NULL DEFAULT '[]'::jsonb,
    store_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
    free_pyq_url TEXT DEFAULT 'https://maheshiesacademy.edustacks.co.in/questions-bank',
    coupon_code TEXT,
    channel_username TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.telegram_bot_leads (
    id BIGSERIAL PRIMARY KEY,
    bot_slug TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    phone TEXT,
    first_name TEXT,
    last_name TEXT,
    username TEXT,
    target_exam TEXT,
    streak_days INTEGER NOT NULL DEFAULT 0,
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(bot_slug, chat_id)
);

ALTER TABLE public.openwa_chat_messages
    ADD COLUMN IF NOT EXISTS bot_slug TEXT DEFAULT 'main-student';

CREATE INDEX IF NOT EXISTS idx_openwa_chat_messages_bot_slug
    ON public.openwa_chat_messages(bot_slug, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_telegram_bot_leads_bot_slug
    ON public.telegram_bot_leads(bot_slug, last_active_at DESC);
