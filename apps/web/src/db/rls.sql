-- Workloop Supabase PostgreSQL Row Level Security (RLS)
-- Apply in Supabase SQL Editor after pushing Drizzle schema migrations.
-- Pattern: (select auth.uid()) = owner_id avoids per-row auth.uid() re-evaluation.

DO $$
DECLARE
  tbl text;
  owner_tables text[] := ARRAY[
    'projects',
    'tags',
    'recurring_rules',
    'tasks',
    'revision_rounds',
    'revision_items',
    'attachments',
    'share_links',
    'task_reminders',
    'device_tokens',
    'notifications',
    'api_keys',
    'ai_conversations',
    'ai_messages',
    'ai_feedback',
    'user_ai_settings'
  ];
BEGIN
  FOREACH tbl IN ARRAY owner_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    EXECUTE format('DROP POLICY IF EXISTS "%s_select_own" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_select_own" ON public.%I FOR SELECT TO authenticated USING ((select auth.uid()) = owner_id);',
      tbl,
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_insert_own" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_insert_own" ON public.%I FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = owner_id);',
      tbl,
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_update_own" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_update_own" ON public.%I FOR UPDATE TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);',
      tbl,
      tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_delete_own" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%s_delete_own" ON public.%I FOR DELETE TO authenticated USING ((select auth.uid()) = owner_id);',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- Junction table task_tags inherits ownership through parent task
ALTER TABLE public.task_tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "task_tags_select_own" ON public.task_tags;
CREATE POLICY "task_tags_select_own" ON public.task_tags
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.owner_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "task_tags_insert_own" ON public.task_tags;
CREATE POLICY "task_tags_insert_own" ON public.task_tags
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.owner_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "task_tags_delete_own" ON public.task_tags;
CREATE POLICY "task_tags_delete_own" ON public.task_tags
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.owner_id = (select auth.uid())
    )
  );
