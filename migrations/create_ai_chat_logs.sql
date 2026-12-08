-- Migration: Create ai_chat_logs table for AI Assistant analytics & feedback
CREATE TABLE IF NOT EXISTS public.ai_chat_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id BIGINT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    user_email TEXT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    recommended_product_ids TEXT[] DEFAULT '{}',
    clicked_product_id TEXT,
    feedback TEXT CHECK (feedback IN ('up', 'down')),
    model_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_institute_created
    ON public.ai_chat_logs (institute_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_feedback
    ON public.ai_chat_logs (institute_id, feedback)
    WHERE feedback IS NOT NULL;

ALTER TABLE public.ai_chat_logs ENABLE ROW LEVEL SECURITY;

-- Allow authenticated students to insert their own chat logs
DROP POLICY IF EXISTS "Users can insert own ai_chat_logs" ON public.ai_chat_logs;
CREATE POLICY "Users can insert own ai_chat_logs"
    ON public.ai_chat_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- Allow students to update feedback/clicked_product_id on their own logs
DROP POLICY IF EXISTS "Users can update own ai_chat_logs" ON public.ai_chat_logs;
CREATE POLICY "Users can update own ai_chat_logs"
    ON public.ai_chat_logs
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Allow students to read their own logs, and admins to read all institute logs
DROP POLICY IF EXISTS "Users and admins can read ai_chat_logs" ON public.ai_chat_logs;
CREATE POLICY "Users and admins can read ai_chat_logs"
    ON public.ai_chat_logs
    FOR SELECT
    TO authenticated
    USING (
        auth.uid() = user_id
        OR EXISTS (
            SELECT 1 FROM public.members m
            WHERE m.email = (auth.jwt() ->> 'email')
              AND m.institute_id = ai_chat_logs.institute_id
              AND lower(coalesce(m.role, '')) IN ('admin', 'super_admin', 'owner')
        )
    );
