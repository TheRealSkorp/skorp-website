const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Header: hairline once the page scrolls ---------- */

const header = document.querySelector('.site-header');
function updateHeader() {
  header?.classList.toggle('is-scrolled', window.scrollY > 4);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

/* ---------- Mobile menu ---------- */

const menuButton = document.querySelector('.menu-button');
const navList = document.getElementById('nav-links');

function setMenu(open) {
  navList.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.textContent = open ? 'Close' : 'Menu';
}
menuButton?.addEventListener('click', () => setMenu(!navList.classList.contains('is-open')));
navList?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

/* ---------- Status island ---------- */

const island = document.querySelector('.island');
const pill = island?.querySelector('.island-pill');

function setIsland(open) {
  island.dataset.open = String(open);
  pill.setAttribute('aria-expanded', String(open));
}
pill?.addEventListener('click', (e) => {
  e.stopPropagation();
  setIsland(island.dataset.open !== 'true');
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (island?.dataset.open === 'true') { setIsland(false); pill.focus(); }
  if (navList?.classList.contains('is-open')) { setMenu(false); menuButton.focus(); }
});
document.addEventListener('click', (e) => {
  if (island && island.dataset.open === 'true' && !island.contains(e.target)) setIsland(false);
});

/* ---------- Nav: mark the section in view ---------- */

const links = [...document.querySelectorAll('.nav-links a')];
const sections = [...new Set(links.map((a) => a.getAttribute('href')))]
  .map((href) => document.querySelector(href))
  .filter(Boolean);

function updateActive() {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let current = null;
  if (atBottom) current = sections[sections.length - 1]?.id;
  else {
    const line = window.innerHeight * 0.4;
    for (const s of sections) if (s.getBoundingClientRect().top <= line) current = s.id;
  }
  links.forEach((a) => {
    if (current && a.getAttribute('href') === `#${current}`) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', updateActive, { passive: true });
window.addEventListener('resize', updateActive);
updateActive();

/* ---------- Moment: a puck on the rink ----------
   Works in the rink's own 600 x 400 units. The puck glides, bounces off the
   boards and the net, eases away from the cursor, and shoots toward a click.
   Put it in the net for a goal call. Paused off screen and in background
   tabs; under Reduce Motion it sits still on the faceoff dot. */

const rink = document.querySelector('.rink');
const puckCanvas = rink?.querySelector('.rink-puck');
const goalCall = rink?.querySelector('.goal-call');

if (rink && puckCanvas && puckCanvas.getContext) {
  const ctx = puckCanvas.getContext('2d');
  const W = 600, H = 400;
  const R = 9;                          // puck radius
  const CRUISE = 90;                    // units per second
  const TOP = 6 + R, BOTTOM = 394 - R, LEFT = R, RIGHT = 594 - R;
  const CORNER_R = 90 - R;
  const CORNERS = [{ x: 504, y: 96 }, { x: 504, y: 304 }];
  const NET = { x1: 541, x2: 562, y1: 182, y2: 218 };

  let scale = 1, dpr = 1;
  let puck = null;
  let trail = [];
  let colors = {};
  let running = false;
  let visible = true;
  let last = 0;
  let pointer = null;
  let scoredUntil = 0;

  function readColors() {
    const cs = getComputedStyle(rink);
    colors = {
      puck: cs.getPropertyValue('--puck').trim() || '#111827',
      trail: cs.getPropertyValue('--boards').trim() || 'rgba(17,24,39,0.22)',
    };
  }

  function faceoff() {
    const a = (Math.random() * 120 - 60) * (Math.PI / 180);
    puck = { x: 60, y: 200, vx: Math.cos(a) * CRUISE, vy: Math.sin(a) * CRUISE };
    trail = [];
  }

  function resize() {
    const r = rink.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    scale = r.width / W;
    puckCanvas.width = Math.round(r.width * dpr);
    puckCanvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    draw(performance.now());
  }

  function reflect(nx, ny) {
    const dot = puck.vx * nx + puck.vy * ny;
    if (dot < 0) { puck.vx -= 2 * dot * nx; puck.vy -= 2 * dot * ny; }
  }

  function goal(now) {
    scoredUntil = now + 1100;
    goalCall.textContent = 'Goal';
    goalCall.classList.add('is-on');
    setTimeout(() => goalCall.classList.remove('is-on'), 1400);
    setTimeout(faceoff, 1100);
  }

  function step(dt, now) {
    if (now < scoredUntil) return;

    if (pointer) {
      const dx = puck.x - pointer.x, dy = puck.y - pointer.y;
      const d = Math.hypot(dx, dy);
      if (d < 70 && d > 0.01) {
        const f = (1 - d / 70) * 900 * dt;
        puck.vx += (dx / d) * f;
        puck.vy += (dy / d) * f;
      }
    }

    // Ease back toward a calm glide
    const speed = Math.hypot(puck.vx, puck.vy) || 1;
    const target = speed + (CRUISE - speed) * (1 - Math.exp(-dt * 0.8));
    puck.vx *= target / speed;
    puck.vy *= target / speed;

    const prevX = puck.x, prevY = puck.y;
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;

    // Boards
    if (puck.x < LEFT)   { puck.x = LEFT;   reflect(1, 0); }
    if (puck.x > RIGHT)  { puck.x = RIGHT;  reflect(-1, 0); }
    if (puck.y < TOP)    { puck.y = TOP;    reflect(0, 1); }
    if (puck.y > BOTTOM) { puck.y = BOTTOM; reflect(0, -1); }

    // Rounded corners at the goal end
    for (const c of CORNERS) {
      const inCorner = puck.x > c.x && (c.y < 200 ? puck.y < c.y : puck.y > c.y);
      if (!inCorner) continue;
      const dx = puck.x - c.x, dy = puck.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d > CORNER_R) {
        const nx = dx / d, ny = dy / d;
        puck.x = c.x + nx * CORNER_R;
        puck.y = c.y + ny * CORNER_R;
        reflect(-nx, -ny);
      }
    }

    // Net: in through the mouth is a goal, anything else bounces
    const inNet = puck.x + R > NET.x1 && puck.x - R < NET.x2 && puck.y + R > NET.y1 && puck.y - R < NET.y2;
    if (inNet) {
      const throughMouth = prevX <= NET.x1 && puck.vx > 0 && puck.y > NET.y1 + 2 && puck.y < NET.y2 - 2;
      if (throughMouth && puck.x >= NET.x1) { goal(now); return; }
      if (!throughMouth) {
        puck.x = prevX; puck.y = prevY;
        if (prevX + R <= NET.x1 || prevX - R >= NET.x2) reflect(prevX < NET.x1 ? -1 : 1, 0);
        else reflect(0, prevY < NET.y1 ? -1 : 1);
      }
    }

    trail.push({ x: puck.x, y: puck.y, t: now });
    while (trail.length && now - trail[0].t > 1200) trail.shift();
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    if (!puck || now < scoredUntil) return;

    // Faint skate mark behind the puck
    ctx.lineCap = 'round';
    ctx.strokeStyle = colors.trail;
    for (let i = 1; i < trail.length; i++) {
      const life = 1 - (now - trail[i].t) / 1200;
      ctx.globalAlpha = life * 0.6;
      ctx.lineWidth = 2 + 3 * life;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // The puck, from above: a rubber disc with a soft contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.beginPath();
    ctx.arc(puck.x + 1.5, puck.y + 2, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.puck;
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, R, 0, Math.PI * 2);
    ctx.fill();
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
    } else if (!should) {
      running = false;
      if (reduceMotion.matches) {
        puck = { x: 420, y: 108, vx: 0, vy: 0 };
        trail = [];
      }
      draw(performance.now());
    }
  }

  function toRink(e) {
    const r = rink.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  readColors();
  faceoff();
  resize();

  new ResizeObserver(resize).observe(rink);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); draw(performance.now()); });
  reduceMotion.addEventListener('change', setRunning);
  document.addEventListener('visibilitychange', setRunning);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; setRunning(); }).observe(rink);

  rink.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') pointer = toRink(e); });
  rink.addEventListener('pointerleave', () => { pointer = null; });
  rink.addEventListener('click', (e) => {
    if (reduceMotion.matches || e.target.closest('.island') || performance.now() < scoredUntil) return;
    const p = toRink(e);
    const dx = p.x - puck.x, dy = p.y - puck.y;
    const d = Math.hypot(dx, dy) || 1;
    const power = 420 + Math.min(d, 400) * 0.9;
    puck.vx = (dx / d) * power;
    puck.vy = (dy / d) * power;
  });

  setRunning();
}

