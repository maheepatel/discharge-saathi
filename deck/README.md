# Idea deck

- `Discharge-Saathi-deck.pdf`: upload this (10 slides, 16:9).
- `index.html`: open in a browser; → / space to advance, **N** for speaker notes, **F** fullscreen, `?print` to see all slides.
- `slides.html`: the source. Built with the attention-deck method (calm / alarm / answer states; lint 100/100 in async and live mode).

Rebuild after editing `slides.html`:

```bash
node ~/.claude/skills/attention-deck/tools/build-deck.mjs slides.html index.html --title "Discharge-Saathi" --brand "Discharge-Saathi" --site "India Runs on Voice · Round 2" --style studio --palette "answer-bg=#0f7c74"
node ~/.claude/skills/attention-deck/tools/deck-lint.mjs index.html --mode async
```

Sources for every number are on the slides:
- NFHS-5 C-section rates: PMC10466745; private vs public: CEDA Ashoka.
- Births: Civil Registration System 2024.
- Postpartum infection timing: PMC9594153.
- WhatsApp India users: Meta via TechCrunch 2024.
- PM-JAY hospitals: government figures via Open, 2026.
