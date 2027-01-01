import { sound } from './audio.js';
import { getThemePalette, onThemeChange } from './theme.js';

function sampleNormal(mean = 10, std = 2.2) {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return Math.max(0.5, mean + z * std);
}

function samplePowerLaw(alpha = 2.0, xMin = 1.0) {
  const u = Math.random();
  // Pareto PDF: P(x) ~ x^(-alpha), CDF: 1 - (x_min / x)^(alpha - 1)
  const val = xMin * Math.pow(1 - u, -1 / (alpha - 1));
  return Math.min(val, 25000);
}

function formatNum(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  if (n >= 100) return n.toFixed(0);
  return n.toFixed(1);
}

function computeTopShare(samples, fraction = 0.01) {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => b - a);
  const topCount = Math.max(1, Math.ceil(sorted.length * fraction));
  let total = 0;
  let topSum = 0;
  for (let i = 0; i < sorted.length; i++) {
    total += sorted[i];
    if (i < topCount) topSum += sorted[i];
  }
  return total > 0 ? (topSum / total) * 100 : 0;
}

export function initBellVsPower(onBadge) {
  const bellCanvas = document.getElementById('bell-canvas');
  const powerCanvas = document.getElementById('power-canvas');
  if (!bellCanvas || !powerCanvas) return;

  const bellCtx = bellCanvas.getContext('2d');
  const powerCtx = powerCanvas.getContext('2d');

  const alphaSlider = document.getElementById('alpha-slider');
  const alphaValue = document.getElementById('alpha-value');
  const alphaHint = document.getElementById('alpha-hint');
  const btnLinear = document.getElementById('scale-linear');
  const btnLog = document.getElementById('scale-log');
  const scaleExplainer = document.getElementById('scale-explainer');

  let alpha = parseFloat(alphaSlider.value);
  let scaleMode = 'linear'; // 'linear' | 'log'
  let bellSamples = [];
  let powerSamples = [];
  let interactedLog = false;
  let droppedTotal = 0;

  function updateAlphaHint() {
    alphaValue.textContent = alpha.toFixed(2);
    if (alpha <= 1.65) {
      alphaHint.textContent = '(Ultra-heavy tail — infinite mean! Mega-events dominate everything)';
    } else if (alpha <= 2.25) {
      alphaHint.textContent = '(Wildfire & Earthquake regime — classic natural power law)';
    } else if (alpha <= 2.8) {
      alphaHint.textContent = '(Moderate power law — rare spikes still far exceed the average)';
    } else {
      alphaHint.textContent = '(Steeper tail — closer to tame, though big outliers still happen)';
    }
  }

  function addSamples(count) {
    for (let i = 0; i < count; i++) {
      bellSamples.push(sampleNormal(10, 2.2));
      powerSamples.push(samplePowerLaw(alpha, 1.0));
    }
    droppedTotal += count;
    if (bellSamples.length > 15000) {
      bellSamples = bellSamples.slice(-15000);
      powerSamples = powerSamples.slice(-15000);
    }
    if (count >= 100) {
      sound.playCascade(Math.min(1, count / 1000));
    } else {
      sound.playPop(460, 0.05);
    }
    if (droppedTotal >= 500 && interactedLog) {
      onBadge('bell', 'Fat Tail Explorer');
    }
    render();
  }

  function resetSamples() {
    bellSamples = [];
    powerSamples = [];
    render();
  }

  function drawChart(ctx, samples, opts) {
    const { width, height } = ctx.canvas;
    const pad = { top: 22, right: 18, bottom: 36, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const pal = getThemePalette();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = pal.canvasBg;
    ctx.fillRect(0, 0, width, height);

    // Subtle grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = pal.axis;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(width - pad.right, pad.top + plotH);
    ctx.stroke();

    if (samples.length === 0) {
      ctx.fillStyle = pal.textDim;
      ctx.font = '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Click "+100 Events" above to simulate', width / 2, height / 2);
      return;
    }

    if (scaleMode === 'linear') {
      const binsCount = 30;
      const maxVal = opts.isPower
        ? Math.min(Math.max(...samples), 60)
        : 22;
      const minVal = 0;
      const binW = (maxVal - minVal) / binsCount;
      const bins = new Array(binsCount).fill(0);
      let overflow = 0;

      for (const s of samples) {
        if (opts.isPower && s > maxVal) {
          overflow++;
        } else {
          const idx = Math.min(binsCount - 1, Math.max(0, Math.floor((s - minVal) / binW)));
          bins[idx]++;
        }
      }

      const maxBin = Math.max(1, ...bins);
      const barPx = plotW / binsCount;

      for (let i = 0; i < binsCount; i++) {
        const h = (bins[i] / maxBin) * plotH;
        const x = pad.left + i * barPx;
        const y = pad.top + plotH - h;
        const grad = ctx.createLinearGradient(0, y, 0, pad.top + plotH);
        if (opts.isPower) {
          grad.addColorStop(0, '#ff5a26');
          grad.addColorStop(1, 'rgba(255, 176, 32, 0.35)');
        } else {
          grad.addColorStop(0, '#2dd4bf');
          grad.addColorStop(1, 'rgba(45, 212, 191, 0.25)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, y, Math.max(1, barPx - 2), h);
      }

      // Overflow badge for extreme power-law tail events
      if (opts.isPower && overflow > 0) {
        const maxActual = Math.max(...samples);
        ctx.fillStyle = 'rgba(255, 90, 38, 0.22)';
        ctx.strokeStyle = '#ff5a26';
        ctx.lineWidth = 1;
        const bx = width - pad.right - 168;
        const by = pad.top + 8;
        ctx.fillRect(bx, by, 162, 36);
        ctx.strokeRect(bx, by, 162, 36);
        ctx.fillStyle = '#ffb020';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`+${overflow} EXTREME TAIL →`, bx + 8, by + 15);
        ctx.fillStyle = pal.text;
        ctx.fillText(`Peak: ${formatNum(maxActual)}× base`, bx + 8, by + 29);
      }

      // Axis labels
      ctx.fillStyle = pal.textMuted;
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(opts.isPower ? 'Event Size (linear — tail shoots off right →)' : 'Event Size (linear)', pad.left + plotW / 2, height - 10);
      ctx.textAlign = 'right';
      ctx.fillText(String(maxBin), pad.left - 6, pad.top + 8);
      ctx.fillText('0', pad.left - 6, pad.top + plotH);
    } else {
      // LOG-LOG SCALE
      // Use logarithmically spaced bins so density P(x) = count / (N * binWidth)
      const minLog = 0; // 10^0 = 1
      const maxVal = Math.max(25, ...samples);
      const maxLog = Math.max(1.5, Math.ceil(Math.log10(maxVal) * 2) / 2);
      const numBins = 18;
      const step = (maxLog - minLog) / numBins;
      const points = [];

      for (let i = 0; i < numBins; i++) {
        const x0 = Math.pow(10, minLog + i * step);
        const x1 = Math.pow(10, minLog + (i + 1) * step);
        let count = 0;
        for (const s of samples) {
          if (s >= x0 && s < x1) count++;
        }
        if (count > 0) {
          const density = count / (samples.length * (x1 - x0));
          const midLogX = minLog + (i + 0.5) * step;
          points.push({ lx: midLogX, ly: Math.log10(density) });
        }
      }

      const minLogY = -5.5;
      const maxLogY = 0.5;

      const toX = (lx) => pad.left + ((lx - minLog) / (maxLog - minLog)) * plotW;
      const toY = (ly) => pad.top + plotH - ((ly - minLogY) / (maxLogY - minLogY)) * plotH;

      // Theoretical reference line for power law: slope = -alpha
      if (opts.isPower) {
        const c = Math.log10(alpha - 1); // exact Pareto density at x=1 is (alpha - 1)
        const xStart = minLog;
        const yStart = c - alpha * xStart;
        const xEnd = maxLog;
        const yEnd = c - alpha * xEnd;

        ctx.save();
        ctx.beginPath();
        ctx.rect(pad.left, pad.top, plotW, plotH);
        ctx.clip();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.75)';
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(toX(xStart), toY(yStart));
        ctx.lineTo(toX(xEnd), toY(yEnd));
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#a78bfa';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`slope = −${alpha.toFixed(2)} (straight line!)`, width - pad.right - 6, pad.top + 16);
      } else {
        ctx.fillStyle = '#2dd4bf';
        ctx.font = 'bold 11px JetBrains Mono, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('Drops off sharply (no fat tail)', width - pad.right - 6, pad.top + 16);
      }

      // Draw connecting polyline & dots
      if (points.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad.left, pad.top, plotW, plotH);
        ctx.clip();

        ctx.strokeStyle = opts.isPower ? 'rgba(255, 90, 38, 0.65)' : 'rgba(45, 212, 191, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        points.forEach((p, idx) => {
          const px = toX(p.lx);
          const py = toY(p.ly);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();

        for (const p of points) {
          const px = toX(p.lx);
          const py = toY(p.ly);
          ctx.fillStyle = opts.isPower ? '#ff5a26' : '#2dd4bf';
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // X ticks
      ctx.fillStyle = pal.textMuted;
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      for (let t = 0; t <= Math.floor(maxLog); t++) {
        const px = toX(t);
        ctx.fillText(`10^${t}`, px, pad.top + plotH + 14);
      }
      ctx.fillText('log₁₀(Event Size)', pad.left + plotW / 2, height - 4);

      ctx.textAlign = 'right';
      ctx.fillText('10⁰', pad.left - 6, toY(0) + 4);
      ctx.fillText('10⁻⁵', pad.left - 6, toY(-5) + 4);
    }
  }

  function render() {
    drawChart(bellCtx, bellSamples, { isPower: false });
    drawChart(powerCtx, powerSamples, { isPower: true });

    const bellTop1 = computeTopShare(bellSamples, 0.01);
    const powerTop1 = computeTopShare(powerSamples, 0.01);

    const bellAvg = bellSamples.length
      ? bellSamples.reduce((a, b) => a + b, 0) / bellSamples.length
      : 0;
    const powerAvg = powerSamples.length
      ? powerSamples.reduce((a, b) => a + b, 0) / powerSamples.length
      : 0;

    const bellMax = bellSamples.length ? Math.max(...bellSamples) : 0;
    const powerMax = powerSamples.length ? Math.max(...powerSamples) : 0;

    document.getElementById('bell-count').textContent = bellSamples.length.toLocaleString();
    document.getElementById('bell-avg').textContent = formatNum(bellAvg);
    document.getElementById('bell-max').textContent = formatNum(bellMax);
    document.getElementById('bell-top1').textContent = `${bellTop1.toFixed(1)}%`;

    document.getElementById('power-count').textContent = powerSamples.length.toLocaleString();
    document.getElementById('power-avg').textContent = formatNum(powerAvg);
    document.getElementById('power-max').textContent = formatNum(powerMax);
    document.getElementById('power-top1').textContent = `${powerTop1.toFixed(1)}%`;

    document.getElementById('bell-share-bar').style.width = `${Math.max(2, bellTop1)}%`;
    document.getElementById('bell-share-text').textContent = `${bellTop1.toFixed(0)}%`;
    document.getElementById('power-share-bar').style.width = `${Math.max(2, powerTop1)}%`;
    document.getElementById('power-share-text').textContent = `${powerTop1.toFixed(0)}%`;

    const ratioBadge = document.getElementById('ratio-badge');
    if (bellTop1 > 0) {
      const mult = (powerTop1 / bellTop1).toFixed(1);
      ratioBadge.textContent = `Power-law tail is ${mult}× more concentrated`;
    } else {
      ratioBadge.textContent = 'Drop events to compare';
    }
  }

  document.getElementById('btn-drop-10').addEventListener('click', () => addSamples(10));
  document.getElementById('btn-drop-100').addEventListener('click', () => addSamples(100));
  document.getElementById('btn-drop-1000').addEventListener('click', () => addSamples(1000));
  document.getElementById('btn-reset-dist').addEventListener('click', resetSamples);

  alphaSlider.addEventListener('input', () => {
    alpha = parseFloat(alphaSlider.value);
    updateAlphaHint();
    // Re-sample power law with same count so user immediately sees the effect of alpha
    const n = Math.max(250, powerSamples.length);
    powerSamples = [];
    for (let i = 0; i < n; i++) powerSamples.push(samplePowerLaw(alpha, 1.0));
    render();
  });

  btnLinear.addEventListener('click', () => {
    scaleMode = 'linear';
    btnLinear.classList.add('active');
    btnLog.classList.remove('active');
    scaleExplainer.innerHTML =
      '<strong>Try switching to Log-Log Scale!</strong> On a linear graph, a power law looks like an L-shaped cliff. On a <em>log-log</em> graph, it snaps into a <strong>straight diagonal line</strong>—the universal fingerprint of scale-free nature.';
    render();
  });

  btnLog.addEventListener('click', () => {
    scaleMode = 'log';
    btnLog.classList.add('active');
    btnLinear.classList.remove('active');
    interactedLog = true;
    sound.playPop(620, 0.06);
    scaleExplainer.innerHTML =
      '<strong>Behold the Power-Law Fingerprint!</strong> Notice how the orange dots follow the dashed straight line (slope <code>−α</code>), while the teal Bell Curve plunges vertically—meaning extreme outliers are practically impossible there.';
    if (droppedTotal >= 500 || powerSamples.length >= 250) {
      onBadge('bell', 'Fat Tail Explorer');
    }
    render();
  });

  updateAlphaHint();
  onThemeChange(() => render());
  // Seed initial samples so charts look rich right away
  for (let i = 0; i < 250; i++) {
    bellSamples.push(sampleNormal(10, 2.2));
    powerSamples.push(samplePowerLaw(alpha, 1.0));
  }
  render();
}
