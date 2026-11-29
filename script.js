const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Status island: expand / collapse ---------- */

const island = document.querySelector('.island');
const pill = island?.querySelector('.island-pill');

function setIsland(open) {
  island.dataset.open = String(open);
  pill.setAttribute('aria-expanded', String(open));
}

pill?.addEventListener('click', () => setIsland(island.dataset.open !== 'true'));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && island?.dataset.open === 'true') {
    setIsland(false);
    pill.focus();
  }
});

document.addEventListener('click', (e) => {
  if (island && island.dataset.open === 'true' && !island.contains(e.target)) setIsland(false);
});

/* ---------- Nav: highlight the section in view ---------- */

const links = [...document.querySelectorAll('.nav-links a')];
const sections = links
  .map((a) => document.querySelector(a.getAttribute('href')))
  .filter(Boolean);

function markActive(id) {
  links.forEach((a) => {
    if (a.getAttribute('href') === `#${id}`) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}

function updateActive() {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (atBottom) return markActive(sections[sections.length - 1].id);
  const line = window.innerHeight * 0.45;
  let current = null;
  for (const s of sections) {
    if (s.getBoundingClientRect().top <= line) current = s.id;
  }
  markActive(current);
}

window.addEventListener('scroll', updateActive, { passive: true });
window.addEventListener('resize', updateActive);
updateActive();

/* ---------- Text: split into words ---------- */

function splitWords(el, className) {
  const text = el.textContent.trim().replace(/\s+/g, ' ');
  el.setAttribute('aria-label', text);
  el.classList.add(className);
  el.innerHTML = '';
  text.split(' ').forEach((word, i, all) => {
    const outer = document.createElement('span');
    outer.className = 'w';
    outer.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('span');
    inner.className = 'wi';
    inner.style.setProperty('--i', i);
    inner.textContent = word;
    outer.appendChild(inner);
    el.appendChild(outer);
    if (i < all.length - 1) el.appendChild(document.createTextNode(' '));
  });
}

document.querySelectorAll('.hero-title, .section-title, .contact-title').forEach((el) => splitWords(el, 'split'));
document.querySelectorAll('.hero-lede, .about-bio p').forEach((el) => {
  // about-bio paragraphs reveal with their parent
  if (!el.hasAttribute('data-reveal') && !el.closest('[data-reveal]')) return;
  splitWords(el, 'split-soft');
});
// Index children so they can stagger
document.querySelectorAll('.tags, .stats, .stack-list').forEach((list) => {
  [...list.children].forEach((child, i) => child.style.setProperty('--t', i));
});

/* ---------- Eyebrows decode like code ---------- */

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/#*+=';

function decode(el) {
  if (reduceMotion.matches || el.dataset.decoded) return;
  el.dataset.decoded = 'true';
  const final = el.textContent;
  const duration = 700;
  const start = performance.now();
  function frame(now) {
    const t = Math.min((now - start) / duration, 1);
    const settled = Math.floor(t * final.length);
    let out = '';
    for (let i = 0; i < final.length; i++) {
      out += i < settled || final[i] === ' '
        ? final[i]
        : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    el.textContent = out;
    if (t < 1) requestAnimationFrame(frame);
    else el.textContent = final;
  }
  requestAnimationFrame(frame);
}

/* ---------- Scroll reveals ---------- */

// Stagger cards that sit side by side
document.querySelectorAll('[data-stagger]').forEach((el) => {
  const siblings = [...el.parentElement.children].filter((c) => c.hasAttribute('data-stagger'));
  el.style.setProperty('--d', `${siblings.indexOf(el) * 90}ms`);
});

function onReveal(el) {
  el.classList.add('is-in');
  // Split text inside a revealed block animates with it
  el.querySelectorAll('.split, .split-soft').forEach((t) => t.classList.add('is-in'));
  el.querySelectorAll('[data-count]').forEach(countUp);
  const eyebrows = el.matches('.eyebrow') ? [el] : el.querySelectorAll('.eyebrow');
  eyebrows.forEach(decode);
  // Once the entrance is over, let cards respond to hover without delay
  if (el.classList.contains('card')) {
    const delay = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
    setTimeout(() => el.classList.add('settled'), delay + 1100);
  }
}

const revealTargets = document.querySelectorAll('[data-reveal]');

if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        onReveal(entry.target);
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -6% 0px' }
  );
  revealTargets.forEach((el) => revealObserver.observe(el));
} else {
  revealTargets.forEach(onReveal);
}

/* ---------- Cards: spotlight follows the cursor ---------- */

document.querySelectorAll('.card').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
});

/* ---------- Primary buttons lean toward the cursor ---------- */

