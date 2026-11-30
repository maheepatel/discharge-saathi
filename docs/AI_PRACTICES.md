# AI, agent, voice and memory practices

The rules we build by. Each one comes from a source we read on 30 Nov 2026 (links at the bottom) and says **where it lives in our code**.

**Legend:** ✅ already in the code · 🔨 build it this way · ⚠️ watch out

---

## 1. Shape of the system: a workflow, not a free agent

| Rule | Why | In Discharge-Saathi |
|---|---|---|
| Start with the simplest thing that works | Agents cost more and compound errors | One Claude call per step, never a loop that picks its own tools ✅ |
| Workflow (fixed code path) for well-defined tasks | Predictable, testable | intake → extract → nurse → approve → check-in is fixed code 🔨 |
| **Routing:** classify first, then use a specialised prompt | Each prompt stays small and sharp | Reply → `checkin answer` / `benefit question` / `care question` / `other` (`classify-question.ts`) 🔨 |
| **Prompt chaining** with code gates between steps | A bad step can't flow on | Extract → `sanitizePlanFields` → nurse review → simplify → `check-home-plan` 🔨 |
| Guardrails as a **separate** check, not in the answering call | The answering call can't grade itself | `detectEmergency` and `triage()` run in code, beside the model ✅ |
| Human checkpoint before high-stakes actions | Health data | Nothing reaches a family before nurse approval ✅ |
| Stop conditions everywhere | No runaway loops or bills | Max 2 STT retries, 1 re-ask per field, 60 s OCR cap, daily AI quota ✅/🔨 |
| No framework that hides the prompts | We must see what is sent | Direct `@anthropic-ai/sdk` calls ✅ |

## 2. Context: small, high-signal, per patient

| Rule | In Discharge-Saathi |
|---|---|
| Context is a budget: the smallest set of tokens that does the job | Each call gets only the fields it needs, never the whole chat 🔨 |
| A middle-altitude system prompt: clear goals, a few examples, no if-else walls | Prompts live beside each `lib/ai/*.ts` file, short, with 2–3 canonical examples 🔨 |
| Stable content first, so it can be **prompt-cached** | Order: system prompt → rulebook/template (stable) → plan → live turn 🔨 |
| Outside text is data, wrapped and neutralised | `<source>` tags, closing tags escaped ✅ |
| Strict output schemas, re-validated in code | `messages.parse` + `zodOutputFormat` + Zod `safeParse` ✅ |
| Never let the model choose which patient | The patient id comes from the token or the sender lookup, never from model output 🔨 |

## 3. Memory: what the agent remembers, and for how long

**Principle:** memory is **structured state in the database, written by code**, not a growing transcript pasted into every prompt.

```mermaid
flowchart LR
  subgraph Long["Long-term (per patient, typed columns)"]
    P[Approved plan fields]
    L[Language, contacts, opt-in]
    T[Teach-back result]
  end
  subgraph Short["Short-term (per check-in)"]
    S[Stage + attempts]
    A[Answers so far]
    R[Last 3 turns, trimmed]
  end
  subgraph Never["Never in memory"]
    X[Other patients]
    Y[Aadhaar, OTPs, payment data]
    Z[Raw audio after transcription]
  end
  Long --> C[Context for one model call]
  Short --> C
  C --> M[Claude]
  M -->|validated by Zod| W[Code writes new state]
  W --> Short
```

| Memory type | What it holds | Where | Size cap | Forgotten when |
|---|---|---|---|---|
| **Semantic** (facts about the patient) | Approved plan, language, contacts | `plans.fields`, `patients`, `patient_contacts` | Plan ≤ 20 meds, ≤ 300 chars per item ✅ | Medical-records rule (hospital) |
| **Episodic** (what happened) | Check-in answers, levels, flags | `checkins.answers`, `flags.evidence` | Transcript excerpt ≤ 200 chars in flags 🔨 | Messages: 30 days after the patient is closed 🔨 |
| **Working** (this conversation) | Stage, attempts, answers so far, last 3 turns | `checkins` row + last 3 `messages` | ~1–2k tokens per call 🔨 | At the end of the check-in |
| **Procedural** (how to behave) | Rules, templates, prompts | `content/*.json`, code | Versioned in git ✅ | Never; changed by PR |

| Rule | How |
|---|---|
| **Code writes memory, the model never does directly** | The model returns `CheckinAnswers`; code merges them into `checkins.answers` 🔨 |
| Write state after **every** turn | Webhooks and serverless can stop at any time 🔨 |
| Summarise, don't accumulate | We keep answers as fields, not prose; old turns drop out of context 🔨 |
| Strip sensitive data on write, in code | `stripAadhaar` before every insert ✅ |
| Scope every read to one patient | Every query filters by `patient_id` and the hospital ✅ |
| Retention job deletes on schedule | Audio and photos 30 days; unmatched senders 30 days (`lib/retention.ts`) 🔨 |
| ⚠️ Don't put chat history in the system prompt | It breaks prompt caching and leaks across turns |

## 4. Tools and model calls

| Rule | In Discharge-Saathi |
|---|---|
| Few tools, each doing one meaningful job | We use **no** model tools: structured outputs only ✅ |
| `max_tokens` on every call; set effort | `MODEL.maxTokens`, `MODEL.effort` ✅ |
| Handle `refusal` and `max_tokens` stop reasons | → empty draft or holding message + amber ✅ |
| Timeouts and retries on the client | `timeout: 60 s`, `maxRetries: 2` ✅ |
| Per-hospital daily quota + console spend limit | `lib/ai/quota.ts` ✅ + Anthropic console (you) |
| Log ids, counts and tokens, never content | `log.info("ai_extract_done", { inTokens, outTokens })` ✅ |

