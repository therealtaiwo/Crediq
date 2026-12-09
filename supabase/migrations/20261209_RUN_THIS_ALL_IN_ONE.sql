-- ============================================================================
-- CREDIQ ALL-IN-ONE SUPABASE SETUP (Push Notifications + ALL 240 SVG Diagrams)
-- Paste this ENTIRE file into Supabase SQL Editor -> Click RUN once!
-- ============================================================================

-- --- 20261209_create_push_subscriptions.sql ---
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

-- --- 20261209_link_first_20_physics_maths_diagrams.sql ---
-- Link first 20 mathematically verified Physics & Mathematics CrediQ SVG diagrams
-- Run in Supabase SQL Editor to activate these 20 diagram questions immediately.
BEGIN;
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_01221882.svg', review_status = 'APPROVED' WHERE id = '01221882-ddab-5f66-b9d8-18c77b0c46d9';
UPDATE public.question_revisions SET explanation = 'Opposite angles of a cyclic quadrilateral sum to 180°, so ∠PSR = 180° − 110° = 70°. Angle at centre ∠POR = 2 × 70° = 140°. Since OP = OR (radii), △POR is isosceles, so ∠PRO = (180° − 140°)/2 = 20°.' WHERE id = '3e308f24-07ae-5178-8d56-7fbf2f8923e7' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_0bf8d809.svg', review_status = 'APPROVED' WHERE id = '0bf8d809-3b0e-53b9-9e82-48f976c16d2d';
UPDATE public.question_revisions SET explanation = 'The modal class is 30–39 (highest frequency f = 12). Lower class boundary L = 29.5, d₁ = 12 − 7 = 5, d₂ = 12 − 7 = 5, class width c = 10. Mode = L + [d₁/(d₁ + d₂)] × c = 29.5 + (5/10) × 10 = 34.5.' WHERE id = '326b98bc-fd58-5717-8021-e127d9b996a5' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_0c6c800f.svg', review_status = 'APPROVED' WHERE id = '0c6c800f-e125-5abb-b39b-d019cef0e54b';
UPDATE public.question_revisions SET explanation = 'By Pythagoras’ theorem on the right-angled triangle: x² = 6² + 8² = 36 + 64 = 100, so x = √100 = 10 units.' WHERE id = '3e3e4bcc-da3e-50fc-9989-16e899882b1c' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_109ba207.svg', review_status = 'APPROVED' WHERE id = '109ba207-7f04-50ab-9770-a73055421f7e';
UPDATE public.question_revisions SET explanation = 'On the curve y = sin(θ), the horizontal line y = −0.6 intersects the negative half-cycle (180° < θ < 360°) at θ ≈ 180° + 37° = 217° (≈ 218°) and θ ≈ 360° − 37° = 323°.' WHERE id = '37b0b27d-8447-55f6-bf12-bcf974bd68a0' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_1229d84d.svg', review_status = 'APPROVED' WHERE id = '1229d84d-a38a-5beb-a82d-3231cb8c6a1d';
UPDATE public.question_revisions SET explanation = 'Angles in a pie chart sum to 360°. Therefore, Doctors = 360° − (120° + 100° + 80°) = 360° − 300° = 60°.' WHERE id = 'd612775c-ae5c-516d-8ba1-f0c948c6b8e5' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_180cd62e.svg', review_status = 'APPROVED' WHERE id = '180cd62e-ee7e-59db-acb7-af8777cd1d6d';
UPDATE public.question_revisions SET explanation = 'Total angle in a pie chart is 360°. Economics sector = 360° − (108° + 100° + 72° + 48°) = 360° − 328° = 32°.' WHERE id = 'a301bc6a-f062-5898-a823-5740cbd3dcce' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2187f75d.svg', review_status = 'APPROVED' WHERE id = '2187f75d-4b20-5f20-8fcf-18f1fa0cb9d5';
UPDATE public.question_revisions SET explanation = 'Students scoring at most 50 marks are the sum of the first five bars (0–50): 40 + 60 + 80 + 100 + 80 = 360 students.' WHERE id = '1dbb5441-da4f-54db-ae71-73f8a40a4996' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3b6805cb.svg', review_status = 'APPROVED' WHERE id = '3b6805cb-bc1a-5a58-894c-b632bf7b2131';
UPDATE public.question_revisions SET explanation = 'Opposite angles of cyclic quadrilateral PQRS sum to 180°: (x + 100)° + (y + 80)° = 180° ⇒ x + y + 180 = 180 ⇒ x + y = 0.' WHERE id = '81aa70b3-a8af-5fc0-a32b-91e9ae3c0f47' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3d2d6fa0.svg', review_status = 'APPROVED' WHERE id = '3d2d6fa0-baa8-518b-8e57-fa281f3365ba';
UPDATE public.question_revisions SET explanation = 'Angles on a straight line POQ sum to 180°. Therefore, ∠ROP = 180° − 85° = 95°.' WHERE id = '411d3065-b995-51e8-9838-2bbf162d7018' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3dd5e230.svg', review_status = 'APPROVED' WHERE id = '3dd5e230-894c-58f2-a433-3c9e9c480db4';
UPDATE public.question_revisions SET explanation = 'The modal weight is the value with the highest frequency. 58 kg appears 5 times out of 12 students, so the modal weight is 58.' WHERE id = '1da23d71-3a8b-5061-a0bf-ab737be6759a' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_00a94ed0.svg', review_status = 'APPROVED' WHERE id = '00a94ed0-94b1-54d1-9afd-1a54bad3ef51';
UPDATE public.question_revisions SET explanation = 'Between two identical North poles (N–N), the magnetic fields oppose and cancel each other cleanly at the midpoint X, which is the neutral point.' WHERE id = 'f1c5f8f0-eef7-5051-84ec-40cfb006d38d' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_030dad3d.svg', review_status = 'APPROVED' WHERE id = '030dad3d-f320-5078-a388-a44d33e1ea41';
UPDATE public.question_revisions SET explanation = 'A simple pendulum has maximum kinetic energy and minimum potential energy at its lowest equilibrium position O (the centre of swing).' WHERE id = 'b5066f47-0516-5bb4-980c-ae6224a67eaf' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_09f1e3ac.svg', review_status = 'APPROVED' WHERE id = '09f1e3ac-1142-59e1-b025-c94c2fe965e7';
UPDATE public.question_revisions SET explanation = 'For two 2 μF capacitors in series: 1/C = 1/2 + 1/2 = 1 ⇒ C = 1 μF.' WHERE id = 'b9dfd6f5-5a67-522a-859f-b668bbc7d8ba' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_12922431.svg', review_status = 'APPROVED' WHERE id = '12922431-6f16-5776-924a-bcf3cf1f9b08';
UPDATE public.question_revisions SET explanation = 'Using Ohm’s law, total resistance R_total = V / I = 12 V / 1.5 A = 8 Ω. Since R is in series with 2 Ω, R = 8 − 2 = 6 Ω.' WHERE id = '1c34c504-fe38-53a7-a6b6-00f84850b822' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_133c6d3f.svg', review_status = 'APPROVED' WHERE id = '133c6d3f-8ff6-5e70-b4a8-6d1911b730a4';
UPDATE public.question_revisions SET explanation = 'Current I = P / V. Computing each: I = 1000/240 = 4.17 A; II = 120/240 = 0.5 A; III = 18/3 = 6.0 A; IV = 1200/240 = 5.0 A. Instrument III draws the highest current (6.0 A).' WHERE id = '4d37ecc7-9d98-5c53-aee2-b9e7a8756584' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_136d1cfd.svg', review_status = 'APPROVED' WHERE id = '136d1cfd-44a7-5a5a-8baf-664a8a8734df';
UPDATE public.question_revisions SET explanation = 'For two plane mirrors inclined at θ = 90°, the total angle of deviation is D = 360° − 2θ = 360° − 180° = 180° (the emergent ray PQ is anti-parallel to incident ray NO).' WHERE id = '815a7007-3ab3-51fd-bb69-6b1fdd5005ff' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_17b5f4cc.svg', review_status = 'APPROVED' WHERE id = '17b5f4cc-fbaf-5e6f-a7dc-cf936e6d7471';
UPDATE public.question_revisions SET explanation = 'Moment = F × d_⊥. Because the 5 N force acts along the line of the rod directly through pivot X, the perpendicular distance d_⊥ = 0 m, so Moment = 5 × 0 = 0 Nm.' WHERE id = '062455f2-43ac-5905-a3d8-0aaacabe717f' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_1cdfd30b.svg', review_status = 'APPROVED' WHERE id = '1cdfd30b-5933-5d4d-a235-208d5837e134';
UPDATE public.question_revisions SET explanation = 'Energy stored in a capacitor E = ½ C V² = 0.5 × (2 × 10⁻⁶ F) × (20 V)² = 10⁻⁶ × 400 = 4.0 × 10⁻⁴ J.' WHERE id = '344a0eeb-dc8a-5d78-8ee2-e1eb5171cd7d' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_21fe08a9.svg', review_status = 'APPROVED' WHERE id = '21fe08a9-a7c5-539a-841e-59a5bb384fa0';
UPDATE public.question_revisions SET explanation = 'Uniform acceleration from rest is a straight line with positive constant slope starting from the origin (v = 0 at t = 0), which is graph B.' WHERE id = 'c6612ea5-2e2c-57f6-9384-300cb099ba1c' AND (explanation IS NULL OR trim(explanation) = '');
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_220f9153.svg', review_status = 'APPROVED' WHERE id = '220f9153-fd7a-53d5-9823-50608992f8bf';
UPDATE public.question_revisions SET explanation = 'By Snell’s law: n = sin i / sin r ⇒ sin r = sin i / n = 0.45 / 1.5 = 0.3.' WHERE id = 'e4b24d4a-b30e-53e5-8935-7771742e4da2' AND (explanation IS NULL OR trim(explanation) = '');
COMMIT;

