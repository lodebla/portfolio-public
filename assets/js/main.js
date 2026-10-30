// Content is fully visible without this file. Motion only adds the reveal.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = document.querySelector('[data-hero]');

  const nav = document.querySelector('[data-nav]');
  const onScroll = () => nav.toggleAttribute('data-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  theme(reduceMotion);

  // Highlight the nav link of the section in view.
  const links = new Map([...document.querySelectorAll('.nav__links a')].map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const link = links.get(e.target.id);
      if (link && e.isIntersecting) {
        links.forEach((l) => l.removeAttribute('aria-current'));
        link.setAttribute('aria-current', 'true');
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  if (hero && !reduceMotion) suitDust(hero);

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  deckbar(reduceMotion);

  gsap.matchMedia().add({
    desktop: '(min-width: 861px) and (prefers-reduced-motion: no-preference)',
    mobile: '(max-width: 860px) and (prefers-reduced-motion: no-preference)',
    phone: '(max-width: 560px) and (prefers-reduced-motion: no-preference)',
    fine: '(pointer: fine)',
  }, ({ conditions: { desktop, mobile, phone, fine } }) => {
    if (!desktop && !mobile) return;
    // Each piece runs only on the page that has it (home, or a project page).
    const cleanup = hero ? chosenCard(desktop, fine) : undefined;
    tricks(mobile);
    if (document.querySelector('[data-deck]')) deck(mobile);
    if (!phone && document.querySelector('[data-fan]')) contactFan();
    routine(mobile);
    return cleanup;
  });

  // 1. Hero: a fan is offered, the chosen card lifts out, turns over, and lands.
  function chosenCard(desktop, fine) {
    const table = document.querySelector('[data-table]');
    const hand = table.querySelector('[data-hand]');
    const slots = gsap.utils.toArray('[data-slot]', hand);
    const chosen = hand.querySelector('.slot--chosen');
    const card = hand.querySelector('[data-flip]');
    const [back, face] = card.querySelectorAll('.pcard__side');
    const shadow = hand.querySelector('[data-shadow]');
    const decoys = hand.querySelectorAll('.decoy');
    const hint = table.querySelector('.hero__hint');
    const step = desktop ? 8 : 5.5;

    gsap.fromTo(slots, { rotation: 0 }, {
      rotation: (i) => (i - 2) * step, duration: 1.4, delay: 0.2, ease: 'expo.out',
      stagger: { each: 0.03, from: 'center' },
    });
    gsap.fromTo(chosen, { yPercent: 0 }, { yPercent: -7, duration: 1.2, delay: 0.55, ease: 'expo.out' });

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: desktop
        ? { trigger: hero, start: 'top top', end: '+=140%', pin: true, scrub: 0.7 }
        : { trigger: table, start: 'center 52%', end: '+=120%', pin: true, scrub: 0.7 },
    });
    tl
      // Lift: the card leaves the fan, the rest of the deck is put away.
      .fromTo(card,
        { rotationX: 0, rotationY: 0, rotation: -3, yPercent: 0, scale: 1, transformPerspective: 1200, '--sheen': '150%' },
        { yPercent: -16, scale: 1.07, rotation: -1, duration: 0.3, ease: 'power2.out' }, 0)
      .fromTo(shadow, { opacity: 0.4, yPercent: 3, scale: 1 }, { opacity: 0.22, yPercent: 11, scale: 1.12, duration: 0.3, ease: 'power2.out' }, 0)
      .to(decoys, { yPercent: 70, autoAlpha: 0, duration: 0.3, ease: 'power2.in', stagger: 0.02 }, 0.02)
      .to(hint, { autoAlpha: 0, y: -6, duration: 0.12 }, 0)
      // Turn: light runs across the stock, the shadow thins as the card goes edge-on.
      .to(card, { rotationY: 180, duration: 0.45, ease: 'power1.inOut' }, 0.3)
      .to(card, { '--sheen': '-50%', duration: 0.45 }, 0.3)
      .fromTo(back, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.001 }, 0.525)
      .fromTo(face, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.001 }, 0.525)
      .to(shadow, { scaleX: 0.14, duration: 0.225, ease: 'power1.in' }, 0.3)
      .to(shadow, { scaleX: 1.12, duration: 0.225, ease: 'power1.out' }, 0.525)
      // Land: back on the table, face up.
      .to(card, { yPercent: 0, scale: 1, rotation: 3, duration: 0.25, ease: 'power3.inOut' }, 0.75)
      .to(shadow, { opacity: 0.42, yPercent: 3, scale: 1, duration: 0.25, ease: 'power3.inOut' }, 0.75);

    if (!fine) return undefined;
    // Held in the hand: the fan tilts toward the pointer.
    gsap.set(hand, { transformPerspective: 900 });
    const rx = gsap.quickTo(hand, 'rotationX', { duration: 0.6, ease: 'power3.out' });
    const ry = gsap.quickTo(hand, 'rotationY', { duration: 0.6, ease: 'power3.out' });
    const clamp = gsap.utils.clamp(-0.5, 0.5);
    const move = (e) => {
      const r = table.getBoundingClientRect();
      ry(clamp((e.clientX - r.left) / r.width - 0.5) * 16);
      rx(clamp((e.clientY - r.top) / r.height - 0.5) * -12);
    };
    const leave = () => { rx(0); ry(0); };
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', leave);
    return () => {
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave);
    };
  }

  // 2. Tricks: the effect card slides off the method, a curtain opens.
  function tricks(mobile) {
    document.querySelectorAll('[data-trick]').forEach((trick) => {
      const face = trick.querySelector('.face');
      const curtain = trick.querySelector('[data-curtain]');
      const mirrored = trick.classList.contains('trick--flip');
      const closed = mobile
        ? 'inset(0% 0% 100% 0% round 12px)'
        : mirrored ? 'inset(0% 100% 0% 0% round 12px)' : 'inset(0% 0% 0% 100% round 12px)';

      gsap.timeline({
        defaults: { ease: 'none' },
        // Desktop opens the method while the trick is still in the lower half of the screen.
        scrollTrigger: { trigger: trick, start: 'top 85%', end: mobile ? 'bottom 75%' : 'top 35%', scrub: 0.5 },
      })
        .fromTo(face,
          { xPercent: mobile ? 0 : mirrored ? -22 : 22, rotation: mobile ? 0 : mirrored ? 3 : -3, y: mobile ? 0 : 24 },
          { xPercent: 0, rotation: 0, y: 0, duration: 1 })
        .fromTo(curtain, { clipPath: closed }, { clipPath: 'inset(0% 0% 0% 0% round 12px)', duration: 1 }, 0.15);

      // The demo inside the card plays once, as a list.
      gsap.from(trick.querySelectorAll('[data-step]'), {
        autoAlpha: 0, y: 10, duration: 0.6, ease: 'expo.out', stagger: 0.09,
        scrollTrigger: { trigger: face, start: 'top 70%', once: true },
      });
    });
  }

  // 3. Tech deck: a squared deck on the table, then a turnover wave.
  //    Desktop spreads it (one ribbon, or the 3 x 3 tableau below 1100px); phones deal it into the tableau.
  function deck(mobile) {
    const deckEl = document.querySelector('[data-deck]');
    // Desktop pins the whole table (bio + cards) so the text stays in view while cards play.
    const pinEl = mobile ? deckEl : deckEl.closest('[data-pin]');
    const cards = gsap.utils.toArray('[data-card]', deckEl);
    const midIndex = Math.floor(cards.length / 2);
    const mid = cards[midIndex];
    // Mobile: centred between the nav and the floating deck (bottom-right) when it fits, else pinned under the nav.
    const mobileStart = () => {
      const top = nav.offsetHeight;
      const thumb = document.querySelector('.deckbar__thumb')?.getBoundingClientRect();
      const room = (thumb?.height ? thumb.top : window.innerHeight) - top;
      return pinEl.offsetHeight <= room ? `center ${top + room / 2}px` : `top ${top}px`;
    };

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: pinEl, pin: true, scrub: 0.6, invalidateOnRefresh: true,
        start: mobile ? mobileStart : () => (pinEl.offsetHeight < window.innerHeight - 80 ? 'center 54%' : 'bottom bottom'),
        end: '+=120%',
      },
    });

    // Squared deck: every card starts on the middle card's spot, a hair off like a real stack.
    const squared = (card, i) => ({
      x: () => mid.offsetLeft - card.offsetLeft + i * 0.8,
      y: () => mid.offsetTop - card.offsetTop - i * 0.8,
      rotation: (i - midIndex) * 0.7,
    });
    let turnAt = (i) => 1.15 + i * 0.13;
    if (mobile) {
      // Dealt one by one from the top of the deck; the middle card is already home, so it goes last.
      const order = [...cards.filter((c) => c !== mid), mid];
      const step = 0.12, travel = 0.4;
      gsap.set(order, { zIndex: (r) => order.length - r });
      order.forEach((card, r) => {
        tl.fromTo(card, squared(card, cards.indexOf(card)),
          { x: 0, y: 0, rotation: 0, duration: travel, ease: 'power3.out' }, 0.05 + r * step);
      });
      // The wave starts once the last travelling card has landed.
      const landed = 0.05 + (order.length - 2) * step + travel;
      turnAt = (i) => landed + 0.05 + i * 0.1;
    } else {
      cards.forEach((card, i) => {
        tl.fromTo(card, squared(card, i), { x: 0, y: 0, rotation: 0, duration: 1, ease: 'power2.inOut' }, i * 0.025);
      });
    }

    cards.forEach((card, i) => {
      const inner = card.querySelector('.tcard__inner');
      const back = card.querySelector('.tcard__back');
      const face = card.querySelector('.tcard__face');
      const t = turnAt(i);
      tl.fromTo(inner,
        { rotationY: 180, z: 0, transformPerspective: 800 },
        { rotationY: 90, z: mobile ? 40 : 70, duration: 0.22, ease: 'power1.in' }, t)
        .to(inner, { rotationY: 0, z: 0, duration: 0.22, ease: 'power1.out' }, t + 0.22)
        .fromTo(back, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.001 }, t + 0.22)
        .fromTo(face, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.001 }, t + 0.22);
    });
  }

  // 4. Contacts: three cards fan out of the deck.
  function contactFan() {
    const [a, , c] = document.querySelectorAll('[data-fan] li');
    gsap.timeline({ scrollTrigger: { trigger: '[data-fan]', start: 'top 80%', once: true } })
      .from(a, { xPercent: 108, rotation: 0, y: 0, duration: 0.9, ease: 'expo.out' }, 0)
      .from(c, { xPercent: -108, rotation: 0, y: 0, duration: 0.9, ease: 'expo.out' }, 0);
  }

  // 5. Project page: screenshots are dealt face up as they arrive; the sync route lights up hop by hop.
  function routine(mobile) {
    gsap.utils.toArray('[data-reveal]').forEach((shot) => {
      gsap.fromTo(shot,
        { clipPath: 'inset(0% 0% 100% 0% round 12px)', y: 32, rotation: mobile ? 0 : 2 },
        { clipPath: 'inset(0% 0% 0% 0% round 12px)', y: 0, rotation: 0, ease: 'none',
          scrollTrigger: { trigger: shot, start: 'top 92%', end: 'top 55%', scrub: 0.5 } });
    });

    const route = document.querySelector('[data-route]');
    if (!route) return;
    const hops = route.querySelectorAll('[data-hop]');
    const wires = route.querySelectorAll('[data-wire]');
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: route, start: 'top 85%', end: mobile ? 'bottom 70%' : 'bottom 75%', scrub: 0.5 },
    });
    hops.forEach((hop, i) => {
      tl.fromTo(hop, { autoAlpha: 0.2, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.35 }, i * 0.7);
      // CSS turns --draw into scaleX on wide screens and scaleY when the route is stacked.
      if (wires[i]) tl.fromTo(wires[i], { '--draw': 0 }, { '--draw': 1, duration: 0.35 }, i * 0.7 + 0.35);
    });
  }

  // 6. Deck scrollbar: a small deck is the scroll thumb; it fans out into one card per section.
  function deckbar(reduce) {
    const bar = document.querySelector('[data-deckbar]');
    if (!bar) return;
    const root = document.documentElement;
    const thumb = bar.querySelector('.deckbar__thumb');
    const face = thumb.querySelector('.mini--face');
    const facePip = face.querySelector('use');
    const scrim = bar.querySelector('[data-deckbar-scrim]');
    const cards = [...bar.querySelectorAll('.dcard')];
    const targets = cards.map((c) => document.querySelector(c.hash));
    const navEl = document.querySelector('[data-nav]');
    const desktopQuery = window.matchMedia('(min-width: 861px) and (pointer: fine)');
    const dur = (s) => (reduce ? 0 : s);
    const rad = (deg) => (deg * Math.PI) / 180;

    let desktop = false, open = false, active = -1, thumbY = 0, geo = null;
    let openTimer = 0, closeTimer = 0, openedAt = 0, openScroll = 0;
    let dragging = false, dragged = false, startY = 0, startThumb = 0;

    const track = () => {
      const top = navEl.offsetHeight + 10;
      return { top, range: Math.max(0, window.innerHeight - top - 10 - thumb.offsetHeight) };
    };

    // Fan geometry: a gentle arc around a pivot far off the right edge. Each card leaves a strip of
    // its upper edge uncovered, wide enough for its label; labels turn with their card, never past it.
    const geometry = () => {
      const t = thumb.getBoundingClientRect();
      const tc = { x: t.left + t.width / 2, y: t.top + t.height / 2 };
      const vw = root.clientWidth, vh = window.innerHeight;
      const step = (from, to) => cards.map((_, i) => from + ((to - from) * i) / (cards.length - 1));
      if (desktop) {
        // Centred on the thumb when it can be. The inner ends stop short of the thumb, including the
        // corners of the outermost (most rotated) cards, so the thumb stays clickable at every scroll position.
        const cw = 184, ch = 124, reach = 600, span = 13;
        const inset = t.width + 10 + (reach - cw) * (1 - Math.cos(rad(span))) + (ch / 2) * Math.sin(rad(span));
        const half = reach * Math.sin(rad(span)) + ch / 2 + 8;
        const lo = navEl.offsetHeight + half, hi = vh - half;
        const py = lo > hi ? vh / 2 : Math.min(Math.max(tc.y, lo), hi);
        return { px: vw - inset + reach - cw, py, cw, ch, gap: reach - cw, angles: step(span, -span), tc };
      }
      // Touch: the fan rises from just above the thumb in the bottom-right corner.
      const cw = 170, ch = 112, reach = 560, inset = 22;
      return { px: vw - inset + reach - cw, py: t.top - ch / 2 - 12, cw, ch, gap: reach - cw, angles: step(26, 0), tc };
    };
    // Rotate the card about its pivot end, then push it out along its own axis.
    const fanned = (i, extra = 0) => {
      const a = rad(geo.angles[i]), r = geo.gap + extra;
      return { x: -r * Math.cos(a), y: -r * Math.sin(a), rotation: geo.angles[i] };
    };
    const collapsed = (tc) => ({ x: tc.x - geo.px + (0.2 * geo.cw) / 2, y: tc.y - geo.py, rotation: 0, scale: 0.2 });
    const rest = (i) => fanned(i, i === active ? 14 : 0);

    const openFan = (focusActive) => {
      clearTimeout(closeTimer);
      if (open) return;
      open = true;
      openedAt = performance.now();
      openScroll = window.scrollY;
      geo = geometry();
      bar.setAttribute('data-open', '');
      thumb.setAttribute('aria-expanded', 'true');
      cards.forEach((c, i) => {
        Object.assign(c.style, { width: `${geo.cw}px`, height: `${geo.ch}px`, left: `${geo.px - geo.cw}px`, top: `${geo.py - geo.ch / 2}px` });
        const delay = reduce ? 0 : i * 0.035;
        gsap.fromTo(c, { ...collapsed(geo.tc), autoAlpha: 0, transformOrigin: '100% 50%' },
          { ...rest(i), scale: 1, autoAlpha: 1, duration: dur(0.55), delay, ease: 'expo.out', overwrite: true });
      });
      // Cards are hidden until their tween's first frame; focus once they can take it.
      if (focusActive) gsap.delayedCall(0.05, () => cards[Math.max(active, 0)].focus());
    };

    const closeFan = (focusThumb) => {
      clearTimeout(openTimer);
      if (!open) return;
      open = false;
      bar.removeAttribute('data-open');
      thumb.setAttribute('aria-expanded', 'false');
      const t = thumb.getBoundingClientRect();
      const tc = { x: t.left + t.width / 2, y: t.top + t.height / 2 };
      cards.forEach((c) => {
        gsap.to(c, { ...collapsed(tc), autoAlpha: 0, duration: dur(0.28), ease: 'power2.in', overwrite: true });
      });
      if (focusThumb) thumb.focus();
    };

    const setActive = (i) => {
      const first = active < 0;
      active = i;
      cards.forEach((c, j) => (j === i ? c.setAttribute('aria-current', 'location') : c.removeAttribute('aria-current')));
      const swap = () => {
        facePip.setAttribute('href', `#pip-${cards[i].dataset.suit}`);
        face.classList.toggle('is-red', cards[i].classList.contains('dcard--red'));
      };
      // The top card of the thumb turns over to the new section's suit.
      if (first || reduce) swap();
      else gsap.timeline().to(face, { scaleX: 0, duration: 0.12, ease: 'power1.in' }).call(swap).to(face, { scaleX: 1, duration: 0.18, ease: 'power1.out' });
      if (open) cards.forEach((c, j) => gsap.to(c, { ...rest(j), duration: dur(0.3), ease: 'power3.out' }));
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      const max = root.scrollHeight - window.innerHeight;
      if (desktop) {
        const { top, range } = track();
        thumbY = top + (max > 0 ? window.scrollY / max : 0) * range;
        thumb.style.transform = `translate3d(0, ${thumbY}px, 0)`;
      }
      // Active section: the last one whose top has crossed 40% of the viewport.
      const line = window.innerHeight * 0.4;
      let next = 0;
      targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) next = i; });
      if (next !== active) setActive(next);
      if (!desktop && open && Math.abs(window.scrollY - openScroll) > 40) closeFan(false);
    };
    const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

    const applyMode = () => {
      closeFan(false);
      desktop = desktopQuery.matches;
      root.classList.toggle('deckbar-on', desktop);
      thumb.style.transform = '';
      update();
    };

    // Desktop: hovering the deck fans it out.
    bar.addEventListener('pointerenter', (e) => {
      if (!desktop || e.pointerType !== 'mouse' || dragging) return;
      clearTimeout(closeTimer);
      openTimer = setTimeout(() => openFan(false), 90);
    });
    bar.addEventListener('pointerleave', () => {
      if (!desktop || dragging) return;
      clearTimeout(openTimer);
      closeTimer = setTimeout(() => closeFan(false), 260);
    });

    // Click or keyboard toggles; a hover-opened fan ignores the click that follows it.
    thumb.addEventListener('click', (e) => {
      if (dragged) return;
      if (open && desktop && performance.now() - openedAt < 600) return;
      if (open) closeFan(false); else openFan(e.detail === 0);
    });

    // Desktop: drag the deck like a scrollbar thumb.
    thumb.addEventListener('pointerdown', (e) => {
      if (!desktop || e.button !== 0) return;
      dragging = true; dragged = false; startY = e.clientY; startThumb = thumbY;
      thumb.setPointerCapture(e.pointerId);
    });
    thumb.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      if (!dragged && Math.abs(dy) < 4) return;
      if (!dragged) { dragged = true; closeFan(false); }
      const { top, range } = track();
      const y = Math.min(Math.max(startThumb + dy, top), top + range);
      const max = root.scrollHeight - window.innerHeight;
      window.scrollTo({ top: range > 0 ? ((y - top) / range) * max : 0, behavior: 'instant' });
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      // The click that may follow a drag is swallowed above; clear the flag once it has had its chance.
      if (dragged) setTimeout(() => { dragged = false; }, 0);
      if (thumb.hasPointerCapture(e.pointerId)) thumb.releasePointerCapture(e.pointerId);
    };
    thumb.addEventListener('pointerup', endDrag);
    thumb.addEventListener('pointercancel', endDrag);

    cards.forEach((c, i) => {
      const out = () => { if (open) gsap.to(c, { ...fanned(i, 24), duration: dur(0.25), ease: 'power3.out' }); };
      const back = () => { if (open) gsap.to(c, { ...rest(i), duration: dur(0.3), ease: 'power3.out' }); };
      c.addEventListener('pointerenter', out);
      c.addEventListener('pointerleave', back);
      c.addEventListener('focus', out);
      c.addEventListener('blur', back);
      c.addEventListener('click', () => closeFan(false));
    });
    scrim.addEventListener('click', () => closeFan(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) closeFan(true); });
    bar.addEventListener('focusout', (e) => { if (open && !bar.contains(e.relatedTarget)) closeFan(false); });

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', () => { closeFan(false); schedule(); });
    ScrollTrigger.addEventListener('refresh', schedule);
    desktopQuery.addEventListener('change', applyMode);
    root.classList.add('deckbar-ready');
    applyMode();
  }

  // Theme: the head script applies the saved choice, else the system's; this keeps it in sync.
  function theme(reduce) {
    const root = document.documentElement;
    const toggle = document.querySelector('[data-theme-toggle]');
    const meta = document.querySelector('meta[name="theme-color"]');
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const key = 'ldb-theme'; // also read by the head script in index.html
    const saved = () => {
      try {
        const v = localStorage.getItem(key);
        return v === 'dark' || v === 'light' ? v : null;
      } catch { return null; }
    };
    const apply = (t) => {
      root.dataset.theme = t;
      toggle?.setAttribute('aria-pressed', String(t === 'dark'));
      meta?.setAttribute('content', getComputedStyle(root).getPropertyValue('--paper').trim());
    };
    apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
    // A choice made on this page wins over the system even when storage is blocked.
    let picked = false;
    system.addEventListener('change', (e) => { if (!picked && !saved()) apply(e.matches ? 'dark' : 'light'); });
    toggle?.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      picked = true;
      try { localStorage.setItem(key, next); } catch { /* storage blocked: the choice lasts this visit */ }
      if (reduce || !document.startViewTransition) apply(next);
      else document.startViewTransition(() => apply(next));
    });
  }

  // Suit dust: moving the pointer (or a finger) over the hero shakes small pips loose.
  function suitDust(root) {
    const canvas = root.querySelector('[data-dust]');
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const css = getComputedStyle(document.documentElement);
    const color = (name) => css.getPropertyValue(name).trim();
    const pathOf = (id) => {
      const p = new Path2D();
      for (const el of document.getElementById(id).children) {
        if (el.tagName === 'circle') {
          const cx = +el.getAttribute('cx'), cy = +el.getAttribute('cy'), r = +el.getAttribute('r');
          p.moveTo(cx + r, cy);
          p.arc(cx, cy, r, 0, Math.PI * 2);
        } else {
          p.addPath(new Path2D(el.getAttribute('d')));
        }
      }
      return p;
    };
    const suits = [
      { path: pathOf('pip-spade'), token: '--ink' },
      { path: pathOf('pip-heart'), token: '--pip' },
      { path: pathOf('pip-club'), token: '--deck-ink' },
      { path: pathOf('pip-diamond'), token: '--pip' },
    ];
    let edge;
    // Colours follow the theme: read them again whenever it changes.
    const paint = () => {
      for (const s of suits) s.fill = color(s.token);
      edge = color('--card');
    };
    paint();
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const MAX = 240;
    const parts = [];
    let raf = 0, prev = 0, dpr = 1, lastX = null, lastY = null;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(root.clientWidth * dpr);
      canvas.height = Math.round(root.clientHeight * dpr);
    };
    new ResizeObserver(resize).observe(root);
    resize();

    const add = (x, y, vx, vy) => {
      parts.push({
        x, y, vx, vy,
        r: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.008,
        f: Math.random() * Math.PI * 2, vf: (0.004 + Math.random() * 0.008) * (Math.random() < 0.5 ? -1 : 1),
        size: 8 + Math.random() * 9, age: 0, life: 900 + Math.random() * 800,
        suit: suits[(Math.random() * suits.length) | 0],
      });
      if (parts.length > MAX) parts.shift();
      if (!raf) { prev = performance.now(); raf = requestAnimationFrame(tick); }
    };

    const tick = (now) => {
      const dt = Math.min(now - prev, 34);
      prev = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const drag = Math.pow(0.985, dt / 16);
      // A thin card-stock edge keeps every pip readable on paper and on the blue backs.
      ctx.lineWidth = 18;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = edge;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.age += dt;
        if (p.age >= p.life) { parts.splice(i, 1); continue; }
        p.vx *= drag;
        p.vy = p.vy * drag + 0.00035 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        p.f += p.vf * dt;
        const fade = 1 - p.age / p.life;
        const k = (p.size / 100) * (0.55 + 0.45 * Math.min(1, p.age / 140)) * dpr;
        const flip = Math.cos(p.f);
        const cos = Math.cos(p.r) * k, sin = Math.sin(p.r) * k;
        // Rotate in the plane, then squash along x as the pip spins edge-on, like a falling card.
        ctx.setTransform(cos * flip, sin * flip, -sin, cos, p.x * dpr, p.y * dpr);
        ctx.translate(-50, -50);
        ctx.globalAlpha = Math.min(1, fade * 1.6) * 0.95;
        ctx.stroke(p.suit.path);
        ctx.fillStyle = p.suit.fill;
        ctx.fill(p.suit.path);
      }
      raf = parts.length ? requestAnimationFrame(tick) : 0;
      if (!raf) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const local = (cx, cy) => {
      const r = root.getBoundingClientRect();
      return [cx - r.left, cy - r.top];
    };
    const trail = (cx, cy) => {
      const [x, y] = local(cx, cy);
      if (lastX === null) { lastX = x; lastY = y; return; }
      const dx = x - lastX, dy = y - lastY, dist = Math.hypot(dx, dy);
      if (dist < 7) return;
      lastX = x; lastY = y;
      const n = Math.min(4, 1 + Math.floor(dist / 18));
      for (let i = 0; i < n; i++) {
        add(x, y, dx * 0.004 + (Math.random() - 0.5) * 0.08, dy * 0.004 + (Math.random() - 0.5) * 0.08 - 0.03);
      }
    };
    const reset = () => { lastX = lastY = null; };

    root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') trail(e.clientX, e.clientY); });
    root.addEventListener('pointerleave', reset);
    root.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) trail(t.clientX, t.clientY); }, { passive: true });
    root.addEventListener('touchend', reset, { passive: true });
    // A click or tap throws a small burst.
    root.addEventListener('click', (e) => {
      const [x, y] = local(e.clientX, e.clientY);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + Math.random() * 0.4;
        const v = 0.14 + Math.random() * 0.2;
        add(x, y, Math.cos(a) * v, Math.sin(a) * v - 0.05);
      }
    });
  }
})();
