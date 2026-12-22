/* The transfer bot, playable: register, pick an offer, and the jersey turns into the team’s.
   <div class="transfer"></div> */

import { drawCrest, palette } from './demos.js';

/* ---------- The bot’s rules ---------- */

const ROSTER_LIMIT = 12;
const SIGNING_LIMIT = 5;
const POSITIONS = ['Attacker', 'Defender', 'Goalie'];
const PHASES = {
  preseason: ['Pre-season', 'Unlimited signings, and none of them count'],
  regular: ['Regular season', `Each team may sign ${SIGNING_LIMIT} free agents this season`],
  playoffs: ['Playoffs', 'Transfers are closed during the playoffs'],
};

/** Returns the player, or what is wrong with each field. */
export function register({ name, number, positions }) {
  const player = {
    name: name.trim().replace(/\s+/g, ' '),
    number: /^\d{1,2}$/.test(number.trim()) ? Number(number) : -1,
    positions: POSITIONS.filter((position) => positions.includes(position)),
  };
  const errors = {};
  if (!player.name) errors.name = "In-game name can’t be empty";
  if (player.number < 0) errors.number = 'Jersey number must be a whole number from 0 to 99';
  if (!player.positions.length) errors.positions = 'Pick at least one position';
  return { player, errors };
}

/** Why a team can’t sign anyone right now, or an empty string if it can. */
export function closedBecause({ roster, used }, phase) {
  if (roster.length >= ROSTER_LIMIT) return `They have ${ROSTER_LIMIT} players now, the most a team can have`;
  if (phase === 'playoffs') return PHASES.playoffs[1];
  if (phase === 'regular' && used >= SIGNING_LIMIT) return 'That was their last signing this season';
  return '';
}

/** The team after the signing. Only the regular season counts towards the limit. */
export const sign = (team, player, phase) => ({
  ...team,
  roster: [...team.roster, player],
  used: team.used + (phase === 'regular'),
});

