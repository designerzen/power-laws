// Theme manager supporting Dark Mode (default) and Light Mode,
// synced with localStorage, prefers-color-scheme, and HTML5 canvas palettes.

const STORAGE_KEY = 'power-laws-theme';
const listeners = new Set();

const PALETTES = {
  dark: {
    canvasBg: '#090d14',
    canvasDeep: '#080b10',
    heroFade: 'rgba(11, 14, 20, 0.22)',
    grid: 'rgba(255, 255, 255, 0.06)',
    axis: 'rgba(255, 255, 255, 0.22)',
    text: '#f8fafc',
    textMuted: '#94a3b8',
    textDim: '#64748b',
    sandEmpty: '#0f172a',
    sand1: '#1e4e5f',
    sand2: '#2dd4bf',
    sand3: '#ffb020',
    forestBg: '#0c1118',
    treeA: '#1e7a5c',
    treeB: '#24916d',
    firebreak: '#475569',
    barTrack: 'rgba(255, 255, 255, 0.05)',
    barBorder: 'rgba(255, 255, 255, 0.14)',
    polarRing: 'rgba(255, 255, 255, 0.05)',
  },
  light: {
    canvasBg: '#f8fafc',
    canvasDeep: '#f1f5f9',
    heroFade: 'rgba(248, 250, 252, 0.24)',
    grid: 'rgba(15, 23, 42, 0.08)',
    axis: 'rgba(15, 23, 42, 0.30)',
    text: '#0f172a',
    textMuted: '#475569',
    textDim: '#64748b',
    sandEmpty: '#e2e8f0',
    sand1: '#7dd3fc',
    sand2: '#0d9488',
    sand3: '#f59e0b',
    forestBg: '#e2e8f0',
    treeA: '#15803d',
    treeB: '#16a34a',
    firebreak: '#64748b',
    barTrack: 'rgba(15, 23, 42, 0.06)',
    barBorder: 'rgba(15, 23, 42, 0.18)',
    polarRing: 'rgba(15, 23, 42, 0.08)',
  },
};

export function getTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function getThemePalette() {
  return PALETTES[getTheme()];
}

export function applyTheme(theme, persist = false) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors in private browsing
    }
  }
  const btn = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  const label = document.getElementById('theme-label');
  if (btn) {
    btn.setAttribute('aria-pressed', String(next === 'dark'));
    btn.title = next === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode';
  }
  if (icon) icon.textContent = next === 'dark' ? '🌙' : '☀️';
  if (label) label.textContent = next === 'dark' ? 'Dark' : 'Light';

  listeners.forEach((cb) => cb(next, PALETTES[next]));
}

export function onThemeChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function initThemeToggle() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    saved = null;
  }

  const initial = saved === 'light' || saved === 'dark' ? saved : 'dark';
  applyTheme(initial, false);

  // Follow OS theme changes if user hasn't explicitly chosen a preference
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', (e) => {
      let hasSaved = false;
      try {
        hasSaved = Boolean(localStorage.getItem(STORAGE_KEY));
      } catch {
        hasSaved = false;
      }
      if (!hasSaved) {
        applyTheme(e.matches ? 'dark' : 'light', false);
      }
    });
  }

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = getTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
    });
  }
}