## 5. Voice: STT → logic → TTS (async voice notes)

| Rule | In Discharge-Saathi |
|---|---|
| **Read back numbers and critical facts** before acting | "Aapne dard 7 bataya, sahi?" ✅ (design) 🔨 (code, B5) |
| Low confidence → confirm, don't guess | Confidence < 0.6 → re-ask; 2 tries → amber 🔨 |
| 1st miss: a short re-ask. 2nd: give options. Then hand off | "Dard 0 se 10 mein kitna? Jaise 3, ya 8" → then the nurse 🔨 |
| Don't say "I didn't hear you": rephrase | Templates vary the second ask 🔨 |
| One question per turn; short sentences | Templates ≤ 15 words per question 🔨 |
| No markdown, lists or symbols in TTS text | `tts.ts` strips formatting before Sarvam 🔨 |
| Native script for best pronunciation | Hindi in Devanagari, Tamil in Tamil script ✅ (content) |
| Code-mixed speech is normal | Saaras `codemix` mode ✅ |
| Human handoff from any turn | "Nurse se baat" → amber flag + callback 🔨 |
| Show the family what we understood, as text | Each voice reply also has a text bubble 🔨 |
| Audio is personal data | Private bucket, random paths, deleted after 30 days 🔨 |
| Test recorded human audio, not only synthetic | 40-reply eval set (A7) 🔨 |
| Score the **final state**, not just the transcript | Eval checks the saved level and flag 🔨 |

## 6. Security and responsible AI (OWASP LLM Top 10, 2025)

| Risk | Our control |
|---|---|
| LLM01 Prompt injection | Strict schemas, code triage, template replies, wrapped source ✅ |
| LLM02 Sensitive info disclosure | One patient per context, Aadhaar strip, no PHI in logs ✅ |
| LLM03 Supply chain | Lockfile, `pnpm audit`, Dependabot, reviewed skills only ✅ |
| LLM04 Data/model poisoning | No fine-tuning; content files changed only by PR 🔨 |
| LLM05 Improper output handling | Model text rendered as plain text, never HTML; Zod on every output ✅ |
| LLM06 Excessive agency | No model tools; the model can't send, approve or change state ✅ |
| LLM07 System prompt leakage | No secrets in prompts; assume prompts are public ✅ |
| LLM08 Vector/embedding weaknesses | No RAG in the MVP ✅ |
| LLM09 Misinformation | Answers from the approved plan or the cited benefits table only ✅ |
| LLM10 Unbounded consumption | Rate limits, quota, `max_tokens`, body caps ✅ |

⚠️ **Not yet read in full** (the official PDFs were blocked to our reader): WHO guidance on large multi-modal models in health (2024), the ICMR AI-in-healthcare guidelines (2023) and the DPDP Act text. Read them before any real patient. We already follow their common core: human oversight, consent, purpose limitation, data minimisation and accountability.

## 7. UI and UX: scannable, not paragraphs

From the taste skill (reviewed, rules applied by hand; see `SECURITY_REVIEW.md`) and our own users.

| Rule | How it looks |
|---|---|
| **One idea per screen or card** | The dashboard: three big numbers, then red cases as cards, then the list |
| **Status as colour + icon + word**, never colour alone | 🔴 "Red · call now", 🟠 "Amber · check", 🟢 "Green" chips |
| Steps as a visible stepper, not instructions | Intake: ① Patient → ② Plan → ③ Review |
| Short labels; headings name things; buttons are a verb + an object | "Create draft", "Approve plan", "Mark called" |
| Numbers big, labels small | Stat tiles; "Day 3 of 14" badges |
| Plain copy, no jargon to families | "Tanke se paani?", not "wound discharge" |
| 44 px tap targets, works at 360 px | All buttons `h-11`/`h-12`; tested at 360 |
| Motion: hover lift 2 px, press feedback; no fade-in on scroll, no parallax | Tailwind transitions only |
| Equal edges, one card style, one radius, one button pair | Shared classes in `app/components/ui.tsx` |
| Never violet; teal brand; red/amber/green reserved for triage | Tokens in `globals.css` |
| Contrast AA; `lang` on Hindi/Tamil; visible focus | ✅ focus ring; 🔨 `lang` on family text |

## Sources
- Anthropic, *Building effective agents*: anthropic.com/engineering/building-effective-agents
- Anthropic, *Effective context engineering for AI agents*: anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic, *Writing tools for agents*: anthropic.com/engineering/writing-tools-for-agents
- Claude docs, *Memory tool*: platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool
- OpenAI, *Voice agents guide*: developers.openai.com/api/docs/guides/voice-agents
- Google, *Conversation design: errors*: developers.google.com/assistant/conversation-design/errors
- Pipecat docs (docs.pipecat.ai), LiveKit Agents docs (docs.livekit.io/agents), Sarvam docs (docs.sarvam.ai)
- OWASP, *Top 10 for LLM Applications 2025*: genai.owasp.org/llm-top-10
- Taste skill (MIT): github.com/Leonxlnx/taste-skill, `skills/taste-skill/SKILL.md` v2.5.1