/** Management on top, then one section per position. More than one position is Flex. Each sorted by number. */
export function sections(roster) {
  const sorted = [...roster].sort((a, b) => a.number - b.number || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  const only = (position) => sorted.filter((p) => !p.role && p.positions.length === 1 && p.positions[0] === position);
  return [
    ['Management', ['GM', 'AM'].flatMap((role) => sorted.filter((p) => p.role === role))],
    ['Goalies', only('Goalie')],
    ['Defenders', only('Defender')],
    ['Attackers', only('Attacker')],
    ['Flex', sorted.filter((p) => !p.role && p.positions.length > 1)],
  ].filter(([, players]) => players.length);
}

/* ---------- Made-up teams and players ---------- */

const A = ['Attacker'], D = ['Defender'], G = ['Goalie'];
const member = ([name, number, positions, role]) => ({ name, number, positions, role });

export const TEAMS = [
  { name: 'Harbour Kings', color: '#1f4fd1', used: 3, roster: [
    ['Dock Holiday', 11, A, 'GM'], ['Salty Pretzel', 4, D, 'AM'], ['Lighthouse', 1, G], ['Barnacle Bob', 27, D],
    ['Anchorman', 44, D], ['Tugboat', 9, A], ['Seagull Steve', 23, A], ['Foghorn', 71, A], ['Driftwood', 16, ['Attacker', 'Defender']],
  ].map(member) },
  { name: 'Gravel Bay Geese', color: '#f0702a', used: 4, roster: [
    ['Honk Solo', 88, D, 'GM'], ['Breadcrumb', 12, A, 'AM'], ['Nest Egg', 30, G], ['Pond Hopper', 5, D], ['Gravel Travel', 52, D],
    ['Wingspan', 7, A], ['Beak Performance', 19, A], ['Duck Duck', 22, A], ['Loose Goose', 64, A], ['V Formation', 33, ['Defender', 'Goalie']],
  ].map(member) },
  { name: 'Fog Hill Goats', color: '#17694c', used: 1, roster: [
    ['Billy Gruffer', 10, A, 'GM'], ['Tin Can', 35, G], ['Hooficer', 3, D], ['Cliffhanger', 58, D],
    ['Headbutter', 14, A], ['Cheese Wheel', 21, A], ['Yodeler', 77, ['Attacker', 'Defender']], ['Lawnmower', 90, ['Attacker', 'Goalie']],
  ].map(member) },
  { name: 'Old Dam Otters', color: '#c4202f', used: 0, roster: [
    ['Dam Builder', 6, D, 'GM'], ['Clam Chowder', 40, A, 'AM'], ['River Cork', 31, G], ['Log Jam', 2, D],
    ['Whiskers', 13, A], ['Slip n Slide', 28, A], ['Belly Flop', 55, ['Attacker', 'Defender']],
  ].map(member) },
];

/* ---------- The jersey: the back of it, in three layers ----------
   Behind: hanger hook and shadow. Cloth: everything with a color, one custom property each.
   Folds: light and shade only, so they never repaint while the colors change. */

const BODY = 'M229 54C224 62 218 68 209 73C190 81 164 86 139 94C132 132 132 182 137 226C135 304 128 402 119 480Q118 492 130 495C194 511 346 511 410 495Q422 492 421 480C412 402 405 304 403 226C408 182 408 132 401 94C376 86 350 81 331 73C322 68 316 62 311 54C290 60 250 60 229 54Z';
const SLEEVE = 'M148 90C116 98 92 116 83 148C64 216 38 304 16 382Q13 394 23 398C44 408 66 414 88 417Q98 418 100 409C110 350 126 292 146 234Z';
const YOKE = 'M0 0H540V216L484 206C446 178 392 152 270 152C148 152 94 178 56 206L0 216Z';
const SEAM = 'M56 206C94 178 148 152 270 152C392 152 446 178 484 206';
const COLLAR = 'M209 73C218 68 224 62 229 54C250 60 290 60 311 54C316 62 322 68 331 73C300 90 240 90 209 73Z';
const RIGHT = 'transform="translate(540 0) scale(-1 1)"';
const hem = (y) => `M100 ${y - 7}C190 ${y + 14} 350 ${y + 14} 440 ${y - 7}`;

/* Each fold is a long leaf: from, bend, to, half its width, height. Blurred, they are a height map to light. */
const FOLDS = [
  [158, 100, 196, 220, 172, 396, 18, 0.8], [386, 100, 350, 226, 376, 400, 18, 0.8],
  [138, 230, 196, 232, 246, 176, 11, 0.6], [402, 230, 350, 230, 300, 180, 11, 0.6],
  [138, 238, 190, 268, 262, 366, 14, 0.6], [402, 240, 356, 276, 290, 384, 14, 0.6],
  [136, 256, 164, 272, 206, 266, 7, 0.8], [404, 258, 376, 276, 336, 272, 7, 0.8],
  [160, 520, 178, 440, 152, 300, 18, 0.9], [220, 524, 206, 450, 232, 350, 16, 0.7],
  [304, 524, 322, 440, 296, 340, 17, 0.7], [378, 520, 358, 440, 390, 300, 18, 0.9],
  [174, 104, 270, 136, 366, 104, 8, 0.5],
  [112, 112, 92, 250, 44, 400, 12, 0.8], [428, 112, 446, 250, 496, 400, 12, 0.8],
  [138, 246, 98, 270, 58, 240, 8, 1], [132, 270, 92, 298, 46, 276, 9, 1], [126, 298, 90, 322, 58, 314, 7, 0.8],
  [402, 250, 442, 278, 484, 252, 8, 1], [408, 276, 450, 304, 494, 288, 9, 1], [416, 304, 450, 328, 482, 320, 7, 0.8],
];
const leaf = ([x1, y1, cx, cy, x2, y2, w, height]) => {
  const [dx, dy] = [x2 - x1, y2 - y1].map((n) => (n / Math.hypot(x2 - x1, y2 - y1)) * w * 2);
  return `<path fill-opacity="${height}" d="M${x1} ${y1}Q${cx - dy} ${cy + dx} ${x2} ${y2}Q${cx + dy} ${cy - dx} ${x1} ${y1}Z"/>`;
};

const behind = `
  <svg viewBox="0 0 540 540" aria-hidden="true">
    <defs>
      <path id="transfer-body" d="${BODY}"/>
      <path id="transfer-sleeve" d="${SLEEVE}"/>
      <clipPath id="transfer-in-body"><use href="#transfer-body"/></clipPath>
      <clipPath id="transfer-in-sleeve"><use href="#transfer-sleeve"/></clipPath>
      <clipPath id="transfer-in-jersey"><use href="#transfer-body"/><use href="#transfer-sleeve"/><use href="#transfer-sleeve" ${RIGHT}/></clipPath>
      <pattern id="transfer-mesh" width="6" height="6" patternUnits="userSpaceOnUse">
        <path d="M1.5 1.5h.01M4.5 4.5h.01" stroke="#000" stroke-opacity="0.2" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M1.5 2.7h.01M4.5 5.7h.01" stroke="#fff" stroke-opacity="0.16" stroke-width="1.1" stroke-linecap="round"/>
      </pattern>
      <pattern id="transfer-twill" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <path d="M0 1H3" stroke="#000" stroke-opacity="0.09" stroke-width="1.2"/>
      </pattern>
      <pattern id="transfer-rib" width="4" height="40" patternUnits="userSpaceOnUse">
        <path d="M1 0V40" stroke="#000" stroke-opacity="0.22" stroke-width="1.4"/>
      </pattern>
      <filter id="transfer-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="11"/></filter>
      <filter id="transfer-near" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
      <!-- Lit from the top left: a fold is dark where it is higher than its neighbor on that side, light where it is lower -->
      <filter id="transfer-lit" filterUnits="userSpaceOnUse" x="0" y="0" width="540" height="540" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="5.5" result="height"/>
        <feOffset in="height" dx="4" dy="3" result="far"/>
        <feOffset in="height" dx="-4" dy="-3" result="near"/>
        <feComposite in="near" in2="far" operator="arithmetic" k2="0.6" k3="-0.6" result="lit"/>
        <feFlood flood-color="#fff"/><feComposite in2="lit" operator="in" result="light"/>
        <feComposite in="far" in2="near" operator="arithmetic" k2="0.68" k3="-0.68"/>
        <feMerge><feMergeNode/><feMergeNode in="light"/></feMerge>
      </filter>
      <linearGradient id="transfer-round" gradientUnits="userSpaceOnUse" x1="120" x2="420">
        <stop stop-opacity="0.3"/><stop offset="0.16" stop-opacity="0.04"/><stop offset="0.55" stop-opacity="0"/><stop offset="0.84" stop-opacity="0.1"/><stop offset="1" stop-opacity="0.36"/>
      </linearGradient>
    </defs>
    <g class="transfer-shadow" filter="url(#transfer-soft)"><use href="#transfer-body"/><use href="#transfer-sleeve"/><use href="#transfer-sleeve" ${RIGHT}/></g>
    <circle class="transfer-puck" cx="270" cy="24" r="14"/>
    <path class="transfer-hook" d="M270 66V54C270 45 288 42 288 24A18 18 0 0 0 252 24"/>
  </svg>`;

const sleeve = `
  <g clip-path="url(#transfer-in-sleeve)">
    <path class="transfer-field" d="M0 0H200V440H0Z"/>
    <path class="transfer-trim" d="${YOKE}"/>
    <path class="transfer-line" d="${SEAM}" stroke-width="6"/>
    <g transform="translate(70 336) rotate(15.5)">
      <path class="transfer-line" d="M-70 -23Q0 -15 70 -23M-70 23Q0 31 70 23" stroke-width="6"/>
      <path class="transfer-band" d="M-70 0Q0 8 70 0" stroke-width="26"/>
    </g>
    <path class="transfer-band" d="M5 389C38 405 70 412 110 414" stroke-width="20"/>
  </g>`;

const cloth = `
  <div class="transfer-cloth">
    <svg viewBox="0 0 540 540" aria-hidden="true">
      <g>${sleeve}</g>
      <g ${RIGHT}>${sleeve}</g>
      <g clip-path="url(#transfer-in-body)">
        <path class="transfer-field" d="M100 40H440V520H100Z"/>
        <path class="transfer-trim" d="${YOKE}"/>
        <path class="transfer-line" d="${SEAM}${hem(420)}${hem(466)}" stroke-width="6"/>
        <path class="transfer-band" d="${hem(443)}" stroke-width="26"/>
      </g>
      <path class="transfer-collar" d="${COLLAR}"/>
      <path d="M0 0H540V540H0Z" fill="url(#transfer-mesh)" clip-path="url(#transfer-in-jersey)"/>
      <g class="transfer-plate">
        <rect y="168" height="44" rx="2"/>
        <text x="270" y="203"></text>
      </g>
      <g class="transfer-number">
        ${['edge', 'outline', 'satin', 'face', 'twill', 'stitch'].map((layer) => `<text class="transfer-${layer}" x="270" y="388"${layer === 'twill' ? ' fill="url(#transfer-twill)"' : ''}></text>`).join('')}
      </g>
    </svg>
    <span class="demo-crest"></span><span class="demo-crest"></span>
  </div>`;

const folds = `
  <svg viewBox="0 0 540 540" aria-hidden="true">
    <g clip-path="url(#transfer-in-sleeve)"><use href="#transfer-body" class="transfer-tuck" filter="url(#transfer-near)"/></g>
    <g ${RIGHT}><g clip-path="url(#transfer-in-sleeve)"><use href="#transfer-body" class="transfer-tuck" filter="url(#transfer-near)"/></g></g>
    <use href="#transfer-body" fill="url(#transfer-round)"/>
    <g clip-path="url(#transfer-in-jersey)"><g filter="url(#transfer-lit)">${FOLDS.map(leaf).join('')}</g></g>
    <g clip-path="url(#transfer-in-jersey)" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="4"><use href="#transfer-body"/><use href="#transfer-sleeve"/><use href="#transfer-sleeve" ${RIGHT}/></g>
    <path d="${COLLAR}" fill="url(#transfer-rib)"/>
    <g fill="none" stroke="#000">
      <path stroke-opacity="0.45" stroke-width="2" d="M209 74C240 91 300 91 331 74"/>
      <path stroke-opacity="0.3" stroke-width="1.2" d="M139 94C132 132 132 182 137 226M401 94C408 132 408 182 403 226"/>
      <path stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 3" d="M126 483C194 499 346 499 414 483"/>
    </g>
  </svg>`;

const jersey = `<div class="transfer-jersey" role="img">${behind}${cloth}${folds}</div>`;

/** Letters get narrower before they get smaller, the way real name bars do it. Then the bar is cut to size. */
function letterName(bar, name) {
  const [plate, text] = bar.children;
  text.textContent = name.toLocaleUpperCase();
  text.style.cssText = 'font-size: 40px; font-stretch: 118%';
  const fit = () => Math.min(1, 222 / (text.getComputedTextLength() || 1));
  text.style.fontStretch = `${Math.max(75, 118 * fit())}%`;
  const size = 40 * fit();
  text.style.fontSize = `${size}px`;
  text.setAttribute('y', 190 + size * 0.34);
  const width = name ? text.getComputedTextLength() + 24 : 0;
  plate.setAttribute('x', 270 - width / 2);
  plate.setAttribute('width', width);
}

const PRACTICE = { field: '#c2cbd7', name: '#3b4659', line: '#dbe2eb', trim: '#aeb9c8', outline: '#eef2f7' };

function teamColors(hex) {
  const { field, name, line, stripe } = palette(hex).light;
  return { field, name, line, trim: stripe, outline: name === line ? stripe : line };
}

export function mountJersey(slot) {
  slot.innerHTML = `<div class="transfer-jersey" role="img">${behind}${cloth}${folds}</div>`;
  const root = slot.firstElementChild, layer = root.querySelector('.transfer-cloth');
  let worn = { name: '', number: -1 }, label = '';

  const letter = (player) => {
    worn = player;
    for (const text of layer.querySelectorAll('.transfer-number text')) text.textContent = player.number < 0 ? '' : player.number;
    letterName(layer.querySelector('.transfer-plate'), player.name);
    root.setAttribute('aria-label', [label, player.number < 0 ? 'no number' : `number ${player.number}`, player.name.toLocaleUpperCase() || 'no name'].join(', '));
  };

  /** No team is the plain practice jersey. With `delay` the new colors sweep down over the old ones. */
  const dress = (team, delay) => {
    const old = delay >= 0 && layer.cloneNode(true);
    if (old) layer.before(old);
    const colors = team ? teamColors(team.color) : PRACTICE;
    for (const key in colors) layer.style.setProperty(`--${key}`, colors[key]);
    for (const crest of layer.querySelectorAll('.demo-crest')) {
      crest.hidden = !team;
      if (team) drawCrest(crest, team.name, team.color);
    }
    label = team ? `${team.name} jersey` : 'Practice jersey';
    letter(worn);
    if (old) layer.animate(
      { clipPath: ['polygon(0 0, 100% 0, 100% 0, 0 0)', 'polygon(0 0, 100% 0, 100% 100%, 0 130%)'] },
      { duration: 480, delay, fill: 'backwards', easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
    ).onfinish = () => old.remove();
  };

  document.fonts.addEventListener('loadingdone', () => letter(worn));   // the name bar is measured
  return { letter, dress };
}

/* ---------- The demo ---------- */

const CHECK = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"/></svg>';
const SHORT = { Attacker: 'ATT', Defender: 'DEF', Goalie: 'G' };

/** Element with a class and text, or children. */
function el(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function crestOf(team) {
  const slot = el('span', 'demo-crest');
  drawCrest(slot, team.name, team.color);
  return slot;
}

function figures(team) {
  const list = el('dl', 'transfer-figures');
  for (const [label, count, limit] of [['Players', team.roster.length, ROSTER_LIMIT], ['Signings used', team.used, SIGNING_LIMIT]]) {
    list.append(el('div', '', el('dt', '', label), el('dd', '', el('b', '', count), ` of ${limit}`)));
  }
  return list;
}

function rosterOf(team) {
  const groups = el('ul', 'transfer-roster');
  groups.setAttribute('role', 'list');
  groups.setAttribute('aria-label', `${team.name} roster`);
  for (const [title, players] of sections(team.roster)) {
    const list = el('ul', '');
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', title);
    for (const player of players) {
      const row = el('li', player.you ? 'transfer-you' : '', el('span', 'transfer-no', player.number), el('span', 'transfer-player', player.name));
      const note = player.role ?? (title === 'Flex' ? player.positions.map((position) => SHORT[position]).join(', ') : '');
      if (note) row.append(el('span', 'transfer-role', note));
      list.append(row);
    }
    groups.append(el('li', '', el('p', '', title), list));
  }
  return groups;
}

export function mountTransfer(root) {
  root.innerHTML = `
    <div class="transfer-stage"></div>
    <div class="transfer-steps">
      <p class="transfer-news" role="status"></p>
      <form class="bot-msg" novalidate tabindex="-1" aria-labelledby="transfer-form-title">
        <p class="bot-status" id="transfer-form-title">Player registration</p>
        <div class="transfer-fields">
          <label class="bot-label">In-game name
            <input class="bot-input" name="name" maxlength="16" value="Rookie" autocomplete="off" spellcheck="false" aria-describedby="transfer-error-name">
          </label>
          <label class="bot-label">Jersey number
            <input class="bot-input" name="number" maxlength="2" value="17" inputmode="numeric" autocomplete="off" aria-describedby="transfer-error-number">
          </label>
          <fieldset aria-describedby="transfer-error-positions">
            <legend class="bot-label">Positions <span>one or more</span></legend>
            <div class="transfer-positions">
              ${POSITIONS.map((position, i) => `<label><input type="checkbox" name="positions" value="${position}"${i ? '' : ' checked'}>${CHECK}${position}</label>`).join('')}
            </div>
            <p class="bot-hint transfer-listed"></p>
          </fieldset>
        </div>
        ${['name', 'number', 'positions'].map((field) => `<p class="bot-hint transfer-error" id="transfer-error-${field}"></p>`).join('')}
        <div class="bot-actions"><button class="button button-primary" type="submit">Register</button></div>
      </form>
      <div class="transfer-market" hidden>
        <ul class="transfer-offers" role="list"></ul>
        <fieldset class="transfer-phase">
          <legend class="bot-label">League phase</legend>
          <div class="transfer-phases">
            ${Object.entries(PHASES).map(([phase, [label]]) => `<label><input type="radio" name="transfer-phase" value="${phase}"${phase === 'regular' ? ' checked' : ''}><span>${label}</span></label>`).join('')}
          </div>
          <p class="bot-hint" id="transfer-rule" role="status"></p>
        </fieldset>
        <button class="button button-secondary transfer-again" type="button">
          <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z"/></svg>
          Start over
        </button>
      </div>
    </div>`;

  const $ = (selector) => root.querySelector(selector);
  const stage = $('.transfer-stage'), steps = $('.transfer-steps'), news = $('.transfer-news'), form = $('form'), market = $('.transfer-market');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const jersey = mountJersey(stage);
  let player, offers, tried = false, first = 0;   // `first` moves on, so starting over brings other teams

  const phase = () => $('[name="transfer-phase"]:checked').value;
  const open = () => offers.filter((offer) => offer.state === 'pending');
  const offerFrom = (index) => ({ team: TEAMS[(first + index) % TEAMS.length], state: 'pending' });

  /** Scrolls to an element whose top is above the screen, as happens on a phone. Says if it had to. */
  function reveal(target) {
    const away = target.getBoundingClientRect().top < 64;   // the page header
    if (away) target.scrollIntoView({ block: 'start', behavior: calm.matches ? 'instant' : 'smooth' });
    return away;
  }

  /* ---- 1: register ---- */

  function readForm() {
    const data = new FormData(form);
    const result = register({ name: data.get('name'), number: data.get('number'), positions: data.getAll('positions') });
    jersey.letter(result.player);
    const [section] = sections([result.player])[0] ?? [];
    $('.transfer-listed').textContent = !section ? '' : section === 'Flex'
      ? "You’ll be listed under Flex, for more than one position" : `You’ll be listed under ${section}`;
    for (const field of ['name', 'number', 'positions']) {
      const problem = tried ? result.errors[field] ?? '' : '';
      $(`#transfer-error-${field}`).textContent = problem;
      if (field !== 'positions') form.elements[field].setAttribute('aria-invalid', !!problem);
    }
    return result;
  }

  // The second half of a double click, or Enter held down, would press whatever comes next
  root.addEventListener('click', (event) => { if (event.detail > 1 && event.target.closest('button')) event.preventDefault(); });
  root.addEventListener('keydown', (event) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); });
  form.addEventListener('input', readForm);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    tried = true;
    const { player: registered, errors } = readForm();
    const [wrong] = Object.keys(errors);
    if (wrong) return form.querySelector(`[name="${wrong}"]`).focus();
    player = { ...registered, you: true };
    offers = [offerFrom(0), offerFrom(1)];
    news.textContent = "You’re registered as a free agent, and two teams want to sign you";
    show(market);
    offers[0].node.focus({ preventScroll: true });
    reveal(steps);
  });

  /* ---- 2: offers ---- */

  const aftermath = (team) => (phase() === 'preseason' ? "Pre-season signings don’t count" : closedBecause(team, phase()));

  function card(offer) {
    const { team, state } = offer;
    const text = {
      pending: [`Offer from ${team.name}`, `${team.roster[0].name}, their GM, wants to sign you. Expires in 24 hours`],
      accepted: ['Transfer completed', [`${player.name} has joined ${team.name} from free agency`, aftermath(team)].filter(Boolean).join('. ')],
      declined: ['Transfer declined', `You declined the offer from ${team.name}`],
      withdrawn: ['Transfer offer withdrawn', `The offer from ${team.name} is no longer valid`],
    }[state];
    const node = el('li', 'bot-msg', crestOf(team), el('p', 'bot-status', text[0]), el('p', 'transfer-text', text[1]));
    node.tabIndex = -1;
    node.dataset.state = { pending: 'open', accepted: 'done' }[state] ?? '';
    if (state === 'pending') {
      const answers = ['Accept', 'Decline'].map((answer) => {
        const button = el('button', `button button-${answer === 'Accept' ? 'primary' : 'secondary'}`, answer);
        button.type = 'button';
        button.setAttribute('aria-label', `${answer} the offer from ${team.name}`);
        button.addEventListener('click', (event) => {
          if (event.detail > 1) return;   // the second half of a double click on Register
          (answer === 'Accept' ? accept : decline)(offer);
        });
        return button;
      });
      answers[0].disabled = !!closedBecause(team, phase());
      if (answers[0].disabled) answers.push(el('p', 'transfer-closed', phase() === 'playoffs' ? 'Closed during the playoffs' : closedBecause(team, phase())));
      node.append(figures(team), el('div', 'bot-actions', ...answers));
    }
    if (state === 'accepted') node.append(figures(team), rosterOf(team));
    offer.node = node;
    return node;
  }

  function show(step) {
    form.hidden = step === market;
    market.hidden = step === form;
    if (step === form) return;
    $('.transfer-offers').replaceChildren(...offers.map(card));
    const rule = $('#transfer-rule');
    if (rule.textContent !== PHASES[phase()][1]) rule.textContent = PHASES[phase()][1];     // read out only when it changes
    $('.transfer-phase').hidden = !open().length;
    $('.transfer-again').hidden = !!open().length;
  }

  $('.transfer-phase').addEventListener('change', () => show(market));

  function decline(offer) {
    offer.state = 'declined';
    if (!open().length && offers.length < 3) offers.push(offerFrom(2));
    const [next] = open();
    if (!next) news.textContent = "That was every offer. You’re still on the free agent board, so other teams can find you";
    else if (offers.length < 3) news.textContent = `You declined ${offer.team.name}. ${next.team.name} are still waiting for an answer`;
    else news.textContent = `You declined them both, and ${next.team.name} saw their chance`;
    show(market);
    (next?.node ?? $('.transfer-again')).focus({ preventScroll: true });
  }

  /* ---- 3: signed ---- */

  function accept(offer) {
    offer.team = sign(offer.team, player, phase());
    offer.state = 'accepted';
    for (const other of open()) other.state = 'withdrawn';
    offers = offers.filter(({ state }) => state !== 'declined');
    news.textContent = `Welcome to ${offer.team.name}. The roster on the website updated too`;
    show(market);
    offer.node.focus({ preventScroll: true });
    // The counts that went up. A color change is not motion, so it stays under reduced motion
    const counts = [...offer.node.querySelectorAll('.transfer-figures b')].slice(0, phase() === 'regular' ? 2 : 1);
    for (const count of counts) count.animate({ color: ['var(--accent)', 'var(--accent)', getComputedStyle(count).color] }, 1400);

    const away = reveal(stage);
    jersey.dress(offer.team, calm.matches ? undefined : away ? 300 : 0);
  }

  $('.transfer-again').addEventListener('click', () => {
    first += 2;
    start();
    form.focus({ preventScroll: true });
    reveal(steps);
  });

  function start() {
    news.textContent = 'You are a free agent. Register, and teams can make you an offer';
    jersey.dress();
    readForm();
    show(form);
  }
  start();
}
