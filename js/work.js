const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function mountWork(root) {
  mountScreens(root.querySelector('.work-screens'));
  mountBracket(root.querySelector('.work-bracket'));
  mountClip(root.querySelector('.work-clip'));
}

/* ---------- EPS screens: tabs that crossfade ---------- */

function mountScreens(el) {
  const list = el.querySelector('[role="tablist"]');
  const tabs = [...list.children];
  const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

  // Hidden panels are display: none, so their lazy images wait until this runs
  function load(tab) {
    const shots = [...panelOf(tab).querySelectorAll('img')].filter((img) => getComputedStyle(img).display !== 'none');
    return Promise.allSettled(shots.map((img) => { img.loading = 'eager'; return img.decode(); }));
  }

  async function select(tab) {
    for (const t of tabs) {
      t.setAttribute('aria-selected', String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await Promise.race([load(tab), new Promise((done) => setTimeout(done, 300))]);   // slow connection: switch anyway
    if (tab.getAttribute('aria-selected') !== 'true') return;   // another tab was picked meanwhile
    for (const t of tabs) panelOf(t).hidden = t !== tab;
  }

  const tabAt = (e) => e.target.closest('[role="tab"]');
  list.addEventListener('click', (e) => { if (tabAt(e)) select(tabAt(e)); });
  list.addEventListener('pointerover', (e) => { if (tabAt(e)) load(tabAt(e)); });
  list.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const tab = tabs.at(to % tabs.length);
    tab.focus();
    select(tab);
  });
}

/* ---------- Season 1 bracket ----------
   The teams and results live in the HTML. This measures where each name sits
   and draws the lines, so the wide and the stacked layout share one source. */

