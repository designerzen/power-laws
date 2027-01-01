import { sound } from './audio.js';
import { getThemePalette, onThemeChange } from './theme.js';

// Emberline: Drossel-Schwabl Forest Fire Game teaching the Suppression Paradox
// Cell states: 0 = empty/ash, 1 = tree, 2 = burning, 3 = rocky firebreak

export function initForestFireGame(onBadge) {
  const canvas = document.getElementById('game-canvas');
  const histCanvas = document.getElementById('game-hist-canvas');
  if (!canvas || !histCanvas) return;

  const ctx = canvas.getContext('2d');
  const histCtx = histCanvas.getContext('2d');

  const COLS = 52;
  const ROWS = 42;
  const TOTAL_CELLS = COLS * ROWS;

  let grid = new Uint8Array(TOTAL_CELLS);
  let nextGrid = new Uint8Array(TOTAL_CELLS);
  let fireIdGrid = new Int32Array(TOTAL_CELLS); // tracks distinct fire clusters

  let running = false;
  let demoTotalSuppression = false;
  let timeLeft = 45;
  let activeTool = 'burn'; // 'burn' | 'water' | 'firebreak'

  let score = 0;
  let totalBurned = 0;
  let maxFireSize = 0;
  let currentFireSizes = new Map(); // fireId -> cells burned
  let finishedFireSizes = [];
  let nextFireId = 1;
  let lastTickMs = 0;
  let stepAccumulator = 0;
  let badgeEarned = false;

  const overlay = document.getElementById('game-overlay');
  const overlayTitle = document.getElementById('game-overlay-title');
  const overlayMsg = document.getElementById('game-overlay-msg');
  const tipBox = document.getElementById('game-tip-box');

  function idx(x, y) {
    return y * COLS + x;
  }

  function seedValley(density = 0.44) {
    grid.fill(0);
    fireIdGrid.fill(0);
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (Math.random() < density) grid[i] = 1;
    }
  }

  function startMission(isSuppressionDemo = false) {
    demoTotalSuppression = isSuppressionDemo;
    seedValley(isSuppressionDemo ? 0.56 : 0.44);
    timeLeft = isSuppressionDemo ? 28 : 45;
    score = 0;
    totalBurned = 0;
    maxFireSize = 0;
    currentFireSizes.clear();
    finishedFireSizes = [];
    nextFireId = 1;
    running = true;
    overlay.classList.add('hidden');
    sound.playPop(540, 0.08);

    if (isSuppressionDemo) {
      tipBox.innerHTML =
        '<strong>Total Suppression Demo:</strong> Watch as automatic water-drops snuff out early fires—letting tree density surge past <strong>70%</strong> until a single spark overwhelms the entire valley!';
    } else {
      tipBox.innerHTML =
        '<strong>Mission Live!</strong> Keep forest density near 45–55%. Use <em>Controlled Burns</em> or <em>Firebreaks</em> before the valley crosses the 59% tipping point!';
    }
    updateHUD();
    drawHist();
  }

  function igniteCell(x, y) {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    const i = idx(x, y);
    if (grid[i] === 1) {
      grid[i] = 2;
      const fid = nextFireId++;
      fireIdGrid[i] = fid;
      currentFireSizes.set(fid, 1);
      totalBurned++;
      sound.playFire();
    }
  }

  function applyTool(cx, cy) {
    if (!running || demoTotalSuppression) return;

    if (activeTool === 'burn') {
      igniteCell(cx, cy);
    } else if (activeTool === 'water') {
      // Extinguish 5x5 radius
      let putOut = false;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) {
            const i = idx(nx, ny);
            if (grid[i] === 2) {
              grid[i] = 0;
              fireIdGrid[i] = 0;
              putOut = true;
            }
          }
        }
      }
      if (putOut) sound.playPop(720, 0.05);
    } else if (activeTool === 'firebreak') {
      // Cut 3x3 rocky gap (decays back to soil slowly)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS) {
            const i = idx(nx, ny);
            if (grid[i] !== 2) {
              grid[i] = 3;
            }
          }
        }
      }
      sound.playPop(300, 0.05);
    }
  }

  function stepSimulation() {
    nextGrid.set(grid);
    const nextFireIds = new Int32Array(fireIdGrid);
    const activeFidsThisStep = new Set();

    // Growth rate & lightning rate
    const growProb = demoTotalSuppression ? 0.028 : 0.017;
    const lightningProb = demoTotalSuppression
      ? (timeLeft > 12 ? 0.00025 : 0.00055)
      : 0.00038;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const i = idx(x, y);
        const state = grid[i];

        if (state === 2) {
          // Fire burns out to ash
          nextGrid[i] = 0;
          nextFireIds[i] = 0;
          const fid = fireIdGrid[i];

          // Spread to 4 neighbors
          const neighbors = [
            x > 0 ? i - 1 : -1,
            x < COLS - 1 ? i + 1 : -1,
            y > 0 ? i - COLS : -1,
            y < ROWS - 1 ? i + COLS : -1,
          ];
          for (const ni of neighbors) {
            if (ni >= 0 && grid[ni] === 1 && nextGrid[ni] === 1) {
              nextGrid[ni] = 2;
              nextFireIds[ni] = fid;
              activeFidsThisStep.add(fid);
              const prev = currentFireSizes.get(fid) || 0;
              currentFireSizes.set(fid, prev + 1);
              totalBurned++;
            }
          }
        } else if (state === 0) {
          if (Math.random() < growProb) {
            nextGrid[i] = 1;
          }
        } else if (state === 3) {
          // Firebreaks slowly erode back to soil
          if (Math.random() < 0.006) {
            nextGrid[i] = 0;
          }
        } else if (state === 1) {
          if (Math.random() < lightningProb && nextGrid[i] === 1) {
            // In Total Suppression Demo, auto-extinguish fires during first half
            // so fuel builds past 75%, then suppression fails!
            if (demoTotalSuppression && timeLeft > 13) {
              // Suppressed immediately!
              nextGrid[i] = 1;
            } else {
              nextGrid[i] = 2;
              const fid = nextFireId++;
              nextFireIds[i] = fid;
              activeFidsThisStep.add(fid);
              currentFireSizes.set(fid, 1);
              totalBurned++;
            }
          }
        }
      }
    }

    // Finalize finished fires
    for (const [fid, size] of currentFireSizes.entries()) {
      if (!activeFidsThisStep.has(fid)) {
        finishedFireSizes.push(size);
        if (size > maxFireSize) {
          maxFireSize = size;
          if (size >= 140) sound.playCascade(Math.min(1, size / 600));
        }
        currentFireSizes.delete(fid);
      } else if (size > maxFireSize) {
        maxFireSize = size;
      }
    }

    grid.set(nextGrid);
    fireIdGrid = nextFireIds;

    // Score: reward living trees, penalize massive single fires
    const treeCount = countTrees();
    const densityPct = (treeCount / TOTAL_CELLS) * 100;
    score += Math.round(densityPct * 0.28);
    if (maxFireSize > 300) {
      score = Math.max(0, score - 8);
    }
  }

  function countTrees() {
    let c = 0;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (grid[i] === 1) c++;
    }
    return c;
  }

  function finishMission() {
    running = false;
    // Flush any active fires into finished list
    for (const size of currentFireSizes.values()) {
      finishedFireSizes.push(size);
      if (size > maxFireSize) maxFireSize = size;
    }
    currentFireSizes.clear();

    const finalForestPct = ((countTrees() / TOTAL_CELLS) * 100).toFixed(0);

    if (demoTotalSuppression) {
      overlayTitle.textContent = `Suppression Paradox Demonstrated!`;
      overlayMsg.textContent = `Stopping early fires let fuel surge past the 59% percolation threshold. The resulting megafire burned ${maxFireSize.toLocaleString()} trees in one cascade. Now try managing it yourself!`;
    } else {
      const avoidedMegafire = maxFireSize < 260;
      overlayTitle.textContent = avoidedMegafire
        ? `Valley Saved! Score: ${score.toLocaleString()}`
        : `Megafire Hit! Score: ${score.toLocaleString()}`;
      overlayMsg.textContent = avoidedMegafire
        ? `Great strategy! You kept ${finalForestPct}% living forest and capped the largest single fire at ${maxFireSize} trees by releasing tension early.`
        : `Living forest ended at ${finalForestPct}%, but a single power-law cascade burned ${maxFireSize.toLocaleString()} trees at once. Try burning small pockets earlier!`;

      if (!badgeEarned) {
        badgeEarned = true;
        onBadge('emberline', 'Firebreak Strategist');
      }
    }

    overlay.classList.remove('hidden');
    updateHUD();
    drawHist();
  }

  function updateHUD() {
    const trees = countTrees();
    const density = (trees / TOTAL_CELLS) * 100;

    document.getElementById('game-time').textContent = `${Math.max(0, Math.ceil(timeLeft))}s`;
    document.getElementById('game-forest').textContent = `${density.toFixed(0)}%`;
    document.getElementById('game-max-fire').textContent = maxFireSize.toLocaleString();
    document.getElementById('game-score').textContent = score.toLocaleString();

    const densityBar = document.getElementById('game-density-bar');
    densityBar.style.width = `${Math.min(100, density)}%`;

    const allSizes = [...finishedFireSizes, ...currentFireSizes.values()];
    document.getElementById('game-fire-count').textContent = String(allSizes.length);
    document.getElementById('game-total-burned').textContent = totalBurned.toLocaleString();

    const topShare = totalBurned > 0 ? (maxFireSize / totalBurned) * 100 : 0;
    document.getElementById('game-top-fire-share').textContent = `${topShare.toFixed(0)}%`;
  }

  function drawGrid() {
    const { width, height } = canvas;
    const cw = width / COLS;
    const ch = height / ROWS;
    const pal = getThemePalette();

    ctx.fillStyle = pal.forestBg;
    ctx.fillRect(0, 0, width, height);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const s = grid[idx(x, y)];
        if (s === 0) continue;
        if (s === 1) {
          ctx.fillStyle = (x + y) % 2 === 0 ? pal.treeA : pal.treeB;
        } else if (s === 2) {
          ctx.fillStyle = Math.random() < 0.5 ? '#ff5a26' : '#ffb020';
        } else if (s === 3) {
          ctx.fillStyle = pal.firebreak;
        }
        ctx.fillRect(x * cw + 0.5, y * ch + 0.5, cw - 1, ch - 1);
      }
    }
  }

  function drawHist() {
    const { width, height } = histCanvas;
    const pad = { top: 14, right: 12, bottom: 26, left: 32 };
    const w = width - pad.left - pad.right;
    const h = height - pad.top - pad.bottom;

    const pal = getThemePalette();
    histCtx.clearRect(0, 0, width, height);
    histCtx.fillStyle = pal.canvasBg;
    histCtx.fillRect(0, 0, width, height);

    const allSizes = [...finishedFireSizes, ...currentFireSizes.values()];
    const buckets = [
      { label: '1-5', lo: 1, hi: 5, count: 0 },
      { label: '6-25', lo: 6, hi: 25, count: 0 },
      { label: '26-100', lo: 26, hi: 100, count: 0 },
      { label: '101-300', lo: 101, hi: 300, count: 0 },
      { label: '300+', lo: 301, hi: 99999, count: 0 },
    ];

    for (const sz of allSizes) {
      for (const b of buckets) {
        if (sz >= b.lo && sz <= b.hi) {
          b.count++;
          break;
        }
      }
    }

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    const barW = w / buckets.length;

    buckets.forEach((b, i) => {
      const bh = (b.count / maxCount) * h;
      const x = pad.left + i * barW + 6;
      const y = pad.top + h - bh;
      histCtx.fillStyle = i >= 3 ? '#ff5a26' : i === 2 ? '#ffb020' : '#2dd4bf';
      histCtx.fillRect(x, y, barW - 12, bh);

      histCtx.fillStyle = pal.textMuted;
      histCtx.font = '10px JetBrains Mono, monospace';
      histCtx.textAlign = 'center';
      histCtx.fillText(b.label, x + (barW - 12) / 2, height - 8);
      if (b.count > 0) {
        histCtx.fillStyle = pal.text;
        histCtx.fillText(String(b.count), x + (barW - 12) / 2, Math.max(12, y - 4));
      }
    });
  }

  // Pointer input on game canvas
  let dragging = false;
  function handleGamePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    applyTool(x, y);
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    handleGamePointer(e);
  });
  window.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) handleGamePointer(e);
  });

  // Tool dock buttons
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.tool;
      sound.playPop(420, 0.04);
    });
  });

  document.getElementById('game-start-btn').addEventListener('click', () => startMission(false));
  document.getElementById('game-auto-suppress-btn').addEventListener('click', () => startMission(true));

  function loop(ts) {
    if (!lastTickMs) lastTickMs = ts;
    const dt = Math.min(0.1, (ts - lastTickMs) / 1000);
    lastTickMs = ts;

    if (running) {
      timeLeft -= dt;
      stepAccumulator += dt;
      const stepInterval = 0.085;
      while (stepAccumulator >= stepInterval) {
        stepSimulation();
        stepAccumulator -= stepInterval;
      }
      updateHUD();
      drawHist();
      if (timeLeft <= 0) {
        finishMission();
      }
    }
    drawGrid();
    requestAnimationFrame(loop);
  }

  onThemeChange(() => {
    drawHist();
    drawGrid();
  });
  seedValley(0.46);
  updateHUD();
  drawHist();
  drawGrid();
  requestAnimationFrame(loop);
}