document.querySelectorAll('.button-primary').forEach((btn) => {
  btn.addEventListener('pointermove', (e) => {
    if (reduceMotion.matches || e.pointerType !== 'mouse') return;
    const r = btn.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    btn.style.setProperty('--bx', `${(x * 10).toFixed(1)}px`);
    btn.style.setProperty('--by', `${(y * 8).toFixed(1)}px`);
  });
  btn.addEventListener('pointerleave', () => {
    btn.style.setProperty('--bx', '0px');
    btn.style.setProperty('--by', '0px');
  });
});

/* ---------- Numbers count up when they appear ---------- */

function countUp(el) {
  const target = Number(el.dataset.count);
  if (reduceMotion.matches || !Number.isFinite(target) || el.dataset.counted) return;
  el.dataset.counted = 'true';
  const duration = 1400;
  const delay = 250;
  const start = performance.now() + delay;
  el.textContent = '0';
  function frame(now) {
    const t = Math.min(Math.max((now - start) / duration, 0), 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(target * eased).toString();
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- Featured screenshot tilts toward the pointer ---------- */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const shot = document.querySelector('.project-shot');

if (shot) {
  shot.addEventListener('pointermove', (e) => {
    if (!finePointer.matches || reduceMotion.matches) return;
    const r = shot.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    shot.classList.add('is-tilting');
    shot.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`);
    shot.style.setProperty('--rx', `${(-y * 5).toFixed(2)}deg`);
  });
  shot.addEventListener('pointerleave', () => {
    shot.classList.remove('is-tilting');
    shot.style.setProperty('--ry', '0deg');
    shot.style.setProperty('--rx', '0deg');
  });
}

/* ---------- Hero: a puck gliding on ice ----------
   Ambient and quiet: it drifts, bounces off the edges, leaves a fading
   skate-mark trail, gets nudged away by the pointer, and you can shoot it
   by clicking empty ice. Paused off screen, in background tabs, and
   switched off entirely under Reduce Motion. */

const hero = document.querySelector('.hero');
const canvas = document.querySelector('.hero-canvas');

if (hero && canvas && canvas.getContext) {
  const ctx = canvas.getContext('2d');
  const CRUISE = 95;          // px per second
  const RADIUS = 11;
  const TRAIL_MS = 1800;

  let w = 0, h = 0, dpr = 1;
  let puck = null;
  let trail = [];
  let ripples = [];
  let colors = {};
  let running = false;
  let visible = true;
  let last = 0;
  let pointer = null;

  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    colors = {
      puck: cs.getPropertyValue('--label').trim() || '#1D1D1F',
      trail: cs.getPropertyValue('--accent').trim() || '#5B4FE0',
    };
  }

  function resize() {
    const r = hero.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!puck) {
      const angle = (-35 + Math.random() * 20) * (Math.PI / 180);
      puck = {
        x: w * 0.72,
        y: h * 0.42,
        vx: Math.cos(angle) * CRUISE,
        vy: Math.sin(angle) * CRUISE,
      };
    }
    puck.x = Math.min(Math.max(puck.x, RADIUS), w - RADIUS);
    puck.y = Math.min(Math.max(puck.y, RADIUS), h - RADIUS);
  }

  function withAlpha(color, a) {
    // Works for #RRGGBB tokens
    if (color.startsWith('#') && color.length === 7) {
      const n = parseInt(color.slice(1), 16);
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
    }
    return color;
  }

  function step(dt, now) {
    // Pointer nudges the puck away
    if (pointer) {
      const dx = puck.x - pointer.x;
      const dy = puck.y - pointer.y;
      const d = Math.hypot(dx, dy);
      if (d < 130 && d > 0.01) {
        const force = (1 - d / 130) * 1400 * dt;
        puck.vx += (dx / d) * force;
        puck.vy += (dy / d) * force;
      }
    }

    // Ease speed back toward a calm cruise
    const speed = Math.hypot(puck.vx, puck.vy) || 1;
    const target = speed + (CRUISE - speed) * (1 - Math.exp(-dt * 0.9));
    puck.vx *= target / speed;
    puck.vy *= target / speed;

    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;

    // Bounce off the boards
    let hit = false;
    if (puck.x < RADIUS) { puck.x = RADIUS; puck.vx = Math.abs(puck.vx); hit = true; }
    if (puck.x > w - RADIUS) { puck.x = w - RADIUS; puck.vx = -Math.abs(puck.vx); hit = true; }
    if (puck.y < RADIUS) { puck.y = RADIUS; puck.vy = Math.abs(puck.vy); hit = true; }
    if (puck.y > h - RADIUS) { puck.y = h - RADIUS; puck.vy = -Math.abs(puck.vy); hit = true; }
    if (hit) ripples.push({ x: puck.x, y: puck.y, t: now, strength: Math.min(Math.hypot(puck.vx, puck.vy) / 400, 1) });

    trail.push({ x: puck.x, y: puck.y, t: now });
    while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
    ripples = ripples.filter((r) => now - r.t < 700);
  }

  function draw(now) {
    ctx.clearRect(0, 0, w, h);

    // Skate-mark trail
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const life = 1 - (now - b.t) / TRAIL_MS;
      ctx.strokeStyle = withAlpha(colors.trail, 0.32 * life);
      ctx.lineWidth = 2 + 4 * life;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Impact ripples on the boards
    ripples.forEach((r) => {
      const p = (now - r.t) / 700;
      ctx.strokeStyle = withAlpha(colors.trail, (1 - p) * 0.45 * (0.4 + r.strength));
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, RADIUS + p * (28 + 40 * r.strength), 0, Math.PI * 2);
      ctx.stroke();
    });

    // The puck, seen from above
    ctx.fillStyle = withAlpha(colors.puck, 0.9);
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = withAlpha(colors.trail, 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, RADIUS - 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    step(dt, now);
    draw(now);
    requestAnimationFrame(loop);
  }

  function setRunning() {
    const should = visible && !document.hidden && !reduceMotion.matches;
    if (should && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    } else if (!should && running) {
      running = false;
    }
    if (reduceMotion.matches) ctx.clearRect(0, 0, w, h);
  }

  readColors();
  resize();

  new ResizeObserver(resize).observe(hero);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);
  window.matchMedia('(prefers-contrast: more)').addEventListener('change', readColors);
  reduceMotion.addEventListener('change', setRunning);
  document.addEventListener('visibilitychange', setRunning);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    setRunning();
  }).observe(hero);

  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  hero.addEventListener('pointerleave', () => { pointer = null; });

  // Click empty ice to shoot the puck toward that spot
  hero.addEventListener('click', (e) => {
    if (e.target.closest('a, button, .island')) return;
    const r = hero.getBoundingClientRect();
    const tx = e.clientX - r.left;
    const ty = e.clientY - r.top;
    const dx = tx - puck.x;
    const dy = ty - puck.y;
    const d = Math.hypot(dx, dy) || 1;
    const power = 650 + Math.min(d, 600) * 0.6;
    puck.vx = (dx / d) * power;
    puck.vy = (dy / d) * power;
    ripples.push({ x: puck.x, y: puck.y, t: performance.now(), strength: 0.6 });
  });

  setRunning();
}

/* ---------- Backdrop: floating geometric shapes ----------
   Thin, faint outlines that drift and turn slowly. Each sits at its own
   depth, so nearer ones move more as you scroll, and they ease away from
   the cursor. Paused in background tabs; drawn once, still, under Reduce
   Motion; hidden under Increase Contrast (CSS). */

const shapesCanvas = document.querySelector('.shapes');

if (shapesCanvas && shapesCanvas.getContext) {
  const sctx = shapesCanvas.getContext('2d');
  const KINDS = ['ring', 'triangle', 'square', 'hexagon', 'plus', 'ring', 'triangle', 'dots'];
  const rand = (a, b) => a + Math.random() * (b - a);

  let vw = 0, vh = 0, sdpr = 1;
  let shapes = [];
  let palette = {};
  let mouse = null;
  let sRunning = false;
  let sLast = 0;

  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const hexToRgb = (hex) => {
      const n = parseInt(hex.trim().slice(1), 16);
      return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    };
    palette = {
      label: hexToRgb(cs.getPropertyValue('--label') || '#1D1D1F'),
      accent: hexToRgb(cs.getPropertyValue('--accent') || '#5B4FE0'),
      alpha: parseFloat(cs.getPropertyValue('--shape-alpha')) || 0.11,
      accentAlpha: parseFloat(cs.getPropertyValue('--shape-accent-alpha')) || 0.18,
    };
  }

  function makeShape(spreadY = true) {
    const depth = rand(0.25, 1);                 // 1 = nearest
    return {
      kind: KINDS[Math.floor(Math.random() * KINDS.length)],
      x: rand(0, vw),
      y: spreadY ? rand(0, vh) : vh + 80,
      size: rand(14, 30) + depth * rand(10, 34),
      depth,
      vx: rand(-6, 6),
      vy: rand(-10, -3),                         // a slow rise, like bubbles under ice
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.15, 0.15),
      accent: Math.random() < 0.3,
      ox: 0, oy: 0,                              // cursor push offset
    };
  }

  function sResize() {
    sdpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth;
    vh = window.innerHeight;
    shapesCanvas.width = Math.round(vw * sdpr);
    shapesCanvas.height = Math.round(vh * sdpr);
    sctx.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    const count = Math.round(Math.min(Math.max((vw * vh) / 70000, 9), 20));
    while (shapes.length < count) shapes.push(makeShape());
    shapes.length = count;
  }

  function path(s) {
    const r = s.size / 2;
    sctx.beginPath();
    switch (s.kind) {
      case 'ring':
        sctx.arc(0, 0, r, 0, Math.PI * 2);
        break;
      case 'square': {
        const k = r * 0.8;
        sctx.roundRect ? sctx.roundRect(-k, -k, k * 2, k * 2, k * 0.25) : sctx.rect(-k, -k, k * 2, k * 2);
        break;
      }
      case 'triangle':
      case 'hexagon': {
        const n = s.kind === 'triangle' ? 3 : 6;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          i ? sctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        break;
      }
      case 'plus': {
        const k = r * 0.55;
        sctx.moveTo(-k, 0); sctx.lineTo(k, 0);
        sctx.moveTo(0, -k); sctx.lineTo(0, k);
        break;
      }
      case 'dots':
        for (let i = 0; i < 3; i++) {
          sctx.moveTo((i - 1) * r * 0.6 + 2, 0);
          sctx.arc((i - 1) * r * 0.6, 0, 2, 0, Math.PI * 2);
        }
        break;
    }
  }

  function sDraw() {
    sctx.clearRect(0, 0, vw, vh);
    const scroll = window.scrollY;
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    for (const s of shapes) {
      // Nearer shapes travel further with scroll; wrap so the sky never empties
      const span = vh + 160;
      let y = (s.y - scroll * 0.12 * s.depth) % span;
      if (y < -80) y += span;
      const x = s.x + s.ox;
      y += s.oy;
      const a = (s.accent ? palette.accentAlpha : palette.alpha) * (0.45 + 0.55 * s.depth);
      sctx.save();
      sctx.translate(x, y);
      sctx.rotate(s.rot);
      path(s);
      sctx.strokeStyle = `rgba(${s.accent ? palette.accent : palette.label}, ${a})`;
      sctx.lineWidth = 1.25 + s.depth * 0.5;
      if (s.kind === 'dots') {
        sctx.fillStyle = sctx.strokeStyle;
        sctx.fill();
      } else {
        sctx.stroke();
      }
      sctx.restore();
    }
  }

  function sStep(dt) {
    for (const s of shapes) {
      s.x += s.vx * dt * s.depth;
      s.y += s.vy * dt * s.depth;
      s.rot += s.vr * dt;

      // Wrap horizontally and vertically
      if (s.x < -80) s.x = vw + 80;
      if (s.x > vw + 80) s.x = -80;
      if (s.y < -vh) s.y += vh * 2;

      // Ease away from the cursor, then drift back home
      let tx = 0, ty = 0;
      if (mouse) {
        const span = vh + 160;
        let y = (s.y - window.scrollY * 0.12 * s.depth) % span;
        if (y < -80) y += span;
        const dx = s.x + s.ox - mouse.x;
        const dy = y + s.oy - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < 170 && d > 0.01) {
          const push = (1 - d / 170) * 46 * s.depth;
          tx = (dx / d) * push;
          ty = (dy / d) * push;
        }
      }
      s.ox += (tx - s.ox) * Math.min(dt * 3, 1);
      s.oy += (ty - s.oy) * Math.min(dt * 3, 1);
    }
  }

  function sLoop(now) {
    if (!sRunning) return;
    const dt = Math.min((now - sLast) / 1000, 1 / 20);
    sLast = now;
    sStep(dt);
    sDraw();
    requestAnimationFrame(sLoop);
  }

  function sSetRunning() {
    const should = !document.hidden && !reduceMotion.matches;
    if (should && !sRunning) {
      sRunning = true;
      sLast = performance.now();
      requestAnimationFrame(sLoop);
    } else if (!should) {
      sRunning = false;
      sDraw();                                   // still frame
    }
  }

  readPalette();
  sResize();
  sDraw();

  window.addEventListener('resize', () => { sResize(); sDraw(); });
  window.addEventListener('scroll', () => { if (!sRunning) sDraw(); }, { passive: true });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readPalette(); sDraw(); });
  reduceMotion.addEventListener('change', sSetRunning);
  document.addEventListener('visibilitychange', sSetRunning);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse = null; });

  sSetRunning();
}

/* ---------- Footer year ---------- */

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();
