/* The schedule bot, playable: two managers agree on a match time.
   <div class="schedule"></div> */

import { drawCrest } from './demos.js';

const MINUTE = 6e4, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const HOME = 'Harbour Kings', AWAY = 'Fog Hill Goats';
const COLORS = ['#1f4fd1', '#17694c'];
const other = (team) => (team === HOME ? AWAY : HOME);

/** The zones the bot knows, west to east: the order of the strips. */
export const ZONES = {
  'Europe/London': ['UK, Ireland, Portugal', 'GMT/BST', 'UK time'],
  'Europe/Berlin': ['Central Europe', 'CET/CEST', 'Central European time'],
  'Europe/Helsinki': ['Eastern Europe', 'EET/EEST', 'Eastern European time'],
  'Europe/Istanbul': ['Turkey, Moscow', 'UTC+3', 'Turkish time'],
};

/* ---------- Zone math. A "wall" is what a clock there shows, stored as if it were UTC ---------- */

const formats = {};

/** How far ahead of UTC a zone is at that moment, in ms. */
export function offset(at, zone) {
  formats[zone] ??= new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
  const name = formats[zone].formatToParts(at).find((part) => part.type === 'timeZoneName').value;   // GMT or GMT+02:00
  const [, sign, hours, minutes] = name.match(/([+-])(\d\d):(\d\d)/) ?? ['', '+', 0, 0];
  return (sign === '-' ? -1 : 1) * (hours * HOUR + minutes * MINUTE);
}

export const toWall = (at, zone) => at + offset(at, zone);

/** The moment a clock there shows `wall`: the first one if it shows it twice, null if it skips it. */
export function fromWall(wall, zone) {
  const before = wall - offset(wall - DAY, zone), after = wall - offset(wall + DAY, zone);
  return [before, after].find((at) => toWall(at, zone) === wall) ?? null;
}

const dayOf = (wall) => wall - (wall % DAY);

function read(wall) {
  const [weekday, day, month, year, time] = new Date(wall).toUTCString().replace(',', '').split(' ');
  return { weekday, date: `${weekday} ${Number(day)} ${month}`, year, time: time.slice(0, 5) };
}

/** Wed 23 Dec 2026, 20:30 */
export function localText(at, zone) {
  const { date, year, time } = read(toWall(at, zone));
  return `${date} ${year}, ${time}`;
}

/** The zone whose clocks run like the visitor’s, winter and summer, otherwise Central Europe. */
export function guessZone(ahead, now) {
  const halfYear = [now, now + 182 * DAY];
  return Object.keys(ZONES).find((zone) => halfYear.every((at) => offset(at, zone) === ahead(at))) ?? 'Europe/Berlin';
}

/* ---------- Reading what people type ---------- */

/** Something in the form that can’t be a match time. `field` names the input to fix. */
export class Unclear extends Error {
  constructor(message, field) { super(message); this.field = field; }
}

const squeeze = (text) => text.trim().toLowerCase().replaceAll(' ', '');

function makeDay(year, month, day) {
  const wall = Date.UTC(year, month - 1, day), date = new Date(wall);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? wall : null;
}

/** 15.12., 15.12.2026, 2026-12-15, today, tomorrow, dnes, zítra. Dates are walls at 00:00. */
export function parseDate(text, today) {
  const t = squeeze(text), soon = new Date(today + 7 * DAY);     // an example that is not in the past
  const example = `${soon.getUTCDate()}.${soon.getUTCMonth() + 1}.`;
  if (!t) throw new Unclear(`Type a date, e.g. ${example} or tomorrow.`, 'date');
  if (['today', 'dnes'].includes(t)) return today;
  if (['tomorrow', 'zitra', 'zítra'].includes(t)) return today + DAY;

  let year, month, day;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) [year, month, day] = iso.slice(1).map(Number);
  else {
    const short = t.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}|\d{2})?)?\.?$/);
    if (!short) throw new Unclear(`I can’t read the date "${text.trim()}". Write it as day.month, e.g. ${example} or ${example}${soon.getUTCFullYear()}.`, 'date');
    [day, month] = [Number(short[1]), Number(short[2])];
    if (short[3]) year = Number(short[3]) + (short[3].length === 2 ? 2000 : 0);
    else {
      // Without a year, a day that was over a week ago means next year’s
      year = new Date(today).getUTCFullYear();
      const day0 = makeDay(year, month, day);
      if (day0 !== null && day0 < today - 7 * DAY) year += 1;
    }
  }
  const result = makeDay(year, month, day);
  if (result === null) throw new Unclear(`${text.trim()} is not a real date.`, 'date');
  return result;
}

