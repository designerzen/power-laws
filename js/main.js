import { sound } from './audio.js';
import { initThemeToggle, getThemePalette, onThemeChange } from './theme.js';
import { initBellVsPower } from './bellVsPower.js';
import { initSandpile } from './sandpile.js';
import { initDevastationExplorer } from './devastationExplorer.js';
import { initForestFireGame } from './forestFireGame.js';
import { initIntuitionQuiz } from './guessTheTail.js';

// ---------- Badge / Gamified Progress System ----------
const earnedBadges = new Set();
let toastTimer = null;

function awardBadge(id, title) {
  if (earnedBadges.has(id)) return;
  earnedBadges.add(id);

  const dot = document.querySelector(`.badge-dot[data-badge="${id}"]`);
  if (dot) dot.classList.add('earned');

  const countEl = document.getElementById('badge-count');
  if (countEl) countEl.textContent = `${earnedBadges.size} / 5`;

  sound.playBadge();

  const toast = document.getElementById('badge-toast');
  if (toast) {
    toast.textContent = `🏅 Badge Unlocked: ${title} (${earnedBadges.size}/5)`;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3400);
  }
}

// ---------- Hero Live Cascade Canvas ----------
function initHeroCanvas() {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let w = 0;
  let h = 0;
  const ripples = [];
  const events = [];
  let maxSpike = 1;

  const countEl = document.getElementById('hero-event-count');
  const shareEl = document.getElementById('hero-top-share');
  const maxEl = document.getElementById('hero-max-spike');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnEvent(forceBig = false) {
    // Power-law event magnitude
    const u = Math.random();
    const mag = forceBig
      ? 60 + Math.random() * 140
      : Math.min(250, Math.pow(1 - u, -1 / 1.15));

    events.push(mag);
    if (events.length > 500) events.shift();
    if (mag > maxSpike) maxSpike = mag;

    const isBig = mag > 18;
    ripples.push({
      x: Math.random() * w * 0.85 + w * 0.08,
      y: Math.random() * h * 0.8 + h * 0.1,
      r: 2,
      maxR: isBig ? Math.min(360, 45 + mag * 1.8) : 14 + mag * 2.5,
      alpha: isBig ? 0.85 : 0.35,
      color: isBig ? '#ff5a26' : '#2dd4bf',
      lineWidth: isBig ? 2.5 : 1.1,
    });

    if (forceBig) {
      sound.playCascade(0.85);
    }

    // Update telemetry
    const sorted = [...events].sort((a, b) => b - a);
    const topN = Math.max(1, Math.ceil(sorted.length * 0.01));
    const total = sorted.reduce((a, b) => a + b, 0);
    const topSum = sorted.slice(0, topN).reduce((a, b) => a + b, 0);
    const share = total > 0 ? (topSum / total) * 100 : 0;

    if (countEl) countEl.textContent = events.length.toLocaleString();
    if (shareEl) shareEl.textContent = `${share.toFixed(0)}%`;
    if (maxEl) maxEl.textContent = `${maxSpike.toFixed(0)}×`;
  }

  const triggerBtn = document.getElementById('hero-trigger-btn');
  if (triggerBtn) {
    triggerBtn.addEventListener('click', () => {
      spawnEvent(true);
      spawnEvent(true);
    });
  }

  let frame = 0;
  function animate() {
    frame++;
    const pal = getThemePalette();
    ctx.fillStyle = pal.heroFade;
    ctx.fillRect(0, 0, w, h);

    if (frame % 16 === 0) {
      spawnEvent(false);
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += (rp.maxR - rp.r) * 0.065 + 0.8;
      rp.alpha *= 0.965;

      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.lineWidth = rp.lineWidth;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();

      if (rp.alpha < 0.02 || rp.r >= rp.maxR) {
        ripples.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(animate);
  }

  resize();
  window.addEventListener('resize', resize);
  onThemeChange(() => {
    const pal = getThemePalette();
    ctx.fillStyle = pal.canvasBg;
    ctx.fillRect(0, 0, w, h);
  });
  for (let i = 0; i < 30; i++) spawnEvent(false);
  requestAnimationFrame(animate);
}

// ---------- Scroll Progress & Active Nav ----------
function initNavigation() {
  const bar = document.getElementById('scroll-progress');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = Array.from(navLinks)
    .map((l) => document.querySelector(l.getAttribute('href')))
    .filter(Boolean);

  function onScroll() {
    const scrollTop = window.scrollY;
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? (scrollTop / docH) * 100 : 0;
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, pct))}%`;

    let activeIdx = -1;
    sections.forEach((sec, i) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= 160) activeIdx = i;
    });
    navLinks.forEach((link, i) => {
      link.classList.toggle('active', i === activeIdx);
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ---------- Sound Toggle ----------
function initSoundToggle() {
  const btn = document.getElementById('sound-toggle');
  const icon = document.getElementById('sound-icon');
  if (!btn || !icon) return;

  btn.addEventListener('click', () => {
    const on = sound.toggle();
    btn.setAttribute('aria-pressed', String(on));
    icon.textContent = on ? '🔊' : '🔇';
  });
}

// ---------- Bootstrap ----------
document.addEventListener('DOMContentLoaded', () => {
  initThemeToggle();
  initSoundToggle();
  initNavigation();
  initHeroCanvas();
  initBellVsPower(awardBadge);
  initSandpile(awardBadge);
  initDevastationExplorer(awardBadge);
  initForestFireGame(awardBadge);
  initIntuitionQuiz(awardBadge);
});
