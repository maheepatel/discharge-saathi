# Discharge-Saathi

The doctor speaks once. The family hears the care plan in their own language. The nurse sees only the patients who need a call.

A voice-first discharge and follow-up assistant for Indian hospitals, starting with C-section patients. Built for the Scaler × Wispr Flow *India Runs on Voice* hackathon.

## How it works

1. Staff bring the discharge plan in: upload the summary, import the day's Excel list, or dictate it through Wispr Flow.
2. A nurse checks the extracted medicines and approves.
3. The family gets a voice note in Hindi or Tamil, then a question to check they understood.
4. Check-ins on days 1, 3, 7 and 14 ask about fever, the stitches and pain.
5. Rules the surgeon signed decide red, amber or green. Red goes to the nurse dashboard.
6. Families can ask questions. Care answers come from the plan, and money answers come from a cited table of scheme rules.

## Safety model

- The AI only turns words into fields. Code makes every safety decision.
- Nothing reaches a family before a nurse approves.
- No Aadhaar numbers, no PHI in logs, and media is deleted after 30 days.

See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) and [docs/ENGINEERING.md](docs/ENGINEERING.md).

## Getting started

1. Get the accounts and keys: [docs/SETUP.md](docs/SETUP.md).
2. Install dependencies: `pnpm install`
3. Turn on the commit hook once per clone: `git config core.hooksPath .githooks`
4. Copy the environment file: `cp .env.example .env.local` (it works in demo mode with no keys).
5. Start the app: `pnpm dev`
6. Before every push: `pnpm verify && pnpm build`

## Branches

- `main`: only receives the two merges below, once everything works.
- `part-a`: staff side (lead). See [docs/team/PART_A_LEAD.md](docs/team/PART_A_LEAD.md).
- `part-b`: family side (teammate). See [docs/team/PART_B_TEAMMATE.md](docs/team/PART_B_TEAMMATE.md).

Nobody pushes to `main` directly. On merge day, `part-a → main` goes first, then `part-b → main`, then we run the full demo. See [docs/PRD.md §13.3](docs/PRD.md#133-branches-two-part-branches-merged-later).

## Docs

| File | What's in it |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Full product requirements: features, diagrams, tech stack, API contracts, work split |
| [docs/team/PART_A_LEAD.md](docs/team/PART_A_LEAD.md) | Part A (staff side, lead): tasks, tests, branch `part-a` |
| [docs/team/PART_B_TEAMMATE.md](docs/team/PART_B_TEAMMATE.md) | Part B (family side, teammate): tasks, tests, branch `part-b` |
| [docs/GO_LIVE.md](docs/GO_LIVE.md) | Move from demo to real: Supabase, staff logins, WhatsApp |
| [docs/DEVLOG.md](docs/DEVLOG.md) | Development history and how to continue on your own |
| [docs/FILES.md](docs/FILES.md) | Every file: what it does, who owns it, what is left to build |
| [docs/QA_CHECKLIST.md](docs/QA_CHECKLIST.md) | Bug, security and bottleneck checks for every file |
| [docs/BUILD_MAP.md](docs/BUILD_MAP.md) | Architecture, diagrams, files, build order and owners |
| [docs/SETUP.md](docs/SETUP.md) | Accounts and keys, step by step |
| [docs/ENGINEERING.md](docs/ENGINEERING.md) | How we write, test and review code |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | Risks and the control for each |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Why things are the way they are |
| [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) | Review of the outside skill repos we used as reference |
| [LAUNCH.md](LAUNCH.md) | Launch checklist |

Private repository. All rights reserved.
