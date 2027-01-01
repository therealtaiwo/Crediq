# CrediQ Email Blast Runbook (Brevo + Supabase)

Lessons and exact pre-flight checklist from the Jan 1, 2027 New Year Q email blast (`ny_2027_q_v1`), so future campaigns ship cleanly on the first tap with zero duplicates and zero 500s.

---

## 1. The 4 Gotchas We Hit (and How They Were Fixed)

### 1) `401 Founder authentication required`
- **Root cause:** `verifySupabaseBearerToken(req)` in `api/_lib/supabaseAdmin.js` expects the full `req` object (not a raw token string) and returns `{ user, token, error }` (email is at `verified.user.email`, not `verified.email`).
- **Fix:** Always call:
  ```js
  const verified = await verifySupabaseBearerToken(req);
  const email = String(verified?.user?.email || "").trim().toLowerCase();
  ```

### 2) `500` on First Send (`ReferenceError`)
- **Root cause:** `runNewYear2027QBlast` called `buildUnsubscribeUrl(p.id)` before that helper was defined in `api/_lib/retentionEmails.js`.
- **Fix:** `buildUnsubscribeUrl(learnerId)` is now a shared helper in `api/_lib/retentionEmails.js`, and every campaign endpoint in `api/send-notifications.js` is wrapped in `try/catch` so any server error returns JSON `{ error: err.message }` instead of an opaque 500.

### 3) `retention_email_logs` Silently Rejected New `email_type` Values
- **Root cause:** Postgres had a `CHECK` constraint (`retention_email_logs_email_type_check`) that only permitted the 5 automated retention types (`day2_active`, `day2_idle`, `day4_reality`, `weekly_digest`, `day14_winback`). Because the log `POST` used `.catch(() => {})`, inserts failed silently with `400` from PostgREST — leaving `retention_email_logs` empty and breaking deduplication on retry.
- **Fix:**
  - Migration `allow_new_year_2027_email_type_in_retention_logs` added `'new_year_2027'` and `'broadcast'` to `retention_email_logs_email_type_check`.
  - **Rule for all future campaigns:** Always use `email_type: "broadcast"` (with a unique `dedupe_key` like `jamb_countdown_30d_v1`), OR add the new `email_type` to `retention_email_logs_email_type_check` *before* sending.

### 4) Partial Send / Burst Rate Limit (`40 sent, 41 remaining`)
- **Root cause:** Sending 10 concurrent Brevo SMTP API requests back-to-back without pacing triggered Brevo burst throttling after batch #4.
- **Fix:**
  - Always send in **batches of 5** with a **`250ms` pause** between batches (~3–4 seconds total for ~80–100 students, safely under Vercel's serverless timeout and Brevo's burst limit).
  - Always cross-check Brevo's own event log (`GET /v3/smtp/statistics/events?tags=<dedupeKey>&days=3&limit=500`) before sending so retries **never duplicate** emails already accepted by Brevo, and backfill any missing rows into `retention_email_logs`.

---

## 2. Pre-Flight Checklist Before Any Future Blast

1. **Use `email_type: "broadcast"`** + a unique `dedupe_key` (e.g., `campaign_name_v1`) + matching Brevo `tags: [dedupeKey]`.
2. **Run a syntax check locally** before pushing:
   ```powershell
   node --check api/_lib/retentionEmails.js
   node --check api/send-notifications.js
   ```
3. **Test `?dry=1` first** (or verify eligible count in Supabase) before firing the live send.
4. **Confirm rows appear in `public.retention_email_logs`** right after sending:
   ```sql
   SELECT COUNT(*) FROM public.retention_email_logs WHERE dedupe_key = 'your_dedupe_key';
   ```
5. **Track live results in Founder HQ:** Brevo Delivered / Opened / Clicked + Supabase Opened CrediQ / Started Session / Hosted Challenge / Parent Pay.
