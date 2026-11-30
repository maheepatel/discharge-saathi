# Launch checklist: Discharge-Saathi

Tier: money-or-AI (paid AI calls, uploads, health data)
Stack: Next.js · Vercel (Mumbai) · Supabase Postgres + Storage (Mumbai) · Supabase Auth (staff only) · no payments · no email · Claude + Sarvam (+ Wispr Flow API if granted)

Each tick records *where* it lives. `launch-gate` re-verifies every tick before launch.

## Security
- [x] 1. API keys server-only; `.env*` gitignored; nothing secret in `NEXT_PUBLIC_`: `lib/config/env.ts` (`server-only`), `.gitignore`
- [ ] 2. No key ever committed: gitleaks runs in CI (`.github/workflows/ci.yml`). Record the first clean scan date here.
- [ ] 3. Rate limits on AI, auth, upload and webhook routes: `lib/http/rate-limit.ts` (login + dictation done; in-memory, needs a shared store for multi-instance; upload/webhook routes not built yet)
- [x] 4. Auth enforced server-side on every staff route, deny by default: `lib/http/require-staff.ts`, `lib/auth/guard.ts`, with tests (demo sessions never reach Supabase)
- [x] 5. DB rules: staff see only their hospital's rows: `supabase/migrations/0001_init.sql`, with CI `rls-lint`
- [ ] 6. Strict Zod validation on every input: `lib/ai/schemas.ts`, `lib/triage/types.ts` (partly done)
- [x] 8. Production errors return a generic message plus `requestId`: `lib/http/errors.ts` (`withRoute`), with tests
- [x] WhatsApp webhook HMAC is verified on the raw body and fails closed: `lib/channels/whatsapp-signature.ts`, with tests
- [ ] Pin every GitHub Action to a full commit SHA (`.github/workflows/ci.yml`)

## Cost & ops
- [ ] 7. Anthropic spend limit set in the console, per-hospital daily quota (`AI_DAILY_CALL_LIMIT`), `max_tokens` on every call (`lib/config/constants.ts`)
- [ ] 9. Error tracking live (Sentry or Vercel), with a test error seen and PHI scrubbed
- [ ] 10. Supabase daily backup on; restore tested on <date>
- [ ] 20. `ROLLBACK.md` written, last-known-good deploy recorded
- [ ] Retention job deletes audio and photos after 30 days (`lib/retention.ts`)

## Experience
- [x] 11. Branded 404 and error pages: `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`
- [ ] 12. Family chat works at 360px on a low-end Android
- [ ] 13. Mobile LCP under 2.5 s
- [x] 14. Title, description, OG tags, favicon: `app/layout.tsx`, `app/icon.svg` (add an OG image before launch)

## Trust
- [ ] 15. `/privacy` and `/terms`, covering DPDP consent, purpose, retention and the grievance contact (stubs live; real grievance email + legal review needed)
- [ ] 16. Funnel events: plan created → approved → welcome heard → teach-back passed → check-in answered
- [ ] 19. Visible contact path for hospitals and families (footer link uses a placeholder `.invalid` address)

## Critical flows
- [ ] 17. E2E: staff login → intake → approve → check-in → red flag → called (`tests/e2e/demo-flow.spec.ts`)

## You need to do (dashboards, money, legal)
- [ ] Anthropic console: set a monthly spend limit
- [ ] Supabase: project in Mumbai, backups on, invite your teammate
- [ ] Meta: verify the business before using any real patient number
- [ ] A clinician signs `content/rules/c-section.json` (the current one is a DEMO)
- [ ] A person re-checks every row of `content/benefits/benefits.json` against current official documents
- [ ] Legal review of privacy and terms before any real patient
