/* ---------- Header: hairline once the page scrolls ---------- */

const header = document.querySelector('.site-header');
new IntersectionObserver((seen) => header.classList.toggle('is-scrolled', !seen.at(-1).isIntersecting))
  .observe(document.querySelector('.top-mark'));

/* ---------- Mobile menu ---------- */

const menuButton = document.querySelector('.menu-button');
const navList = document.getElementById('nav-links');

function setMenu(open) {
  navList.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.textContent = open ? 'Close' : 'Menu';
}
menuButton.addEventListener('click', () => setMenu(!navList.classList.contains('is-open')));
navList.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

/* ---------- Status island ---------- */

const island = document.querySelector('.island');
const pill = island.querySelector('.island-pill');

function setIsland(open) {
  if (open) setMenu(false);     // on phones they share the same spot
  island.dataset.open = String(open);
  pill.setAttribute('aria-expanded', String(open));
}
pill.addEventListener('click', () => setIsland(island.dataset.open !== 'true'));

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (island.dataset.open === 'true') { setIsland(false); pill.focus(); }
  if (navList.classList.contains('is-open')) { setMenu(false); menuButton.focus(); }
});
document.addEventListener('click', (e) => { if (!island.contains(e.target)) setIsland(false); });

/* ---------- Nav: mark the section crossing a line 40% down the screen ---------- */

const spy = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const link = navList.querySelector(`a[href="#${target.id}"]`);
    if (isIntersecting) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}, { rootMargin: '-40% 0px -60% 0px' });
navList.querySelectorAll('a').forEach((a) => spy.observe(document.querySelector(a.hash)));

/* ---------- Copy email ---------- */

const copy = document.querySelector('.copy-email');
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(copy.dataset.email); } catch { return; }   // the address is still on screen
  copy.classList.add('is-copied');
  copy.querySelector('[role="status"]').textContent = 'Email address copied';
  setTimeout(() => {
    copy.classList.remove('is-copied');
    copy.querySelector('[role="status"]').textContent = '';
  }, 2000);
});

/* ---------- The bigger pieces load when they get close to the screen ----------
   The 3D ones are hidden if they can't run (no WebGL). The rest is plain
   content that still reads fine without its script. */

function mountNear(selector, load, needsWebGL) {
  const el = document.querySelector(selector);
  new IntersectionObserver(async (seen, observer) => {
    if (!seen.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    try { await load(el); } catch (error) {
      console.warn(`${selector} is unavailable`, error);
      if (needsWebGL) el.classList.add('is-unavailable');
    }
  }, { rootMargin: '600px 0px' }).observe(el);
}
mountNear('.arena', async (el) => (await import('/js/arena.js')).mountArena(el), true);
mountNear('#work', async (el) => (await import('/js/work.js')).mountWork(el));
mountNear('.schedule', async (el) => (await import('/js/schedule.js')).mountSchedule(el));
mountNear('.transfer', async (el) => (await import('/js/transfer.js')).mountTransfer(el));
mountNear('.bento', async (el) => (await import('/js/demos.js')).mountDemos(el));
mountNear('.medal', async (el) => (await import('/js/medal.js')).mountMedal(el), true);
mountNear('.cup', async (el) => (await import('/js/cup.js')).mountCup(el), true);

/* ---------- Footer year ---------- */

document.getElementById('year').textContent = new Date().getFullYear();