/** 20:30, 20.30, 2030, 20, 8pm, 8:15 pm. Returns ms since midnight. */
export function parseClock(text) {
  const t = squeeze(text);
  if (!t) throw new Unclear('Type a time, e.g. 20:30.', 'clock');
  const m = t.match(/^(\d{1,2})(?:[:.h]?(\d{2}))?(am|pm)?$/);
  if (!m) throw new Unclear(`I can’t read the time "${text.trim()}". Write it as hours:minutes, e.g. 20:30.`, 'clock');
  let hours = Number(m[1]);
  const minutes = Number(m[2] ?? 0), unreal = new Unclear(`${text.trim()} is not a real time.`, 'clock');
  if (m[3]) {
    if (hours < 1 || hours > 12) throw unreal;
    hours = (hours % 12) + (m[3] === 'pm' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59) throw unreal;
  return hours * HOUR + minutes * MINUTE;
}

/** The exact moment someone in that zone means. */
export function toMoment(date, clock, zone, now) {
  const at = fromWall(parseDate(date, dayOf(toWall(now, zone))) + parseClock(clock), zone);
  if (at === null) throw new Unclear('That time does not exist there (the clocks go forward that night). Pick another time.', 'clock');
  return at;
}

/** At least 10 minutes and at most 120 days ahead. */
export function checkAhead(at, now) {
  if (at < now + 10 * MINUTE) throw new Unclear('That time is in the past or less than 10 minutes away.', 'clock');
  if (at > now + 120 * DAY) throw new Unclear('Pick a time within the next 120 days.', 'date');
}

/* ---------- The match: what each press does, and the card’s words for it ---------- */

export const NEW_MATCH = { time: null, was: null, proposal: null, note: null };

export function press(match, action, team, at) {
  const { proposal } = match;
  if (action === 'propose') return { ...match, note: null, proposal: { team, at } };
  if (action === 'accept') {
    const was = proposal.at === match.time ? match.was : match.time;
    return { time: proposal.at, was, proposal: null, note: null };
  }
  return { ...match, proposal: null, note: { how: action, team, at: proposal.at } };   // decline, withdraw, expire
}

/** state colors the card, lead and text are the status line, was is struck through */
export function statusOf({ time, was, proposal, note }, show) {
  if (proposal) return {
    state: 'open',
    lead: time ? 'New time proposed' : 'Time proposed',
    text: `by ${proposal.team}, waiting for ${other(proposal.team)}${time ? '. Until then the match stays at its current time' : ''}`,
  };
  if (time && was) return { state: 'done', lead: 'Rescheduled', text: 'was', was: show(was) };
  if (time) return { state: 'done', lead: 'Scheduled', text: `${HOME} and ${AWAY} agreed on a time` };
  if (note?.how === 'decline') return { state: 'none', lead: 'Declined', text: `${note.team} declined ${show(note.at)}. Waiting for a new proposal` };
  if (note?.how === 'expire') return { state: 'none', lead: 'No answer', text: `The proposed time ${show(note.at)} passed. Waiting for a new proposal` };
  if (note) return { state: 'none', lead: 'Withdrawn', text: `The proposal for ${show(note.at)} was taken back. Waiting for a new proposal` };
  return { state: 'none', lead: 'No time yet', text: 'Propose one to the other team' };
}

/* ---------- The strips ---------- */

/** From the first midnight of that date in any zone to the last one that ends it. */
export function dayWindow(day) {
  const zones = Object.keys(ZONES);
  return {
    start: Math.min(...zones.map((zone) => fromWall(day, zone))),
    end: Math.max(...zones.map((zone) => fromWall(day + DAY, zone))),
  };
}

// How light each hour is, 0 to 100: dark nights, plain days, floodlit evenings
const LIGHT = [0, 0, 0, 0, 0, 0, 8, 18, 28, 36, 40, 40, 40, 40, 40, 44, 54, 70, 86, 100, 100, 100, 76, 26];
const BEFORE = 8, AFTER = 9;     // spare hours on both ends, for the phone where the strips move

const untilText = (at, now) => {
  const hours = (at - now) / HOUR, format = new Intl.RelativeTimeFormat('en', { numeric: 'always' });
  if (hours < 1) return format.format(Math.round(hours * 60), 'minute');
  return hours < 24 ? format.format(Math.round(hours), 'hour') : format.format(Math.round(hours / 24), 'day');
};

/* ---------- Mount ---------- */

const seatInput = (team, i) => `<label><input type="radio" name="schedule-seat" value="${team}"${i ? '' : ' checked'}><span>${team}</span></label>`;
const chip = (field, text, lang = 'en') => `<button class="schedule-chip" type="button" data-field="${field}" lang="${lang}">${text}</button>`;

export function mountSchedule(slot) {
  const now = Date.now();
  const nextWeek = new Date(now + 7 * DAY);
  slot.innerHTML = `<div class="schedule-board">
    <div class="schedule-bot">
      <fieldset class="schedule-seats">
        <legend class="bot-label">You’re the manager of</legend>
        <div>${[HOME, AWAY].map(seatInput).join('')}</div>
      </fieldset>
      <div class="bot-msg schedule-card">
        <div class="schedule-match">
          <span class="demo-crest"></span><span class="demo-crest"></span>
          <div><p class="schedule-teams">${HOME} vs ${AWAY}</p><p class="schedule-format">Best of 3</p></div>
        </div>
        <p class="schedule-status"><strong class="bot-status"></strong> <span></span> <s></s></p>
        <div class="schedule-swap">
          <form class="schedule-form" novalidate>
            <div class="schedule-field">
              <label class="bot-label">Date<input class="bot-input" name="date" maxlength="20" value="tomorrow" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="schedule-hint"></label>
              <div class="schedule-chips" role="group" aria-label="Example dates">${chip('date', 'zítra', 'cs')}${chip('date', `${nextWeek.getDate()}.${nextWeek.getMonth() + 1}.`)}</div>
            </div>
            <div class="schedule-field">
              <label class="bot-label">Time<input class="bot-input" name="clock" maxlength="10" value="20:30" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="schedule-hint"></label>
              <div class="schedule-chips" role="group" aria-label="Example times">${chip('clock', '8pm')}${chip('clock', '2130')}</div>
            </div>
            <label class="bot-label schedule-zone">Time zone
              <select class="bot-input" name="zone">${Object.entries(ZONES).map(([zone, [name, short]]) => `<option value="${zone}">${name} (${short})</option>`).join('')}</select>
              <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z"/></svg>
            </label>
            <p class="bot-hint schedule-hint" id="schedule-hint"></p>
            <div class="bot-actions">
              <button class="button button-primary" type="submit">Propose this time</button>
              <button class="button button-secondary" type="button" data-press="cancel">Cancel</button>
            </div>
          </form>
          <div class="schedule-answer">
            <dl></dl>
            <div class="schedule-turn">
              <p class="bot-status is-plain"></p>
              <p class="bot-hint"></p>
              <div class="bot-actions"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <figure class="schedule-clocks">
      <figcaption class="schedule-date"></figcaption>
      <div class="schedule-rows">
        ${Object.entries(ZONES).map(([zone, [name]]) => `
        <div class="schedule-row" data-zone="${zone}">
          <p class="schedule-name">${name} <span></span></p>
          <p class="schedule-time"><b></b><span></span></p>
          <div class="schedule-strip" aria-hidden="true"><div class="schedule-tape"></div></div>
        </div>`).join('')}
        <div class="schedule-moment">
          <div class="schedule-line"></div>
          <div class="schedule-puck" role="slider" tabindex="0" aria-label="Match time" aria-valuemin="0" aria-valuemax="1425">
            <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M237.66,133.66l-32,32a8,8,0,0,1-11.32-11.32L212.69,136H43.31l18.35,18.34a8,8,0,0,1-11.32,11.32l-32-32a8,8,0,0,1,0-11.32l32-32a8,8,0,0,1,11.32,11.32L43.31,120H212.69l-18.35-18.34a8,8,0,0,1,11.32-11.32l32,32A8,8,0,0,1,237.66,133.66Z"/></svg>
          </div>
        </div>
      </div>
      <p class="schedule-help">Drag sideways to change the time<span class="schedule-keys">, or use the arrow keys</span></p>
    </figure>
    <p class="visually-hidden" role="status"></p>
  </div>`;

  const $ = (selector) => slot.querySelector(selector);
  const form = $('form'), { date, clock, zone } = form.elements;
  const card = $('.schedule-card'), answer = $('.schedule-answer'), hint = $('.schedule-hint');
  const clocks = $('.schedule-clocks'), rows = $('.schedule-rows'), puck = $('.schedule-puck'), say = $('[role="status"]');
  const seats = [...slot.querySelectorAll('[name="schedule-seat"]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const glide = (el, frames) => calm.matches || el.animate(frames, { duration: 300, easing: getComputedStyle(slot).getPropertyValue('--ease') || 'ease-out' });

  zone.value = guessZone((at) => -new Date(at).getTimezoneOffset() * MINUTE, now);
  slot.querySelectorAll('.demo-crest').forEach((crest, i) => drawCrest(crest, [HOME, AWAY][i], COLORS[i]));

  let match = NEW_MATCH, seat = HOME, asking = true;   // asking: the form is open
  let shown = now;                                      // the moment on the strips
  const strips = [...slot.querySelectorAll('.schedule-row')].map((row) => ({ row, zone: row.dataset.zone, tape: row.querySelector('.schedule-tape') }));
  const show = (at) => localText(at, zone.value);

  /* ---------- Strips ---------- */

  function drawStrips(at) {
    shown = at;
    const day = dayOf(toWall(at, zone.value)), today = read(day);
    const { start, end } = dayWindow(day), hours = (end - start) / HOUR, t = (at - start) / HOUR;
    clocks.style.setProperty('--schedule-hours', hours);
    clocks.style.setProperty('--schedule-t', t);
    const side = t / hours < 0.5 ? 'right' : 'left';
    const flips = rows.dataset.side && rows.dataset.side !== side;
    rows.dataset.side = side;
    $('.schedule-date').textContent = new Date(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

    for (const strip of strips) {
      const here = read(toWall(at, strip.zone));
      const name = strip.row.querySelector('.schedule-name'), time = strip.row.querySelector('.schedule-time');
      strip.row.toggleAttribute('data-mine', strip.zone === zone.value);
      name.querySelector('span').textContent = `UTC+${offset(at, strip.zone) / HOUR}`;
      time.querySelector('b').textContent = here.time;
      time.querySelector('span').textContent = here.weekday === today.weekday ? '' : here.weekday;
      if (flips) glide(name, { opacity: [0, 1] });
      drawHours(strip, day, start, hours);
      const over = BEFORE + Math.floor(t);
      [...strip.tape.children].forEach((cell, i) => {     // the line runs through this number, or this weekday next door
        cell.classList.toggle('is-now', i === over || (i === over - 1 && 'midnight' in cell.dataset));
      });
    }

    puck.setAttribute('aria-valuenow', (toWall(at, zone.value) - day) / MINUTE);
    puck.setAttribute('aria-valuetext', strips.map((strip) => `${read(toWall(at, strip.zone)).time} ${ZONES[strip.zone][0]}`).join(', '));
  }

  /** The hours only change with the date. When summer time moves a zone, its strip slides over. */
  function drawHours(strip, day, start, hours) {
    const first = (toWall(start, strip.zone) - day) / HOUR;
    if (strip.start === start) return;
    strip.start = start;
    strip.tape.replaceChildren(...Array.from({ length: BEFORE + hours + AFTER }, (_, i) => {
      const wall = toWall(start + (i - BEFORE) * HOUR, strip.zone), hour = (wall % DAY) / HOUR;
      const cell = document.createElement('span');
      cell.style.setProperty('--schedule-light', `${LIGHT[hour]}%`);
      if (dayOf(wall) !== day) cell.className = 'is-other-day';
      if (!hour) {
        cell.dataset.midnight = read(wall).weekday;
        cell.toggleAttribute('data-tight', i - BEFORE === hours - 1);     // one hour is no room for a name
      } else if (hour % 3 === 0) cell.textContent = String(hour).padStart(2, '0');
      return cell;
    }));
    if (strip.first !== undefined && strip.first !== first) {
      const left = Number.parseFloat(getComputedStyle(strip.tape).translate) || 0;     // a slide still under way
      const width = strip.tape.firstChild.getBoundingClientRect().width;
      for (const slide of strip.tape.getAnimations()) slide.cancel();
      glide(strip.tape, { translate: [`${left + (first - strip.first) * width}px`, '0px'] });
    }
    strip.first = first;
  }

  /* ---------- Typing ---------- */

  /** Reads the form, moves the strips and says what it understood. Returns the moment, or the Unclear. */
  function understand(typing = false) {
    let result;
    try {
      const at = toMoment(date.value, clock.value, zone.value, Date.now());
      drawStrips(at);
      checkAhead(at, Date.now());
      hint.textContent = `I read that as ${show(at)}`;
      result = at;
    } catch (error) {
      if (!(error instanceof Unclear)) throw error;
      hint.textContent = typing ? '' : error.message;     // half a date is not a mistake yet
      result = error;
    }
    for (const input of [date, clock]) if (result.field !== input.name) input.removeAttribute('aria-invalid');
    return result;
  }

  /** Marks the field that is wrong, once the visitor is done with it. */
  function check() {
    const result = understand();
    if (result instanceof Unclear) form.elements[result.field].setAttribute('aria-invalid', 'true');
    return result;
  }

  /** The line writes into the time field, everything else follows from there. Skipped hours are stepped over. */
  function slideTo(minutes, direction = 1) {
    const day = dayOf(toWall(shown, zone.value));
    let to = Math.min(1425, Math.max(0, Math.round(minutes / 15) * 15));
    while (fromWall(day + to * MINUTE, zone.value) === null) to += 15 * direction;
    const text = read(day + to * MINUTE).time;
    try { parseDate(date.value, day); } catch { date.value = `${new Date(day).getUTCDate()}.${new Date(day).getUTCMonth() + 1}.`; }
    if (clock.value === text) return;
    clock.value = text;
    check();
  }

  /* ---------- The card ---------- */

  function render() {
    const status = statusOf(match, show), { proposal, time, note } = match;
    card.dataset.state = status.state;
    $('.schedule-status strong').textContent = status.lead;
    $('.schedule-status span').textContent = status.text;
    $('.schedule-status s').textContent = status.was ?? '';
    for (const input of seats) input.checked = input.value === seat;

    form.classList.toggle('is-away', !asking);
    answer.classList.toggle('is-away', asking);
    form.querySelector('[data-press]').hidden = match === NEW_MATCH;

    answer.querySelector('dl').replaceChildren(...[['Match time', time], ['Proposed time', proposal?.at ?? (time ? null : note?.at)]].filter(([, at]) => at).map(([label, at]) => {
      const { date: day, time: hour } = read(toWall(at, zone.value));
      const row = document.createElement('div');
      row.innerHTML = '<dt></dt><dd></dd>';
      row.toggleAttribute('data-gone', !time && !proposal);
      row.children[0].textContent = label;
      row.children[1].textContent = `${day}, ${hour}`;
      if (at === (proposal?.at ?? time)) row.append(Object.assign(document.createElement('dd'), { textContent: `${untilText(at, Date.now())}, ${ZONES[zone.value][2]}` }));
      return row;
    }));

    let turn = `Now you’re ${seat}`, hint = 'Type a new time and send it to the other team', buttons = [['ask', 'Propose a time', true]];
    if (proposal && proposal.team === seat) {
      hint = 'This is your team’s own proposal. The other team has to accept it';
      buttons = [['withdraw', 'Withdraw'], ['ask', 'Propose another time']];
    } else if (proposal) {
      hint = `${proposal.team} are waiting for your answer`;
      buttons = [['accept', 'Accept', true], ['decline', 'Decline'], ['ask', 'Propose another time']];
    } else if (time) {
      turn = time - HOUR > Date.now() ? `Reminder at ${read(toWall(time - HOUR, zone.value)).time}` : 'The reminder goes out now';
      hint = 'Both teams get it one hour before the match';
      buttons = [['ask', 'Propose a new time']];
    }
    answer.querySelector('.bot-status').textContent = turn;
    answer.querySelector('.bot-hint').textContent = hint;
    answer.querySelector('.bot-actions').replaceChildren(...buttons.map(([action, label, primary]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `button ${primary ? 'button-primary' : 'button-secondary'}`;
      button.dataset.press = action;
      button.textContent = label;
      return button;
    }));

    clocks.dataset.line = asking || proposal ? 'open' : time ? 'agreed' : 'none';
    clocks.toggleAttribute('data-locked', !asking);
    puck.tabIndex = asking ? 0 : -1;
    puck.setAttribute('aria-disabled', String(!asking));
    if (asking) understand();
    else drawStrips(proposal?.at ?? time ?? shown);
    return `${status.lead}, ${status.text} ${status.was ?? ''}`.trim();
  }

  /** Changes the card, says so, and keeps the keyboard where the next press is. */
  function change(update, announce = true) {
    update();
    const line = render();
    if (announce) say.textContent = [line, ...[...answer.querySelectorAll('.schedule-turn p')].map((p) => p.textContent)].join('. ');
    (asking ? date : answer.querySelector('button')).focus({ preventScroll: true });
  }

  form.addEventListener('input', () => understand(true));
  form.addEventListener('change', check);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const at = check();
    if (at instanceof Unclear) {
      say.textContent = at.message;
      form.elements[at.field].focus();
      return;
    }
    change(() => {
      match = press(match, 'propose', seat, at);
      seat = other(seat);
      asking = false;
    });
  });

  // So would holding Enter down
  slot.addEventListener('keydown', (event) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); });
  slot.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (event.detail > 1) return event.preventDefault();     // the second half of a double click would press whatever comes next
    if (button.dataset.field) {
      form.elements[button.dataset.field].value = button.textContent;
      check();
    }
    const action = button.dataset.press;
    if (action === 'ask' || action === 'cancel') change(() => { asking = action === 'ask'; }, false);
    else if (action) change(() => {
      const late = action === 'accept' && match.proposal.at <= Date.now();     // the page was open for days
      match = press(match, late ? 'expire' : action, seat);
      if (action === 'decline') seat = other(seat);     // the other team is asked for a new time
    });
  });

  for (const input of seats) input.addEventListener('change', () => { seat = input.value; render(); });

  /* ---------- The line ---------- */

  puck.addEventListener('keydown', (event) => {
    const value = Number(puck.getAttribute('aria-valuenow'));
    const step = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[event.key];
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? 1425 : value + step;
    if (Number.isNaN(to) || !asking) return;
    event.preventDefault();
    slideTo(to, Math.sign(step ?? 1));
  });

  let drag = null;
  rows.addEventListener('pointerdown', (event) => {
    if (!asking || event.button) return;
    const box = rows.getBoundingClientRect(), day = dayOf(toWall(shown, zone.value));
    drag = {
      day, box, x: event.clientX, from: (toWall(shown, zone.value) - day) / MINUTE,
      start: dayWindow(day).start,
      hour: strips[0].tape.firstChild.getBoundingClientRect().width,
      moves: getComputedStyle(rows).getPropertyValue('--schedule-moves').trim(),   // the line, or on a phone the strips under it
    };
    rows.setPointerCapture(event.pointerId);
  });
  const follow = (event) => {
    if (!drag) return;
    if (drag.moves === 'strips') {
      if (clocks.classList.contains('is-dragging')) slideTo(drag.from - ((event.clientX - drag.x) / drag.hour) * 60);
      return;
    }
    const at = drag.start + ((event.clientX - drag.box.left) / drag.hour) * HOUR;
    slideTo((toWall(at, zone.value) - drag.day) / MINUTE);
  };
  rows.addEventListener('pointermove', (event) => {
    if (drag && Math.abs(event.clientX - drag.x) > 3) clocks.classList.add('is-dragging');
    follow(event);
  });
  rows.addEventListener('pointerup', (event) => {
    follow(event);
    if (drag) puck.focus({ preventScroll: true });
  });
  rows.addEventListener('lostpointercapture', () => {
    drag = null;
    clocks.classList.remove('is-dragging');
  });

  render();
}
