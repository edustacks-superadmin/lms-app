-- ============================================================================
-- Fix Supabase Security Advisor Errors (RLS Disabled) & Warnings (Search Path)
-- Safe & idempotent: can be re-run in Supabase SQL Editor without breaking
-- existing API routes (service_role bypasses RLS) or frontend public reads.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Fix "Function Search Path Mutable" warnings across all public functions
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    r RECORD;
    kind_label TEXT;
BEGIN
    FOR r IN
        SELECT
            p.oid,
            p.prokind,
            n.nspname AS schema_name,
            p.proname AS func_name,
            pg_get_function_identity_arguments(p.oid) AS func_args
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.prokind IN ('f', 'p')
          AND NOT EXISTS (
              SELECT 1
              FROM pg_depend d
              WHERE d.objid = p.oid
                AND d.deptype = 'e'
          )
    LOOP
        kind_label := CASE WHEN r.prokind = 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END;
        EXECUTE format(
            'ALTER %s %I.%I(%s) SET search_path = public, pg_temp;',
            kind_label,
            r.schema_name,
            r.func_name,
            r.func_args
        );
    END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. Enable RLS & add safe policies on public-read CMS / config tables
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
    public_read_tables TEXT[] := ARRAY[
        'post_tags',
        'pages',
        'faqs',
        'team_members',
        'careers',
        'resources',
        'gallery_items',
        'roles',
        'exam_configurations',
        'daily_scheduled_content'
    ];
BEGIN
    FOREACH tbl IN ARRAY public_read_tables
    LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('DROP POLICY IF EXISTS "Public read access" ON public.%I;', tbl);
            EXECUTE format(
                'CREATE POLICY "Public read access" ON public.%I FOR SELECT TO anon, authenticated USING (true);',
                tbl
            );
        END IF;
    END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 3. Enable RLS & allow authenticated access on active student/app tables
--    (Admin/API routes using service_role continue to have full access.)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    tbl TEXT;
    auth_tables TEXT[] := ARRAY[
        'cart_items',
        'external_exam_results',
        'daily_practice_responses',
        'daily_practice_bookmarks',
        'member_live_activity',
        'student_study_goals'
    ];
BEGIN
    FOREACH tbl IN ARRAY auth_tables
    LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('DROP POLICY IF EXISTS "Authenticated access" ON public.%I;', tbl);
            EXECUTE format(
                'CREATE POLICY "Authenticated access" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true);',
                tbl
            );
        END IF;
    END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 4. Enable RLS on any remaining public tables where RLS is still disabled
--    (Default-deny for anon/authenticated; service_role still bypasses RLS.)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND rowsecurity = false
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
    END LOOP;
END
$$;
