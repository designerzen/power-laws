import { sound } from './audio.js';
import { color, gridKeyboard, pointerPosition, reducedMotion, responsiveCanvas } from './canvas.js';

const N = 25;
const CELLS = N * N;
const HISTORY = 120;
const BUCKET_MAX = [0, 9, 99, Infinity];

const randomCell = () => Math.floor(Math.random() * CELLS);

/** A toppling cell passes one grain to each neighbour. Grains fall off at the edges. */
function spill(grid, i) {
  const x = i % N;
  grid[i] -= 4;
  if (x > 0) grid[i - 1]++;
  if (x < N - 1) grid[i + 1]++;
  if (i >= N) grid[i - N]++;
  if (i < CELLS - N) grid[i + N]++;
}

/** Add a grain and settle the pile. Returns the topple count and each wave of toppling cells. */
function drop(grid, cell) {
  const waves = [];
  let size = 0;
  grid[cell]++;
  let unstable = grid[cell] >= 4 ? [cell] : [];
  while (unstable.length) {
    waves.push(unstable);
    size += unstable.length;
    for (const i of unstable) spill(grid, i);
    const next = new Set();
    for (const i of unstable) {
      const x = i % N;
      if (grid[i] >= 4) next.add(i);
      if (x > 0 && grid[i - 1] >= 4) next.add(i - 1);
      if (x < N - 1 && grid[i + 1] >= 4) next.add(i + 1);
      if (i >= N && grid[i - N] >= 4) next.add(i - N);
      if (i < CELLS - N && grid[i + N] >= 4) next.add(i + N);
    }
    unstable = [...next];
  }
  return { size, waves };
}

const topples = (n) => `${n.toLocaleString('en')} ${n === 1 ? 'topple' : 'topples'}`;

