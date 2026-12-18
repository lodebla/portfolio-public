(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const $ = sel => document.querySelector(sel);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 850px)');
  const clamp = n => Math.min(1, Math.max(0, n));
  const store = (key, value) => {
    try { localStorage.setItem(key, value); } catch { /* Per-page preferences still work. */ }
  };
  const pressed = (el, yes) => el.setAttribute('aria-pressed', String(yes));
  const theme = $('.theme');
  function syncTheme() {
    pressed(theme, root.dataset.theme === 'light');
    $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--paper').trim();
  }
  syncTheme();
  theme.onclick = () => {
    const switchTheme = () => {
      root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      store('ldb-theme', root.dataset.theme);
      syncTheme();
      $('.stage')?.dispatchEvent(new Event('paint'));
    };
    if (!document.startViewTransition || reduced.matches) return switchTheme();
    const rect = theme.getBoundingClientRect();
    const origin = `${rect.x + rect.width/2}px ${rect.y + rect.height/2}px`;
    const transition = document.startViewTransition(switchTheme);
    transition.ready.then(() => {
      root.animate({clipPath:[`circle(0 at ${origin})`, `circle(150vmax at ${origin})`]}, {
        duration:620, easing:'cubic-bezier(.16,1,.3,1)', pseudoElement:'::view-transition-new(root)'
      });
    }, () => {});
  };

  const menu = $('.menu');
  const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
  menu.onclick = () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', e => { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu(); menu.focus();
    }
  });
  document.addEventListener('focusin', e => { if (!e.target.closest('.bar')) closeMenu(); });
  compact.addEventListener('change', closeMenu);

  const copy = $('.copy');
  let feedback;
  copy.onclick = async () => {
    const address = $('.mail a');
    try {
      await navigator.clipboard.writeText(address.textContent);
      copy.classList.add('ok');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(address);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    const en = root.lang === 'en';
    const status = $('.mail [role=status]');
    status.textContent = copy.classList.contains('ok') ? (en ? 'Copied' : 'Copiata') : (en ? 'Select Copy' : 'Scegli Copia');
    clearTimeout(feedback);
    feedback = setTimeout(() => { status.textContent = ''; copy.classList.remove('ok'); }, 1800);
  };

  const modal = $('dialog');
  if (modal) {
    for (const zoom of document.querySelectorAll('.zoom')) {
      zoom.onclick = () => {
        const source = zoom.querySelector('img');
        const image = modal.querySelector('img');
        image.src = source.src;
        image.alt = source.alt;
        modal.showModal();
      };
    }
    modal.onclick = () => modal.close();
  }

  // Positions are measured only on layout changes, not on every frame of a drag.
  const rail = [...document.querySelectorAll('.rail a')];
  const targets = rail.map(a => $(a.hash));
  const chapters = [...document.querySelectorAll('.work article')];
  const panels = chapters.map(article => article.querySelector('details'));
  const stage = $('.stage');
  const canvas = $('.lens canvas');
  const pause = $('.pause');
  let active, total, stops, anchors, pending = false;
  let visible = false, paused = reduced.matches, raf = 0, last = 0;
  let x = 0, y = 0, aimX = 0, aimY = 0, yaw = 0, pitch = 0, drift = 0, clock = 0;
  let pointer, chapter = 0, goal = 0, reveal = 0;
  const pose = { x:0, y:0, roll:0, chapter:0, clock:0, reveal:0 };
  const paint = new CustomEvent('pose', { detail:pose });
  const request = () => {
    if (visible && !document.hidden && !raf) raf = requestAnimationFrame(frame);
  };
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min(64, now - last);
    const automatic = !paused && !pointer;
    if (automatic && dt < 30) return request();
    last = now;
    if (automatic) clock += dt * .001;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-dt / 108);
    x += (pitch + aimX - x) * ease;
    y += (yaw + aimY - y) * ease;
    chapter += (goal - chapter) * ease;
    if (!pointer && !reduced.matches) {
      yaw += drift * dt;
      drift *= Math.exp(-dt / 255);
    }
    pose.reveal += (reveal - pose.reveal) * (reduced.matches ? 1 : 1 - Math.exp(-dt / 260));
    const moving = Math.abs(x-pitch-aimX) + Math.abs(y-yaw-aimY) +
      Math.abs(goal-chapter) + Math.abs(reveal-pose.reveal) > .0005;
    pose.x = x + .14 * Math.sin(clock * .57);
    pose.y = y + .25 * Math.sin(clock * .36);
    pose.clock = clock;
    pose.chapter = chapter;
    pose.roll = (reduced.matches ? 0 : .95 * Math.sin(chapter * Math.PI)) + .11 * Math.sin(clock * .5);
    if (stage.classList.contains('live')) stage.dispatchEvent(paint);
    else {
      const shape = String(Math.round(chapter));
      if (stage.dataset.form !== shape) {
        stage.dataset.form = shape;
        stage.style.setProperty('--poster', `url('../form-${shape}.webp')`);
      }
      stage.style.setProperty('--turn', `rotate(${pose.y+pose.roll}rad) scaleY(${.96+.04*Math.cos(pose.x*2)})`);
    }
    if (automatic || moving) request();
  }
  function scroll() {
    pending = false;
    const pos = window.scrollY;
    root.style.setProperty('--progress', clamp(pos / total));
    const current = pos >= total - 2 ? rail.length - 1 : Math.max(0, stops.findLastIndex(top => pos >= top));
    if (active !== current) {
      active = current;
      rail.forEach((link, i) => {
        if (i === active) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    }
    if (!stage) return;
    let next = 0;
    for (const top of anchors) {
      const f = clamp((pos - top) / (innerHeight * (compact.matches ? .28 : .55)) + 1);
      next += f*f*(3-2*f);
    }
    goal = reduced.matches ? Math.round(next) : next;
    reveal = panels[Math.round(goal)-1]?.open ? 1 : 0;
    stage.classList.toggle('exposed', Boolean(reveal));
    request();
  }
  function measure() {
    const offset = $('.bar').offsetHeight;
    const cover = offset + (stage && compact.matches && getComputedStyle(stage).position === 'sticky' ? stage.offsetHeight : 0);
    const top = el => el.getBoundingClientRect().top + scrollY;
    anchors = chapters.map(el => top(el) - cover);
    stops = targets.map(el => top(el) - (chapters.includes(el) ? cover : offset) - innerHeight * .17);
    total = Math.max(1, root.scrollHeight - innerHeight);
    scroll();
  }
  addEventListener('scroll', () => {
    if (!pending) { pending = true; requestAnimationFrame(scroll); }
  }, {passive:true});
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize',measure);
  document.addEventListener('ldb:lang',measure);
  measure();

  if (stage) {
    for (const panel of panels) panel.addEventListener('toggle', measure);
    const swatches = [...document.querySelectorAll('.palette button')];
    const tint = i => {
      root.dataset.tint = String(i);
      swatches.forEach((b,j) => pressed(b,i===j));
    };
    tint(Number(root.dataset.tint) || 0);
    swatches.forEach((b,i) => b.onclick = () => { tint(i); store('ldb-tint', i); });
    pressed(pause,paused);
    pause.onclick = () => { paused = !paused; pressed(pause,paused); request(); };
    reduced.addEventListener('change', () => {
      paused = reduced.matches;
      drift = aimX = aimY = 0;
      pressed(pause,paused); measure();
    });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) { chapter = goal; request(); }
    }).observe(stage);
    stage.addEventListener('paint',request);
    document.addEventListener('visibilitychange',request);
    canvas.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointer = e;
      yaw += aimY; pitch += aimX;
      drift = aimX = aimY = 0;
      request();
    };
    canvas.onpointermove = e => {
      if (pointer && pointer.pointerId === e.pointerId) {
        const scale = 5 / canvas.clientWidth;
        const dx = (e.clientX - pointer.clientX) * scale;
        yaw += dx;
        pitch += (e.clientY - pointer.clientY) * scale;
        drift = Math.max(-.009, Math.min(.009, dx / Math.max(10, e.timeStamp - pointer.timeStamp)));
        pointer = e;
      } else if (!pointer && e.pointerType === 'mouse' && !reduced.matches && !paused) {
        aimX = .65 * (e.offsetY / canvas.clientHeight - .5);
        aimY = .9 * (e.offsetX / canvas.clientWidth - .5);
      }
      request();
    };
    canvas.onpointerleave = () => { aimX = aimY = 0; request(); };
    canvas.onlostpointercapture = e => {
      if (pointer?.pointerId !== e.pointerId) return;
      if (paused || e.timeStamp - pointer.timeStamp > 80) drift = 0;
      pointer = null;
      request();
    };
    canvas.onkeydown = e => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Home') yaw = pitch = drift = 0;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') yaw += e.key === 'ArrowLeft' ? -.32 : .32;
      else pitch += e.key === 'ArrowUp' ? -.32 : .32;
      request();
    };
  }

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion:no-preference)', () => {
    if (stage) {
      gsap.from('.lens', {rotate:-34,scale:.66,duration:1.35,ease:'expo.out'});
      gsap.from('.hero h1 span,.hero h1 em,.role,.intro,.hero__actions', {
        y:26, opacity:0, stagger:.062, duration:.84, ease:'power3.out', clearProps:'transform,opacity'
      });
    }
    for (const block of document.querySelectorAll('.demo,.route,.stack')) {
      gsap.from(block.querySelectorAll('[data-step],.hop,.stack li'), {
        x:-22,opacity:.08,stagger:.095,duration:.55,ease:'power2.out',
        scrollTrigger:{trigger:block,start:'top 94%',toggleActions:'play none none reset'}
      });
    }
    for (const shot of document.querySelectorAll('.shot')) {
      gsap.from(shot,{rotation:4,scale:.9,y:48,ease:'none',
        scrollTrigger:{trigger:shot,start:'top bottom',end:'center 62%',scrub:.38}});
    }
  });
})();
