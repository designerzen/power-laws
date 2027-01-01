import { sound } from './audio.js';
import { color, formatCount, pointerPosition, responsiveCanvas } from './canvas.js';

const MAX_EVENTS = 5000;
const START_EVENTS = 200;

// Adult heights in centimetres
function sampleNormal(mean = 170, std = 9) {
  const u = 1 - Math.random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
  return mean + z * std;
}

// Pareto with minimum 1: P(size ≥ x) = x^−(α−1)
const samplePowerLaw = (alpha, u) => Math.pow(1 - u, -1 / (alpha - 1));

export function computeTopShare(samples, fraction = 0.01) {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => b - a);
  const topCount = sorted.length * fraction;
  let total = 0;
  let topSum = 0;
  for (let i = 0; i < sorted.length; i++) {
    total += sorted[i];
    if (i < topCount) topSum += sorted[i] * Math.min(1, topCount - i);
  }
  return total > 0 ? (topSum / total) * 100 : 0;
}

/** Squarified treemap. `values` must be sorted largest first. */
function treemap(values, total, width, height) {
  const scale = (width * height) / total;
  const rects = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;
  let start = 0;
  while (start < values.length) {
    const side = Math.min(w, h);
    const largest = values[start] * scale;
    let sum = 0;
    let end = start;
    let worst = Infinity;
    while (end < values.length) {
      const area = values[end] * scale;
      const next = sum + area;
      const ratio = Math.max((side * side * largest) / (next * next), (next * next) / (side * side * area));
      if (end > start && !(ratio <= worst)) break;
      worst = ratio;
      sum = next;
      end++;
    }
    const depth = side > 0 ? sum / side : 0;
    let offset = 0;
    for (let i = start; i < end; i++) {
      const length = depth > 0 ? (values[i] * scale) / depth : 0;
      rects.push(w >= h
        ? { x, y: y + offset, w: depth, h: length }
        : { x: x + offset, y, w: length, h: depth });
      offset += length;
    }
    if (w >= h) {
      x += depth;
      w = Math.max(0, w - depth);
    } else {
      y += depth;
      h = Math.max(0, h - depth);
    }
    start = end;
  }
  return rects;
}

function summarise(samples) {
  const sorted = [...samples].sort((a, b) => b - a);
  const total = sorted.reduce((a, b) => a + b, 0);
  const topCount = Math.max(1, Math.round(sorted.length / 100));
  const topSum = sorted.slice(0, topCount).reduce((a, b) => a + b, 0);
  return { sorted, total, topCount, topShare: (topSum / total) * 100, median: sorted[sorted.length >> 1] };
}