export function initSandpile(onBadge) {
  const canvas = document.getElementById('sandpile-canvas');
  const message = document.getElementById('sp-message');
  const hint = document.getElementById('sp-hint');
  const autoButton = document.getElementById('sp-toggle-auto');
  const previewButton = document.getElementById('sp-preview');

  let grid = new Int32Array(CELLS);
  let shown = grid; // what the board displays while an avalanche plays back
  let sizes = [];
  let toppling = new Set();
  let touched = new Set();
  let lastCell = -1;
  let hovered = -1;
  let previewing = false;
  let potential = null; // topples each cell would cause, while previewing
  let playback = null;
  let auto = false;
  let autoTimer = 0;
  let barHover = -1;

  const potentials = () => Array.from({ length: CELLS }, (_, i) => drop(grid.slice(), i).size);

  const redrawBoard = responsiveCanvas(canvas, (w) => w, (ctx, w) => {
    const cell = w / N;
    const size = cell - 1;
    const sand = [0, 1, 2, 3].map((n) => color(`sand-${n}`));
    const grain = color('sand-dot');
    const ember = color('c-top');
    const strongest = potential ? Math.max(1, ...potential) : 1;
    for (let i = 0; i < CELLS; i++) {
      const x = (i % N) * cell;
      const y = Math.floor(i / N) * cell;
      if (potential) {
        ctx.fillStyle = sand[0];
        ctx.fillRect(x, y, size, size);
        ctx.globalAlpha = Math.log1p(potential[i]) / Math.log1p(strongest);
        ctx.fillStyle = ember;
        ctx.fillRect(x, y, size, size);
        ctx.globalAlpha = 1;
        continue;
      }
      const grains = Math.min(3, shown[i]);
      const active = toppling.has(i);
      ctx.fillStyle = active ? ember : sand[grains];
      ctx.fillRect(x, y, size, size);
      if (cell >= 14 && !active) {
        ctx.fillStyle = grain;
        for (let g = 0; g < grains; g++) {
          ctx.beginPath();
          ctx.arc(x + size / 2 + (g - (grains - 1) / 2) * cell * 0.25, y + size / 2, cell * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Outline the whole footprint of the last avalanche.
    if (!potential && touched.size) {
      ctx.strokeStyle = ember;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const i of touched) {
        const cx = i % N;
        const x = cx * cell;
        const y = Math.floor(i / N) * cell;
        if (!touched.has(i - N)) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
        if (!touched.has(i + N)) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
        if (cx === 0 || !touched.has(i - 1)) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
        if (cx === N - 1 || !touched.has(i + 1)) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
      }
      ctx.stroke();
    }
    for (const [i, style] of [[lastCell, color('text')], [hovered, color('violet')]]) {
      if (i < 0) continue;
      ctx.strokeStyle = style;
      ctx.lineWidth = 2.5;
      ctx.strokeRect((i % N) * cell + 1, Math.floor(i / N) * cell + 1, cell - 3, cell - 3);
    }
  });

  const historyCanvas = document.getElementById('sp-history-canvas');
  const redrawHistory = responsiveCanvas(historyCanvas, () => 150, (ctx, w, h) => {
    const recent = sizes.slice(-HISTORY);
    const max = Math.max(10, ...recent);
    const baseline = h - 4;
    const slot = w / HISTORY;
    ctx.strokeStyle = color('border-strong');
    ctx.beginPath();
    ctx.moveTo(0, baseline + 0.5);
    ctx.lineTo(w, baseline + 0.5);
    ctx.stroke();
    recent.forEach((size, i) => {
      if (!size) return;
      const height = Math.max(1, (size / max) * (baseline - 24));
      ctx.fillStyle = color(size >= 100 ? 'c-top' : 'c-rest');
      ctx.globalAlpha = barHover >= 0 && barHover !== i ? 0.5 : 1;
      ctx.fillRect(i * slot, baseline - height, Math.max(1, slot - 1), height);
    });
    ctx.globalAlpha = 1;
    if (!recent.length) return;
    const hovering = barHover >= 0 && barHover < recent.length;
    const i = hovering ? barHover : recent.indexOf(Math.max(...recent));
    const text = `${hovering ? 'This grain' : 'Largest here'}: ${topples(recent[i])}`;
    ctx.font = '600 12px Inter, sans-serif';
    ctx.fillStyle = color('text');
    ctx.textAlign = 'center';
    const half = ctx.measureText(text).width / 2;
    ctx.fillText(text, Math.min(w - half, Math.max(half, (i + 0.5) * slot)), 14);
  });
  const onBar = (event) => {
    barHover = Math.floor(pointerPosition(historyCanvas, event).x / (historyCanvas.clientWidth / HISTORY));
    redrawHistory();
  };
  historyCanvas.addEventListener('pointermove', onBar);
  historyCanvas.addEventListener('pointerdown', onBar);
  historyCanvas.addEventListener('pointerleave', () => {
    barHover = -1;
    redrawHistory();
  });

  function updateStats() {
    const counts = BUCKET_MAX.map(() => 0);
    let total = 0;
    let big = 0;
    for (const s of sizes) {
      counts[BUCKET_MAX.findIndex((max) => s <= max)]++;
      total += s;
      if (s >= 100) big += s;
    }
    counts.forEach((count, i) => {
      const share = sizes.length ? (count / sizes.length) * 100 : 0;
      document.getElementById(`sp-bar-${i}`).style.width = `${share}%`;
      document.getElementById(`sp-pct-${i}`).textContent = share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
    });
    document.getElementById('sp-grains').textContent = sizes.length.toLocaleString('en');
    document.getElementById('sp-conclusion').textContent = total
      ? `Avalanches of 100 or more came from ${Math.round((counts[3] / sizes.length) * 100)}% of grains but caused ${Math.round((big / total) * 100)}% of all toppling.`
      : 'Grains need time to build up before anything can topple.';
    redrawHistory();
  }

  function finishPlayback() {
    if (!playback) return;
    cancelAnimationFrame(playback.frame);
    const { done } = playback;
    playback = null;
    shown = grid;
    toppling = new Set();
    done();
  }

  function dropGrain(cell, byHand) {
    finishPlayback();
    const best = byHand ? Math.max(...(potential || potentials())) : 0;
    potential = null;
    const before = grid.slice();
    const { size, waves } = drop(grid, cell);
    lastCell = cell;
    touched = new Set();

    const done = () => {
      touched = new Set(waves.flat());
      sizes.push(size);
      updateStats();
      if (byHand) {
        if (size === 0) {
          message.textContent = `Nothing toppled. The best spot on the board would have caused ${topples(best)}.`;
        } else if (size === best) {
          message.textContent = `${topples(size)} from one grain. You found the most explosive spot on the board!`;
        } else {
          message.textContent = `${topples(size)} from one grain. The best spot would have caused ${best.toLocaleString('en')}.`;
        }
        if (size >= 50) onBadge('sandpile', 'Avalanche Trigger');
        if (previewing) {
          // Leave the avalanche visible for a moment before recolouring the board.
          setTimeout(() => {
            if (!previewing || playback || auto) return;
            potential = potentials();
            describe(hovered);
            redrawBoard();
          }, size ? 1200 : 300);
        }
      }
      redrawBoard();
    };

    if (size >= 40) sound.playCascade(Math.min(1, size / 500));
    else if (byHand) sound.playPop(460, 0.04);

    if (!waves.length || reducedMotion.matches) {
      shown = grid;
      done();
      return;
    }
    // Replay wave by wave, keeping even long avalanches under about 2.5 seconds.
    shown = before;
    shown[cell]++;
    const waveMs = Math.min(90, 2500 / waves.length);
    const start = performance.now();
    let next = 0;
    playback = { done, frame: 0 };
    const step = (now) => {
      const due = Math.min(waves.length, Math.floor(Math.max(0, now - start) / waveMs) + 1);
      while (next < due) {
        toppling = new Set(waves[next]);
        for (const i of waves[next]) {
          spill(shown, i);
          touched.add(i);
        }
        next++;
      }
      redrawBoard();
      if (next >= waves.length && now - start > waves.length * waveMs) finishPlayback();
      else playback.frame = requestAnimationFrame(step);
    };
    playback.frame = requestAnimationFrame(step);
  }

  function setPreview(on) {
    previewing = on;
    previewButton.setAttribute('aria-pressed', String(on));
    previewButton.textContent = on ? 'Hide the danger' : 'Reveal the danger';
    document.getElementById('sp-legend-grains').hidden = on;
    document.getElementById('sp-legend-preview').hidden = !on;
    potential = on ? potentials() : null;
  }

  function setAuto(on) {
    auto = on;
    clearTimeout(autoTimer);
    autoButton.textContent = on ? 'Pause' : 'Drop grains for me';
    if (on) {
      setPreview(false);
      message.textContent = 'Dropping one grain at a time in random places.';
      tick();
    }
  }
  function tick() {
    if (!playback) dropGrain(randomCell(), false);
    autoTimer = setTimeout(tick, 140);
  }

  function describe(cell) {
    if (cell < 0 || playback) {
      hint.textContent = 'Point at a cell to inspect it.';
    } else if (potential) {
      hint.textContent = potential[cell] ? `A grain here would cause ${topples(potential[cell])}.` : 'A grain here would topple nothing.';
    } else {
      const g = grid[cell];
      hint.textContent = g === 3 ? '3 grains. One more and this cell topples.' : `${g} ${g === 1 ? 'grain' : 'grains'}. Stable for now.`;
    }
  }

  const cellAt = (event) => {
    const { x, y } = pointerPosition(canvas, event);
    const cx = Math.floor((x / canvas.clientWidth) * N);
    const cy = Math.floor((y / canvas.clientHeight) * N);
    return cx >= 0 && cx < N && cy >= 0 && cy < N ? cy * N + cx : -1;
  };
  function hover(cell) {
    if (cell !== hovered) {
      hovered = cell;
      redrawBoard();
    }
    describe(cell);
  }
  function play(cell) {
    if (cell < 0) return;
    if (auto) setAuto(false);
    dropGrain(cell, true);
    describe(cell);
  }
  canvas.addEventListener('pointermove', (event) => hover(cellAt(event)));
  canvas.addEventListener('pointerleave', () => hover(-1));
  canvas.addEventListener('click', (event) => play(cellAt(event)));
  gridKeyboard(canvas, N, N, {
    onMove: (x, y) => hover(x < 0 ? -1 : y * N + x),
    onAct: (x, y) => play(y * N + x),
  });

  autoButton.addEventListener('click', () => {
    setAuto(!auto);
    if (!auto) message.textContent = 'Paused. Click any cell to drop one grain.';
  });
  previewButton.addEventListener('click', () => {
    if (auto) setAuto(false);
    finishPlayback();
    setPreview(!previewing);
    message.textContent = previewing
      ? 'Each cell shows the avalanche it would cause right now. Neighbors can differ hugely.'
      : 'Click any cell to drop one grain.';
    redrawBoard();
  });

  function skip(count) {
    finishPlayback();
    for (let i = 0; i < count; i++) sizes.push(drop(grid, randomCell()).size);
    if (sizes.length > 50000) sizes = sizes.slice(-50000);
    shown = grid;
    touched = new Set();
    lastCell = -1;
    if (previewing) potential = potentials();
    updateStats();
    redrawBoard();
  }
  document.getElementById('sp-skip').addEventListener('click', () => {
    skip(1000);
    message.textContent = 'Dropped 1,000 grains in random places.';
  });
  document.getElementById('sp-reset').addEventListener('click', () => {
    setAuto(false);
    finishPlayback();
    grid = new Int32Array(CELLS);
    sizes = [];
    skip(0);
    message.textContent = 'Empty table. Drop grains and watch how long it stays calm.';
  });

  // Let the pile organise itself first, then record a representative run.
  for (let i = 0; i < 4000; i++) drop(grid, randomCell());
  skip(1000);
}
