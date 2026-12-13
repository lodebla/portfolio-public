import { Vector3 } from '../vendor/three.module.min.js';

// Native buttons keep tap, keyboard and scroll arbitration in the browser, outside the canvas.
const names = {
  oven: ['Ravviva il fuoco', 'Stoke the fire'],
  flour: ['Solleva la farina', 'Puff up the flour'],
  dough: ['Premi l’impasto', 'Press the dough'],
  pizza: ['Gira la pizza', 'Turn the pizza'],
  bottle: ['Fai saltare il tappo', 'Pop the cork'],
  salt: ['Spargi il sale', 'Sprinkle salt'],
  yeast: ['Fai saltare il lievito', 'Bounce the yeast'],
  tomato: ['Fai saltare i pomodori', 'Bounce the tomatoes'],
  cheese: ['Premi la mozzarella', 'Squeeze the mozzarella'],
  basil: ['Solleva le foglie', 'Lift the basil leaves'],
  glass: ['Muovi il bicchiere', 'Rock the glass'],
  water: ['Schizza l’acqua', 'Splash the water'],
};

export function createTouches(layer, camera) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const english = document.documentElement.lang === 'en';
  const controls = {};
  for (const [name, labels] of Object.entries(names)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.hidden = true;
    button.dataset.touch = name;
    button.setAttribute('aria-label', labels[english ? 1 : 0]);
    const control = { button, started: -Infinity };
    controls[name] = control;
    layer.append(button);
    let down;
    button.addEventListener('pointerdown', event => { down = event; });
    button.addEventListener('pointercancel', () => { down = null; });
    button.addEventListener('click', event => {
      if (event.detail && (!down || Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > 10)) return;
      down = null;
      layer.classList.remove('invite');
      if (reduced.matches) {
        button.animate([{ backgroundColor: 'rgba(255,215,164,.28)' }, { backgroundColor: 'transparent' }], 360);
      } else {
        control.started = null;
      }
    });
  }

  const point = new Vector3();
  let time, width, height;
  function begin(clock, w, h) {
    time = clock;
    width = w;
    height = h;
  }

  // Each object gets one interruptible reaction. Never advance the recipe clock.
  function phase(name, duration = 0.8) {
    const control = controls[name];
    if (reduced.matches) control.started = -Infinity;
    // Make the first rendered sample visible, even on a slow GPU.
    if (control.started === null) control.started = time - 0.06;
    return Math.min(1, (time - control.started) / duration);
  }

  // Project after rendering, using the very same camera (including its text offset).
  function place(name, x, y, z, spanX, spanY, active = true) {
    const control = controls[name];
    const { button } = control;
    point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    const scale = height * camera.projectionMatrix.elements[5] / (-2 * point.z);
    point.applyMatrix4(camera.projectionMatrix);
    const cx = Math.round((point.x + 1) * width / 2);
    const cy = Math.round((1 - point.y) * height / 2);
    const hidden = !active || point.z < -1 || point.z > 1 || cx < 0 || cx > width || cy < 0 || cy > height;
    if (button.hidden !== hidden) button.hidden = hidden;
    if (hidden) return;
    const w = Math.max(46, Math.round(spanX * scale));
    const h = Math.max(46, Math.round(spanY * scale));
    if (control.w !== w || control.h !== h) {
      button.style.width = `${w}px`;
      button.style.height = `${h}px`;
      control.w = w;
      control.h = h;
    }
    if (control.x !== cx || control.y !== cy) {
      button.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
      control.x = cx;
      control.y = cy;
    }
  }
  const ingredients = Object.values(controls).filter(({ button }) => !['oven', 'pizza'].includes(button.dataset.touch));
  function hideIngredients() {
    for (const { button } of ingredients) if (!button.hidden) button.hidden = true;
  }
  return { begin, phase, place, hideIngredients };
}
