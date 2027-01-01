import { sound } from './audio.js';
import { getThemePalette, onThemeChange } from './theme.js';

export function initSandpile(onBadge) {
  const canvas = document.getElementById('sandpile-canvas');
  const logCanvas = document.getElementById('sp-loglog-canvas');
  const timeCanvas = document.getElementById('sp-timeline-canvas');
  if (!canvas || !logCanvas || !timeCanvas) return;

  const ctx = canvas.getContext('2d');
  const logCtx = logCanvas.getContext('2d');
  const timeCtx = timeCanvas.getContext('2d');

  const N = 45;
  const grid = new Int32Array(N * N);
  const flash = new Float32Array(N * N);

  let grainsDropped = 0;
  let lastAvalanche = 0;
  let biggestAvalanche = 0;
  let totalAvalanches = 0;
  const avalancheSizes = [];
  const cumulativeHistory = [0];
  let cumulativeTopplings = 0;

  let autoRunning = false;
  let speedLevel = 3;
  let badgeAwarded = false;

  function getSandColors() {
    const pal = getThemePalette();
    return [pal.sandEmpty, pal.sand1, pal.sand2, pal.sand3];
  }

  function idx(x, y) {
    return y * N + x;
  }

  function loadCriticalPile() {
    for (let i = 0; i < N * N; i++) {
      // Seed near-critical mix of 2s and 3s
      grid[i] = Math.random() < 0.62 ? 3 : 2;
      flash[i] = 0;
    }
    drawGrid();
  }

  function resetPile() {
    grid.fill(0);
    flash.fill(0);
    grainsDropped = 0;
    lastAvalanche = 0;
    biggestAvalanche = 0;
    totalAvalanches = 0;
    avalancheSizes.length = 0;
    cumulativeHistory.length = 0;
    cumulativeHistory.push(0);
    cumulativeTopplings = 0;
    updateUI();
    drawAll();
  }

  function dropGrain(x, y, recordStats = true) {
    if (x < 0 || x >= N || y < 0 || y >= N) return 0;
    grid[idx(x, y)] += 1;
    grainsDropped++;

    // Relax via queue
    let topplings = 0;
    const queue = [];
    if (grid[idx(x, y)] >= 4) queue.push(idx(x, y));

    let head = 0;
    while (head < queue.length && topplings < 12000) {
      const i = queue[head++];
      if (grid[i] < 4) continue;
      const spills = Math.floor(grid[i] / 4);
      grid[i] -= spills * 4;
      topplings += spills;
      flash[i] = 1.0;

      const cx = i % N;
      const cy = (i - cx) / N;

      if (cx > 0) {
        const ni = i - 1;
        grid[ni] += spills;
        if (grid[ni] >= 4) queue.push(ni);
      }
      if (cx < N - 1) {
        const ni = i + 1;
        grid[ni] += spills;
        if (grid[ni] >= 4) queue.push(ni);
      }
      if (cy > 0) {
        const ni = i - N;
        grid[ni] += spills;
        if (grid[ni] >= 4) queue.push(ni);
      }
      if (cy < N - 1) {
        const ni = i + N;
        grid[ni] += spills;
        if (grid[ni] >= 4) queue.push(ni);
      }
    }

    if (recordStats) {
      if (topplings > 0) {
        lastAvalanche = topplings;
        totalAvalanches++;
        avalancheSizes.push(topplings);
        if (avalancheSizes.length > 4000) avalancheSizes.shift();
        if (topplings > biggestAvalanche) biggestAvalanche = topplings;
        cumulativeTopplings += topplings;
        if (topplings >= 40) {
          sound.playCascade(Math.min(1, topplings / 500));
        }
        if (!badgeAwarded && biggestAvalanche >= 150) {
          badgeAwarded = true;
          onBadge('sandpile', 'Avalanche Trigger');
        }
      }
      cumulativeHistory.push(cumulativeTopplings);
      if (cumulativeHistory.length > 260) cumulativeHistory.shift();
    }

    return topplings;
  }

  function drawGrid() {
    const { width, height } = canvas;
    const cellW = width / N;
    const cellH = height / N;
    const pal = getThemePalette();
    const colors = getSandColors();

    ctx.fillStyle = pal.canvasDeep;
    ctx.fillRect(0, 0, width, height);

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = idx(x, y);
        const val = grid[i];
        const fl = flash[i];

        if (fl > 0.05) {
          const r = 255;
          const g = Math.round(90 + fl * 140);
          const b = Math.round(38 + fl * 120);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          flash[i] *= 0.84;
        } else {
          ctx.fillStyle = colors[Math.min(3, val)];
        }
        ctx.fillRect(x * cellW, y * cellH, cellW - 0.6, cellH - 0.6);
      }
    }
  }

  function drawLogLog() {
    const { width, height } = logCanvas;
    const pad = { top: 18, right: 14, bottom: 28, left: 38 };
    const w = width - pad.left - pad.right;
    const h = height - pad.top - pad.bottom;

    const pal = getThemePalette();
    logCtx.clearRect(0, 0, width, height);
    logCtx.fillStyle = pal.canvasBg;
    logCtx.fillRect(0, 0, width, height);

    // Axes
    logCtx.strokeStyle = pal.axis;
    logCtx.beginPath();
    logCtx.moveTo(pad.left, pad.top);
    logCtx.lineTo(pad.left, pad.top + h);
    logCtx.lineTo(width - pad.right, pad.top + h);
    logCtx.stroke();

    if (avalancheSizes.length < 8) {
      logCtx.fillStyle = pal.textDim;
      logCtx.font = '12px Inter, sans-serif';
      logCtx.textAlign = 'center';
      logCtx.fillText('Drop grains or hit Auto-Drop to see the power law emerge', width / 2, height / 2);
      return;
    }

    const maxSize = Math.max(100, ...avalancheSizes);
    const maxLogX = Math.max(2.2, Math.ceil(Math.log10(maxSize) * 2) / 2);
    const bins = 14;
    const step = maxLogX / bins;
    const pts = [];

    for (let b = 0; b < bins; b++) {
      const lo = Math.pow(10, b * step);
      const hi = Math.pow(10, (b + 1) * step);
      let count = 0;
      for (const s of avalancheSizes) {
        if (s >= lo && s < hi) count++;
      }
      if (count > 0) {
        const density = count / (avalancheSizes.length * (hi - lo));
        pts.push({ lx: (b + 0.5) * step, ly: Math.log10(density) });
      }
    }

    const minLy = -5.0;
    const maxLy = 0.2;
    const toX = (lx) => pad.left + (lx / maxLogX) * w;
    const toY = (ly) => pad.top + h - ((ly - minLy) / (maxLy - minLy)) * h;

    // Reference power-law guide (slope ~ -1.15 for 2D BTW sandpile)
    logCtx.save();
    logCtx.beginPath();
    logCtx.rect(pad.left, pad.top, w, h);
    logCtx.clip();

    logCtx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
    logCtx.setLineDash([5, 4]);
    logCtx.lineWidth = 1.5;
    logCtx.beginPath();
    logCtx.moveTo(toX(0), toY(-0.3));
    logCtx.lineTo(toX(maxLogX), toY(-0.3 - 1.15 * maxLogX));
    logCtx.stroke();
    logCtx.setLineDash([]);

    // Data points
    logCtx.strokeStyle = 'rgba(255, 90, 38, 0.65)';
    logCtx.lineWidth = 1.8;
    logCtx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) logCtx.moveTo(toX(p.lx), toY(p.ly));
      else logCtx.lineTo(toX(p.lx), toY(p.ly));
    });
    logCtx.stroke();

    for (const p of pts) {
      logCtx.fillStyle = '#ff5a26';
      logCtx.beginPath();
      logCtx.arc(toX(p.lx), toY(p.ly), 3.5, 0, Math.PI * 2);
      logCtx.fill();
    }
    logCtx.restore();

    logCtx.fillStyle = pal.textMuted;
    logCtx.font = '10px JetBrains Mono, monospace';
    logCtx.textAlign = 'center';
    logCtx.fillText('log₁₀(Avalanche Size)', pad.left + w / 2, height - 6);
    logCtx.textAlign = 'right';
    logCtx.fillText('Freq', pad.left - 5, pad.top + 8);
  }

  function drawTimeline() {
    const { width, height } = timeCanvas;
    const pad = { top: 10, right: 10, bottom: 16, left: 10 };
    const w = width - pad.left - pad.right;
    const h = height - pad.top - pad.bottom;

    const pal = getThemePalette();
    timeCtx.clearRect(0, 0, width, height);
    timeCtx.fillStyle = pal.canvasBg;
    timeCtx.fillRect(0, 0, width, height);

    if (cumulativeHistory.length < 2) return;
    const minVal = cumulativeHistory[0];
    const maxVal = Math.max(minVal + 1, cumulativeHistory[cumulativeHistory.length - 1]);

    // Area fill
    timeCtx.beginPath();
    cumulativeHistory.forEach((val, i) => {
      const x = pad.left + (i / (cumulativeHistory.length - 1)) * w;
      const y = pad.top + h - ((val - minVal) / (maxVal - minVal)) * h;
      if (i === 0) timeCtx.moveTo(x, y);
      else timeCtx.lineTo(x, y);
    });
    timeCtx.strokeStyle = '#ffb020';
    timeCtx.lineWidth = 2;
    timeCtx.stroke();

    timeCtx.lineTo(pad.left + w, pad.top + h);
    timeCtx.lineTo(pad.left, pad.top + h);
    timeCtx.closePath();
    const grad = timeCtx.createLinearGradient(0, pad.top, 0, pad.top + h);
    grad.addColorStop(0, 'rgba(255, 90, 38, 0.35)');
    grad.addColorStop(1, 'rgba(255, 90, 38, 0.0)');
    timeCtx.fillStyle = grad;
    timeCtx.fill();

    timeCtx.fillStyle = pal.textMuted;
    timeCtx.font = '10px JetBrains Mono, monospace';
    timeCtx.textAlign = 'left';
    timeCtx.fillText('Notice the flat steps → sudden vertical cliffs!', pad.left + 4, height - 4);
  }

  function updateUI() {
    document.getElementById('sp-grains').textContent = grainsDropped.toLocaleString();
    document.getElementById('sp-last').textContent = lastAvalanche.toLocaleString();
    document.getElementById('sp-biggest').textContent = biggestAvalanche.toLocaleString();
    document.getElementById('sp-count').textContent = totalAvalanches.toLocaleString();
  }

  function drawAll() {
    drawGrid();
    drawLogLog();
    drawTimeline();
  }

  // Pointer interaction on sandpile canvas
  let pointerDown = false;
  function handlePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * N);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * N);
    dropGrain(x, y, true);
    updateUI();
    drawAll();
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = true;
    handlePointer(e);
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointerDown) handlePointer(e);
  });

  // Buttons
  const autoBtn = document.getElementById('sp-toggle-auto');
  autoBtn.addEventListener('click', () => {
    autoRunning = !autoRunning;
    autoBtn.textContent = autoRunning ? '⏸ Pause Auto' : '▶ Auto-Drop';
    autoBtn.classList.toggle('btn-ember', autoRunning);
    autoBtn.classList.toggle('btn-primary', !autoRunning);
  });

  document.getElementById('sp-drop-burst').addEventListener('click', () => {
    for (let i = 0; i < 250; i++) {
      const rx = Math.floor(Math.random() * N);
      const ry = Math.floor(Math.random() * N);
      dropGrain(rx, ry, true);
    }
    updateUI();
    drawAll();
  });

  document.getElementById('sp-preset-critical').addEventListener('click', () => {
    loadCriticalPile();
    sound.playPop(500, 0.06);
  });

  document.getElementById('sp-reset').addEventListener('click', resetPile);

  const speedSlider = document.getElementById('sp-speed');
  const speedLabels = ['Slow', 'Steady', 'Medium', 'Fast', 'Hyper'];
  speedSlider.addEventListener('input', () => {
    speedLevel = parseInt(speedSlider.value, 10);
    document.getElementById('sp-speed-val').textContent = speedLabels[speedLevel - 1];
  });

  // Animation loop
  let frameCount = 0;
  function tick() {
    frameCount++;
    let needsFade = false;
    for (let i = 0; i < flash.length; i++) {
      if (flash[i] > 0.05) {
        needsFade = true;
        break;
      }
    }

    if (autoRunning) {
      const dropsPerFrame = [0, 1, 2, 5, 14][speedLevel - 1];
      if (speedLevel === 1) {
        if (frameCount % 6 === 0) {
          dropGrain(Math.floor(Math.random() * N), Math.floor(Math.random() * N), true);
        }
      } else {
        for (let k = 0; k < dropsPerFrame; k++) {
          dropGrain(Math.floor(Math.random() * N), Math.floor(Math.random() * N), true);
        }
      }
      updateUI();
      drawAll();
    } else if (needsFade) {
      drawGrid();
    }
    requestAnimationFrame(tick);
  }

  // Initialize with a near-critical pile & a few seed drops so it's immediately exciting
  onThemeChange(() => drawAll());
  loadCriticalPile();
  for (let i = 0; i < 40; i++) {
    dropGrain(Math.floor(Math.random() * N), Math.floor(Math.random() * N), true);
  }
  updateUI();
  drawAll();
  requestAnimationFrame(tick);
}
