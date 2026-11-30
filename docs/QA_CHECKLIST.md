# QA checklist: run on every file you change

We check every file and every feature for bugs, errors and bottlenecks **before** moving on. Fix what you find straight away, then continue. Copy the relevant block into your PR description and tick it.

## 1. Every file
- [ ] `pnpm verify` green (lint, typecheck, tests)
- [ ] `pnpm build` green: catches server/client boundary and prerender problems that `dev` hides
- [ ] No `any`, no unexplained `eslint-disable`, no `console.log` (use `lib/log.ts`)
- [ ] No dead code, no commented-out blocks, no TODO without a name
- [ ] Errors are handled: no empty `catch {}` without a comment, and nothing swallowed silently
- [ ] Next.js control-flow errors (`redirect`, `notFound`, dynamic bailout) are not caught, or are rethrown with `unstable_rethrow`

## 2. Route handlers (`app/api/**/route.ts`)
- [ ] Wrapped in `withRoute`
- [ ] Auth first: `requireStaff()`, a family link token, or a webhook signature. Deny by default.
- [ ] Rate limited (`rateLimit(bucket, key)`)
- [ ] Body parsed with a `.strict()` Zod schema and a size cap; files checked by magic bytes and size
- [ ] Data scoped by hospital (demo store filter or RLS); another hospital's id → 404, not 403 (don't reveal it exists)
- [ ] Returns `{error, requestId}` on every failure, with no stack traces or SQL
- [ ] Idempotent where retries can happen (approve, webhook)
- [ ] Spot checks done: 401, 404 cross-tenant, 400 extra key, 413 big body, 429 flood

## 3. AI calls
- [ ] `client.messages.parse` + `zodOutputFormat`, model from `MODEL`, `max_tokens` set, effort set
- [ ] `stop_reason` `refusal` and `max_tokens` handled
- [ ] `parsed_output` re-validated with Zod, plus a code-level sanity check (dates, lengths, allowed values)
- [ ] Outside text wrapped and treated as data in the prompt; closing tags neutralised
- [ ] The daily quota is checked before the call
- [ ] Failure → safe fallback (template or empty draft) + amber flag, never a guess
- [ ] Tested with the model mocked (refusal, invalid output, timeout)

## 4. Privacy and security
- [ ] No names, phones, transcripts, plan text or tokens in logs
- [ ] `stripAadhaar()` on every free text before it's stored or sent
- [ ] `import "server-only"` in every module that reads `env` or secrets
- [ ] No new `NEXT_PUBLIC_` variable holding anything secret
- [ ] No `dangerouslySetInnerHTML`; model text rendered as plain text
- [ ] Media in the private bucket only, with short-lived signed URLs

## 5. Performance and bottlenecks
- [ ] No unbounded reads: every query has `.limit()`, every list has a cap
- [ ] No N+1 queries in loops; batch or join instead
- [ ] Slow work (TTS, WhatsApp processing) kept off the request path (`after()`, or the page polls)
- [ ] External calls have timeouts; polling loops have a max total time
- [ ] Big payloads streamed or capped, never buffered without a limit
- [ ] Cached where it repeats (TTS per sentence)
- [ ] In-memory state (rate limit, quota, demo store) is known to be per instance and noted

## 6. UI pages and components
- [ ] Works at 360 px width; nothing overflows
- [ ] Inputs have labels; buttons have text; keyboard focus is visible
- [ ] Loading, empty and error states all render
- [ ] Hindi/Tamil text has the right `lang` attribute and renders in a font that covers the script
- [ ] No hydration warnings in the console
- [ ] Server components don't import client-only code, and client components don't import `server-only` modules

## 7. Before merge
- [ ] Clicked through the full flow in the browser
- [ ] Screenshots in the PR for UI changes
- [ ] `LAUNCH.md` ticks updated if the change completes an item
- [ ] Any bug that took over 30 minutes written up in `docs/LEARNINGS.md`
