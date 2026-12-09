-- CrediQ TWA & PWA Push Subscriptions Table
-- Stores Web Push endpoints and retention preferences (study hour in WAT, streak-saver, weak-topic rematch, exam milestones).

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL DEFAULT '',
  auth text NOT NULL DEFAULT '',
  study_hour_wat smallint NOT NULL DEFAULT 19 CHECK (study_hour_wat BETWEEN 6 AND 22),
  streak_saver boolean NOT NULL DEFAULT true,
  weak_topic_rematch boolean NOT NULL DEFAULT true,
  exam_milestones boolean NOT NULL DEFAULT true,
  enabled boolean NOT NULL DEFAULT true,
  last_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_learner
  ON public.push_subscriptions (learner_id);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active_hour
  ON public.push_subscriptions (study_hour_wat)
  WHERE enabled = true;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Learners manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Learners manage own push subscriptions"
  ON public.push_subscriptions
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = learner_id)
  WITH CHECK ((SELECT auth.uid()) = learner_id);
