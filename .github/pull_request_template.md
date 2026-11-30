## What and why

<!-- One or two sentences. Link the build step from docs/BUILD_MAP.md. -->

## How I tested it

- [ ] `pnpm verify` passes locally
- [ ] `pnpm build` passes locally
- [ ] [docs/QA_CHECKLIST.md](../docs/QA_CHECKLIST.md) run on every changed file (bugs, security, bottlenecks)
- [ ] Clicked through the change in the browser (if it has UI)
- [ ] New safety logic has tests written first

## Safety and privacy

- [ ] No secrets, real patient data or real phone numbers in code, tests or screenshots
- [ ] Inputs from outside are validated with a strict Zod schema
- [ ] Nothing new can reach a family without nurse approval
- [ ] Logs mask phone numbers and contain no transcripts

## Reviewer notes

<!-- Anything the other person should look at closely. -->
