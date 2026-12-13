import { createBench } from './scene.js';

const root = document.documentElement;
const canvas = document.querySelector('[data-bench]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
const compact = matchMedia('(max-width: 899px), (pointer: coarse)').matches;
// Each caption has a finished pose, including when a chapter is reached by a jump.
const stills = [
  [0, 0], [0.22, 0.62], [0.7, 0.86], [1.3, 1.9], [2.6, 3],
  [3.24, 3.9], [3.9, 4.3], [4.3, 4.62], [4.64, 5], [5.24, 5.45],
  [5.6, 6], [6.4, 6.75], [7.22, 7.4], [7.6, 8],
];
const smooth = x => x * x * (3 - 2 * x);
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const range = (el, name) => el.dataset[name].split(',').map(Number);

function start(bench) {
  const blocks = [...document.querySelectorAll('[data-t]')].map(el => {
    const [a, b] = range(el, 't');
    return { el, a, b, veil: el.dataset.veil, top: 0, height: 1 };
  });
  const cues = [...document.querySelectorAll('[data-at], [data-step]')].map(el => {
    const step = el.hasAttribute('data-step');
    const [a, b] = range(el, step ? 'step' : 'at');
    return { el, step, a, b, on: false };
  });
  const bar = document.querySelector('[data-progress]');
  let goal = 0, text = 0, progress = 0;
  let time = -1, shift = 0, last = 0, raf = 0;

  function measure() {
    for (const block of blocks) {
      const box = block.el.getBoundingClientRect();
      block.top = box.top + window.scrollY;
      block.height = Math.max(1, box.height);
    }
    invalidate();
  }

  // Text and the index follow the finger directly, independent of the frame rate of the oven.
  function readScroll() {
    const y = window.scrollY, vh = window.innerHeight;
    const line = y + vh / 2;
    text = 0;
    for (const block of blocks) {
      if (line >= block.top) {
        goal = block.a + (block.b - block.a) * Math.min(1, (line - block.top) / block.height);
      }
      if (!block.veil || (block.veil === 'wide' && !wide.matches)) continue;
      const top = block.top - y;
      const visible = (Math.min(top + block.height, vh) - Math.max(top, 0)) / vh;
      text = Math.max(text, smooth(ramp(visible, 0.18, 0.54)));
    }
    progress = ramp(y, 0, blocks[0].height);
    root.style.setProperty('--veil', text.toFixed(3));
    root.style.setProperty('--opening', (1 - smooth(ramp(progress, 0.12, 0.74))).toFixed(3));
    root.classList.toggle('reading', progress > 0.5);
    root.classList.toggle('ending', y + vh > blocks.at(-1).top + 0.25 * vh);
    bar.style.transform = `scaleX(${ramp(goal, 0, 8)})`;
    for (const cue of cues) {
      const on = goal >= cue.a && goal < cue.b && (cue.step || text < 0.8);
      if (on === cue.on) continue;
      cue.on = on;
      cue.el.classList.toggle('is-on', on);
      if (cue.step) {
        if (on) cue.el.setAttribute('aria-current', 'step');
        else cue.el.removeAttribute('aria-current');
      }
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    const target = progress < 0.68 ? progress / 0.68 - 1 : Math.max(0, goal) * smooth(ramp(progress, 0.68, 0.98));
    // A long anchor jump should not fast-forward every intermediate chapter.
    const follow = !last || reduced.matches || Math.abs(target - time) > 1.5 ? 1 : 1 - Math.exp(-dt * 10);
    last = now;
    if (reduced.matches) {
      time = progress < 0.5 ? -1 : stills.findLast(([at]) => at <= Math.max(0, goal))[1];
    } else {
      time = Math.abs(target - time) < 0.00005 ? target : time + (target - time) * follow;
    }
    shift += (text - shift) * follow;
    const opening = 1 - smooth(ramp(time, -1, 0));
    const x = wide.matches ? 0.19 * opening + 0.15 * shift * (1 - opening) : 0;
    const y = wide.matches ? 0 : 0.18 * (1 - smooth(ramp(time, -0.56, 0))) + shift * 0.04;
    bench.draw(time, reduced.matches ? 0 : now / 1000, x, y);
    canvas.classList.add('is-ready');
    if (!reduced.matches) raf = requestAnimationFrame(frame);
  }

  function invalidate() {
    readScroll();
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  }

  measure();
  new ResizeObserver(measure).observe(document.body);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', invalidate, { passive: true });
  reduced.addEventListener('change', invalidate);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    raf = 0;
    invalidate();
  });
}

async function init() {
  let bench;
  try {
    bench = createBench(canvas, { compact });
    root.classList.add('gl');
    await bench.ready;
  } catch (error) {
    root.classList.remove('gl');
    console.warn('Scena non disponibile: resta il fermo immagine.', error);
    return;
  }
  start(bench);
}

init();
