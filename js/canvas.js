// Shared helpers: crisp responsive canvases, theme colours, and grid input.
import { onThemeChange } from './theme.js';

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Colours live in CSS custom properties so canvas marks and HTML legends always match. */
export function color(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

/**
 * Size a canvas to its CSS box at device resolution and redraw on resize or theme change.
 * `heightFor(width)` returns the CSS height. Returns a function that redraws now.
 */
export function responsiveCanvas(canvas, heightFor, draw) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  function redraw() {
    if (w > 0) {
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h);
    }
  }
  function resize() {
    const width = Math.round(canvas.clientWidth);
    if (!width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    w = width;
    h = Math.round(heightFor(width));
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }
  // Deferred so the first draw happens after the caller has finished setting up.
  new ResizeObserver(() => {
    if (Math.round(canvas.clientWidth) !== w) resize();
  }).observe(canvas);
  onThemeChange(redraw);
  document.fonts?.ready.then(redraw);
  return redraw;
}

export function pointerPosition(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/** Arrow keys move a cell cursor; Enter or Space acts on it. */
export function gridKeyboard(canvas, cols, rows, { onMove, onAct }) {
  const cursor = { x: Math.floor(cols / 2), y: Math.floor(rows / 2), visible: false };
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvas.addEventListener('keydown', (event) => {
    const step = steps[event.key];
    if (step) {
      cursor.x = Math.min(cols - 1, Math.max(0, cursor.x + step[0]));
      cursor.y = Math.min(rows - 1, Math.max(0, cursor.y + step[1]));
    } else if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    cursor.visible = true;
    if (!step) onAct(cursor.x, cursor.y);
    onMove(cursor.x, cursor.y);
  });
  const hide = () => {
    if (!cursor.visible) return;
    cursor.visible = false;
    onMove(-1, -1);
  };
  canvas.addEventListener('blur', hide);
  canvas.addEventListener('pointerdown', hide);
}

export function formatCount(n) {
  if (n >= 1e9) return `${Number((n / 1e9).toPrecision(2)).toLocaleString('en')} billion`;
  if (n >= 1e6) return `${Number((n / 1e6).toPrecision(2)).toLocaleString('en')} million`;
  if (n >= 100) return Number(n.toPrecision(3)).toLocaleString('en');
  return String(Number(n.toPrecision(2)));
}
