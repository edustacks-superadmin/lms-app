-- E-Notes student feedback & issue reporting table
CREATE TABLE IF NOT EXISTS public.enotes_reports (
    id              SERIAL PRIMARY KEY,
    user_id         INT NOT NULL,
    content_id      INT NOT NULL REFERENCES public.chapter_contents(id) ON DELETE CASCADE,
    course_id       INT,
    chapter_id      INT,
    heading_index   INT NOT NULL,
    heading_title   TEXT NOT NULL,
    subheading      TEXT,
    report_type     TEXT NOT NULL,
    comment         TEXT,
    status          TEXT NOT NULL DEFAULT 'open',
    resolution_note TEXT,
    institute_id    BIGINT DEFAULT 10,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    resolved_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_enotes_reports_status ON public.enotes_reports (status);
CREATE INDEX IF NOT EXISTS idx_enotes_reports_content_heading ON public.enotes_reports (content_id, heading_index);
CREATE INDEX IF NOT EXISTS idx_enotes_reports_created_at ON public.enotes_reports (created_at DESC);
