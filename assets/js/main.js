// Scroll → scene time. Each [data-t="a,b"] block owns a slice of the recipe; the line through the
// middle of the viewport says where in that slice we are. Text never waits for the scene:
// captions, rail and veil follow the scroll directly, the bench eases after it.
import { createBench } from './scene.js';

const root = document.documentElement;
const canvas = document.querySelector('[data-bench]');
const still = canvas && canvas.dataset.still ? Number(canvas.dataset.still) : null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
const compact = matchMedia('(max-width: 899px), (pointer: coarse)').matches;

// With reduced motion the bench shows stills: the last finished step, no easing, no loops.
const STILLS = [0, 0.62, 1.0, 1.9, 3.0, 3.9, 4.3, 4.62, 5.0, 5.45, 6.0, 6.75, 7.4, 8];

const smooth = (x) => x * x * (3 - 2 * x);
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const range = (el, name) => el.dataset[name].split(',').map(Number);

function start() {
  let bench;
  try {
    bench = createBench(canvas, { compact });
  } catch (error) {
    console.warn('WebGL non disponibile: resta la pagina senza scena.', error);
    return;
  }
  root.classList.add('gl');

  const blocks = [...document.querySelectorAll('[data-t]')].map((el) => {
    const [a, b] = range(el, 't');
    return { el, a, b, veil: el.dataset.veil || '', top: 0, height: 1 };
  });
  const captions = [...document.querySelectorAll('[data-at]')].map((el) => ({ el, at: range(el, 'at'), on: false }));
  const steps = [...document.querySelectorAll('[data-step]')].map((el) => ({ el, at: range(el, 'step'), on: false }));
  const bar = document.querySelector('[data-progress]');
  const END = blocks.length ? blocks[blocks.length - 1].b : 8;

  function measure() {
    for (const block of blocks) {
      const box = block.el.getBoundingClientRect();
      block.top = box.top + window.scrollY;
      block.height = Math.max(1, box.height);
    }
  }

  function sceneTime() {
    const line = window.scrollY + window.innerHeight * 0.5;
    let t = blocks[0].a;
    for (const block of blocks) {
      if (line < block.top) break;
      t = block.a + (block.b - block.a) * Math.min(1, (line - block.top) / block.height);
    }
    return t;
  }

  // How much text is on screen: 1 when a text block fills the viewport.
  function veilAmount() {
    const vh = window.innerHeight;
    let amount = 0;
    for (const block of blocks) {
      if (!block.veil || (block.veil === 'wide' && !wide.matches)) continue;
      const top = block.top - window.scrollY;
      const cover = (Math.min(top + block.height, vh) - Math.max(top, 0)) / vh;
      amount = Math.max(amount, smooth(ramp(cover, 0.2, 0.55)));
    }
    return amount;
  }

  function toggle(list, t) {
    for (const item of list) {
      const on = t >= item.at[0] && t < item.at[1];
      if (on !== item.on) {
        item.on = on;
        item.el.classList.toggle('is-on', on);
        if (item.el.matches('[data-step]')) on ? item.el.setAttribute('aria-current', 'step') : item.el.removeAttribute('aria-current');
      }
    }
  }

  let T = 0, shift = 0, veil = -1, last = 0, raf = 0, first = true;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    const goal = still ?? sceneTime();
    const text = still !== null ? 1 : veilAmount();
    const follow = first || reduced.matches ? 1 : 1 - Math.exp(-dt * 6);
    first = false;

    T = reduced.matches && still === null ? STILLS.findLast((s) => s <= Math.max(goal, 0)) : T + (goal - T) * follow;
    shift += (text - shift) * follow;

    if (Math.abs(text - veil) > 0.004) {
      veil = text;
      root.style.setProperty('--veil', text.toFixed(3));
    }
    toggle(captions, goal);
    toggle(steps, goal);
    if (bar) bar.style.transform = `scaleX(${ramp(goal, 0, END).toFixed(4)})`;

    // Text sits on the left of a wide screen, so the bench slides right; on a phone it stays put.
    bench.draw(T, reduced.matches ? 0 : now / 1000, wide.matches ? shift * 0.14 : 0, wide.matches ? 0 : shift * 0.04);
    // The stage shows a still of this page's opening frame until the first real one is drawn.
    canvas.classList.add('is-ready');
  }

  const run = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  if (blocks.length) {
    measure();
    new ResizeObserver(measure).observe(document.body);
    window.addEventListener('resize', measure);
    document.fonts && document.fonts.ready.then(measure);
  }
  // The still is on screen before the first frame: give it the veil this scroll position asks for.
  root.style.setProperty('--veil', (still !== null ? 1 : veilAmount()).toFixed(3));

  // The header is fixed and has no ground of its own: text fades out before it slides under it.
  const lines = document.querySelectorAll('.hero > *, .tale > *, .finale > h2, .finale > p, .menu > div, .finale > .btn');
  const band = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle('is-away', entry.intersectionRatio < 0.8);
  }, { rootMargin: '-92px 0px 0px 0px', threshold: [0, 0.8, 1] });
  lines.forEach((el) => {
    el.dataset.line = '';
    band.observe(el);
  });
  const go = () => {
    document.addEventListener('visibilitychange', run);
    run();
  };
  bench.ready.then(go, error => {
    root.classList.remove('gl');
    root.style.removeProperty('--veil');
    console.warn('Scena non disponibile: resta il fermo immagine.', error);
  });
}

if (canvas) start();
