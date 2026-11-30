# Review of outside skill repos (29 Nov 2026)

We read five public repos for best practices. They were read only, through the GitHub API and raw file URLs. **Nothing was cloned, installed or run, and nothing about us was sent anywhere.** Hidden zero-width characters could not be ruled out, because the fetch tool shows rendered text, and only part of the larger repos was read.

## Verdict

| Repo | Malicious content | Safe to install? | What we took |
|---|---|---|---|
| RobStrayer/voice-agent-skills | None found | Reference only | Voice-agent security rules: transcripts are untrusted, the "rule of two", numbers normalised in code, emergency routing |
| sarvamai/skills | None found | Reference only | Current Sarvam API usage (`docs/vendor-notes/SARVAM.md`) |
| obra/superpowers | None found | **No.** A session-start hook injects "you MUST use skills" text into every session | Plan → test-first → verify-before-done workflow, debugging method, review checklist |
| EveryInc/compound-engineering-plugin | None found | **No.** Several skills commit and push without asking; one sends your diff to other AI tools | The "write down what we learned" habit |
| trailofbits/skills | None found | **No** for `gh-cli`, `modern-python` and `zeroize-audit`, which rewrite PATH, block tools or run unpinned remote code | Security checklist and CI checks (Semgrep, secrets scan, RLS lint) |

## Things to watch

1. **compound-engineering, `ce-code-review/scripts/cross-model-adversarial-review.sh`:** sends the git diff to other model CLIs, installs a package at runtime with `npx -y`, and copies an OAuth token. Never use it on this repo. It contains patient-data code.
2. **compound-engineering, `lfg`, `ce-commit` and `ce-commit-push-pr`:** commit and push without asking, which breaks our "humans author commits" rule.
3. **superpowers, `hooks/hooks.json`:** runs at every session start. It only prints a skill file, but that file pushes the agent hard to use skills. The brainstorming server loads a logo from an outside domain, which acts like a tracking pixel.
4. **sarvamai, `sarvam-mcp/references/install.md`:** tells an agent to run unpinned `uvx`/`npx` installers and write your Sarvam key in plain text into about 9 global config files. Do not follow it.
5. **trailofbits, `gh-cli` and `modern-python` hooks:** put shims first on PATH and intercept tools in every session. `zeroize-audit` runs `uvx --from git+https://github.com/oraios/serena` from an unpinned HEAD.
6. **trailofbits, `second-opinion`:** sends diffs to other AI providers. Not for patient-data code.

None of these is an attack. They are convenience features with side effects we don't want here.

## Rules we adopted from the review

- Transcripts, documents and model output are untrusted. The model has no tools that send, write or dial.
- Patient identity and triage thresholds come from our database and rules file, never from the model or from what a message claims.
- Numbers and medicines are normalised and checked in code against the approved plan.
- Emergency words route to a nurse immediately, and the family is told to call 108. We never say help has been sent.
- Webhook HMAC over the raw body, constant-time compare, fail closed, deduplicate by message id.
- Storage is private; media is served only through short-lived signed URLs.
- PHI is never logged. Phone numbers are masked, and OTP- and Aadhaar-like numbers are redacted.
- CI: lint, typecheck, tests, `pnpm audit`, gitleaks, Semgrep with `--metrics=off`, and an RLS lint on migrations.

## Addendum, 30 Nov 2026: Leonxlnx/taste-skill (v2.5.1, MIT)

Cloned read-only with `--depth 1` into `_toolkits/taste-skill`, outside the repo; git hooks were disabled for the clone. Nothing from it was run.

- **Stop hook** in the `SKILL.md` frontmatter: it runs `node scripts/gate.mjs --hook claude` on every agent stop (10-minute timeout). Installing it with `npx skills add` would turn this on for all sessions.
- The run procedure has the agent execute its `.mjs` scripts, drive a headless Chrome with its own profile, copy its `assets/` into the project, and search the web live for photos.
- `install.sh` makes symlinks into `~/.claude/skills` and `~/.codex/skills`; we found no network calls in it.
- **Decision:**
  - Not installed, and no scripts run.
  - Its design rules are applied by hand and summarised in `docs/AI_PRACTICES.md` §7.
  - Before running any of its scripts: read `scripts/gate.mjs`, `consistency.mjs`, `photos.mjs` and `.github/workflows/check-skills.yml` first.
