BEGIN;
CREATE TABLE public.private_invest_daily_journal (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 date text NOT NULL CHECK (date ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
 version integer NOT NULL CHECK (version > 0),
 title text NOT NULL CHECK (char_length(title) <= 100),
 body text NOT NULL CHECK (char_length(body) <= 6000),
 next_action text NOT NULL CHECK (char_length(next_action) <= 1000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, date)
);
ALTER TABLE public.private_invest_daily_journal ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_invest_daily_journal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_invest_daily_journal FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.private_invest_daily_journal TO authenticated;
CREATE POLICY journal_select_own ON public.private_invest_daily_journal FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY journal_insert_own ON public.private_invest_daily_journal FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY journal_update_own ON public.private_invest_daily_journal FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
COMMIT;