function mountBracket(el) {
  const board = el.querySelector('.work-board');
  const note = el.querySelector('.work-note');
  const hint = note.textContent;
  const [baseLine, runLine] = el.querySelectorAll('.work-lines path');
  const stacked = window.matchMedia('(max-width: 899px)');
  const matches = [...el.querySelectorAll('.work-match')];
  const entries = [...el.querySelectorAll('.work-entry')];
  const buttons = el.querySelectorAll('button.work-team');
  const teams = [...new Set(entries.map((e) => e.dataset.team))];
  const isThird = (node) => Boolean(node.closest('.work-third'));
  const runOf = (team) => entries.filter((e) => e.dataset.team === team && !isThird(e));
  const champion = el.querySelector('.work-champion .work-entry');
  const CHAMPION = champion.dataset.team;

  let hovered = null, focused = null, pinned = null;

  /* Lines */

  function box(entry) {
    const o = board.getBoundingClientRect();
    const r = entry.querySelector('.work-team').getBoundingClientRect();
    return { l: r.left - o.left, r: r.right - o.left, y: Math.round(r.bottom - o.top), w: o.width };
  }

  // Wide: right along the name, then up or down into the next round
  function turn(b, next) {
    const c = next.y > b.y ? 8 : -8;
    return `H${b.r - 8}Q${b.r} ${b.y} ${b.r} ${b.y + c}V${next.y - c}Q${b.r} ${next.y} ${b.r + 8} ${next.y}`;
  }

  // Stacked: each half of the bracket runs down its own outer edge
  function run(team) {
    const boxes = runOf(team).map(box);
    const first = boxes[0];
    if (!stacked.matches) {
      const end = team === CHAMPION ? 0 : 8;
      return boxes.reduce((d, b, i) => d + (boxes[i + 1] ? turn(b, boxes[i + 1]) : `H${b.r - end}`), `M${first.l} ${first.y}`);
    }
    const left = first.l < first.w / 2;
    const lane = left ? 2 : first.w - 2;
    const inner = (b) => (left ? b.r : b.l);
    if (boxes.length === 1) return `M${first.l} ${first.y}H${first.r}`;
    return boxes.slice(1).reduce((d, b) => `${d}H${lane}V${b.y}H${inner(b)}`, `M${inner(first)} ${first.y}`);
  }

  const underline = (entry) => { const b = box(entry); return `M${b.l} ${b.y}H${b.r}`; };
  const thirdPlace = (team) => entries.filter((e) => isThird(e) && (!team || e.dataset.team === team)).map(underline).join('');

  // Wide only: both teams of a match turn into the winner's next line
  function pairs() {
    return matches.filter((m) => !isThird(m)).flatMap((m) => {
      const winner = m.querySelector('.is-winner');
      const itsRun = runOf(winner.dataset.team);
      const next = box(itsRun[itsRun.indexOf(winner) + 1]);
      return [...m.children].map(box).map((b) => `M${b.l} ${b.y}${turn(b, next)}`);
    }).join('');
  }

  function draw() {
    const team = hovered ?? focused ?? pinned ?? CHAMPION;
    baseLine.setAttribute('d', (stacked.matches ? teams.map(run).join('') : pairs() + underline(champion)) + thirdPlace());
    runLine.setAttribute('d', run(team) + thirdPlace(team));
  }

  /* Picking a team */

  function story(team) {
    const name = (e) => e.querySelector('.work-name').textContent;
    const wins = (e) => parseInt(e.querySelector('.work-wins').textContent, 10);
    const results = matches.filter((m) => m.querySelector(`[data-team="${team}"]`)).map((m) => {
      const us = m.querySelector(`[data-team="${team}"]`);
      const them = m.querySelector(`.work-entry:not([data-team="${team}"])`);
      const verb = us.classList.contains('is-winner') ? 'beat' : 'lost to';
      return `${verb} ${name(them)} ${wins(us)}:${wins(them)}${isThird(m) ? ' for third place' : ''}`;
    });
    return `${name(runOf(team)[0])} ${new Intl.ListFormat('en-GB').format(results)}.`;
  }

  function update() {
    const picked = hovered ?? focused ?? pinned;
    el.classList.toggle('is-picking', Boolean(picked));
    for (const e of entries) e.classList.toggle('is-run', e.dataset.team === (picked ?? CHAMPION));
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.parentElement.dataset.team === pinned));
    note.textContent = picked ? story(picked) : hint;
    draw();
  }

  const teamAt = (e) => (e.target.closest('.work-team') ? e.target.closest('.work-entry').dataset.team : null);
  board.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { hovered = teamAt(e); update(); } });
  board.addEventListener('pointerleave', () => { hovered = null; update(); });
  board.addEventListener('focusin', (e) => { focused = e.target.matches(':focus-visible') ? teamAt(e) : null; update(); });
  board.addEventListener('focusout', () => { focused = null; update(); });
  board.addEventListener('click', (e) => {
    const team = teamAt(e);
    pinned = team === pinned ? null : team;
    update();
  });

  update();
  new ResizeObserver(draw).observe(board);
  document.fonts.ready.then(draw);

  /* The champion's line draws itself once, the first time it is seen */
  if (reduceMotion.matches) return;
  runLine.style.strokeDasharray = '0 1';
  new IntersectionObserver((seen, observer) => {
    if (!seen.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    runLine.style.strokeDasharray = '';
    if (reduceMotion.matches || el.classList.contains('is-picking')) return;
    runLine.animate(
      { strokeDasharray: ['1 1', '1 1'], strokeDashoffset: [1, 0] },
      { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' },
    );
  }, { rootMargin: '0px 0px -35% 0px' }).observe(board);
}

/* ---------- Ceremony clip ----------
   Plays while it is on screen and the tab is visible. Under Reduce Motion it
   stays on the poster until asked. The buttons always win. */

function mountClip(el) {
  const video = el.querySelector('video');
  const toggle = el.querySelector('.work-toggle');
  const chapters = [...el.querySelectorAll('.work-chapter')];
  const starts = chapters.map((b) => Number(b.dataset.start));
  let wantsPlay = !reduceMotion.matches;
  let inView = false;

  function update() {
    toggle.dataset.state = wantsPlay ? 'playing' : 'paused';
    toggle.querySelector('span').textContent = wantsPlay ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', `${wantsPlay ? 'Pause' : 'Play'} the ceremony clip`);
    if (wantsPlay && inView && !document.hidden) video.play().catch(() => {});
    else video.pause();
  }

  function mark() {
    const now = video.currentTime;
    const current = starts.findLastIndex((s) => s <= now + 0.02);
    const end = starts[current + 1] ?? video.duration;
    chapters.forEach((b, i) => {
      if (i === current) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    chapters[current].style.setProperty('--played', Math.min(Math.max((now - starts[current]) / (end - starts[current]), 0), 1) || 0);
  }

  // Runs once per shown video frame, so it stops by itself when the clip does
  const everyFrame = () => { mark(); video.requestVideoFrameCallback(everyFrame); };
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(everyFrame);
  else video.addEventListener('timeupdate', mark);
  video.addEventListener('seeking', mark);

  el.querySelector('.work-clip-bar').hidden = false;
  toggle.addEventListener('click', () => { wantsPlay = !wantsPlay; update(); });
  chapters.forEach((b, i) => b.addEventListener('click', () => {
    video.currentTime = starts[i];
    wantsPlay = true;
    update();
  }));
  reduceMotion.addEventListener('change', () => { wantsPlay = !reduceMotion.matches; update(); });
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver((seen) => { inView = seen.at(-1).isIntersecting; update(); }).observe(video);
  update();
}
