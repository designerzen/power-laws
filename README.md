# The Escalation Effect — Power Laws in Nature

An interactive, playable explorable explanation of **power laws**, **self-organized criticality**, and why nature's greatest devastation happens through rapid escalation rather than gradual change.

## Interactive Chapters

1. **When One Event Outweighs the Rest**: Every event is a tile sized by its share of the total. Add events, change the exponent $alpha$, or switch to a log-log view of how rare each size is.
2. **The Sandpile Lab**: Drop a grain on a Bak–Tang–Wiesenfeld sandpile and watch the avalanche spread. Reveal what every cell would do next, and compare how often small and large avalanches happen.
3. **Nature's Scale**: Zoom through earthquakes, wildfires, solar flares and asteroid impacts drawn to scale by area.
4. **Emberline**: An untimed puzzle. Place 50 firebreak cuts, send lightning, and compare the damage with what the same strike would have done without them. A tree cover slider shows the percolation tipping point.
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
