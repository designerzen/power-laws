import { sound } from './audio.js';
import { color, formatCount, reducedMotion, responsiveCanvas } from './canvas.js';

// Radiated seismic energy grows by 10^1.5 for each whole step in magnitude.
const quake = (name, magnitude) => ({ name, label: `M ${magnitude.toFixed(1)}`, size: 10 ** (1.5 * magnitude) });
const fire = (name, acres) => ({ name, label: `${acres.toLocaleString('en')} ${acres === 1 ? 'acre' : 'acres'}`, size: acres });

// Each list runs from smallest to largest.
const PHENOMENA = {
  earthquake: {
    quantity: 'energy',
    note: 'Magnitude hides the scale. Each whole step up releases about 32 times more energy, so a magnitude 9 is about 1,000 times stronger than a magnitude 7.',
    events: [
      quake('A magnitude 5 quake', 5),
      quake('Northridge 1994', 6.7),
      quake('San Francisco 1906', 7.9),
      quake('Tōhoku 2011', 9.1),
      quake('Chile 1960', 9.5),
    ],
  },
  wildfire: {
    quantity: 'burned area',
    note: 'Most fires are stopped while they are small. The few that escape can burn more than all the rest.',
    events: [
      fire('A one-acre fire', 1),
      fire('A 300-acre fire', 300),
      fire('Tubbs Fire 2017', 36807),
      fire('Camp Fire 2018', 153336),
      fire('August Complex 2020', 1032648),
    ],
  },
  solar: {
    quantity: 'peak X-ray brightness',
    note: 'Flare classes work like magnitudes: C, M and X are each ten times brighter than the last. The 2003 flare overloaded satellite sensors, so X28 is a minimum.',
    events: [
      { name: 'A C1 flare', label: 'C1', size: 1 },
      { name: 'An M1 flare', label: 'M1', size: 10 },
      { name: 'An X1 flare', label: 'X1', size: 100 },
      { name: 'September 2017', label: 'X9.3', size: 930 },
      { name: 'November 2003', label: 'X28 or more', size: 2800 },
    ],
  },
  asteroid: {
    quantity: 'energy',
    note: 'Energies are estimates, given as tons of TNT. Tunguska and Chicxulub are especially uncertain.',
    events: [
      { name: 'A one-kiloton airburst', label: '1 kiloton', size: 1 },
      { name: 'Bering Sea 2018', label: '173 kilotons', size: 173 },
      { name: 'Chelyabinsk 2013', label: '440 kilotons', size: 440 },
      { name: 'Tunguska 1908', label: 'about 10 megatons', size: 10000 },
      { name: 'Chicxulub', label: 'about 100 million megatons', size: 1e11 },
    ],
  },
};

const midSentence = (name) => name.replace(/^An? /, (article) => article.toLowerCase());

