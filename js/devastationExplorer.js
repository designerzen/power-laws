import { sound } from './audio.js';
import { getThemePalette } from './theme.js';

const PHENOMENA = {
  earthquake: {
    title: 'Earthquakes (Gutenberg–Richter Law)',
    formula: 'log₁₀ N = a − b·M   (Energy ×31.6 per magnitude step)',
    alphaPill: 'b ≈ 1.0 · α ≈ 2.0',
    sliderLabel: 'Richter / Moment Magnitude',
    marks: ['M 3.0 (Tremor)', 'M 6.0 (Moderate)', 'M 9.0 (Megathrust)'],
    min: 3.0,
    max: 9.2,
    defaultPct: 68,
    formatVal: (v) => `M ${v.toFixed(1)}`,
    equiv: (v) => {
      const base = 4.0;
      const diff = v - base;
      const mult = Math.pow(31.6227, diff);
      if (mult < 1) {
        return {
          big: `${(mult * 100).toFixed(1)}%`,
          desc: `An M ${v.toFixed(1)} tremor releases only ${(mult * 100).toFixed(1)}% of the energy of a modest M 4.0 quake.`,
        };
      }
      const rounded = mult >= 1e6
        ? `${(mult / 1e6).toFixed(1)}M×`
        : mult >= 1000
          ? `${Math.round(mult).toLocaleString()}×`
          : `${mult.toFixed(1)}×`;
      return {
        big: rounded,
        desc: `A single M ${v.toFixed(1)} earthquake releases as much seismic energy as ${Math.round(mult).toLocaleString()} M 4.0 earthquakes combined.`,
      };
    },
    gradual: 'Over 1,000,000 micro-quakes (M 2–3) rattle Earth every year—releasing less than 1% of global tectonic energy.',
    rapid: 'Just a few megathrust ruptures per century (M 8.5–9.5) release over 85% of all seismic energy in minutes.',
    benchmarks: [
      { name: 'Daily Micro-Tremor (M 3.0)', metric: '1× baseline' },
      { name: '2010 Haiti Quake (M 7.0)', metric: '1,000,000×' },
      { name: '2011 Tōhoku, Japan (M 9.1)', metric: '1,400,000,000×' },
    ],
    color: '#ff5a26',
    secondary: '#ffb020',
    visualType: 'seismic',
  },
  wildfire: {
    title: 'Wildfires (Burned Area Power Law)',
    formula: 'P(Area > A) ∝ A^(−0.5)   (Top 1% burn >80% of land)',
    alphaPill: 'α ≈ 1.4',
    sliderLabel: 'Wildfire Footprint (Acres Burned)',
    marks: ['10 acres (Brush)', '10,000 acres (Large)', '1,000,000 acres (Megafire)'],
    min: 1, // log10 acres: 10^1 = 10 to 10^6 = 1,000,000
    max: 6,
    defaultPct: 72,
    formatVal: (v) => {
      const acres = Math.pow(10, v);
      return acres >= 1000 ? `${Math.round(acres).toLocaleString()} ac` : `${acres.toFixed(0)} ac`;
    },
    equiv: (v) => {
      const acres = Math.pow(10, v);
      const mult = acres / 10;
      return {
        big: `${Math.round(mult).toLocaleString()}×`,
        desc: `One ${Math.round(acres).toLocaleString()}-acre blaze consumes as much forest as ${Math.round(mult).toLocaleString()} typical 10-acre brush fires combined.`,
      };
    },
    gradual: 'Roughly 97% of wildfires are contained while small—burning a tiny fraction of annual forest acreage.',
    rapid: 'The largest 1–2% of wind-driven megafires account for 80–90% of all acreage burned and suppression costs.',
    benchmarks: [
      { name: 'Typical Contained Fire', metric: '5–15 acres' },
      { name: '2018 Camp Fire (CA)', metric: '153,336 acres' },
      { name: '2020 August Complex (CA)', metric: '1,032,648 acres' },
    ],
    color: '#ff5a26',
    secondary: '#ff922b',
    visualType: 'fire',
  },
  solar: {
    title: 'Solar Flares (Magnetic Reconnection Cascades)',
    formula: 'N(E) ∝ E^(−1.8)   (C → M → X-Class 10× jumps)',
    alphaPill: 'α ≈ 1.8',
    sliderLabel: 'X-Ray Flux Class',
    marks: ['C1 (Routine)', 'M1 (Radio Blackout)', 'X20+ (Carrington)'],
    min: 0, // 0=C1, 1=M1, 2=X1, 3.5=X30+
    max: 3.5,
    defaultPct: 62,
    formatVal: (v) => {
      if (v < 1) return `C${Math.pow(10, v).toFixed(1)}`;
      if (v < 2) return `M${Math.pow(10, v - 1).toFixed(1)}`;
      return `X${Math.pow(10, v - 2).toFixed(1)}`;
    },
    equiv: (v) => {
      const mult = Math.pow(10, v);
      return {
        big: `${Math.round(mult).toLocaleString()}×`,
        desc: `This flare unleashes ${Math.round(mult).toLocaleString()}× the X-ray energy of a routine C1 solar flare—powered by a sudden magnetic avalanche.`,
      };
    },
    gradual: 'The Sun crackles with thousands of nano-flares and C-class pops every year with zero impact on Earth.',
    rapid: 'A single Carrington-scale X45 superflare can collapse satellite constellations and continental power grids in hours.',
    benchmarks: [
      { name: 'Routine C1 Flare', metric: '1× baseline' },
      { name: '1989 Quebec Blackout (X15)', metric: '1,500×' },
      { name: '1859 Carrington Event (~X45)', metric: '4,500×' },
    ],
    color: '#ffb020',
    secondary: '#ff5a26',
    visualType: 'solar',
  },
  flood: {
    title: 'River Floods & Landslides',
    formula: 'P(Volume > V) ∝ V^(−α)   (Threshold runoff cascades)',
    alphaPill: 'α ≈ 1.9',
    sliderLabel: 'Peak Discharge Return Period',
    marks: ['2-Year (Normal)', '50-Year (Severe)', '500-Year (Extreme)'],
    min: 0.3, // log10 years
    max: 2.7,
    defaultPct: 65,
    formatVal: (v) => `${Math.round(Math.pow(10, v))}-Yr Flood`,
    equiv: (v) => {
      const yrs = Math.pow(10, v);
      // Erosion & sediment transport scales nonlinearly (~Q^2.2)
      const work = Math.pow(yrs, 1.35);
      return {
        big: `${Math.round(work).toLocaleString()}×`,
        desc: `Because sediment-moving power scales nonlinearly with flow speed, a ${Math.round(yrs)}-year flood reshapes ~${Math.round(work).toLocaleString()}× more landscape than a normal seasonal rise.`,
      };
    },
    gradual: 'Steady daily river flow gently polishes pebbles over decades without moving boulders or carving new channels.',
    rapid: 'A single atmospheric-river deluge or dam-breach surge can carve canyons and move centuries of sediment in 48 hours.',
    benchmarks: [
      { name: 'Seasonal Spring High Water', metric: '1× geomorphic work' },
      { name: '1993 Great Midwest Flood', metric: '~120×' },
      { name: 'Missoula Glacial Outbursts', metric: '>10,000×' },
    ],
    color: '#2dd4bf',
    secondary: '#38bdf8',
    visualType: 'wave',
  },
  asteroid: {
    title: 'Asteroid Impacts (Cosmic Power Law)',
    formula: 'N(>D) ∝ D^(−2.3)   (Energy ∝ Diameter³)',
    alphaPill: 'α ≈ 2.3',
    sliderLabel: 'Impactor Diameter',
    marks: ['1 m (Fireball)', '50 m (City-Scale)', '10 km (Extinction)'],
    min: 0, // log10 meters: 1m to 10,000m
    max: 4,
    defaultPct: 55,
    formatVal: (v) => {
      const m = Math.pow(10, v);
      return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
    },
    equiv: (v) => {
      const d = Math.pow(10, v);
      // Kinetic energy scales as D^3 relative to 1m meteor
      const e = Math.pow(d, 3);
      let label;
      if (e >= 1e9) label = `${(e / 1e9).toFixed(1)}B×`;
      else if (e >= 1e6) label = `${(e / 1e6).toFixed(1)}M×`;
      else if (e >= 1e3) label = `${(e / 1e3).toFixed(1)}k×`;
      else label = `${e.toFixed(0)}×`;
      return {
        big: label,
        desc: `Because mass grows as diameter cubed (D³), a ${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} asteroid hits with ${label} the energy of a 1-meter meteor.`,
      };
    },
    gradual: 'Roughly 100 tons of harmless cosmic dust and pebble-sized shooting stars burn up in our sky every single day.',
    rapid: 'One 10 km Chicxulub impactor 66 million years ago ended the reign of non-avian dinosaurs in a geological instant.',
    benchmarks: [
      { name: '2013 Chelyabinsk (20 m)', metric: '0.5 Megatons' },
      { name: '1908 Tunguska (60 m)', metric: '12 Megatons' },
      { name: 'Chicxulub Impactor (10 km)', metric: '100,000,000 MT' },
    ],
    color: '#a78bfa',
    secondary: '#ff5a26',
    visualType: 'impact',
  },
};