-- --- 20261209_link_next_100_diagrams.sql ---
-- Link next 100 CrediQ SVG diagrams across Physics, Mathematics, Biology, Economics & Chemistry
-- Run in Supabase SQL Editor to activate these 100 diagram questions immediately.
BEGIN;
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_23248a9a.svg', review_status = 'APPROVED' WHERE id = '23248a9a-a0df-52b0-9143-762d8129080f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_27241f67.svg', review_status = 'APPROVED' WHERE id = '27241f67-462e-51d7-88f4-5ffab866f3cb';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2a89641c.svg', review_status = 'APPROVED' WHERE id = '2a89641c-c826-5b13-9078-33a564e15299';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2f395ecd.svg', review_status = 'APPROVED' WHERE id = '2f395ecd-75e5-5bee-aacf-847c58a8a12f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_32e5229f.svg', review_status = 'APPROVED' WHERE id = '32e5229f-aac2-55f5-a6a9-f12d4fc1d070';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_37b71518.svg', review_status = 'APPROVED' WHERE id = '37b71518-93dc-5cbb-87fc-c27365bcfd65';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3a2a9437.svg', review_status = 'APPROVED' WHERE id = '3a2a9437-51ff-536d-8408-fab7f2b96680';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3af050e6.svg', review_status = 'APPROVED' WHERE id = '3af050e6-5b47-5feb-ae35-ca2b9225bfd1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_411b43ee.svg', review_status = 'APPROVED' WHERE id = '411b43ee-0062-5c67-a84b-353f42e0a976';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_46033243.svg', review_status = 'APPROVED' WHERE id = '46033243-cbe8-59ac-adea-79f31fba1b3c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_47c06316.svg', review_status = 'APPROVED' WHERE id = '47c06316-9aed-521b-92a7-c0ebea93e169';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_48713b47.svg', review_status = 'APPROVED' WHERE id = '48713b47-6190-5a70-8147-ff78951c1911';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4f5cb31c.svg', review_status = 'APPROVED' WHERE id = '4f5cb31c-74a8-50c1-95b0-6c564d1840ff';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_5d8cee39.svg', review_status = 'APPROVED' WHERE id = '5d8cee39-11f5-5ec2-b7bc-7ae698f995a7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_5ea601b0.svg', review_status = 'APPROVED' WHERE id = '5ea601b0-72b8-551a-b9c6-30c5b50ad7dd';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_620b5c5d.svg', review_status = 'APPROVED' WHERE id = '620b5c5d-95da-51e8-8b9d-74da22b4b4c1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_62446c73.svg', review_status = 'APPROVED' WHERE id = '62446c73-1fc4-5286-b7c7-62c432839bda';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6301bb31.svg', review_status = 'APPROVED' WHERE id = '6301bb31-d1f8-56aa-8f7f-eb5405e12c26';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6902a115.svg', review_status = 'APPROVED' WHERE id = '6902a115-53f9-5f45-a38c-e43964c29def';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_731ff455.svg', review_status = 'APPROVED' WHERE id = '731ff455-3211-55eb-9448-cee560413e5b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_73beb146.svg', review_status = 'APPROVED' WHERE id = '73beb146-cdaf-5f8a-8df9-0d549e82c050';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_73d3e20d.svg', review_status = 'APPROVED' WHERE id = '73d3e20d-aac9-5efe-8e6c-3cdbc009aa50';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_74c06fd0.svg', review_status = 'APPROVED' WHERE id = '74c06fd0-623c-595f-a831-d5b333111589';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7bfb25be.svg', review_status = 'APPROVED' WHERE id = '7bfb25be-9702-59ee-bd6b-e5dcac94b252';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7de62523.svg', review_status = 'APPROVED' WHERE id = '7de62523-9f6c-513a-8fd1-934761c72cb4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_85644209.svg', review_status = 'APPROVED' WHERE id = '85644209-8ccb-597a-844f-8e9629b20520';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_863a8a8d.svg', review_status = 'APPROVED' WHERE id = '863a8a8d-7b6a-5eae-97aa-ee2c1d64dc3e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9f00da4c.svg', review_status = 'APPROVED' WHERE id = '9f00da4c-36bf-54a3-b5a5-67563b2ffe1e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a3c53011.svg', review_status = 'APPROVED' WHERE id = 'a3c53011-ceb8-538a-aec5-c6400318b7cd';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a46626db.svg', review_status = 'APPROVED' WHERE id = 'a46626db-df2d-5555-941b-84d31792e5fd';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ae4bc7ed.svg', review_status = 'APPROVED' WHERE id = 'ae4bc7ed-aa58-5c1c-95e8-13109c5132b7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ae65fefd.svg', review_status = 'APPROVED' WHERE id = 'ae65fefd-c3c8-54c0-8735-7f843a5d35d1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_af1311b8.svg', review_status = 'APPROVED' WHERE id = 'af1311b8-7a46-5550-82d3-786fa9beee99';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b086e754.svg', review_status = 'APPROVED' WHERE id = 'b086e754-ad5c-53ac-bcef-e503edb8d863';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b46007a4.svg', review_status = 'APPROVED' WHERE id = 'b46007a4-b528-59a0-840d-82a162fa9bbd';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b549c196.svg', review_status = 'APPROVED' WHERE id = 'b549c196-1ba9-5ff0-932b-c64d05f4d59f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b555f146.svg', review_status = 'APPROVED' WHERE id = 'b555f146-ec66-5429-b7be-d046c9083c64';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_be32010d.svg', review_status = 'APPROVED' WHERE id = 'be32010d-45c6-5426-96f5-2a708ad351c7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c0d51c4c.svg', review_status = 'APPROVED' WHERE id = 'c0d51c4c-2221-54fc-8120-cddc13bf82e4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c3ab9494.svg', review_status = 'APPROVED' WHERE id = 'c3ab9494-916b-57b2-bf54-2eac40ffe6aa';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_cacdb7a8.svg', review_status = 'APPROVED' WHERE id = 'cacdb7a8-06ff-5414-b4bc-62baf2ba0032';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_cb69d573.svg', review_status = 'APPROVED' WHERE id = 'cb69d573-e581-5395-921c-7e68d19ed582';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d639504d.svg', review_status = 'APPROVED' WHERE id = 'd639504d-9d68-5cd8-aa75-2aa9a32ce477';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e09ffcae.svg', review_status = 'APPROVED' WHERE id = 'e09ffcae-0eff-56fa-b01a-4e2df1ae1dad';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e0a11155.svg', review_status = 'APPROVED' WHERE id = 'e0a11155-c21e-5ca9-923f-9d96bea3a800';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e16e9fdf.svg', review_status = 'APPROVED' WHERE id = 'e16e9fdf-7e4a-5931-a9cd-1ae7fefe0c4d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ee2014b1.svg', review_status = 'APPROVED' WHERE id = 'ee2014b1-1f43-5185-8371-cc0177bd05b9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f21635f3.svg', review_status = 'APPROVED' WHERE id = 'f21635f3-c7d3-5039-91d1-f0ff1a283568';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f5386f4b.svg', review_status = 'APPROVED' WHERE id = 'f5386f4b-1640-536d-b686-fbea98dea1fa';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f650cbed.svg', review_status = 'APPROVED' WHERE id = 'f650cbed-4e8d-506f-afd5-4b093d910466';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f6547950.svg', review_status = 'APPROVED' WHERE id = 'f6547950-9fd4-5670-9c4f-d41329ba4346';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f725cce4.svg', review_status = 'APPROVED' WHERE id = 'f725cce4-bcf5-57d8-81cb-52ad1430e60c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f863fd51.svg', review_status = 'APPROVED' WHERE id = 'f863fd51-4ede-5b38-8d59-157f0568c786';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_fe04d098.svg', review_status = 'APPROVED' WHERE id = 'fe04d098-80b5-5910-aa35-fc46758f22f2';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_fe7f947c.svg', review_status = 'APPROVED' WHERE id = 'fe7f947c-6de7-58c0-ae08-369c1a152be4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ff082cbb.svg', review_status = 'APPROVED' WHERE id = 'ff082cbb-32b7-53ea-9ca8-df4d2b834e9f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3e88ad06.svg', review_status = 'APPROVED' WHERE id = '3e88ad06-ee12-5002-971c-6f7e408e295d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3f26ded6.svg', review_status = 'APPROVED' WHERE id = '3f26ded6-21ea-5f39-9d5e-cf394d949178';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4103911a.svg', review_status = 'APPROVED' WHERE id = '4103911a-d5cd-5f2d-abf4-4d74c8755ec0';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_416d0a75.svg', review_status = 'APPROVED' WHERE id = '416d0a75-19d9-5c60-8f67-179576d03f11';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4454a221.svg', review_status = 'APPROVED' WHERE id = '4454a221-f70c-56d2-97fe-b71b10a97735';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4b009f7e.svg', review_status = 'APPROVED' WHERE id = '4b009f7e-c116-583e-91fb-3948f27dceb2';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_57c0c727.svg', review_status = 'APPROVED' WHERE id = '57c0c727-6d4b-5f56-9b25-1f9daa2f1f62';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_5c7de29b.svg', review_status = 'APPROVED' WHERE id = '5c7de29b-1493-503a-8441-944f82c8683e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_61048bdd.svg', review_status = 'APPROVED' WHERE id = '61048bdd-fdf7-5032-833b-0e656b4d158f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_63169cf3.svg', review_status = 'APPROVED' WHERE id = '63169cf3-1e24-5b76-a59c-1ac28e731a45';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_632c8389.svg', review_status = 'APPROVED' WHERE id = '632c8389-6e6a-5979-9ce5-6fdf96144f9c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_67465877.svg', review_status = 'APPROVED' WHERE id = '67465877-5314-52c5-8751-a26894b3167d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6c4843ab.svg', review_status = 'APPROVED' WHERE id = '6c4843ab-6433-5dd3-abb7-f3aba64cf3ba';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_76a8a091.svg', review_status = 'APPROVED' WHERE id = '76a8a091-541b-5ca9-89e1-84461e4e3a39';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_782aeae0.svg', review_status = 'APPROVED' WHERE id = '782aeae0-ff1b-5f34-b4af-12c7d3c5db61';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_78908a88.svg', review_status = 'APPROVED' WHERE id = '78908a88-239c-51fc-9e3e-b90e2f2e723a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_78b6c2f6.svg', review_status = 'APPROVED' WHERE id = '78b6c2f6-8ed7-5c7e-b04c-89d4fdb190e3';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7c063c95.svg', review_status = 'APPROVED' WHERE id = '7c063c95-e907-5ae8-947e-d2b96dfadc0b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_80f32524.svg', review_status = 'APPROVED' WHERE id = '80f32524-f7aa-5823-8f9d-8d1bc78e6a94';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_81263c8a.svg', review_status = 'APPROVED' WHERE id = '81263c8a-4ea1-59dc-ae4b-72b088623be8';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_81a4d16e.svg', review_status = 'APPROVED' WHERE id = '81a4d16e-c9ea-5700-b389-a10e8a74a973';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_81fa31a0.svg', review_status = 'APPROVED' WHERE id = '81fa31a0-4ef0-5875-a733-a816e2d44f96';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_8a8510c0.svg', review_status = 'APPROVED' WHERE id = '8a8510c0-a731-5d14-880e-9aa65b5ef877';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_8a89e160.svg', review_status = 'APPROVED' WHERE id = '8a89e160-872a-5df6-bbc2-8b85616fd40e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_99746382.svg', review_status = 'APPROVED' WHERE id = '99746382-71e9-5af1-8314-b9f91627b997';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_99f7a52b.svg', review_status = 'APPROVED' WHERE id = '99f7a52b-67a5-5649-93fa-6ca9214d80b3';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9c1a0f7c.svg', review_status = 'APPROVED' WHERE id = '9c1a0f7c-73cb-564b-9c06-2605f9135048';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9cb637b8.svg', review_status = 'APPROVED' WHERE id = '9cb637b8-c584-5a6e-a330-40f6f4d41a6a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a4ab5dd5.svg', review_status = 'APPROVED' WHERE id = 'a4ab5dd5-84e1-5bf6-9c08-7a25d67be869';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a66793d1.svg', review_status = 'APPROVED' WHERE id = 'a66793d1-3e88-5768-b37b-4227748a3bc8';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ab882044.svg', review_status = 'APPROVED' WHERE id = 'ab882044-2686-5c80-8935-096b423e4c75';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_abde8b39.svg', review_status = 'APPROVED' WHERE id = 'abde8b39-70c4-5f9c-a404-8984c19b3f4b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ad002ecb.svg', review_status = 'APPROVED' WHERE id = 'ad002ecb-dbe7-5fc3-9f8a-0e9a68daad3d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_afda7a5d.svg', review_status = 'APPROVED' WHERE id = 'afda7a5d-0577-5880-a64b-1f083b7c8c2c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_bc70b662.svg', review_status = 'APPROVED' WHERE id = 'bc70b662-742f-5c58-8b0f-baed12423cee';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c54b69c2.svg', review_status = 'APPROVED' WHERE id = 'c54b69c2-8f08-55b0-bdfb-2f680fa03e5d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c71eb298.svg', review_status = 'APPROVED' WHERE id = 'c71eb298-8780-5853-9676-611a2eb791f9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_cb018786.svg', review_status = 'APPROVED' WHERE id = 'cb018786-1a57-522d-ba68-5d9e91d0d8a9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d36ed9cb.svg', review_status = 'APPROVED' WHERE id = 'd36ed9cb-8258-5697-80dd-5557f00b3dc8';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d6b9473f.svg', review_status = 'APPROVED' WHERE id = 'd6b9473f-93e4-59dc-97be-b0ee9e65da5e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d75b3dc2.svg', review_status = 'APPROVED' WHERE id = 'd75b3dc2-54a7-5738-aba9-35c5812949df';
COMMIT;