export function initDevastationExplorer(onBadge) {
  const canvas = document.getElementById('nature-canvas');
  const tabs = [...document.querySelectorAll('.phenom-tab')];
  const slider = document.getElementById('nat-slider');
  const list = document.getElementById('nat-events');

  let key = 'earthquake';
  let zoom = 0; // log10 of the event size that fills the frame
  let selected = 0;
  let frame = 0;
  const visited = new Set([key]);

  const events = () => PHENOMENA[key].events;
  const log = (event) => Math.log10(event.size);
  const range = () => [log(events()[0]), log(events().at(-1))];

  const redraw = responsiveCanvas(canvas, (w) => Math.min(430, Math.max(270, w * 0.72)), (ctx, w, h) => {
    const full = h - 26; // side of the square that exactly fills the frame
    const all = events();
    ctx.textBaseline = 'top';
    ctx.font = '600 13px Inter, sans-serif';
    let hidden = 0;
    let labelY = -Infinity;
    for (let i = all.length - 1; i >= 0; i--) {
      const side = full * 10 ** ((log(all[i]) - zoom) / 2);
      ctx.fillStyle = color(`nest-${i}`);
      ctx.fillRect(0, h - Math.min(h, side), Math.min(w, side), Math.min(h, side));
      if (side < 4) {
        hidden++;
        continue;
      }
      if (side > h) continue;
      const text = `${all[i].name} · ${all[i].label}`;
      const textWidth = ctx.measureText(text).width;
      const fits = textWidth + 18 < side;
      const y = Math.min(h - side + (fits ? 7 : 0), h - 18);
      if (y < labelY + 18) continue;
      const x = fits ? 9 : side + 8;
      // A label beside its square sits on the next larger square, or on the bare frame.
      const outerSide = i < all.length - 1 ? full * 10 ** ((log(all[i + 1]) - zoom) / 2) : 0;
      if (!fits && outerSide && x + textWidth > outerSide) continue;
      ctx.fillStyle = color(fits ? `nest-ink-${i}` : outerSide ? `nest-ink-${i + 1}` : 'text');
      ctx.fillText(text, x, y);
      labelY = y;
    }
    document.getElementById('nat-hidden').textContent = hidden
      ? `${hidden === 1 ? 'One smaller event is' : `${hidden} smaller events are`} in the bottom-left corner, too small to see at this scale.`
      : 'Every event sits in the bottom-left corner, drawn to scale by area.';
  });

  function describe() {
    const all = events();
    const big = all[selected];
    const number = document.getElementById('nat-equiv-big');
    const text = document.getElementById('nat-equiv-desc');
    if (selected === 0) {
      number.textContent = '1×';
      text.textContent = `${big.name} is the starting point. Zoom out to meet something bigger.`;
    } else {
      const small = all[selected - 1];
      const ratio = formatCount(big.size / small.size);
      number.textContent = `${ratio}×`;
      text.textContent = `${big.name} had about ${ratio} times the ${PHENOMENA[key].quantity} of ${midSentence(small.name)}.`;
    }
    [...list.children].forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === selected));
      button.querySelector('.event-factor').textContent =
        i === selected ? 'In frame' : i < selected ? `${formatCount(big.size / all[i].size)} fit inside` : 'Bigger';
    });
    slider.setAttribute('aria-valuetext', `Showing ${big.name}`);
  }

  function setZoom(value) {
    const [low, high] = range();
    zoom = Math.min(high, Math.max(low, value));
    slider.value = String(((zoom - low) / (high - low)) * 1000);
    let nearest = 0;
    events().forEach((event, i) => {
      if (Math.abs(log(event) - zoom) < Math.abs(log(events()[nearest]) - zoom)) nearest = i;
    });
    if (nearest !== selected) {
      selected = nearest;
      describe();
    }
    redraw();
  }

  function zoomTo(index) {
    cancelAnimationFrame(frame);
    const from = zoom;
    const to = log(events()[index]);
    if (reducedMotion.matches || from === to) {
      setZoom(to);
      return;
    }
    const duration = Math.min(2600, 500 + Math.abs(to - from) * 320);
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      setZoom(from + (to - from) * (t * t * (3 - 2 * t)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function show(next) {
    cancelAnimationFrame(frame);
    key = next;
    tabs.forEach((tab) => {
      const on = tab.dataset.phenom === key;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-pressed', String(on));
    });
    document.getElementById('nat-note').textContent = PHENOMENA[key].note;
    list.replaceChildren(...events().map((event, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'event-row';
      button.innerHTML = '<i class="swatch"></i><span><strong></strong><small></small></span><span class="event-factor"></span>';
      button.querySelector('.swatch').style.background = `var(--nest-${i})`;
      button.querySelector('strong').textContent = event.name;
      button.querySelector('small').textContent = event.label;
      button.addEventListener('click', () => {
        sound.playPop(420 - i * 50, 0.06);
        zoomTo(i);
      });
      return button;
    }));
    selected = -1;
    setZoom(log(events()[1]));
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => {
    show(tab.dataset.phenom);
    visited.add(key);
    sound.playPop(500, 0.05);
    if (visited.size >= 3) onBadge('nature', 'Scale Investigator');
  }));
  slider.addEventListener('input', () => {
    cancelAnimationFrame(frame);
    const [low, high] = range();
    setZoom(low + (slider.value / 1000) * (high - low));
  });
  document.getElementById('nat-zoom-out').addEventListener('click', () => zoomTo(events().length - 1));

  show(key);
}