export function initDevastationExplorer(onBadge) {
  const canvas = document.getElementById('nature-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const tabs = document.querySelectorAll('.phenom-tab');
  const slider = document.getElementById('nat-slider');

  let currentKey = 'earthquake';
  let sliderPct = PHENOMENA.earthquake.defaultPct;
  const visitedTabs = new Set(['earthquake']);
  let animTime = 0;

  function currentVal() {
    const p = PHENOMENA[currentKey];
    return p.min + (sliderPct / 100) * (p.max - p.min);
  }

  function updateDOM() {
    const p = PHENOMENA[currentKey];
    const val = currentVal();
    const eq = p.equiv(val);

    document.getElementById('nat-title').textContent = p.title;
    document.getElementById('nat-formula').textContent = p.formula;
    document.getElementById('nat-alpha-pill').textContent = p.alphaPill;
    document.getElementById('nat-slider-label').textContent = p.sliderLabel;
    document.getElementById('nat-slider-readout').textContent = p.formatVal(val);

    const marksEl = document.getElementById('nat-slider-marks');
    marksEl.innerHTML = p.marks.map((m) => `<span>${m}</span>`).join('');

    document.getElementById('nat-equiv-big').textContent = eq.big;
    document.getElementById('nat-equiv-desc').textContent = eq.desc;
    document.getElementById('nat-gradual').textContent = p.gradual;
    document.getElementById('nat-rapid').textContent = p.rapid;

    const benchEl = document.getElementById('nat-benchmarks');
    benchEl.innerHTML = p.benchmarks
      .map(
        (b) => `
        <div class="benchmark-row">
          <strong>${b.name}</strong>
          <span class="b-metric">${b.metric}</span>
        </div>`
      )
      .join('');
  }

  function drawVisual() {
    const p = PHENOMENA[currentKey];
    const { width, height } = canvas;
    const t = sliderPct / 100; // 0..1

    const pal = getThemePalette();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = pal.canvasDeep;
    ctx.fillRect(0, 0, width, height);

    // Subtle polar grid background
    const cx = width * 0.42;
    const cy = height * 0.52;

    ctx.strokeStyle = pal.polarRing;
    ctx.lineWidth = 1;
    for (let r = 28; r <= 140; r += 28) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Small "baseline gradual event" dot on left for visual scale
    ctx.fillStyle = '#2dd4bf';
    ctx.beginPath();
    ctx.arc(46, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.textMuted;
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('1× Minor', 46, cy + 20);
    ctx.fillText('Event', 46, cy + 32);

    // Main animated shockwave / footprint
    const radius = 12 + Math.pow(t, 1.55) * 118;

    // Expanding pulse rings
    for (let i = 0; i < 3; i++) {
      const phase = ((animTime * (0.4 + t * 0.9) + i * 0.33) % 1);
      const pr = radius * (0.45 + phase * 0.85);
      const alpha = (1 - phase) * (0.25 + t * 0.55);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Core glow
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.22, p.secondary);
    grad.addColorStop(0.62, p.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Right side: "Gradual vs Rapid" Energy Escalation Meter
    const barX = width - 115;
    const barW = 72;
    const barTop = 34;
    const barH = height - 68;

    ctx.fillStyle = pal.barTrack;
    ctx.strokeStyle = pal.barBorder;
    ctx.fillRect(barX, barTop, barW, barH);
    ctx.strokeRect(barX, barTop, barW, barH);

    // Exponential fill height
    const fillH = Math.max(6, Math.pow(t, 2.2) * barH);
    const barGrad = ctx.createLinearGradient(0, barTop + barH - fillH, 0, barTop + barH);
    barGrad.addColorStop(0, '#ff5a26');
    barGrad.addColorStop(0.5, '#ffb020');
    barGrad.addColorStop(1, '#2dd4bf');
    ctx.fillStyle = barGrad;
    ctx.fillRect(barX + 2, barTop + barH - fillH, barW - 4, fillH);

    // Labels for meter
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ENERGY', barX + barW / 2, barTop - 10);
    ctx.fillStyle = pal.textMuted;
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText('Log → Linear', barX + barW / 2, height - 12);

    // Readout inside canvas
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 13px Space Grotesk, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(p.formatVal(currentVal()), 16, 26);

    if (t > 0.78) {
      ctx.fillStyle = '#ff5a26';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('⚠ EXTREME TAIL REGIME', 16, 44);
    } else if (t > 0.45) {
      ctx.fillStyle = '#ffb020';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('▲ ESCALATING CASCADE', 16, 44);
    } else {
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText('● FREQUENT / MINOR', 16, 44);
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      currentKey = tab.dataset.phenom;
      sliderPct = PHENOMENA[currentKey].defaultPct;
      slider.value = String(sliderPct);
      visitedTabs.add(currentKey);
      sound.playPop(500, 0.05);
      updateDOM();

      if (visitedTabs.size >= 3) {
        onBadge('nature', 'Scale Investigator');
      }
    });
  });

  slider.addEventListener('input', () => {
    sliderPct = parseFloat(slider.value);
    updateDOM();
  });

  function loop() {
    animTime += 0.016;
    drawVisual();
    requestAnimationFrame(loop);
  }

  slider.value = String(sliderPct);
  updateDOM();
  requestAnimationFrame(loop);
}
