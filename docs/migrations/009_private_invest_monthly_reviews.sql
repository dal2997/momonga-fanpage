-- 월말 복기 전용 저장소. 기존 공개 프로필/수집품 테이블은 변경하지 않습니다.
BEGIN;
CREATE TABLE IF NOT EXISTS public.private_invest_monthly_reviews (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month text NOT NULL CHECK (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  version integer NOT NULL CHECK (version > 0),
  notes jsonb NOT NULL CHECK (jsonb_typeof(notes) = 'object' AND octet_length(notes::text) <= 60000),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object' AND octet_length(snapshot::text) <= 4000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month)
);
ALTER TABLE public.private_invest_monthly_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_invest_monthly_reviews FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_invest_monthly_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.private_invest_monthly_reviews TO authenticated;
DROP POLICY IF EXISTS "review_select_own" ON public.private_invest_monthly_reviews;
DROP POLICY IF EXISTS "review_insert_own" ON public.private_invest_monthly_reviews;
DROP POLICY IF EXISTS "review_update_own" ON public.private_invest_monthly_reviews;
CREATE POLICY "review_select_own" ON public.private_invest_monthly_reviews FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "review_insert_own" ON public.private_invest_monthly_reviews FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "review_update_own" ON public.private_invest_monthly_reviews FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
COMMIT;
