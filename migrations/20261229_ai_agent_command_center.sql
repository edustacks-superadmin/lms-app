-- Central AI Agent Command Center (Phase 1: 30 Agents Registry + Execution Telemetry)

CREATE TABLE IF NOT EXISTS ai_agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    division TEXT NOT NULL,
    description TEXT,
    model_tier TEXT NOT NULL DEFAULT 'flash', -- 'rules' | 'flash' | 'reasoning'
    provider TEXT NOT NULL DEFAULT 'gemini',  -- 'internal' | 'gemini' | 'deepseek' | 'openai'
    schedule_type TEXT NOT NULL DEFAULT 'on_demand', -- 'realtime' | 'webhook' | 'cron' | 'on_demand'
    status TEXT NOT NULL DEFAULT 'active',    -- 'active' | 'paused' | 'error'
    endpoint_path TEXT,
    daily_budget_inr NUMERIC(10, 2) NOT NULL DEFAULT 50.00,
    daily_token_cap INTEGER NOT NULL DEFAULT 500000,
    runs_today INTEGER NOT NULL DEFAULT 0,
    errors_today INTEGER NOT NULL DEFAULT 0,
    tokens_today INTEGER NOT NULL DEFAULT 0,
    cost_today_inr NUMERIC(10, 4) NOT NULL DEFAULT 0,
    last_heartbeat_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_agent_runs (
    id BIGSERIAL PRIMARY KEY,
    agent_id TEXT NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'ok', -- 'ok' | 'error' | 'skipped'
    provider TEXT,
    model TEXT,
    latency_ms INTEGER,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    cost_inr NUMERIC(10, 4) NOT NULL DEFAULT 0,
    error_message TEXT,
    meta JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_agent_runs_agent_created ON ai_agent_runs(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_agent_runs_created ON ai_agent_runs(created_at DESC);

-- Seed 9 Live Agents + 21 Phase-1 Expansion Agents (30 Total)
INSERT INTO ai_agents (id, name, division, description, model_tier, provider, schedule_type, status, endpoint_path, daily_budget_inr)
VALUES
    -- 9 Live Agents
    ('student-ai-chat', 'Student AI Learning Assistant', 'Learning & Retention', 'Answers student doubts, explains concepts, and recommends courses in app & web.', 'flash', 'gemini', 'realtime', 'active', '/api/student/chat', 150.00),
    ('exam-diagnostic', 'AI Exam Diagnostic Coach', 'Learning & Retention', 'Analyzes exam attempts for score recovery potential and weak-area plans.', 'reasoning', 'gemini', 'on_demand', 'active', '/api/student/exam/analyze', 100.00),
    ('enotes-practice-mcqs', 'eNotes Practice & Formula Extractor', 'Learning & Retention', 'Generates and caches topic-level practice MCQs and formula cards for eNotes.', 'flash', 'gemini', 'on_demand', 'active', '/api/student/enotes/practice-mcqs', 80.00),
    ('ai-study-mentor', 'AI Study Mentor', 'Learning & Retention', 'Generates personalized study plans and milestone guidance.', 'flash', 'gemini', 'on_demand', 'active', 'lib/aiStudyMentor.js', 50.00),
    ('telegram-outreach-listener', 'Telegram Multi-SIM AI Reply Listener', 'Outreach & Sales', '24/7 Telethon listener on Oracle VM replying to leads and alerting hot intent.', 'flash', 'deepseek', 'realtime', 'active', 'telegram-outreach/reply_listener.py', 100.00),
    ('telegram-student-webhook', 'Telegram Student Bot Webhook', 'Outreach & Sales', 'Handles incoming student queries on the main academy Telegram bot.', 'flash', 'gemini', 'webhook', 'active', '/api/telegram-student-webhook', 50.00),
    ('telegram-custom-bots', 'Custom Telegram Bots & Re-engagement', 'Outreach & Sales', 'Handles slug-based Telegram bots and automated student re-engagement cron.', 'flash', 'gemini', 'cron', 'active', '/api/cron/bot-reengagement', 50.00),
    ('exam-subject-classifier', 'Exam Subject Classifier', 'Content & QA', 'Auto-tags exam questions by subject and topic.', 'flash', 'gemini', 'on_demand', 'active', '/api/exams/[id]/classify-subjects', 40.00),
    ('folder-subject-classifier', 'Question Folder Subject Classifier', 'Content & QA', 'Auto-classifies question-bank folders into subjects.', 'flash', 'gemini', 'on_demand', 'active', '/api/folders/[id]/classify-subjects', 40.00),

    -- 21 Phase-1 Expansion Agents (Command Center, QA, Pan-India SEO, Social & Sales)
    ('watchdog-supervisor', 'Central Watchdog Supervisor', 'Command Center', 'Checks all agent heartbeats, error spikes & budgets; sends Admin Telegram digest.', 'rules', 'internal', 'cron', 'active', '/api/cron/agent-watchdog', 0.00),
    ('ai-quota-router', 'AI Quota & Failover Router', 'Command Center', 'Tracks 429/402 provider failures and coordinates Gemini/DeepSeek failover.', 'rules', 'internal', 'realtime', 'active', 'lib/server/aiAdminAlert.js', 0.00),
    ('roi-attribution-auditor', 'Revenue Attribution & Cost Guard', 'Command Center', 'Matches AI spend vs Razorpay orders and flags budget overruns.', 'rules', 'internal', 'cron', 'paused', '/api/cron/roi-audit', 0.00),
    ('fraud-otp-guard', 'Fake Account & OTP Abuse Guard', 'Command Center', 'Detects disposable numbers, OTP spam, and suspicious multi-device sharing.', 'rules', 'internal', 'realtime', 'paused', '/api/auth/guard', 0.00),
    ('broken-media-qa', 'Broken Image & Answer Key QA Auditor', 'Content & QA', 'Scans questions and posts for broken R2 images or missing answer keys.', 'rules', 'internal', 'cron', 'paused', '/api/cron/qa-audit', 0.00),
    ('bilingual-hindi-translator', 'Hindi PYQ & Solution Translator', 'Content & QA', 'Translates GS, Aptitude, and Technical PYQs into Hindi for Pan-India reach.', 'flash', 'deepseek', 'on_demand', 'paused', '/api/admin/translate-hindi', 100.00),
    ('bilingual-tamil-translator', 'Tamil PYQ & Solution Translator', 'Content & QA', 'Translates TNPSC GS, Aptitude & Tamil Eligibility explanations.', 'flash', 'gemini', 'on_demand', 'paused', '/api/admin/translate-tamil', 80.00),
    ('product-catalog-qa', 'Store Product Description & Tag Auditor', 'Content & QA', 'Verifies product descriptions match linked courses and question counts.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/product-qa', 20.00),
    ('portal-watcher-upsc-ese', 'UPSC ESE & GATE Portal Watcher', 'Acquisition & SEO', 'Monitors UPSC & IIT GATE portals for new notices and drafts alerts.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/portal-watch-gate', 20.00),
    ('portal-watcher-ssc-rrb', 'SSC JE & RRB Recruitment Watcher', 'Acquisition & SEO', 'Monitors SSC & RRB boards for JE, ALP, NTPC, Group-D notifications.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/portal-watch-rrb', 20.00),
    ('portal-watcher-state-psc', 'State PSC AE/JE Watcher (TN/AP/TS/UP/MH)', 'Acquisition & SEO', 'Tracks state engineering recruitment boards across India.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/portal-watch-psc', 20.00),
    ('seo-page-builder-civil', 'Pan-India Civil Engineering SEO Builder', 'Acquisition & SEO', 'Creates syllabus, cutoff & PYQ guide posts for Civil aspirants.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/seo-civil', 30.00),
    ('seo-page-builder-mech-ee', 'Pan-India Mech & EEE SEO Builder', 'Acquisition & SEO', 'Creates syllabus, cutoff & PYQ guide posts for Mechanical & EEE aspirants.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/seo-mech-ee', 30.00),
    ('seo-indexnow-pinger', 'Search Console & IndexNow Pinger', 'Acquisition & SEO', 'Pings search engines immediately when new posts or PYQ pages publish.', 'rules', 'internal', 'webhook', 'paused', '/api/cron/indexnow', 0.00),
    ('yt-shorts-script-agent', 'YouTube Shorts & Reels Script Agent', 'Social & Video', 'Turns high-trap PYQs into 45s Shorts scripts in English, Hindi & Tamil.', 'flash', 'gemini', 'cron', 'paused', '/api/cron/shorts-scripts', 30.00),
    ('tg-daily-pyq-curator', 'Telegram Daily 5 PYQs Curator', 'Social & Video', 'Posts daily branch-wise 5-question quizzes to Telegram channels.', 'rules', 'internal', 'cron', 'paused', '/api/cron/tg-daily-pyq', 0.00),
    ('wa-channel-broadcaster', 'WhatsApp Channel Update Formatter', 'Social & Video', 'Formats exam alerts & Store deep-links for WhatsApp Channel.', 'flash', 'gemini', 'on_demand', 'paused', '/api/cron/wa-broadcast', 20.00),
    ('cart-recovery-agent', 'Abandoned Cart & Parent-Pay Recovery', 'Outreach & Sales', 'Follows up on incomplete checkouts and WhatsApp Father/Mother Pay links.', 'rules', 'internal', 'cron', 'paused', '/api/cron/cart-recovery', 0.00),
    ('scholarship-test-coordinator', 'All-India Weekend Mock Coordinator', 'Learning & Retention', 'Coordinates Weekend Scholarship Tests, ranks & SCHOLAR40 coupon drops.', 'rules', 'internal', 'cron', 'paused', '/api/cron/scholarship-test', 0.00),
    ('streak-habit-nudger', 'Daily Streak & Desktop Toast Nudger', 'Learning & Retention', 'Sends streak reminders via Expo Push, Desktop Toast & WhatsApp.', 'rules', 'internal', 'cron', 'paused', '/api/cron/streak-nudge', 0.00),
    ('weak-area-practice-builder', 'Auto Weak-Area Practice Builder', 'Learning & Retention', 'Builds targeted micro-drills from student diagnostic weak units.', 'flash', 'gemini', 'on_demand', 'paused', '/api/student/weak-area-drill', 40.00)
ON CONFLICT (id) DO NOTHING;