/* ---------- Moment: the ceremony clip ----------
   Plays while it is on screen and the tab is visible. Under Reduce Motion it
   starts on the poster and only plays when asked. The button always wins. */

const clip = document.querySelector('.project-clip');
const clipVideo = clip?.querySelector('video');
const clipToggle = clip?.querySelector('.clip-toggle');

if (clipVideo && clipToggle) {
  let wantsPlay = !reduceMotion.matches;
  let inView = false;

  function updateClip() {
    clipToggle.textContent = wantsPlay ? 'Pause' : 'Play';
    clipToggle.setAttribute('aria-pressed', String(wantsPlay));
    clipToggle.setAttribute('aria-label', `${wantsPlay ? 'Pause' : 'Play'} the ceremony clip`);
    if (wantsPlay && inView && !document.hidden) clipVideo.play().catch(() => {});
    else clipVideo.pause();
  }

  clipToggle.hidden = false;
  clipToggle.addEventListener('click', () => { wantsPlay = !wantsPlay; updateClip(); });
  reduceMotion.addEventListener('change', () => { wantsPlay = !reduceMotion.matches; updateClip(); });
  document.addEventListener('visibilitychange', updateClip);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; updateClip(); }, { rootMargin: '200px 0px' })
    .observe(clip);
  updateClip();
}

/* ---------- Footer year ---------- */

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();
