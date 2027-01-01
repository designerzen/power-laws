// Theme manager supporting Dark Mode (default) and Light Mode,
// synced with localStorage, prefers-color-scheme, and HTML5 canvas palettes.

const STORAGE_KEY = 'power-laws-theme';
const listeners = new Set();

// Only the animated hero uses these. Other charts read CSS custom properties (see canvas.js).
const PALETTES = {
  dark: { canvasBg: '#090d14', heroFade: 'rgba(11, 14, 20, 0.22)' },
  light: { canvasBg: '#f8fafc', heroFade: 'rgba(248, 250, 252, 0.24)' },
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
  const system = window.matchMedia?.('(prefers-color-scheme: light)');
  let manual = false;
  try {
    manual = ['dark', 'light'].includes(localStorage.getItem(STORAGE_KEY));
  } catch {}
  applyTheme(getTheme());

  function followSystem() {
    if (!manual) applyTheme(system?.matches ? 'light' : 'dark');
  }
  system?.addEventListener('change', followSystem);
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    manual = ['dark', 'light'].includes(event.newValue);
    if (manual) applyTheme(event.newValue);
    else followSystem();
  });

  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    manual = true;
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark', true);
  });
}
