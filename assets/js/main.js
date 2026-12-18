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
  const pose = { x:0, y:0, roll:0, chapter:0, clock:0, reveal:0, spread:0 };
  let entrance = !location.hash && !reduced.matches && stage?.classList.contains('live');
  let arrived;
  const paint = new CustomEvent('pose', { detail:pose });
  const request = () => {
    if (visible && !document.hidden && !raf) raf = requestAnimationFrame(frame);
  };
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min(64, now - last);
    const automatic = !paused && !pointer;
    if (automatic && dt < 30 && !entrance && Math.abs(goal-chapter) < .001) return request();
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
    // Let the same gesture assemble the knot on arrival and unthread each
    // chapter in either direction. Only scroll changes the project itself.
    if (entrance && (paused || pointer || goal > 0)) entrance = false;
    if (entrance) arrived ??= now;
    const opening = entrance ? 1 - clamp((now - arrived) / 1150) : 0;
    if (!opening) entrance = false;
    const turn = reduced.matches ? 0 : Math.sin(chapter * Math.PI);
    pose.spread = Math.max(opening * opening * (3 - 2 * opening), clamp(1.35 * turn * turn - .1));
    pose.roll = 1.12 * turn - opening * 1.45 + .11 * Math.sin(clock * .5);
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
      const f = clamp((pos - top) / (innerHeight * (compact.matches ? .4 : .73)) + 1);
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

    // A short wake of facets when turning the glass. Reuse a bounded pool;
    // the compositor finishes the wake without keeping a frame loop alive.
    const wake = document.createElement('div');
    wake.className = 'splinters';
    wake.setAttribute('aria-hidden','true');
    canvas.after(wake);
    let cursor = 0, previous;
    function scatter(e) {
      if (paused || reduced.matches || (!pointer && e.pointerType !== 'mouse')) return;
      if (previous && Math.hypot(e.clientX-previous.clientX, e.clientY-previous.clientY) < 14) return;
      previous = e;
      let shard = wake.children[cursor];
      if (!shard) {
        shard = document.createElement('i');
        wake.append(shard);
      }
      cursor = (cursor+1) % 18;
      const a = cursor * 2.4;
      const origin = `translate(${e.offsetX}px,${e.offsetY}px) rotate(${a}rad)`;
      shard.getAnimations().forEach(anim => anim.cancel());
      shard.animate([
        {transform:origin,opacity:1},
        {transform:`${origin} translateY(${pointer ? 88 : 46}px) rotate(2rad) scale(.1)`,opacity:0}
      ], {duration:640,easing:'cubic-bezier(.15,.55,.44,1)'});
    }
    canvas.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointer = e;
      yaw += aimY; pitch += aimX;
      drift = aimX = aimY = 0;
      request();
    };
    canvas.onpointermove = e => {
      scatter(e);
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
      const land = gsap.timeline({defaults:{ease:'power3.out'}});
      land.from('.hero h1 span,.hero h1 em,.hero h1 b', {
        rotationX:-92, transformPerspective:760, transformOrigin:'50% 100%',
        yPercent:30, opacity:0, stagger:.09, duration:.75, clearProps:'transform,opacity,transformOrigin'
      }).from('.role,.intro,.hero__actions', {
        clipPath:'inset(0 100% 0 0)', stagger:.075, duration:.58, clearProps:'clipPath'
      },.22).from('.palette button', {
        x:i=>(2.5-i)*25, scale:.4, opacity:0, stagger:.045, duration:.48, clearProps:'transform,opacity'
      },.36);

      for (const article of chapters) {
        const title = article.querySelector('h2');
        gsap.from(title, {
          transformPerspective:640,transformOrigin:'left bottom',rotationX:-83,rotationZ:-6,
          scrollTrigger:{trigger:article,start:'top 96%',end:'top 64%',scrub:.2}
        });
      }

      // The centre of the pile follows the actual grid at every breakpoint.
      const stack = $('.stack');
      const tiles = [...stack.children];
      gsap.timeline({
        scrollTrigger:{trigger:stack,start:'top 94%',end:'top 55%',scrub:.32,invalidateOnRefresh:true}
      }).fromTo(tiles, {
        x:(_,el)=>(stack.clientWidth-el.offsetWidth)/2-el.offsetLeft,
        y:(_,el)=>-el.offsetTop,
        rotation:i=>(i-4)*5,scale:.74,rotationX:180,transformPerspective:900
      }, {
        x:0,y:0,rotation:0,scale:1,rotationX:0,duration:1,stagger:.07,ease:'power2.inOut'
      });
    }

    const arrival = trigger => gsap.timeline({
      scrollTrigger:{trigger,start:'top 95%',toggleActions:'play none none reset'}
    });
    const flow = $('.flow');
    if (flow) {
      const route = arrival(flow);
      for (const step of flow.children) {
        route.from(step, {opacity:.15,x:12,duration:.26})
          .from(step, {'--trace':0,duration:.21,ease:'none'},'-=.08');
      }
      const list = $('.demo__list');
      arrival(list).from(list.children, {
        y:i=>-i*36,rotation:i=>(i-2)*5,opacity:0,stagger:.13,duration:.6,ease:'power3.out'
      });
      const terminal = $('.demo--term');
      const typing = arrival(terminal);
      for (const line of terminal.querySelectorAll('[data-step]')) {
        typing.from(line,{clipPath:'inset(0 100% 0 0)',ease:'steps(30)',duration:.51});
      }
    }
    const route = $('.route');
    if (route) {
      const sync = arrival(route);
      for (const hop of route.children) {
        sync.from(hop,{opacity:.12,y:14,duration:.32});
        const wire = hop.querySelector('.wire');
        if (wire) sync.from(wire,{'--trace':0,duration:.28,ease:'none'});
      }
    }
    const contact = $('.contact');
    arrival(contact)
      .fromTo('.contact h2 svg',{rotation:-150,scale:.4},{rotation:90,scale:1,duration:.72,ease:'power3.out'})
      .from('.mail',{clipPath:'inset(0 100% -40% 0)',duration:.62,ease:'power2.out'},.08)
      .fromTo('.social a',{x:i=>i ? -48 : 48,opacity:0},{x:0,opacity:1,duration:.46},.32);
    for (const shot of document.querySelectorAll('.shot')) {
      gsap.from(shot,{rotation:-9,rotationY:36,transformPerspective:1100,scale:.8,y:54,ease:'power2.out',
        scrollTrigger:{trigger:shot,start:'top 96%',end:'top 48%',scrub:.3}});
    }
  });
})();
