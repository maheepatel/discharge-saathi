# Idea deck

- `Discharge-Saathi-deck.pdf`: upload this (10 slides, 16:9).
- `index.html`: open in a browser; → / space to advance, **N** for speaker notes, **F** fullscreen, `?print` to see all slides.
- `slides.html`: the source. Built with the attention-deck method (calm / alarm / answer states; lint 100/100 in async and live mode).

Rebuild after editing `slides.html`:

```bash
node ~/.claude/skills/attention-deck/tools/build-deck.mjs slides.html index.html --title "Discharge-Saathi" --brand "Discharge-Saathi" --site "India Runs on Voice · Round 2" --style corporate --palette "answer-bg=#0f7c74"
node ~/.claude/skills/attention-deck/tools/deck-lint.mjs index.html --mode async
```

Sources behind the numbers (kept here, not on the slides):
- Hospital stays: NSS 75th round, 2017-18 (MoSPI Report 586): 28 hospitalisations per 1,000 people a year, about 4 crore at today's population.
- Births: Civil Registration System 2024 (2.54 crore).
- Market: ~6.5 crore discharges x Rs 199 per discharge = about Rs 1,300 crore a year (our estimate).
- WhatsApp users in India: Meta.
