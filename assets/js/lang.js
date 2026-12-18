// Language switch. The Italian and English pages share one structure, so instead of navigating the switch
// fetches the other page and swaps its words in place: the reader keeps their spot and the URL follows.
// On screen the old words blow away as dust and the new ones settle out of it (WebGL points).
// No JS: the link opens the other page. Reduced motion: the words cross-fade. Any mismatch: plain navigation.
(() => {
  const link = document.querySelector('[data-lang-switch]');
  if (!link || !window.fetch || !window.DOMParser) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  // Both languages share one favicon; browsers re-resolve it whenever the URL changes, so it is made absolute.
  const icon = document.head.querySelector('link[rel="icon"]');
  if (icon) icon.setAttribute('href', icon.href);

  // ---------- The other page ----------
  const pages = new Map();
  const load = (url) => {
    const key = url.split('#')[0];
    if (!pages.has(key)) {
      const page = fetch(key)
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); })
        .then((html) => new DOMParser().parseFromString(html, 'text/html'));
      page.catch(() => pages.delete(key));
      pages.set(key, page);
    }
    return pages.get(key);
  };

  // Walk both bodies in step and list what differs. Scripts are skipped, ScrollTrigger's pin wrapper is
  // looked through, and Cloudflare's email protection (decoded at runtime) is language-neutral.
  // Section ids are translated with the copy (#mago → #about), so they must travel with the hrefs that
  // point at them.
  const ATTRS = ['href', 'src', 'alt', 'aria-label', 'lang', 'hreflang', 'id'];
  const kids = (n) => {
    if (n.matches('[role="status"], .pcard, .flank')) return [];
    const out = [];
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out.push(c);
      else if (c.nodeType === 1 && !c.matches('script,.deckbar__fx,.dfly,a[href*="/cdn-cgi/content"]')) {
        out.push(c.classList.contains('pin-spacer') ? c.firstElementChild : c);
      }
    }
    return out;
  };
  const walk = (a, b, texts, attrs) => {
    if (b.nodeType === 1 && b.hasAttribute('data-cfemail')) return true;
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType === 3) { if (a.data !== b.data) texts.push([a, b.data]); return true; }
    if (a.localName !== b.localName) return false;
    for (const name of ATTRS) {
      const v = b.getAttribute(name);
      // Cloudflare's obfuscated links are rebuilt at runtime; leave them alone.
      if (v === null || v === a.getAttribute(name) || (name === 'href' && v.includes('/cdn-cgi/'))) continue;
      // Fragment hrefs point at ids that are translated too (#mago → #about). Symbols and other
      // non-link references keep their own href.
      if (name === 'href' && v[0] === '#' && a.localName !== 'a') continue;
      attrs.push([a, name, v]);
    }
    const ak = kids(a), bk = kids(b);
    if (ak.length !== bk.length) return false;
    for (let i = 0; i < ak.length; i++) if (!walk(ak[i], bk[i], texts, attrs)) return false;
    return true;
  };

  let here = location.pathname;
  const apply = (doc, texts, attrs, url, push) => {
    // The URL moves first: the copied relative hrefs and srcs are written for the new address.
    if (push) {
      const target = new URL(url);
      const translated = attrs.find(([el, key]) => key === 'id' && `#${el.id}` === target.hash);
      if (translated) target.hash = translated[2];
      history.pushState(null, '', target);
    }
    here = location.pathname;
    for (const [n, v] of texts) n.data = v;
    for (const [el, name, v] of attrs) el.setAttribute(name, v);
    document.documentElement.lang = doc.documentElement.lang;
    document.title = doc.title;
    for (const m of doc.head.querySelectorAll('meta[name="description"], meta[property^="og:"]')) {
      const sel = m.name ? `meta[name="${m.name}"]` : `meta[property="${m.getAttribute('property')}"]`;
      document.head.querySelector(sel)?.setAttribute('content', m.content);
    }
    // main.js re-reads the nav links and the deck's section cards, whose ids just changed.
    document.dispatchEvent(new CustomEvent('ldb:lang'));
  };
  const refresh = () => window.ScrollTrigger?.refresh();

  // ---------- Dust renderer ----------
  // Timings in ms. Each word leaves on a left-to-right sweep; the new one gathers on the same sweep.
  const SWEEP = 380, JITTER = 120, OUT = 650, IN_AT = 300, IN = 750, FADE = 200;
  const END = IN_AT + SWEEP + JITTER + IN;
  const VS = `
attribute vec2 a_pos; attribute vec4 a_col; attribute float a_kind;
uniform vec2 u_view; uniform float u_t; uniform float u_scroll; uniform float u_size;
varying vec4 v_col;
// Per-particle seeds from its position, so the CPU never rolls dice for tens of thousands of pixels.
float seed(float s) { return fract(sin(dot(mod(a_pos, 256.0), vec2(12.9898, 78.233)) + s * 17.31 + a_kind * 5.7) * 43758.5453); }
void main() {
  vec4 rnd = vec4(seed(1.0), seed(2.0), seed(3.0), seed(4.0));
  float pinned = step(1.5, a_kind);
  float arriving = mod(a_kind, 2.0);
  float delay = a_pos.x / u_view.x * ${SWEEP.toFixed(1)} + rnd.x * ${JITTER.toFixed(1)};
  // The gust shrinks with the screen, so dust drifts the same short way on a phone as on a desktop.
  vec2 drift = vec2(70.0 + 230.0 * rnd.y, -16.0 - 80.0 * rnd.z) * clamp(u_view.x / 1200.0, 0.45, 1.0);
  vec2 p = a_pos - vec2(0.0, u_scroll * (1.0 - pinned));
  float alpha; float size;
  if (arriving < 0.5) {
    float q = clamp((u_t - delay) / ${OUT.toFixed(1)}, 0.0, 1.0);
    float k = q * q;
    p += drift * k + vec2(0.0, sin(q * 5.0 + rnd.w * 6.2832) * 10.0 * q);
    alpha = 1.0 - smoothstep(0.25, 1.0, q);
    size = 1.0 - 0.35 * k;
  } else {
    float q = clamp((u_t - ${IN_AT.toFixed(1)} - delay) / ${IN.toFixed(1)}, 0.0, 1.0);
    float k = 1.0 - pow(1.0 - q, 3.0);
    p -= drift * (1.0 - k) + vec2(0.0, sin(q * 5.0 + rnd.w * 6.2832) * 10.0 * (1.0 - q));
    alpha = smoothstep(0.0, 0.45, q);
    size = 0.65 + 0.35 * k;
  }
  gl_Position = vec4(p.x / u_view.x * 2.0 - 1.0, 1.0 - p.y / u_view.y * 2.0, 0.0, 1.0);
  gl_PointSize = u_size * size;
  v_col = vec4(a_col.rgb, a_col.a * alpha);
}`;
  const FS = `
precision mediump float;
varying vec4 v_col;
void main() { if (v_col.a < 0.004) discard; gl_FragColor = vec4(v_col.rgb * v_col.a, v_col.a); }`;

  let gpu = null;
  const renderer = () => {
    if (gpu && !gpu.gl.isContextLost()) return gpu;
    const canvas = document.createElement('canvas');
    canvas.className = 'lang-dust';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const STRIDE = FLOATS * 4;
    [['a_pos', 2, 0], ['a_col', 4, 8], ['a_kind', 1, 24]].forEach(([name, size, offset]) => {
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE, offset);
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const u = (name) => gl.getUniformLocation(prog, name);
    gpu = { canvas, gl, view: u('u_view'), t: u('u_t'), scroll: u('u_scroll'), size: u('u_size'), count: 0 };
    return gpu;
  };

  // ---------- Text to pixels ----------
  // Words are redrawn on a 2x canvas at their laid-out boxes, with the element's own font, colour,
  // opacity, clipping and 2D rotation, then every lit pixel (1 per CSS px) becomes a particle.
  const R = 2;
  const meet = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  const insetOf = (v, r) => {
    if (!v.startsWith('inset(')) return null;
    const p = v.slice(6, -1).split(' round ')[0].trim().split(/\s+/);
    const [t, rt = t, b = t, l = rt] = p;
    const len = (s, size) => (s.endsWith('%') ? (parseFloat(s) / 100) * size : parseFloat(s));
    return [r.left + len(l, r.width), r.top + len(t, r.height), r.right - len(rt, r.width), r.bottom - len(b, r.height)];
  };
  const flat = (m) => m.is2D || [m.m13, m.m14, m.m23, m.m24, m.m31, m.m32, m.m34, m.m43].every((v) => Math.abs(v) < 1e-6);
  const cased = (s, tt) => (tt === 'uppercase' ? s.toUpperCase() : tt === 'lowercase' ? s.toLowerCase() : s);

  const blockOf = (node) => {
    for (let el = node.parentElement; el; el = el.parentElement) if (getComputedStyle(el).display !== 'inline') return el;
    return document.body;
  };

  // A particle is 7 floats: x, y, r, g, b, a, kind (0 leaving, 1 arriving, +2 if pinned to the viewport).
  const FLOATS = 7;
  const pool = () => ({ f: new Float32Array(FLOATS * 8192), n: 0 });
  const raster = (blocks, view, kind, out) => {
    const { W, H, ctx, cover } = view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W * R, H * R);
    const memo = new Map();
    let pinned = false;
    // What a text node inherits from its ancestors: opacity, clip box, rotation, scale, fixed position.
    const look = (el) => {
      if (memo.has(el)) return memo.get(el);
      const up = el.parentElement ? look(el.parentElement)
        : { alpha: 1, clip: [0, cover, W, H], angle: 0, scale: 1, flat: true, pinned: false };
      const cs = getComputedStyle(el);
      const info = { ...up, alpha: up.alpha * +cs.opacity };
      if (cs.position === 'fixed') { info.pinned = true; info.clip = [0, 0, W, H]; }
      if (cs.transform !== 'none') {
        const m = new DOMMatrixReadOnly(cs.transform);
        if (!flat(m)) info.flat = false;
        info.angle += Math.atan2(m.b, m.a);
        info.scale *= Math.hypot(m.a, m.b);
      }
      if (cs.rotate && cs.rotate !== 'none') {
        if (/^-?[\d.]+deg$/.test(cs.rotate)) info.angle += (parseFloat(cs.rotate) * Math.PI) / 180;
        else info.flat = false;
      }
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const r = el.getBoundingClientRect();
        info.clip = meet(info.clip, [r.left, r.top, r.right, r.bottom]);
      }
      if (cs.clipPath !== 'none') {
        const c = insetOf(cs.clipPath, el.getBoundingClientRect());
        info.clip = c ? meet(info.clip, c) : [0, 0, 0, 0];
      }
      memo.set(el, info);
      return info;
    };
    let bb, pad;
    const word = (text, rc, info) => {
      if (!rc.width || rc.bottom < 0 || rc.top > H || rc.right < 0 || rc.left > W) return;
      const m = ctx.measureText(text);
      if (!m.width) return;
      const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
      const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
      ctx.setTransform(R, 0, 0, R, 0, 0);
      ctx.translate(rc.left + rc.width / 2, rc.top + rc.height / 2);
      let sx = info.scale;
      if (info.angle) ctx.rotate(info.angle);
      else sx = rc.width / m.width;
      ctx.scale(sx, info.scale);
      ctx.fillText(text, -m.width / 2, (asc - desc) / 2);
      if (info.pinned) pinned = true;
      const [x0, y0, x1, y1] = info.clip;
      bb = [Math.min(bb[0], Math.max(x0, rc.left - pad)), Math.min(bb[1], Math.max(y0, rc.top - pad)),
        Math.max(bb[2], Math.min(x1, rc.right + pad)), Math.max(bb[3], Math.min(y1, rc.bottom + pad))];
    };
    const range = document.createRange();
    const regions = [];
    for (const block of blocks) {
      const br = block.getBoundingClientRect();
      if (br.bottom < 0 || br.top > H || br.right < 0 || br.left > W) continue;
      bb = [Infinity, Infinity, -Infinity, -Infinity];
      pinned = false;
      const tw = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (!n.data.trim()) continue;
        const el = n.parentElement;
        const info = look(el);
        const [x0, y0, x1, y1] = info.clip;
        if (!info.flat || info.alpha < 0.02 || x1 <= x0 || y1 <= y0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility !== 'visible') continue;
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        pad = parseFloat(cs.fontSize) * 0.3;
        if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
        ctx.fillStyle = cs.color;
        ctx.globalAlpha = info.alpha;
        ctx.save();
        ctx.setTransform(R, 0, 0, R, 0, 0);
        ctx.beginPath();
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
        ctx.clip();
        const re = /\S+/g;
        for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
          range.setStart(n, m.index);
          range.setEnd(n, m.index + m[0].length);
          const rects = range.getClientRects();
          if (rects.length === 1) { word(cased(m[0], cs.textTransform), rects[0], info); continue; }
          // A word broken across lines: place it letter by letter.
          for (let i = 0; i < m[0].length; i++) {
            range.setStart(n, m.index + i);
            range.setEnd(n, m.index + i + 1);
            const rc = range.getClientRects()[0];
            if (rc) word(cased(m[0][i], cs.textTransform), rc, info);
          }
        }
        ctx.restore();
      }
      if (bb[2] > bb[0] && bb[3] > bb[1]) regions.push([...bb, pinned ? 2 : 0]);
    }
    // Read back only the drawn regions, on the CSS-pixel grid, and light one particle per lit pixel.
    for (const [rx0, ry0, rx1, ry1, pin] of regions) {
      const sx = Math.max(0, Math.floor(rx0)), sy = Math.max(0, Math.floor(ry0));
      const sw = Math.min(W, Math.ceil(rx1)) - sx, sh = Math.min(H, Math.ceil(ry1)) - sy;
      if (sw <= 0 || sh <= 0) continue;
      const data = ctx.getImageData(sx * R, sy * R, sw * R, sh * R).data;
      const cw = sw * R, k = kind + pin;
      for (let y = 0; y < sh; y++) {
        for (let x = 0, i = y * R * cw * 4; x < sw; x++, i += R * 4) {
          const a = data[i + 3];
          if (a < 48) continue;
          if ((out.n + 1) * FLOATS > out.f.length) { const g = new Float32Array(out.f.length * 2); g.set(out.f); out.f = g; }
          const o = out.n++ * FLOATS, f = out.f;
          f[o] = sx + x; f[o + 1] = sy + y;
          f[o + 2] = data[i] / 255; f[o + 3] = data[i + 1] / 255; f[o + 4] = data[i + 2] / 255; f[o + 5] = a / 255;
          f[o + 6] = k;
        }
      }
    }
  };

  // Keep at most `budget` particles of a pool, spread evenly, compacting in place; returns the kept fraction.
  const thin = (p, budget) => {
    if (p.n <= budget) return 1;
    const keep = budget / p.n;
    let k = 0;
    for (let i = 0; i < p.n; i++) if (Math.random() < keep) p.f.copyWithin(k++ * FLOATS, i * FLOATS, (i + 1) * FLOATS);
    p.n = k;
    return keep;
  };

  // Size the dust canvas and the 2D scratch canvas to the viewport; done ahead, on hover or focus.
  let raster2d = null;
  const fit = (gpuR) => {
    const root = document.documentElement;
    const W = root.clientWidth, H = root.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { canvas } = gpuR;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
    }
    if (!raster2d || raster2d.canvas.width !== W * R || raster2d.canvas.height !== H * R) {
      const c = document.createElement('canvas');
      c.width = W * R;
      c.height = H * R;
      raster2d = c.getContext('2d', { willReadFrequently: true });
    }
    return { W, H, dpr };
  };

  const dust = (gpuR, texts, commit) => new Promise((done) => {
    const { canvas, gl } = gpuR;
    const { W, H, dpr } = fit(gpuR);
    const nav = document.querySelector('[data-nav]');
    const view = { W, H, ctx: raster2d, cover: nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0 };

    const blocks = [...new Set(texts.map(([n]) => blockOf(n)))];
    const tops = blocks.filter((b) => !blocks.some((o) => o !== b && o.contains(b)));
    const budget = coarse.matches ? 40000 : 90000;

    const before = pool();
    raster(tops, view, 0, before);
    // Hold the reader's place: the first changed block on screen keeps its top through the swap.
    const anchor = tops.find((b) => { const r = b.getBoundingClientRect(); return r.top >= view.cover && r.top < H; });
    const top0 = anchor?.getBoundingClientRect().top;
    tops.forEach((b) => b.classList.add('lang-hide'));
    commit();
    if (anchor) {
      const shift = anchor.getBoundingClientRect().top - top0;
      if (Math.abs(shift) > 0.5) {
        const root = document.documentElement, prev = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo(0, window.scrollY + shift);
        root.style.scrollBehavior = prev;
      }
    }
    const after = pool();
    raster(tops, view, 1, after);

    const keep = Math.min(thin(before, budget), thin(after, budget));
    const all = new Float32Array((before.n + after.n) * FLOATS);
    all.set(before.f.subarray(0, before.n * FLOATS), 0);
    all.set(after.f.subarray(0, after.n * FLOATS), before.n * FLOATS);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    const count = before.n + after.n;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gpuR.view, W, H);
    gl.uniform1f(gpuR.size, 1.5 * dpr / Math.sqrt(keep));
    const y0 = window.scrollY;
    const draw = (t) => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(gpuR.t, t);
      gl.uniform1f(gpuR.scroll, window.scrollY - y0);
      gl.drawArrays(gl.POINTS, 0, count);
    };

    let raf = 0, over = false;
    const t0 = performance.now();
    const finish = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      removeEventListener('resize', finish);
      tops.forEach((el) => el.classList.remove('lang-hide'));
      canvas.style.transition = `opacity ${FADE}ms cubic-bezier(.16, 1, .3, 1)`;
      canvas.style.opacity = '0';
      // ScrollTrigger re-measures the new text only now, when nothing is moving.
      setTimeout(() => { canvas.remove(); refresh(); done(); }, FADE + 20);
    };
    const frame = (now) => {
      const t = now - t0;
      draw(Math.min(t, END));
      if (t >= END) finish();
      else raf = requestAnimationFrame(frame);
    };
    addEventListener('resize', finish);
    // The canvas joins the page in the same frame as the swapped text, already painted at rest.
    draw(0);
    canvas.style.transition = '';
    canvas.style.opacity = '1';
    document.body.appendChild(canvas);
    raf = requestAnimationFrame(frame);
  });

  // ---------- The switch ----------
  let busy = false;
  const swap = async (url, push) => {
    busy = true;
    try {
      const doc = await load(url);
      const texts = [], attrs = [];
      if (!walk(document.body, doc.body, texts, attrs)) throw new Error('The two pages differ in structure');
      const commit = () => apply(doc, texts, attrs, url, push);
      const gpuR = reduce.matches ? null : renderer();
      if (gpuR) await dust(gpuR, texts, commit);
      else if (document.startViewTransition) { await document.startViewTransition(() => { commit(); refresh(); }).finished; }
      else { commit(); refresh(); }
    } catch (err) {
      console.warn('Language switch fell back to navigation:', err);
      location.assign(url);
    } finally {
      busy = false;
    }
  };

  link.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!busy) swap(link.href + location.hash, true);
  });
  // Back and forward between the two languages replay the switch; hash-only steps are left alone.
  addEventListener('popstate', () => {
    if (location.pathname === here) return;
    if (busy) location.reload();
    else swap(location.href, false);
  });
  const warm = () => {
    load(link.href);
    const gpuR = reduce.matches ? null : renderer();
    if (gpuR) fit(gpuR);
  };
  ['pointerenter', 'focus', 'touchstart'].forEach((t) => link.addEventListener(t, warm, { passive: true }));
  if (window.requestIdleCallback) requestIdleCallback(() => load(link.href), { timeout: 3000 });
  else setTimeout(() => load(link.href), 2000);
})();
