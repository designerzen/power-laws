# The Escalation Effect — Power Laws in Nature

An interactive, playable explorable explanation of **power laws**, **self-organized criticality**, and why nature's greatest devastation happens through rapid escalation rather than gradual change.

## Interactive Chapters

1. **Bell Curves vs. Fat Tails** — Simulate thousands of Normal vs. Power-Law events, tune the exponent $\alpha$, compare top-1% devastation shares, and toggle **Linear ↔ Log-Log** scales.
2. **The Sandpile Lab** — Interactive Bak–Tang–Wiesenfeld cellular automaton with live avalanche log-log plotting and cumulative collapse timelines.
3. **Nature's Escalation Meter** — Interactive infographics for Earthquakes, Wildfires, Solar Flares, River Floods, and Asteroid Impacts.
4. **Emberline (Wildfire Game)** — A 45-second playable forest-fire simulation demonstrating the *Suppression Paradox* and percolation tipping points.
5. **Gradual or Catastrophic? (Intuition Quiz)** — 6-scenario quiz testing linear vs. fat-tail intuition, paired with a 5-badge Field Researcher progress tracker.

## Local Preview

Since the site uses ES modules (`<script type="module">`), serve it with any static server:

```bash
npx serve .
# or
python -m http.server 8080
```

## Deployment

Pushing to `main` automatically deploys to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