-- --- 20261209_link_final_123_diagrams.sql ---
-- Link final remaining CrediQ SVG diagrams (Biology, Economics, Chemistry, Commerce & remaining Maths)
BEGIN;
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_003eb6a6.svg', review_status = 'APPROVED' WHERE id = '003eb6a6-f9a3-548e-9440-bdc293113ef4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_0086e4d6.svg', review_status = 'APPROVED' WHERE id = '0086e4d6-5949-54a4-b744-899ffa41f79b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_00ec6558.svg', review_status = 'APPROVED' WHERE id = '00ec6558-e906-5bb2-9e0a-232f826d178e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_02a1b8b5.svg', review_status = 'APPROVED' WHERE id = '02a1b8b5-9d9f-58cb-9980-a9f9d2b3c234';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_05c93b8e.svg', review_status = 'APPROVED' WHERE id = '05c93b8e-1236-5017-9262-86c773679b11';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_0aeef16b.svg', review_status = 'APPROVED' WHERE id = '0aeef16b-6f77-5be0-8660-9795d8b42ad0';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_14f80eeb.svg', review_status = 'APPROVED' WHERE id = '14f80eeb-cb65-5ed0-a5be-b0674c30f619';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_188da68a.svg', review_status = 'APPROVED' WHERE id = '188da68a-0872-54ac-a161-08aed0b1ab9a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_1abfc847.svg', review_status = 'APPROVED' WHERE id = '1abfc847-8bd5-5cbc-89f8-a70f7d7cb02c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_1db0d16d.svg', review_status = 'APPROVED' WHERE id = '1db0d16d-7a82-5b50-923f-48ac4ce3b4de';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_284677b3.svg', review_status = 'APPROVED' WHERE id = '284677b3-9940-58a5-9e82-99c6b313621e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_28ed8ad4.svg', review_status = 'APPROVED' WHERE id = '28ed8ad4-3a2c-51a1-95b2-19233b7c499c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2b0931ef.svg', review_status = 'APPROVED' WHERE id = '2b0931ef-de45-5b5b-98ed-7722bf6bc27f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2b51d33e.svg', review_status = 'APPROVED' WHERE id = '2b51d33e-b3c2-55a7-a43c-e11dbe5f89a1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2c0de95b.svg', review_status = 'APPROVED' WHERE id = '2c0de95b-17fa-5ba3-8b24-071dd9ff80a7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_2f69ba51.svg', review_status = 'APPROVED' WHERE id = '2f69ba51-3599-533b-a5d2-d21086e25829';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_37161445.svg', review_status = 'APPROVED' WHERE id = '37161445-762d-55b0-a03f-72446c2b9f9f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3a0c9ccf.svg', review_status = 'APPROVED' WHERE id = '3a0c9ccf-7d1a-5894-b229-0e00d201a017';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3a7f503f.svg', review_status = 'APPROVED' WHERE id = '3a7f503f-e4b2-5561-a48e-b1f36b467ce4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3c17d7c4.svg', review_status = 'APPROVED' WHERE id = '3c17d7c4-0719-5a19-91e1-1c7e83213218';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3cfa273a.svg', review_status = 'APPROVED' WHERE id = '3cfa273a-d850-501e-a8d2-778fc9450738';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3d4d14d0.svg', review_status = 'APPROVED' WHERE id = '3d4d14d0-13f5-5486-9769-b74b0e7b2826';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3dc64671.svg', review_status = 'APPROVED' WHERE id = '3dc64671-13af-521e-b02b-49f1321e447b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_3e276352.svg', review_status = 'APPROVED' WHERE id = '3e276352-92a8-5855-840a-fe16d40a1894';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_40e4a3fc.svg', review_status = 'APPROVED' WHERE id = '40e4a3fc-442f-5114-b7a6-2dfcbf910fd9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_418588d0.svg', review_status = 'APPROVED' WHERE id = '418588d0-4862-515c-8cc8-ffb975e2fb13';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_41b7fc74.svg', review_status = 'APPROVED' WHERE id = '41b7fc74-8bbf-53e8-8095-8f5cd9ceb2d1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_45ee4755.svg', review_status = 'APPROVED' WHERE id = '45ee4755-6b95-50bd-b3be-b6ec163b68df';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4693c34d.svg', review_status = 'APPROVED' WHERE id = '4693c34d-c0fd-574b-8f32-8ac0e90366d7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4895958b.svg', review_status = 'APPROVED' WHERE id = '4895958b-df25-53ca-902a-feea0f43eb8f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4a495a97.svg', review_status = 'APPROVED' WHERE id = '4a495a97-643e-58f7-9ca8-10dc8f6ec311';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_4dc29942.svg', review_status = 'APPROVED' WHERE id = '4dc29942-4bd8-596c-959b-a97a3c4bb4fe';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_503f7368.svg', review_status = 'APPROVED' WHERE id = '503f7368-9bb6-5ced-b578-79a7bc96b4e7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_555c729c.svg', review_status = 'APPROVED' WHERE id = '555c729c-d564-5abf-aef3-5560290af37f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_588e2911.svg', review_status = 'APPROVED' WHERE id = '588e2911-8ef4-5db9-810d-26bd218a2893';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_59294f77.svg', review_status = 'APPROVED' WHERE id = '59294f77-c47e-5372-b399-bffd0b973eb4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_5bd814ac.svg', review_status = 'APPROVED' WHERE id = '5bd814ac-9896-5da2-a8b5-0b99ae7aacec';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_5f94c862.svg', review_status = 'APPROVED' WHERE id = '5f94c862-93f8-5f34-aae0-e34c66be77be';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6067dbf8.svg', review_status = 'APPROVED' WHERE id = '6067dbf8-6193-5b66-b788-d8dd9ffe781c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_62a00e99.svg', review_status = 'APPROVED' WHERE id = '62a00e99-5eb2-5911-a246-29274ed9b133';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6658faf0.svg', review_status = 'APPROVED' WHERE id = '6658faf0-277a-5051-9c32-fe63594af66e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6b0708fc.svg', review_status = 'APPROVED' WHERE id = '6b0708fc-a79a-5300-b1f1-e1282f232667';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6f041703.svg', review_status = 'APPROVED' WHERE id = '6f041703-350c-5b40-9e02-aa0123a24f6c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6f683304.svg', review_status = 'APPROVED' WHERE id = '6f683304-bd60-5ade-8af1-f49e37cd656d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_6ff2909e.svg', review_status = 'APPROVED' WHERE id = '6ff2909e-7b8d-5a43-afe2-e2d7be5ed08b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_735c498e.svg', review_status = 'APPROVED' WHERE id = '735c498e-b2f3-5e3e-b37f-6b4359fbe08c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_749faa36.svg', review_status = 'APPROVED' WHERE id = '749faa36-2ff8-5f3c-8a0a-e2db5bfc72c5';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_74d92510.svg', review_status = 'APPROVED' WHERE id = '74d92510-33de-5b2b-b759-32208f449720';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7617d7e8.svg', review_status = 'APPROVED' WHERE id = '7617d7e8-f5bf-5200-8589-1aad16e25bb5';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_77fe60eb.svg', review_status = 'APPROVED' WHERE id = '77fe60eb-4387-5791-bddb-9e003eb3ef95';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7885c46f.svg', review_status = 'APPROVED' WHERE id = '7885c46f-e88d-583e-b3b4-c48b0fd51e36';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7897e0d4.svg', review_status = 'APPROVED' WHERE id = '7897e0d4-b395-5008-b329-773f9c704885';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7a14a33a.svg', review_status = 'APPROVED' WHERE id = '7a14a33a-2a48-563a-970e-45687bef82fe';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7a835193.svg', review_status = 'APPROVED' WHERE id = '7a835193-d175-5570-a648-b76c2415fa76';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7b00f7c0.svg', review_status = 'APPROVED' WHERE id = '7b00f7c0-62d7-5fb5-a748-9ba4518d8ac6';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7bef4353.svg', review_status = 'APPROVED' WHERE id = '7bef4353-5ef1-5144-8074-0a73d029c3fc';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7cbdfe24.svg', review_status = 'APPROVED' WHERE id = '7cbdfe24-2f12-53c9-9aae-9cd7948df27b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_7dd49c38.svg', review_status = 'APPROVED' WHERE id = '7dd49c38-3395-5c3d-a382-7fce45d31534';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_8192ee24.svg', review_status = 'APPROVED' WHERE id = '8192ee24-42da-5204-8549-ce5d24742c2e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_83cdb17d.svg', review_status = 'APPROVED' WHERE id = '83cdb17d-30f3-5a30-bf54-99b2d34d1aac';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_88808cde.svg', review_status = 'APPROVED' WHERE id = '88808cde-bdc5-5ce5-9cc6-f28d520db56c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_88cfa4de.svg', review_status = 'APPROVED' WHERE id = '88cfa4de-faed-5b40-bd74-ada993e8c987';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_88dcbef9.svg', review_status = 'APPROVED' WHERE id = '88dcbef9-b6d4-5467-9e27-36394e1a9782';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_8f620a65.svg', review_status = 'APPROVED' WHERE id = '8f620a65-efa6-52a9-a811-4d8324b2614d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_8fd4a07d.svg', review_status = 'APPROVED' WHERE id = '8fd4a07d-7d5d-5d39-bf79-f4c0987c68b2';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_91af5dc5.svg', review_status = 'APPROVED' WHERE id = '91af5dc5-8389-5efa-8ba6-a1d8bd80e64e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9278bbb6.svg', review_status = 'APPROVED' WHERE id = '9278bbb6-7f22-5e18-8fb3-8aa14cb597c0';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_938578e8.svg', review_status = 'APPROVED' WHERE id = '938578e8-f499-5ef0-b2cd-3a1dff29fbf9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_95622075.svg', review_status = 'APPROVED' WHERE id = '95622075-8423-542a-9c57-a0ae6d619dcf';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_97f03749.svg', review_status = 'APPROVED' WHERE id = '97f03749-d26b-5af7-9a5a-d9511a21af5e';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9993e090.svg', review_status = 'APPROVED' WHERE id = '9993e090-8218-5964-887d-eb093e364047';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_99f53a01.svg', review_status = 'APPROVED' WHERE id = '99f53a01-2c50-5fd4-9a95-f12ed424397a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9ab49e7c.svg', review_status = 'APPROVED' WHERE id = '9ab49e7c-d5dd-590d-b3ac-b0203f50a69c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9bf003ac.svg', review_status = 'APPROVED' WHERE id = '9bf003ac-019e-5641-94f3-a1823992902f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_9fe2cd35.svg', review_status = 'APPROVED' WHERE id = '9fe2cd35-9850-5621-941d-367f93eb9099';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a1fb9df5.svg', review_status = 'APPROVED' WHERE id = 'a1fb9df5-60ed-58ec-b599-4a14c64a6e49';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a3913209.svg', review_status = 'APPROVED' WHERE id = 'a3913209-60e5-5a76-95e2-744dc4d57f8f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a7303adb.svg', review_status = 'APPROVED' WHERE id = 'a7303adb-99eb-51a7-9137-870ddd3e160f';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_a78fa29c.svg', review_status = 'APPROVED' WHERE id = 'a78fa29c-4c90-575d-9fa0-c26e96cb2b18';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_abeaa31c.svg', review_status = 'APPROVED' WHERE id = 'abeaa31c-bf3a-5b42-ab19-23b83f84d7d5';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ae0b06c1.svg', review_status = 'APPROVED' WHERE id = 'ae0b06c1-4dbe-5d1c-91e5-377120582ff4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b7026e00.svg', review_status = 'APPROVED' WHERE id = 'b7026e00-a440-5d1b-859c-7ccfb9583e76';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_b7a7c4a5.svg', review_status = 'APPROVED' WHERE id = 'b7a7c4a5-64cc-57c7-823d-ddba1a33baf4';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_bb69a57b.svg', review_status = 'APPROVED' WHERE id = 'bb69a57b-98f0-560c-8d86-96ac2c590056';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_bf9501d2.svg', review_status = 'APPROVED' WHERE id = 'bf9501d2-c6f4-58bd-a44d-fbe215e62fe5';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_bff83b4c.svg', review_status = 'APPROVED' WHERE id = 'bff83b4c-c480-5132-a772-a971f9f4d765';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c0054568.svg', review_status = 'APPROVED' WHERE id = 'c0054568-4104-5eb3-b1f2-e3639b4ea6ba';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c3af5cc7.svg', review_status = 'APPROVED' WHERE id = 'c3af5cc7-f79c-5bb1-bf06-6038de37db6d';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c3eaebe8.svg', review_status = 'APPROVED' WHERE id = 'c3eaebe8-7415-5d1a-ba2c-160eb12cc6f6';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c65dda3d.svg', review_status = 'APPROVED' WHERE id = 'c65dda3d-929d-54cb-be4c-402d5e1f5618';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_c7e70391.svg', review_status = 'APPROVED' WHERE id = 'c7e70391-8618-5dbc-8c96-643ac775998b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d097cc0f.svg', review_status = 'APPROVED' WHERE id = 'd097cc0f-bd38-5110-8fde-8362b1b58087';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_d71b07eb.svg', review_status = 'APPROVED' WHERE id = 'd71b07eb-10dd-5a49-8188-e4421f557e6b';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_df1fd184.svg', review_status = 'APPROVED' WHERE id = 'df1fd184-6591-546d-b3ff-6387d8f0ad0c';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e271926d.svg', review_status = 'APPROVED' WHERE id = 'e271926d-d48d-5335-b131-b354b32a8dd8';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e2b58147.svg', review_status = 'APPROVED' WHERE id = 'e2b58147-f5d7-5edb-9b6f-37b237358e5a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e5f2138b.svg', review_status = 'APPROVED' WHERE id = 'e5f2138b-170d-5c0f-a42b-b97921f0c2ed';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e7bc5113.svg', review_status = 'APPROVED' WHERE id = 'e7bc5113-a41f-59d7-a598-8fc1cd33a5a2';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e8c54ef4.svg', review_status = 'APPROVED' WHERE id = 'e8c54ef4-7dd9-5451-bcf4-81c6bf19bf90';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e8f47d8f.svg', review_status = 'APPROVED' WHERE id = 'e8f47d8f-c3f9-5a78-a7cb-d7dfe9cafd76';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e8f51e80.svg', review_status = 'APPROVED' WHERE id = 'e8f51e80-ee6c-5ed4-8ff4-14e336f9a4d1';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_e93784ff.svg', review_status = 'APPROVED' WHERE id = 'e93784ff-d7fb-5ab9-9e87-0cf956fa0949';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ea58517f.svg', review_status = 'APPROVED' WHERE id = 'ea58517f-309a-5c02-b1c8-d4e5d2ccdad7';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_eb1842e2.svg', review_status = 'APPROVED' WHERE id = 'eb1842e2-42cf-5b2b-a6d0-d72129b73263';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_eb19ecca.svg', review_status = 'APPROVED' WHERE id = 'eb19ecca-155f-5402-a2f4-9e59c073fbae';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_eb66fb38.svg', review_status = 'APPROVED' WHERE id = 'eb66fb38-30d1-55c2-8885-5bc08f102008';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_eb896827.svg', review_status = 'APPROVED' WHERE id = 'eb896827-0bc4-5da3-813b-85135f0f6ae6';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ebfbf837.svg', review_status = 'APPROVED' WHERE id = 'ebfbf837-b1ae-53c1-818c-f37af275c757';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_edb0a848.svg', review_status = 'APPROVED' WHERE id = 'edb0a848-1600-569b-b1ac-0fc3d0de6776';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_eee8fa19.svg', review_status = 'APPROVED' WHERE id = 'eee8fa19-f0aa-54e9-9013-003bcc579f43';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f29b7b2e.svg', review_status = 'APPROVED' WHERE id = 'f29b7b2e-7d27-5c3e-90f9-f8c5972548f0';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f29e096a.svg', review_status = 'APPROVED' WHERE id = 'f29e096a-9b0b-5c95-a48c-4fd0e78cb171';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f3b387c2.svg', review_status = 'APPROVED' WHERE id = 'f3b387c2-f8c3-537b-9982-f36f86c9a958';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f3d4ee4c.svg', review_status = 'APPROVED' WHERE id = 'f3d4ee4c-5af4-55c3-85bc-9340a32d9874';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f5a78822.svg', review_status = 'APPROVED' WHERE id = 'f5a78822-58cf-57fb-9a5d-2dece3667d27';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f66e9afc.svg', review_status = 'APPROVED' WHERE id = 'f66e9afc-22bc-5690-8dd9-5b8cb43f19ac';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f7af991f.svg', review_status = 'APPROVED' WHERE id = 'f7af991f-abc4-54ec-9070-b91fa435a8e0';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f7c4891d.svg', review_status = 'APPROVED' WHERE id = 'f7c4891d-358f-5a16-9194-d46ebc8c4094';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f870c68d.svg', review_status = 'APPROVED' WHERE id = 'f870c68d-4119-593a-b68c-563a3d683942';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_f9368163.svg', review_status = 'APPROVED' WHERE id = 'f9368163-d2af-5416-bb7f-cd49d437fbf9';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_fd1f4372.svg', review_status = 'APPROVED' WHERE id = 'fd1f4372-c7b9-5491-b12c-d4eab85c2c0a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ff41755b.svg', review_status = 'APPROVED' WHERE id = 'ff41755b-0ffc-5dce-b3c4-2f4f6826740a';
UPDATE public.content_asset_revisions SET canonical_relative_path = '/diagrams/q_ff6496d8.svg', review_status = 'APPROVED' WHERE id = 'ff6496d8-e18c-54a7-b153-62a7d1b0442b';
COMMIT;

