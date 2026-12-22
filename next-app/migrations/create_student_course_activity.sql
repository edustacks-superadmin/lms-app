-- Track per-student course opens, recency, and pinned favorites (synced across Web & Mobile)
CREATE TABLE IF NOT EXISTS public.student_course_activity (
    id              BIGSERIAL PRIMARY KEY,
    member_id       BIGINT NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    course_id       BIGINT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
    open_count      INTEGER NOT NULL DEFAULT 0,
    last_opened_at  TIMESTAMP WITH TIME ZONE,
    is_pinned       BOOLEAN NOT NULL DEFAULT false,
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (member_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_student_course_activity_member
    ON public.student_course_activity (member_id, is_pinned DESC, last_opened_at DESC);

ALTER TABLE public.student_course_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all read student_course_activity" ON public.student_course_activity;
CREATE POLICY "Allow all read student_course_activity"
    ON public.student_course_activity FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow all insert student_course_activity" ON public.student_course_activity;
CREATE POLICY "Allow all insert student_course_activity"
    ON public.student_course_activity FOR INSERT
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all update student_course_activity" ON public.student_course_activity;
CREATE POLICY "Allow all update student_course_activity"
    ON public.student_course_activity FOR UPDATE
    USING (true) WITH CHECK (true);

-- Atomic RPC: increment open_count and update last_opened_at when student opens a course
CREATE OR REPLACE FUNCTION public.track_course_open(p_member_id BIGINT, p_course_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_member_id IS NULL OR p_course_id IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO public.student_course_activity (member_id, course_id, open_count, last_opened_at, updated_at)
    VALUES (p_member_id, p_course_id, 1, NOW(), NOW())
    ON CONFLICT (member_id, course_id)
    DO UPDATE SET
        open_count = public.student_course_activity.open_count + 1,
        last_opened_at = NOW(),
        updated_at = NOW();
END;
$$;

-- Atomic RPC: set pin state for a student's course
CREATE OR REPLACE FUNCTION public.set_course_pin(p_member_id BIGINT, p_course_id BIGINT, p_pinned BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_member_id IS NULL OR p_course_id IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO public.student_course_activity (member_id, course_id, is_pinned, updated_at)
    VALUES (p_member_id, p_course_id, COALESCE(p_pinned, false), NOW())
    ON CONFLICT (member_id, course_id)
    DO UPDATE SET
        is_pinned = COALESCE(p_pinned, false),
        updated_at = NOW();
END;
$$;