export function initBellVsPower(onBadge) {
  const slider = document.getElementById('alpha-slider');
  const note = document.getElementById('bell-view-note');
  const viewButtons = [...document.querySelectorAll('[data-dist-view]')];
  const addButtons = [1, 100, 1000].map((count) => [count, document.getElementById(`btn-drop-${count}`)]);

  let alpha = 1.8;
  let view = 'tiles';
  let axisMax = 10;
  let bell = [];
  let draws = [];
  const seen = new Set();

  const panels = ['bell', 'power'].map((id) => {
    const panel = { id, hover: -1, rects: [], points: [], data: null };
    const canvas = document.getElementById(`${id}-canvas`);
    panel.redraw = responsiveCanvas(canvas, (w) => Math.min(340, w * 0.68), (ctx, w, h) => {
      if (view === 'tiles') drawTiles(ctx, w, h, panel);
      else drawFrequency(ctx, w, h, panel);
    });
    const onPointer = (event) => hover(panel, pointerPosition(canvas, event));
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('pointerdown', onPointer);
    canvas.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') setHover(panel, -1);
    });
    return panel;
  });

  function drawTiles(ctx, w, h, panel) {
    const { sorted, total, topCount } = panel.data;
    panel.rects = treemap(sorted, total, w, h);
    const top = color('c-top');
    const rest = color('c-rest');
    panel.rects.forEach((r, i) => {
      const gap = Math.min(2, r.w * 0.25, r.h * 0.25);
      ctx.fillStyle = i < topCount ? top : rest;
      ctx.globalAlpha = panel.hover >= 0 && panel.hover !== i ? 0.55 : 1;
      ctx.fillRect(r.x, r.y, r.w - gap, r.h - gap);
    });
    ctx.globalAlpha = 1;
  }

  function drawFrequency(ctx, w, h, panel) {
    const { sorted, topCount, median } = panel.data;
    const pad = { left: 74, right: 14, top: 12, bottom: 44 };
    const n = sorted.length;
    const minX = -1;
    const maxX = Math.log10(axisMax);
    const maxY = Math.log10(MAX_EVENTS * 2);
    const px = (value) => pad.left + ((Math.log10(value) - minX) / (maxX - minX)) * (w - pad.left - pad.right);
    const py = (chance) => pad.top + (-Math.log10(chance) / maxY) * (h - pad.top - pad.bottom);

    ctx.font = '12px Inter, sans-serif';
    ctx.lineWidth = 1;
    ctx.fillStyle = color('text-muted');
    ctx.strokeStyle = color('border');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let p = 0; p <= 3; p++) {
      const y = py(10 ** -p);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.fillText(p === 0 ? 'All' : `1 in ${(10 ** p).toLocaleString('en')}`, pad.left - 8, y);
    }
    ctx.textAlign = 'center';
    const skip = maxX - minX > 4 ? 2 : 1;
    for (let p = 0; p <= maxX; p += skip) {
      const label = p >= 6 ? `${10 ** (p - 6)}M×` : p >= 4 ? `${10 ** (p - 3)}K×` : `${(10 ** p).toLocaleString('en')}×`;
      ctx.fillText(label, Math.min(px(10 ** p), w - 22), h - 30);
    }
    ctx.fillText('Size compared with the typical event', pad.left + (w - pad.left - pad.right) / 2, h - 9);

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, 0, w - pad.left, h - pad.bottom + 6);
    ctx.clip();
    if (panel.id === 'power') {
      // Theoretical chance of reaching each size, from the minimum size upward.
      ctx.strokeStyle = color('text-muted');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(1 / median), py(1));
      ctx.lineTo(px(axisMax), py(Math.pow(axisMax * median, -(alpha - 1))));
      ctx.stroke();
    }
    const top = color('c-top');
    const rest = color('c-rest');
    panel.points = [];
    let lastX = Infinity;
    let lastY = Infinity;
    for (let i = 0; i < n; i++) {
      const x = px(sorted[i] / median);
      const y = py((i + 1) / n);
      if (i >= topCount && Math.hypot(x - lastX, y - lastY) < 2) continue;
      lastX = x;
      lastY = y;
      panel.points.push({ x, y, i });
    }
    for (const p of panel.points) {
      ctx.fillStyle = p.i < topCount ? top : rest;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.i === panel.hover ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function hover(panel, { x, y }) {
    if (view === 'tiles') {
      setHover(panel, panel.rects.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h));
      return;
    }
    let best = -1;
    let distance = 24;
    for (const p of panel.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < distance) {
        distance = d;
        best = p.i;
      }
    }
    setHover(panel, best);
  }

  function setHover(panel, index) {
    if (panel.hover === index) return;
    panel.hover = index;
    panel.redraw();
    writeReadout(panel);
  }

  function writeReadout(panel) {
    const { sorted, total, median } = panel.data;
    const i = Math.max(0, panel.hover);
    const ratio = sorted[i] / median;
    const size = ratio >= 10 ? formatCount(ratio) : ratio.toFixed(1);
    const share = (sorted[i] / total) * 100;
    const name = i === 0 ? 'Biggest event' : `Event ranked ${i + 1} of ${sorted.length.toLocaleString('en')}`;
    document.getElementById(`${panel.id}-readout`).textContent =
      `${name}: ${size}× the typical size, ${share < 0.1 ? 'under 0.1' : share.toFixed(1)}% of the total.`;
  }

  function update() {
    alpha = 5.15 - parseFloat(slider.value); // right = heavier tail = smaller exponent
    panels[0].data = summarise(bell);
    panels[1].data = summarise(draws.map((u) => samplePowerLaw(alpha, u)));
    const biggest = Math.max(...panels.map(({ data }) => data.sorted[0] / data.median));
    axisMax = 10 ** Math.max(2, Math.ceil(Math.log10(biggest)));
    for (const panel of panels) {
      const { topShare, topCount, sorted } = panel.data;
      panel.hover = -1;
      document.getElementById(`${panel.id}-share`).textContent = `${topShare.toFixed(topShare < 10 ? 1 : 0)}%`;
      document.getElementById(`${panel.id}-top-label`).textContent =
        `of the total comes from the biggest ${topCount === 1 ? 'event' : `${topCount} events`} out of ${sorted.length.toLocaleString('en')}`;
      panel.redraw();
      writeReadout(panel);
    }
    document.getElementById('alpha-value').textContent = alpha.toFixed(2);
    slider.setAttribute('aria-valuetext', `Exponent alpha ${alpha.toFixed(2)}`);
    for (const [, button] of addButtons) button.disabled = bell.length >= MAX_EVENTS;
  }

  function add(count) {
    const room = Math.min(count, MAX_EVENTS - bell.length);
    for (let i = 0; i < room; i++) {
      bell.push(sampleNormal());
      draws.push(Math.random());
    }
    update();
  }

  function explored(what) {
    seen.add(what);
    if (seen.size >= 2) onBadge('bell', 'Fat Tail Explorer');
  }

  for (const [count, button] of addButtons) {
    button.addEventListener('click', () => {
      add(count);
      sound.playPop(460, 0.05);
      explored('events');
    });
  }
  document.getElementById('btn-reset-dist').addEventListener('click', () => {
    bell = [];
    draws = [];
    add(START_EVENTS);
  });
  slider.addEventListener('input', () => {
    update();
    explored('slider');
  });
  viewButtons.forEach((button) => button.addEventListener('click', () => {
    view = button.dataset.distView;
    viewButtons.forEach((b) => {
      b.classList.toggle('active', b === button);
      b.setAttribute('aria-pressed', String(b === button));
    });
    note.textContent = view === 'tiles'
      ? 'Each tile is one event. Its area is its share of the total.'
      : 'Each dot is one event. Further right is bigger and lower is rarer. A power law follows a straight line; a bell curve drops like a cliff.';
    explored('view');
    update();
  }));

  add(START_EVENTS);
}
