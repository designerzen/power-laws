import { sound } from './audio.js';
import { color, gridKeyboard, pointerPosition, reducedMotion, responsiveCanvas } from './canvas.js';

// Fire spreads between trees that share an edge, so a forest is a set of connected patches.
// A strike on a patch burns all of it, which lets us work out the average loss exactly.
const COLS = 40;
const ROWS = 28;
const CELLS = COLS * ROWS;
const BUDGET = 50;

const grow = (density) => Uint8Array.from({ length: CELLS }, () => (Math.random() < density ? 1 : 0));

function neighbours(i) {
  const x = i % COLS;
  const out = [];
  if (x > 0) out.push(i - 1);
  if (x < COLS - 1) out.push(i + 1);
  if (i >= COLS) out.push(i - COLS);
  if (i < CELLS - COLS) out.push(i + COLS);
  return out;
}

/** Breadth-first spread from one tree, returned as one array of cells per step. */
function burn(trees, start) {
  const seen = new Uint8Array(CELLS);
  seen[start] = 1;
  const steps = [[start]];
  for (;;) {
    const next = [];
    for (const i of steps.at(-1)) {
      for (const j of neighbours(i)) {
        if (trees[j] && !seen[j]) {
          seen[j] = 1;
          next.push(j);
        }
      }
    }
    if (!next.length) return steps;
    steps.push(next);
  }
}

/** Largest patch, and the average share of `originalCount` trees lost to one random strike. */
function analyse(trees, originalCount = 0) {
  const seen = new Uint8Array(CELLS);
  let largest = [];
  let squares = 0;
  let standing = 0;
  for (let i = 0; i < CELLS; i++) {
    if (!trees[i] || seen[i]) continue;
    const patch = burn(trees, i).flat();
    for (const j of patch) seen[j] = 1;
    standing += patch.length;
    squares += patch.length ** 2;
    if (patch.length > largest.length) largest = patch;
  }
  const loss = standing ? (squares / standing / (originalCount || standing)) * 100 : 0;
  return { standing, largest: new Set(largest), loss };
}

/** Evenly spaced top-to-bottom breaks that wander through gaps to fell as few trees as possible. */
function planBreaks(trees) {
  for (let count = 7; count >= 1; count--) {
    const cuts = new Set();
    for (let b = 1; b <= count; b++) {
      const centre = Math.round((b * COLS) / (count + 1));
      const reach = Math.floor(COLS / (count + 1) / 2) - 1;
      const left = Math.max(0, centre - reach);
      const right = Math.min(COLS - 1, centre + reach);
      const cost = [];
      const from = [];
      for (let y = 0; y < ROWS; y++) {
        cost.push([]);
        from.push([]);
        for (let x = left; x <= right; x++) {
          let best = y ? Infinity : 0;
          let source = x;
          for (let p = Math.max(left, x - 1); y && p <= Math.min(right, x + 1); p++) {
            if (cost[y - 1][p] < best) {
              best = cost[y - 1][p];
              source = p;
            }
          }
          cost[y][x] = best + trees[y * COLS + x];
          from[y][x] = source;
        }
      }
      let x = left;
      for (let c = left; c <= right; c++) if (cost[ROWS - 1][c] < cost[ROWS - 1][x]) x = c;
      for (let y = ROWS - 1; y >= 0; y--) {
        if (trees[y * COLS + x]) cuts.add(y * COLS + x);
        x = from[y][x];
      }
    }
    if (cuts.size <= BUDGET) return cuts;
  }
  return new Set();
}

