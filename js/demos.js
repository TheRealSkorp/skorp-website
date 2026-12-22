/* Two working demos for the services section.
   <div class="demo" data-demo="team"></div>    Pick your team's color
   <div class="demo" data-demo="league"></div>  Enter a result, the table sorts itself */

/* ---------- Color: OKLCH in and out, WCAG contrast ---------- */

const WHITE = '#ffffff';
const clamp = (n) => Math.min(1, Math.max(0, n));
const toLinear = (n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
const toGamma = (n) => (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055);
const linearRgb = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

function toOklch(hex) {
  const [r, g, b] = linearRgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function toHex(L, c, h) {
  L = clamp(L);
  const a = c * Math.cos(h), b = c * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  // Outside sRGB: give up saturation, never lightness or hue
  if (c > 0.002 && rgb.some((n) => n < -0.0005 || n > 1.0005)) return toHex(L, c - 0.002, h);
  return '#' + rgb.map((n) => Math.round(clamp(toGamma(clamp(n))) * 255).toString(16).padStart(2, '0')).join('');
}

function luminance(hex) {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(one, two) {
  const [low, high] = [luminance(one), luminance(two)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

/** Keeps a color if it already has the contrast, otherwise walks its lightness away from `against` until it does. */
export function nudge(hex, against, min) {
  const { l, c, h } = toOklch(hex);
  const step = luminance(against) > 0.18 ? -0.01 : 0.01;
  let result = hex;
  for (let i = l; contrast(result, against) < min && i >= 0 && i <= 1; ) result = toHex((i += step), c, h);
  return result;
}

/** Every shade both headers need, from one color. All text pairs pass WCAG AA. */
export function palette(hex) {
  const { l, c, h } = toOklch(hex);
  const tone = (l, maxC) => toHex(l, Math.min(c, maxC), h);
  const ink = tone(0.2, 0.04);

  // Whichever of white and ink reads better wins, then the fill moves if that still isn't enough
  const fill = (color) => {
    const text = contrast(color, WHITE) >= contrast(color, ink) ? WHITE : ink;
    const bg = nudge(color, text, 4.5);
    const { l, c: chroma } = toOklch(bg);
    const away = text === WHITE ? -0.06 : 0.06;
    const hover = toHex(l + away < 0.14 || l + away > 0.98 ? l - away : l + away, chroma, h);
    return { bg, text, hover };
  };

  const lightSurface = tone(0.97, 0.014), darkSurface = tone(0.19, 0.03);
  const deep = tone(0.27, 0.085), pale = tone(0.95, 0.03);
  // A near-black color has no lighter self, only a grey that looks disabled, so its dark button goes pale
  const main = fill(hex), onDark = fill(c < 0.03 && l < 0.4 ? pale : nudge(hex, darkSurface, 3));
  const mesh = main.text === WHITE ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.35)';

  return {
    light: {
      field: main.bg, name: main.text, line: WHITE, stripe: deep, mesh,
      surface: lightSurface, body: ink, muted: tone(0.46, 0.05),
      button: main.bg, 'button-text': main.text, 'button-hover': main.hover,
    },
    dark: {
      field: deep, name: pale, line: pale, stripe: nudge(hex, deep, 3), mesh: 'rgb(0 0 0 / 0.2)',
      surface: darkSurface, body: pale, muted: tone(0.76, 0.04),
      button: onDark.bg, 'button-text': onDark.text, 'button-hover': onDark.hover,
    },
  };
}

/** The worst text contrast anywhere in one theme of a palette. */
export const lowestContrast = (t) => Math.min(
  contrast(t.name, t.field), contrast(t.body, t.surface), contrast(t.muted, t.surface),
  contrast(t['button-text'], t.button), contrast(t['button-text'], t['button-hover']),
);

/* ---------- League: EPS scoring, best of three ---------- */

/** 2:0 is 3 points, 2:1 is 2 and the loser gets 1. */
const pointsFor = (won, lost) => (won === 2 ? 3 - lost : won);

/** teams: names. results: [home, away, homeGames, awayGames]. Returns sorted rows. */
export function standings(teams, results) {
  const tally = (among) => {
    const rows = new Map(among.map((team) => [team, { team, played: 0, won: 0, lost: 0, gamesWon: 0, gamesLost: 0, points: 0 }]));
    const add = (row, won, lost) => {
      row.played += 1;
      row[won > lost ? 'won' : 'lost'] += 1;
      row.gamesWon += won;
      row.gamesLost += lost;
      row.points += pointsFor(won, lost);
    };
    for (const [home, away, a, b] of results) {
      if (!rows.has(home) || !rows.has(away)) continue;
      add(rows.get(home), a, b);
      add(rows.get(away), b, a);
    }
    return rows;
  };

  const rows = [...tally(teams).values()];
  for (const row of rows) {
    const level = rows.filter((other) => other.points === row.points).map((other) => other.team);
    row.headToHead = tally(level).get(row.team).points;
  }
  return rows.sort((a, b) =>
    b.points - a.points || b.headToHead - a.headToHead || b.gamesWon - a.gamesWon || b.won - a.won);
}

/* ---------- Crest: initials on a felt shield, shared by both demos ---------- */

const SHIELD = 'M9 9H91V56C91 80 74 95 50 105C26 95 9 80 9 56Z';
const PATTERNS = [
  'M0 66H100V74H0ZM0 80H100V120H0Z',      // hoops
  'M0 92L100 20V52L0 124Z',               // sash
  'M0 58L50 84L100 58V120H0Z',            // chevron
  'M50 0H100V120H50Z',                    // halves
];
let crestCount = 0;

function initialsOf(name) {
  const words = name.split(/\s+/).filter(Boolean).map((word) => [...word][0].toUpperCase());
  return words.length > 1 ? words[0] + words.at(-1) : words[0];
}

export function drawCrest(slot, name, hex) {
  const { l, c, h } = toOklch(hex);
  const { field, name: text } = palette(hex).light;
  const colors = { field, text, shade: toHex(l > 0.35 ? l - 0.09 : l + 0.09, c, h), edge: toHex(0.24, Math.min(c, 0.08), h) };
  for (const key in colors) slot.style.setProperty(`--crest-${key}`, colors[key]);

  const initials = initialsOf(name);
  if (slot.dataset.initials === initials) return;
  slot.dataset.initials = initials;
  const id = `demo-crest-${crestCount++}`;
  const pattern = PATTERNS[[...initials].reduce((sum, ch) => sum + ch.codePointAt(0), 0) % PATTERNS.length];
  const wide = (initials.match(/[MWQGO@]/g) || []).length;
  slot.innerHTML = `
    <svg viewBox="0 0 100 114" aria-hidden="true">
      <clipPath id="${id}"><path d="${SHIELD}"/></clipPath>
      <path class="demo-crest-edge" d="${SHIELD}"/>
      <path class="demo-crest-felt" d="${SHIELD}"/>
      <path class="demo-crest-stitch" d="${SHIELD}" transform="translate(50 56) scale(1.05 1.045) translate(-50 -56)"/>
      <g clip-path="url(#${id})">
        <path class="demo-crest-field" d="M0 0H100V114H0Z"/>
        <path class="demo-crest-shade" d="${pattern}"/>
      </g>
      <text x="50" y="50" font-size="${(initials.length > 1 ? 37 : 52) - wide * 2}"></text>
    </svg>`;
  slot.querySelector('text').textContent = initials;
}

/* ---------- Demo: pick your team's color ---------- */

const PRESETS = [
  ['Harbour blue', '#1f4fd1'],
  ['Goal red', '#c4202f'],
  ['Pine green', '#17694c'],
  ['Storm orange', '#f0702a'],
  ['Taxi yellow', '#ffc930'],
];

const panel = (theme, label) => `
  <figure class="demo-panel" data-theme="${theme}">
    <figcaption>${label}</figcaption>
    <div class="demo-header">
      <div class="demo-banner">
        <span class="demo-stripes"></span>
        <span class="demo-crest"></span>
        <p class="demo-name"></p>
      </div>
      <div class="demo-strip">
        <p><span>Next match</span> Old Dam Otters, Saturday 20:00</p>
        <button class="demo-follow" type="button">Follow team</button>
      </div>
    </div>
  </figure>`;

function mountTeam(root) {
  root.innerHTML = `
    <div class="demo-controls">
      <label class="demo-label">Team name
        <input class="demo-input" type="text" maxlength="24" value="Harbour Kings" autocomplete="off" spellcheck="false">
      </label>
      <fieldset class="demo-colors">
        <legend class="demo-label">Team color <span class="demo-color-name"></span></legend>
        <div class="demo-swatches">
          ${PRESETS.map(([name, hex], i) => `<input type="radio" name="demo-team-color" value="${hex}" aria-label="${name}" title="${name}" style="--swatch:${hex}"${i ? '' : ' checked'}>`).join('')}
          <label class="demo-custom"><input type="color" value="#0f8a8a">Custom</label>
        </div>
      </fieldset>
    </div>
    <div class="demo-panels">${panel('light', 'Light')}${panel('dark', 'Dark')}</div>
    <p class="demo-readout"><output></output><span></span></p>`;

  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => [...root.querySelectorAll(selector)];
  const input = $('.demo-input'), custom = $('[type="color"]'), radios = $$('[type="radio"]');
  let picked = PRESETS[0];

  function render() {
    const [label, hex] = picked;
    const name = input.value.trim() || 'Your team';
    const colors = palette(hex);

    // CSS sizes the lettering from the length on one line and the longer half on two
    const words = name.split(/\s+/);
    const nameWidth = Math.min(...words.map((_, i) => Math.max(words.slice(0, i + 1).join(' ').length, words.slice(i + 1).join(' ').length)));

    for (const el of $$('.demo-panel')) {
      const header = el.querySelector('.demo-header');
      for (const [key, value] of Object.entries(colors[el.dataset.theme])) header.style.setProperty(`--team-${key}`, value);
      header.style.setProperty('--name-length', name.length);
      header.style.setProperty('--name-width', nameWidth);
      el.querySelector('.demo-name').textContent = name;
      drawCrest(el.querySelector('.demo-crest'), name, hex);
    }

    $('.demo-color-name').textContent = label;
    custom.closest('label').dataset.on = !radios.some((radio) => radio.checked);

    // Rounded down, so the readout never claims more than it has
    const show = (ratio) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;
    const { field, name: text } = colors.light;
    const readout = `Text contrast ${show(Math.min(lowestContrast(colors.light), lowestContrast(colors.dark)))} or better, passes AA`;
    if ($('output').textContent !== readout) $('output').textContent = readout;   // quiet for screen readers while the name is typed
    $('.demo-readout span').textContent = field === hex
      ? `${text === WHITE ? 'Dark' : 'White'} lettering would only reach ${show(contrast(hex, text === WHITE ? colors.light.body : WHITE))}`
      : `Shade moved from ${hex} to ${field} to keep the name readable`;
  }

  input.addEventListener('input', render);
  for (const [i, radio] of radios.entries()) radio.addEventListener('change', () => { picked = PRESETS[i]; render(); });
  custom.addEventListener('input', () => {
    for (const radio of radios) radio.checked = false;
    picked = [custom.value, custom.value];
    render();
  });
  root.addEventListener('click', (event) => {
    if (!event.target.matches('.demo-follow')) return;
    const following = event.target.textContent === 'Following';
    for (const button of $$('.demo-follow')) button.textContent = following ? 'Follow team' : 'Following';
  });
  render();
}

/* ---------- Demo: enter a result ---------- */

const TEAMS = { 'Harbour Kings': '#1f4fd1', 'Gravel Bay Geese': '#f0702a', 'Fog Hill Goats': '#17694c', 'Old Dam Otters': '#c4202f' };
const [KINGS, GEESE, GOATS, OTTERS] = Object.keys(TEAMS);
const FIXTURES = [[KINGS, GEESE], [GOATS, OTTERS], [KINGS, GOATS], [OTTERS, GEESE], [GEESE, GOATS], [OTTERS, KINGS]];
const OPENING = [[KINGS, GEESE, 1, 2], [GOATS, OTTERS, 2, 0]];
const SCORES = [[2, 0], [2, 1], [1, 2], [0, 2]];
const PLACES = ['1st', '2nd', '3rd', '4th'];

function mountLeague(root) {
  root.innerHTML = `
    <div class="demo-league">
      <div class="demo-board">
        <div class="demo-play">
          <p class="demo-round"></p>
          <div class="demo-versus">
            <div class="demo-side"><span class="demo-crest"></span><p></p></div>
            <span class="demo-vs">vs</span>
            <div class="demo-side"><span class="demo-crest"></span><p></p></div>
          </div>
          <div class="demo-scores" role="group">
            ${SCORES.map(([a, b]) => `<button type="button" data-winner="${a > b ? 'home' : 'away'}"><b>${a}:${b}</b><span>${b && a ? `${pointsFor(a, b)}+${pointsFor(b, a)} pts` : '3 pts'}</span></button>`).join('')}
          </div>
        </div>
        <div class="demo-champion" hidden>
          <span class="demo-crest"></span>
          <p class="demo-champion-name"></p>
          <p class="demo-champion-line"></p>
          <button class="demo-again" type="button">
            <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z"/></svg>
            Play again
          </button>
        </div>
        <p class="demo-status" role="status"></p>
      </div>
      <table class="demo-table">
        <caption>Made-up teams, real EPS scoring rules. Level on points, head-to-head decides</caption>
        <thead><tr>
          <th scope="col"><span class="demo-sr">Place</span></th>
          <th scope="col">Team</th>
          <th scope="col" aria-label="Played"><span>Played</span><span>P</span></th>
          <th scope="col" aria-label="Series won and lost"><span>Series</span><span>W-L</span></th>
          <th scope="col">Games</th>
          <th scope="col" aria-label="Points"><span>Points</span><span>Pts</span></th>
        </tr></thead>
        <tbody></tbody>
      </table>
    </div>`;

  const $ = (selector) => root.querySelector(selector);
  const body = $('tbody'), play = $('.demo-play'), champion = $('.demo-champion'), status = $('.demo-status');
  const sides = [...root.querySelectorAll('.demo-side')], buttons = [...root.querySelectorAll('.demo-scores button')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = getComputedStyle(root).getPropertyValue('--ease').trim() || 'ease-out';
  const animate = (el, frames, duration) => calm.matches || el.animate(frames, { duration, easing: ease });

  const lines = new Map(Object.entries(TEAMS).map(([team, hex]) => {
    const row = document.createElement('tr');
    row.innerHTML = '<td class="demo-place"></td><th scope="row"><span class="demo-crest"></span><span></span></th><td></td><td></td><td></td><td class="demo-points"></td>';
    row.querySelector('th span:last-child').textContent = team;
    drawCrest(row.querySelector('.demo-crest'), team, hex);
    return [team, row];
  }));

  let results, order;

  function renderTable() {
    const table = standings(Object.keys(TEAMS), results);
    const before = new Map([...lines].map(([team, row]) => [team, row.getBoundingClientRect().top]));
    for (const row of lines.values()) for (const move of row.getAnimations()) move.cancel();

    table.forEach((entry, i) => {
      const row = lines.get(entry.team);
      const values = [i + 1, entry.team, entry.played, `${entry.won}-${entry.lost}`, `${entry.gamesWon}:${entry.gamesLost}`, entry.points];
      values.forEach((value, column) => {
        const cell = row.cells[column];
        if (column === 1 || cell.textContent === String(value)) return;   // 1 is the team, set once
        cell.textContent = value;
        // A color change is not motion, so it stays under reduced motion
        if (order && column) cell.animate({ color: ['var(--accent)', 'var(--accent)', getComputedStyle(cell).color] }, 1400);
      });
      if (body.rows[i] !== row) body.insertBefore(row, body.rows[i] ?? null);
    });

    if (order) for (const [team, row] of lines) {
      const distance = before.get(team) - row.getBoundingClientRect().top;
      row.classList.toggle('demo-rising', distance > 0);
      if (distance) animate(row, { transform: [`translateY(${distance}px)`, 'none'] }, 400);
    }
    return table.map((entry) => entry.team);
  }

  function renderFixture() {
    const fixture = FIXTURES[results.length];
    play.hidden = !fixture;
    champion.hidden = !!fixture;
    if (fixture) {
      $('.demo-round').textContent = `Series ${results.length + 1} of ${FIXTURES.length}`;
      $('.demo-scores').setAttribute('aria-label', `Result, ${fixture.join(' against ')}`);
      sides.forEach((side, i) => {
        side.querySelector('p').textContent = fixture[i];
        drawCrest(side.querySelector('.demo-crest'), fixture[i], TEAMS[fixture[i]]);
      });
      buttons.forEach((button, i) => {
        const [a, b] = SCORES[i];
        button.setAttribute('aria-label', `${fixture[a > b ? 0 : 1]} win ${Math.max(a, b)}:${Math.min(a, b)}`);
      });
    } else {
      const { team, points, won, lost } = standings(Object.keys(TEAMS), results)[0];
      $('.demo-champion-name').textContent = `${team} win the league`;
      $('.demo-champion-line').textContent = `${points} points, ${won} series won and ${lost} lost`;
      drawCrest(champion.querySelector('.demo-crest'), team, TEAMS[team]);
    }
    if (order) animate(fixture ? $('.demo-versus') : champion, { opacity: [0, 1], transform: ['translateY(6px)', 'none'] }, 320);
  }

  function start() {
    results = [...OPENING];
    order = null;             // no order yet: draw without motion
    status.textContent = 'Pick how the series ended';
    const first = renderTable();
    renderFixture();
    order = first;
  }

  buttons.forEach((button, i) => button.addEventListener('click', (event) => {
    if (event.detail > 1) return;   // the second half of a double click would score the next series
    const [a, b] = SCORES[i];
    const fixture = FIXTURES[results.length];
    const winner = fixture[a > b ? 0 : 1];
    const old = order;
    results.push([...fixture, a, b]);
    order = renderTable();
    renderFixture();

    const climbed = (team) => order.indexOf(team) < old.indexOf(team);
    const place = (team) => PLACES[order.indexOf(team)];
    $('.demo-versus').classList.add('demo-fresh');
    status.textContent = [
      `${winner} win ${Math.max(a, b)}:${Math.min(a, b)} and ${climbed(winner) ? 'move up to' : 'stay'} ${place(winner)}`,
      ...order.filter((team) => team !== winner && climbed(team)).map((team) => `${team} move up to ${place(team)}`),
    ].join('. ');
    if (results.length === FIXTURES.length) $('.demo-again').focus();
  }));

  // The losing side dims while a result is pointed at, but not on a fixture that has only just come up
  for (const button of buttons) for (const type of ['pointerenter', 'focus']) {
    button.addEventListener(type, () => $('.demo-versus').classList.remove('demo-fresh'));
  }

  $('.demo-again').addEventListener('click', () => {
    start();
    buttons[0].focus();
  });
  start();
}

/* ---------- Mount ---------- */

export function mountDemos(root = document) {
  const mounts = { team: mountTeam, league: mountLeague };
  for (const el of root.querySelectorAll('[data-demo]')) mounts[el.dataset.demo]?.(el);
}
