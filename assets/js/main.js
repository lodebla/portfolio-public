// Content is fully visible without this file. Motion only adds the reveal.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = document.querySelector('[data-hero]');

  const nav = document.querySelector('[data-nav]');
  const onScroll = () => nav.toggleAttribute('data-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const $ = sel => document.querySelector(sel);
  const copy = $('.copy');
  let feedback;
  copy.onclick = async () => {
    const address = $('.mail .fcard__detail');
    try {
      await navigator.clipboard.writeText(address.textContent);
      copy.classList.add('ok');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(address);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    const en = document.documentElement.lang === 'en';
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

  deckMenu(reduceMotion);
  if (hero) handControls();

  // Highlight the nav link of the section in view. The links' fragment ids differ per language, so the
  // map and the observations are rebuilt whenever the language switch rewrites the page.
  let links = new Map();
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const link = links.get(e.target.id);
      if (link && e.isIntersecting) {
        links.forEach((l) => l.removeAttribute('aria-current'));
        link.setAttribute('aria-current', 'true');
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  const bindNav = () => {
    spy.disconnect();
    links = new Map([...document.querySelectorAll('.nav__links a')].map((a) => [a.hash.slice(1), a]));
    links.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });
  };
  bindNav();
  document.addEventListener('ldb:lang', bindNav);

  if (hero && !reduceMotion) suitDust(hero);

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  deckbar(reduceMotion);

  gsap.matchMedia().add({
    desktop: '(min-width: 861px) and (prefers-reduced-motion: no-preference)',
    mobile: '(max-width: 860px) and (prefers-reduced-motion: no-preference)',
    phone: '(max-width: 700px) and (prefers-reduced-motion: no-preference)',
  }, ({ conditions: { desktop, mobile, phone } }) => {
    if (!desktop && !mobile) return;
    // Each piece runs only on the page that has it (home, or a project page).
    if (hero) deal(mobile);
    tricks(mobile);
    if (document.querySelector('[data-deck]')) deck(mobile);
    if (!phone && document.querySelector('[data-fan]')) contactFan();
    routine(mobile);
  });

  // The engraved faces share one WebGL surface. The two outer cards always
  // lead to the neighbouring suits, even after rapid changes of direction.
  function handControls() {
    const hand = hero.querySelector('.hand');
    const card = hand.querySelector('.pcard');
    const die = card.querySelector('.die');
    const front = card.querySelector('.stock');
    const flanks = [...hand.querySelectorAll('.flank')];
    const picks = [...hero.querySelectorAll('[data-pick]')];
    const links = [...hero.querySelectorAll('[data-for]')];
    const pose = { x: -.15, y: -.22, suit: picks[0].dataset.pick };
    const draw = new CustomEvent('pose', { detail: pose });
    let index = 0, drag, moved = false, frame;
    const paint = () => {
      if (die.classList.contains('live')) die.dispatchEvent(draw);
      else die.style.transform = `perspective(500px) rotateX(${pose.x}rad) rotateY(${pose.y}rad)`;
    };
    const locate = n => (n + picks.length) % picks.length;
    const mark = (el, i) => {
      const suit = picks[i].dataset.pick;
      el.dataset.suit = suit;
      el.querySelectorAll('use').forEach(use => use.setAttribute('href', `#pip-${suit}`));
      el.querySelectorAll('.idx span').forEach(rank => { rank.textContent = picks[i].getAttribute('aria-label')[0].toUpperCase(); });
    };
    function select(i, direction) {
      if (index === i && card.ariaPressed !== 'true') return;
      index = i;
      cancelAnimationFrame(frame);
      card.ariaPressed = 'false';
      const label = picks[i].getAttribute('aria-label');
      mark(front, i);
      front.querySelector('.engraving').textContent = label;
      flanks.forEach(el => mark(el, locate(i + Number(el.dataset.stepCard))));
      picks.forEach((p, j) => { p.ariaPressed = String(i === j); links[j].hidden = i !== j; });
      pose.suit = picks[i].dataset.pick;
      pose.x = -.15; pose.y = -.22;
      paint();
      if (reduceMotion || !window.gsap) return;
      gsap.fromTo(front, { rotationY: direction * -78, xPercent: 24 * direction, yPercent: -9, '--shine': '115%' },
        { rotationY: 0, xPercent: 0, yPercent: 0, '--shine': '-45%', duration: .62, ease: 'power3.out',
          overwrite: true, onComplete: () => front.style.removeProperty('--shine') });
      gsap.fromTo(hand.querySelectorAll('.flank .stock'), { yPercent: 8, rotation: -6 * direction },
        { yPercent: 0, rotation: 0, duration: .58, ease: 'power3.out', overwrite: true });
    }
    flanks.forEach(el => el.onclick = () => {
      const delta = Number(el.dataset.stepCard);
      select(locate(index + delta), delta);
    });
    picks.forEach((p, i) => p.onclick = () => select(i, i > index ? 1 : -1));
    card.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      cancelAnimationFrame(frame);
      moved = false;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pitch: pose.x, yaw: pose.y, unit: 5 / card.offsetWidth };
      card.setPointerCapture(e.pointerId);
    };
    card.onpointermove = e => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      if (card.ariaPressed === 'true') card.ariaPressed = 'false';
      pose.y = drag.yaw - dx * drag.unit;
      pose.x = drag.pitch + dy * drag.unit;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    };
    card.onlostpointercapture = () => { drag = null; };
    card.onclick = e => {
      if (e.detail && moved) return;
      card.ariaPressed = String(card.ariaPressed !== 'true');
    };
    card.onkeydown = e => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)) return;
      e.preventDefault();
      card.ariaPressed = 'false';
      if (e.key === 'Home') { pose.x = -.15; pose.y = -.22; }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') pose.y += e.key === 'ArrowLeft' ? .35 : -.35;
      else pose.x += e.key === 'ArrowUp' ? -.35 : .35;
      paint();
    };
    if (!reduceMotion) {
      hand.addEventListener('pointermove', e => {
        if (drag || e.pointerType !== 'mouse') return;
        const box = hand.getBoundingClientRect();
        const u = (e.clientX - box.left) / box.width - .5;
        const v = (e.clientY - box.top) / box.height - .5;
        hand.style.setProperty('--pitch', `${-v * 12}deg`);
        hand.style.setProperty('--yaw', `${u * 10}deg`);
        hand.style.setProperty('--shine', `${50 - u * 150}%`);
      });
      hand.onpointerleave = () => {
        hand.style.removeProperty('--pitch'); hand.style.removeProperty('--yaw'); hand.style.removeProperty('--shine');
      };
    }
    paint();
    hero.classList.add('interactive');
  }

  function deal(mobile) {
    const hand = hero.querySelector('.hand');
    const cards = hand.querySelectorAll('.slot');
    const stock = hand.querySelectorAll('.recess .back, .flank');
    // Deal on arrival, then draw the middle card back through the fan on exit.
    gsap.from(cards, { rotation: -7, xPercent: -10, yPercent: 12, duration: 1.05, ease: 'expo.out', stagger: .045 });
    hand.querySelector('.pcard').animate([{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0)' }], { duration: 1080, easing: 'cubic-bezier(.16,1,.3,1)' });
    gsap.from('.hero__name > *', { yPercent: 32, rotation: -3, clipPath: 'inset(0 0 90% 0)', duration: .95, stagger: .09, ease: 'power3.out', clearProps: 'all' });
    gsap.timeline({ scrollTrigger: { trigger: hand, start: mobile ? 'center 44%' : 'center 43%', end: 'bottom top', scrub: .35 } })
      .to(stock, { xPercent: i => (i < 2 ? -1 : 1) * 55, yPercent: 28, duration: 1, ease: 'power1.inOut' }, 0)
      .to(hand.querySelector('.chosen'), { rotationY: 180, duration: .8, ease: 'power1.inOut' }, 0);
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
        scrollTrigger: { trigger: trick, start: 'top 85%', end: mobile ? 'top 38%' : 'top 35%', scrub: 0.5 },
      })
        .fromTo(face,
          { xPercent: mobile ? 0 : mirrored ? -46 : 46, rotation: mobile ? 3 : mirrored ? 10 : -10, y: mobile ? 36 : 52, rotationY: mobile ? 0 : 42, transformPerspective: 1100 },
          { xPercent: 0, rotation: 0, rotationY: 0, y: 0, duration: 1, ease: 'power2.out' })
        .fromTo(curtain, { clipPath: closed }, { clipPath: 'inset(0% 0% 0% 0% round 12px)', duration: 1 }, 0.15);

      const steps = trick.querySelectorAll('[data-step]');
      const reveal = gsap.timeline({ scrollTrigger: { trigger: steps[0], start: 'top 88%', once: true } });
      if (face.querySelector('.demo--term')) {
        reveal.from(steps, { clipPath: 'inset(0 100% 0 0)', ease: 'steps(24)', duration: .72, stagger: .76 });
      } else if (face.querySelector('.flow')) {
        reveal.from(steps, { opacity: 0, x: -18, duration: .55, ease: 'power3.out', stagger: .26 });
      } else {
        reveal.from(steps, { y: i => -36*i, rotation: i => i*4, opacity: 0, duration: .68, ease: 'power3.out', stagger: .115 });
      }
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

  // 6. Deck scrollbar. Touch: a small deck sits bottom-right and fans out. Desktop: the same section
  //    cards are tucked behind the right edge where their sections begin, the current one face up; the
  //    small deck is the scroll thumb, follows the scroll continuously and rides over them. A tucked
  //    card is drawn out on hover (CSS) and jumps to its section when clicked.
  function deckbar(reduce) {
    const bar = document.querySelector('[data-deckbar]');
    if (!bar) return;
    const root = document.documentElement;
    const fan = bar.querySelector('.deckbar__fan');
    const thumb = bar.querySelector('.deckbar__thumb');
    const face = thumb.querySelector('.mini--face');
    const facePip = face.querySelector('use');
    const scrim = bar.querySelector('[data-deckbar-scrim]');
    const desktopQuery = window.matchMedia('(min-width: 861px) and (pointer: fine)');
    const dur = (s) => (reduce ? 0 : s);
    const rad = (deg) => (deg * Math.PI) / 180;
    // Cards in flight between the rail and the thumb ride a layer that follows the thumb, above the rail.
    const fx = document.createElement('div');
    fx.className = 'deckbar__fx';
    fx.setAttribute('aria-hidden', 'true');
    bar.append(fx);
    let swap = null;

    let cards = [], targets = [], starts = [], ys = [], knots = { scroll: [0], y: [0] };
    let desktop = false, open = false, active = -1, geo = null, fanTop = 0, thumbY = 0;
    let openTimer = 0, closeTimer = 0, openScroll = 0;
    let dragging = false, dragged = false, startY = 0, startThumb = 0;

    // The cards' fragment ids differ per language, so they are re-read after the switch rewrites them.
    const bind = () => {
      cards = [...fan.querySelectorAll('.dcard')];
      targets = cards.map((c) => document.querySelector(c.hash));
      place();
    };

    // Each card sits where its section starts along the page, so the gaps on the right edge are the
    // section lengths. If short sections squeeze the cards together, the whole column is compressed.
    const place = () => {
      if (!desktop || !cards.length) return;
      const span = Math.max(1, fan.clientHeight - cards[0].offsetHeight);
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      starts = targets.map((t) => (t ? t.getBoundingClientRect().top + window.scrollY - 80 : 0));
      ys = starts.map((s) => Math.min(1, Math.max(0, s / max)) * span);
      const gap = cards[0].offsetHeight + 4;
      for (let i = 1; i < ys.length; i++) if (ys[i] < ys[i - 1] + gap) ys[i] = ys[i - 1] + gap;
      if (ys[ys.length - 1] > span) {
        const k = span / ys[ys.length - 1];
        ys = ys.map((y) => y * k);
      }
      cards.forEach((c, i) => c.parentElement.style.setProperty('--y', `${Math.round(ys[i])}px`));
      // The thumb runs piecewise between the cards: level with a card exactly when its section starts,
      // at the bottom of the rail when the page ends.
      const scroll = [0], y = [0];
      starts.forEach((s, i) => {
        const at = Math.min(max, Math.max(0, s));
        if (at > scroll[scroll.length - 1]) { scroll.push(at); y.push(ys[i]); }
        else y[y.length - 1] = Math.max(y[y.length - 1], ys[i]);
      });
      if (scroll[scroll.length - 1] < max) { scroll.push(max); y.push(span); }
      knots = { scroll, y };
      fanTop = fan.offsetTop + (cards[0].offsetHeight - thumb.offsetHeight) / 2;
    };
    // Linear between the knots, clamped at both ends; read either way round for scrolling and dragging.
    const lerp = (xs, vs, x) => {
      if (x <= xs[0]) return vs[0];
      for (let i = 1; i < xs.length; i++) {
        if (x <= xs[i]) return xs[i] === xs[i - 1] ? vs[i] : vs[i - 1] + ((vs[i] - vs[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
      }
      return vs[vs.length - 1];
    };
    bind();

    // Exactly one card is face up: the current section's. The thumb's top card carries the same suit.
    const commit = () => {
      if (active < 0) return;
      cards.forEach((c, j) => {
        if (j === active) { c.setAttribute('data-face', ''); c.setAttribute('aria-current', 'location'); }
        else { c.removeAttribute('data-face'); c.removeAttribute('aria-current'); }
      });
      facePip.setAttribute('href', `#pip-${cards[active].dataset.suit}`);
      face.classList.toggle('is-red', cards[active].classList.contains('dcard--red'));
    };

    // Fan geometry (touch only): a gentle arc around a pivot far off the right edge. Each card leaves a
    // strip of its upper edge uncovered, wide enough for its label; labels turn with their card, never past it.
    const geometry = () => {
      const t = thumb.getBoundingClientRect();
      const tc = { x: t.left + t.width / 2, y: t.top + t.height / 2 };
      const vw = root.clientWidth;
      const step = (from, to) => cards.map((_, i) => from + ((to - from) * i) / (cards.length - 1));
      // The fan rises from just above the thumb in the bottom-right corner.
      // Keep about 50px of each label exposed as the deck gains sections.
      const cw = 170, ch = 112, inset = 22;
      const reach = Math.max(560, 110 * (cards.length - 1));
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

    // A loose card for the flights, sized like the thumb's top card; it shows its back when not face up.
    const flyer = (card, faceUp) => {
      const el = document.createElement('span');
      el.className = `dfly${card.classList.contains('dcard--red') ? ' is-red' : ''}`;
      el.innerHTML = `<span class="dfly__face"><svg><use href="#pip-${card.dataset.suit}"/></svg></span><span class="dfly__back"></span>`;
      gsap.set(el, { rotationY: faceUp ? 0 : 180, transformPerspective: 400 });
      return el;
    };
    // Where a rail card sits, in the thumb's own coordinates (the top card's centre is 22, 29).
    const railPos = (card) => {
      const r = card.getBoundingClientRect(), f = fx.getBoundingClientRect();
      return { x: r.left + r.width / 2 - (f.left + 22), y: r.top + r.height / 2 - (f.top + 29), scale: r.width / 30 };
    };
    // A swap still running when the next section is crossed ends at once, in its final state.
    const finishSwap = () => {
      if (!swap) return;
      const s = swap;
      swap = null;
      s.tl.kill();
      s.cleanup();
    };

    // Crossing a section, the section's card is drawn out of the rail onto the thumb, turning face up on
    // the way; the old top card is covered by it and slips beneath the deck.
    const setActive = (i) => {
      if (i === active) return;
      finishSwap();
      const from = active;
      active = i;
      if (from < 0 || reduce) { commit(); return; }
      // Touch: the small deck's top card just turns over to the new suit.
      if (!desktop) {
        gsap.timeline()
          .to(face, { scaleX: 0, duration: 0.12, ease: 'power1.in', overwrite: true })
          .call(commit)
          .to(face, { scaleX: 1, duration: 0.18, ease: 'power1.out' });
        return;
      }
      const card = cards[i];
      const p = railPos(card);
      const fly = flyer(card, false);
      const old = flyer(cards[from], true);
      fx.append(fly);
      thumb.prepend(old);
      card.style.visibility = 'hidden';
      face.style.opacity = '0';
      commit();
      const tl = gsap.timeline({ onComplete: finishSwap });
      swap = {
        tl,
        cleanup: () => {
          fly.remove(); old.remove();
          card.style.visibility = ''; card.style.opacity = ''; face.style.opacity = '';
        },
      };
      // One unbroken move: x, size and the turn ease in and out over the whole flight while y bows into a
      // shallow 8px arc, so nothing stops halfway.
      const D = 0.56;
      tl.fromTo(fly, { x: p.x, scale: p.scale }, { x: 0, scale: 1, rotationY: 0, duration: D, ease: 'power2.inOut' }, 0)
        .fromTo(fly, { y: p.y }, { y: p.y / 2 - 8, duration: D / 2, ease: 'sine.out' }, 0)
        .to(fly, { y: 0, duration: D / 2, ease: 'sine.in' }, D / 2)
        // The section card comes back into the rail, face up, as its double leaves the spot.
        .add(() => { card.style.visibility = ''; }, D * 0.45)
        .fromTo(card, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out', immediateRender: false }, D * 0.45)
        // The old top card stays put until it is covered, then slips beneath the deck.
        .set(old, { zIndex: 0 }, D - 0.08)
        .to(old, { x: 3, y: 3, autoAlpha: 0, duration: 0.2, ease: 'power1.out' }, D - 0.08);
      gsap.set(old, { zIndex: 1 });
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      // Active section: on desktop the last card the thumb has reached, read from the same offsets the
      // cards were placed with, so the face always agrees with where the cards sit; on touch, the
      // section past 40% of the screen.
      let next = 0;
      if (desktop && starts.length) {
        thumbY = lerp(knots.scroll, knots.y, window.scrollY);
        thumb.style.transform = fx.style.transform = `translate3d(0, ${fanTop + thumbY}px, 0)`;
        // A last section too short to reach the top is current once the page ends.
        const max = root.scrollHeight - window.innerHeight;
        const reached = window.scrollY + 80;
        starts.forEach((s, i) => { if (Math.min(s, max) <= reached) next = i; });
      } else {
        const line = window.innerHeight * 0.4;
        targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) next = i; });
      }
      if (next !== active) setActive(next);
      if (!desktop && open && Math.abs(window.scrollY - openScroll) > 40) closeFan(false);
    };
    const schedule = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

    const applyMode = () => {
      closeFan(false);
      desktop = desktopQuery.matches;
      root.classList.toggle('deckbar-on', desktop);
      // The touch fan and the desktop rail are the same cards: drop the fan's inline geometry when the
      // rail takes over.
      cards.forEach((c) => {
        gsap.killTweensOf(c);
        gsap.set(c, { clearProps: 'all' });
      });
      finishSwap();
      thumb.style.transform = fx.style.transform = '';
      // On the rail the thumb is a pointer-only scroll handle; the cards are the keyboard's way in.
      thumb.tabIndex = desktop ? -1 : 0;
      if (desktop) thumb.setAttribute('aria-hidden', 'true'); else thumb.removeAttribute('aria-hidden');
      active = -1;
      place();
      update();
    };

    // Touch: hovering or focusing the deck opens the fan. Desktop never fans.
    bar.addEventListener('pointerenter', (e) => {
      if (desktop || e.pointerType !== 'mouse' || dragging) return;
      clearTimeout(closeTimer);
      openTimer = setTimeout(() => openFan(false), 90);
    });
    bar.addEventListener('pointerleave', () => {
      if (desktop || dragging) return;
      clearTimeout(openTimer);
      closeTimer = setTimeout(() => closeFan(false), 260);
    });

    // Touch: a tap on the thumb toggles the fan. Desktop: the thumb is only dragged.
    thumb.addEventListener('click', (e) => {
      if (dragged || desktop) return;
      if (open) closeFan(false); else openFan(e.detail === 0);
    });

    // Desktop: dragging the thumb scrubs the page along the same knots it follows.
    thumb.addEventListener('pointerdown', (e) => {
      if (!desktop || e.button !== 0) return;
      dragging = true; dragged = false; startY = e.clientY; startThumb = thumbY;
      thumb.setPointerCapture(e.pointerId);
    });
    thumb.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      if (!dragged && Math.abs(dy) < 4) return;
      dragged = true;
      window.scrollTo({ top: lerp(knots.y, knots.scroll, startThumb + dy), behavior: 'instant' });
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
    thumb.addEventListener('dragstart', (e) => e.preventDefault());

    cards.forEach((c, i) => {
      const out = () => { if (open) gsap.to(c, { ...fanned(i, 24), duration: dur(0.25), ease: 'power3.out' }); };
      const back = () => { if (open) gsap.to(c, { ...rest(i), duration: dur(0.3), ease: 'power3.out' }); };
      c.addEventListener('pointerenter', () => { if (!desktop) out(); });
      c.addEventListener('pointerleave', () => { if (!desktop) back(); });
      c.addEventListener('focus', () => { if (!desktop) out(); });
      c.addEventListener('blur', () => { if (!desktop) back(); });
      // The link's own jump takes the reader to its section; the touch fan closes behind it.
      c.addEventListener('click', () => { if (!desktop && open) closeFan(false); });
    });
    scrim.addEventListener('click', () => closeFan(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) closeFan(true); });
    bar.addEventListener('focusout', (e) => { if (open && !bar.contains(e.relatedTarget)) closeFan(false); });

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', () => { closeFan(false); place(); schedule(); });
    window.addEventListener('load', () => { place(); schedule(); });
    ScrollTrigger.addEventListener('refresh', () => { place(); schedule(); });
    desktopQuery.addEventListener('change', applyMode);
    // The language switch rewrites the sections' ids and hrefs, so the cards are read again and re-faced.
    document.addEventListener('ldb:lang', () => { bind(); commit(); schedule(); });
    root.classList.add('deckbar-ready');
    applyMode();
  }

  // Theme and deck back: the head script applies the saved choices before paint; this panel changes them.
  function deckMenu(reduce) {
    const root = document.documentElement;
    const wrap = document.querySelector('[data-deckmenu]');
    const toggle = wrap?.querySelector('[data-deckmenu-toggle]');
    const panel = wrap?.querySelector('[data-deckmenu-panel]');
    const meta = document.querySelector('meta[name="theme-color"]');
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    // Both keys are read by the head script in the pages.
    const themeKey = 'ldb-theme', backKey = 'ldb-deck-back';
    const backs = ['graffa', 'rosa', 'cerchio', 'napoletana', 'zanne', 'polvere'];
    const themeChoices = [...document.querySelectorAll('[data-theme-choice]')];
    const backChoices = [...document.querySelectorAll('[data-back-choice]')];

    const savedTheme = () => {
      try {
        const v = localStorage.getItem(themeKey);
        return v === 'dark' || v === 'light' ? v : null;
      } catch { return null; }
    };
    const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked: the choice lasts this visit */ } };

    const applyTheme = (t) => {
      root.dataset.theme = t;
      meta?.setAttribute('content', getComputedStyle(root).getPropertyValue('--paper').trim());
      for (const r of themeChoices) r.checked = r.value === t;
    };
    const applyBack = (b) => {
      root.dataset.back = backs.includes(b) ? b : 'graffa';
      for (const r of backChoices) r.checked = r.value === root.dataset.back;
    };

    applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');
    applyBack(root.dataset.back);

    // A choice made on this page wins over the system even when storage is blocked.
    let picked = false;
    system.addEventListener('change', (e) => { if (!picked && !savedTheme()) applyTheme(e.matches ? 'dark' : 'light'); });

    for (const r of themeChoices) {
      r.addEventListener('change', () => {
        if (!r.checked) return;
        picked = true;
        keep(themeKey, r.value);
        if (reduce || !document.startViewTransition) applyTheme(r.value);
        else document.startViewTransition(() => applyTheme(r.value));
      });
    }
    for (const r of backChoices) {
      r.addEventListener('change', () => {
        if (!r.checked) return;
        keep(backKey, r.value);
        applyBack(r.value);
      });
    }

    if (!wrap || !toggle || !panel) return;
    const setOpen = (open) => {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => setOpen(panel.hidden));
    document.addEventListener('pointerdown', (e) => {
      if (!panel.hidden && !wrap.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) { setOpen(false); toggle.focus(); }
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