export function initForestFireGame(onBadge) {
  const canvas = document.getElementById('game-canvas');
  const slider = document.getElementById('game-density');
  const result = document.getElementById('game-result');
  const strikeButton = document.getElementById('game-strike');

  let forest;
  let cuts = new Set();
  let before; // analysis of the forest with no firebreaks
  let now; // analysis with the current firebreaks
  let fire = null; // { steps, shown, spark, running }
  let planned = false; // true while the cuts are the suggested plan
  let frame = 0;
  let cursorCell = -1;

  const standing = () => forest.map((tree, i) => (tree && !cuts.has(i) ? 1 : 0));

  const redrawForest = responsiveCanvas(canvas, (w) => (w * ROWS) / COLS, (ctx, w) => {
    const cell = w / COLS;
    const fills = { tree: color('tree'), big: color('tree-big'), burned: color('c-top'), flame: color('flame') };
    const cut = color('cut');
    const burnedAt = new Map();
    fire?.steps.slice(0, fire.shown).forEach((step, age) => step.forEach((i) => burnedAt.set(i, age)));
    for (let i = 0; i < CELLS; i++) {
      if (!forest[i]) continue;
      const x = (i % COLS) * cell;
      const y = Math.floor(i / COLS) * cell;
      if (cuts.has(i)) {
        ctx.strokeStyle = cut;
        ctx.lineWidth = Math.max(1.5, cell * 0.14);
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.25, y + cell * 0.25);
        ctx.lineTo(x + cell * 0.75, y + cell * 0.75);
        ctx.moveTo(x + cell * 0.75, y + cell * 0.25);
        ctx.lineTo(x + cell * 0.25, y + cell * 0.75);
        ctx.stroke();
        continue;
      }
      if (burnedAt.has(i)) ctx.fillStyle = fire.running && fire.shown - burnedAt.get(i) <= 3 ? fills.flame : fills.burned;
      else ctx.fillStyle = now.largest.has(i) ? fills.big : fills.tree;
      ctx.beginPath();
      ctx.roundRect(x + 0.5, y + 0.5, cell - 1.5, cell - 1.5, cell * 0.28);
      ctx.fill();
    }
    const ring = (i, style, r) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(((i % COLS) + 0.5) * cell, (Math.floor(i / COLS) + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    if (fire) ring(fire.spark, color('text'), cell * 1.1);
    if (cursorCell >= 0) ring(cursorCell, color('violet'), cell * 0.8);
  });

  // Average loss at each tree cover, measured on random forests of this size.
  const curve = [];
  for (let cover = 40; cover <= 85; cover += 3) {
    let sum = 0;
    for (let t = 0; t < 24; t++) sum += analyse(grow(cover / 100)).loss;
    curve.push({ cover, loss: sum / 24 });
  }
  const redrawCurve = responsiveCanvas(document.getElementById('game-curve-canvas'), () => 200, (ctx, w, h) => {
    const pad = { left: 44, right: 14, top: 12, bottom: 42 };
    const px = (cover) => pad.left + ((cover - 40) / 45) * (w - pad.left - pad.right);
    const py = (loss) => pad.top + (1 - loss / 100) * (h - pad.top - pad.bottom);
    ctx.font = '12px Inter, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    ctx.strokeStyle = color('border');
    ctx.fillStyle = color('text-muted');
    ctx.textAlign = 'right';
    for (const loss of [0, 50, 100]) {
      ctx.beginPath();
      ctx.moveTo(pad.left, py(loss));
      ctx.lineTo(w - pad.right, py(loss));
      ctx.stroke();
      ctx.fillText(`${loss}%`, pad.left - 8, py(loss));
    }
    ctx.textAlign = 'center';
    for (const cover of [40, 50, 60, 70, 80]) ctx.fillText(`${cover}%`, px(cover), h - 28);
    ctx.fillText('Tree cover', pad.left + (w - pad.left - pad.right) / 2, h - 9);
    ctx.strokeStyle = color('c-rest');
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    curve.forEach((p, i) => (i ? ctx.lineTo(px(p.cover), py(p.loss)) : ctx.moveTo(px(p.cover), py(p.loss))));
    ctx.stroke();

    const x = px(Number(slider.value));
    const dot = (loss, fill) => {
      for (const [r, style] of [[8, color('surface')], [6, fill]]) {
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.arc(x, py(loss), r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    if (cuts.size) {
      ctx.strokeStyle = color('text-muted');
      ctx.beginPath();
      ctx.moveTo(x, py(before.loss));
      ctx.lineTo(x, py(now.loss));
      ctx.stroke();
      dot(before.loss, color('text-muted'));
    }
    dot(now.loss, color('c-top'));
  });

  function refresh() {
    now = analyse(standing(), before.standing);
    document.getElementById('game-cuts').textContent = String(BUDGET - cuts.size);
    document.getElementById('game-before').textContent = `${Math.round(before.loss)}%`;
    document.getElementById('game-now').textContent = `${Math.round(now.loss)}%`;
    document.getElementById('game-clear').disabled = cuts.size === 0;
    redrawForest();
    redrawCurve();
  }

  function clearFire() {
    cancelAnimationFrame(frame);
    fire = null;
    strikeButton.disabled = false;
  }

  function newForest() {
    clearFire();
    document.getElementById('game-density-value').textContent = `${slider.value}%`;
    forest = grow(Number(slider.value) / 100);
    cuts = new Set();
    planned = false;
    before = analyse(forest);
    result.textContent = 'Drag across trees to cut firebreaks, then send the lightning.';
    refresh();
  }

  function setCut(i, add) {
    if (!forest[i] || cuts.has(i) === add) return;
    if (add && cuts.size >= BUDGET) {
      result.textContent = 'No cuts left. Click a cut to take it back, or send the lightning.';
      return;
    }
    if (fire) {
      clearFire();
      result.textContent = 'Forest restored. Adjust your firebreaks and try again.';
    }
    if (add) cuts.add(i);
    else cuts.delete(i);
    planned = false;
  }

  function strike() {
    clearFire();
    const trees = standing();
    const candidates = [...trees.keys()].filter((i) => trees[i]);
    const spark = candidates[Math.floor(Math.random() * candidates.length)];
    const steps = burn(trees, spark);
    const lost = steps.flat().length;
    const unprotected = burn(forest, spark).flat().length;
    const share = (n) => {
      const pct = (n / before.standing) * 100;
      return pct < 1 ? 'less than 1%' : `${Math.round(pct)}%`;
    };
    fire = { steps, spark, shown: 1, running: true };
    strikeButton.disabled = true;
    result.textContent = 'Lightning!';
    sound.playFire();
    if (lost > 200) sound.playCascade(Math.min(1, lost / 600));

    const finish = () => {
      fire.shown = steps.length;
      fire.running = false;
      strikeButton.disabled = false;
      const solved = cuts.size > 0 && !planned && now.loss <= before.loss / 2;
      result.textContent = cuts.size
        ? `This strike burned ${share(lost)} of the forest. Without the firebreaks it would have burned ${share(unprotected)}.${solved ? ' You have at least halved the average loss!' : ''}`
        : `This strike burned ${share(lost)} of the forest. Now cut some firebreaks and compare.`;
      redrawForest();
      if (solved) onBadge('emberline', 'Firebreak Strategist');
    };
    if (reducedMotion.matches) {
      finish();
      return;
    }
    const stepMs = Math.min(70, 3000 / steps.length);
    const start = performance.now();
    const animate = (time) => {
      fire.shown = Math.max(1, Math.floor((time - start) / stepMs));
      if (fire.shown >= steps.length + 3) {
        finish();
        return;
      }
      redrawForest();
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
  }

  // Drag to cut. Starting on an existing cut puts trees back instead.
  let stroke = null;
  const cellAt = (event) => {
    const { x, y } = pointerPosition(canvas, event);
    return {
      x: Math.min(COLS - 1, Math.max(0, Math.floor((x / canvas.clientWidth) * COLS))),
      y: Math.min(ROWS - 1, Math.max(0, Math.floor((y / canvas.clientHeight) * ROWS))),
    };
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || fire?.running) return;
    canvas.setPointerCapture(event.pointerId);
    const at = cellAt(event);
    const i = at.y * COLS + at.x;
    stroke = { ...at, add: !cuts.has(i) };
    setCut(i, stroke.add);
    refresh();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!stroke) return;
    const to = cellAt(event);
    const steps = Math.max(Math.abs(to.x - stroke.x), Math.abs(to.y - stroke.y));
    if (!steps) return;
    for (let s = 1; s <= steps; s++) {
      const x = Math.round(stroke.x + ((to.x - stroke.x) * s) / steps);
      const y = Math.round(stroke.y + ((to.y - stroke.y) * s) / steps);
      setCut(y * COLS + x, stroke.add);
    }
    Object.assign(stroke, to);
    refresh();
  });
  const endStroke = () => { stroke = null; };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
  gridKeyboard(canvas, COLS, ROWS, {
    onMove: (x, y) => {
      cursorCell = x < 0 ? -1 : y * COLS + x;
      redrawForest();
    },
    onAct: (x, y) => {
      if (fire?.running) return;
      const i = y * COLS + x;
      setCut(i, !cuts.has(i));
      refresh();
    },
  });

  strikeButton.addEventListener('click', strike);
  slider.addEventListener('input', newForest);
  document.getElementById('game-new').addEventListener('click', newForest);
  document.getElementById('game-clear').addEventListener('click', () => {
    clearFire();
    cuts = new Set();
    result.textContent = 'Cuts removed. Drag across trees to start again.';
    refresh();
  });
  document.getElementById('game-plan').addEventListener('click', () => {
    clearFire();
    cuts = planBreaks(forest);
    planned = true;
    result.textContent = cuts.size
      ? 'One approach: split the forest into strips, so no spark can reach everything.'
      : 'This forest is too dense to split from top to bottom with 50 cuts.';
    refresh();
  });

  newForest();
}
