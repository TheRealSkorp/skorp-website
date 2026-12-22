// node tests/when.test.mjs
import assert from 'node:assert/strict';
import { ZONES, NEW_MATCH, checkAhead, dayWindow, fromWall, guessZone, localText, offset, parseClock, parseDate, press, statusOf, toMoment } from '../js/schedule.js';

const HOUR = 36e5, DAY = 24 * HOUR;
const now = Date.UTC(2027, 1, 9, 9), today = Date.UTC(2027, 1, 9);
const iso = (at) => new Date(at).toISOString().slice(0, 16);
const bad = (read, message) => assert.throws(read, (error) => error.name === 'Error' && message.test(error.message) && /^(date|clock)$/.test(error.field), String(message));

/* Dates, on Tuesday 9 February 2027 */
for (const [text, want] of [
  ['9.2.', '2027-02-09'], ['24.2', '2027-02-24'], ['24.2.2027', '2027-02-24'], ['2027-02-24', '2027-02-24'], ['2027-6-5', '2027-06-05'],
  ['2.2.', '2027-02-02'], ['1.2.', '2028-02-01'],     // seven days ago is still this year, eight is not
  ['1/3/2027', '2027-03-01'], ['20.5.27', '2027-05-20'], ['6-7-27', '2027-07-06'], [' 17. 4. ', '2027-04-17'],
  ['today', '2027-02-09'], ['Dnes', '2027-02-09'], ['tomorrow', '2027-02-10'], ['zítra', '2027-02-10'], ['ZITRA', '2027-02-10'],
]) assert.equal(iso(parseDate(text, today)).slice(0, 10), want, text);
assert.equal(iso(parseDate('29.2.2028', today)).slice(0, 10), '2028-02-29');
for (const text of ['31.4.', '29.2.', '40.12.', '1.14.', '2027-02-30', '0.6.']) bad(() => parseDate(text, today), /is not a real date\.$/);
for (const text of ['friday', '7', '24.2.207', '2.2.2.2']) bad(() => parseDate(text, today), /^I can’t read the date ".+"\. Write it as day\.month, e\.g\. 16\.2\. or 16\.2\.2027\.$/);
bad(() => parseDate(' ', today), /^Type a date/);

/* Clocks */
for (const [text, hours, minutes] of [['19:45', 19, 45], ['19.45', 19, 45], ['19h45', 19, 45], ['1945', 19, 45], ['845', 8, 45], ['7', 7, 0], ['9pm', 21, 0], ['6:20 PM', 18, 20], ['12am', 0, 0], ['12pm', 12, 0]]) {
  assert.equal(parseClock(text), hours * HOUR + minutes * 6e4, text);
}
for (const text of ['26:00', '19:75', '14pm', '0pm', '24:00']) bad(() => parseClock(text), /is not a real time\.$/);
for (const text of ['evening', '19:4', '19:']) bad(() => parseClock(text), /^I can’t read the time/);
bad(() => parseClock(''), /^Type a time/);

/* Zones, winter and summer */
const at = (date, clock, zone, from = now) => iso(toMoment(date, clock, zone, from));
for (const [zone, winter, summer] of [['Europe/London', '19:45', '18:45'], ['Europe/Berlin', '18:45', '17:45'], ['Europe/Helsinki', '17:45', '16:45'], ['Europe/Istanbul', '16:45', '16:45']]) {
  assert.equal(at('24.2.', '19:45', zone), `2027-02-24T${winter}`);
  assert.equal(at('8.8.', '19:45', zone), `2027-08-08T${summer}`);
}
assert.equal(localText(Date.UTC(2027, 1, 24, 18, 45), 'Europe/Berlin'), 'Wed 24 Feb 2027, 19:45');

// "today" is the date there: late on New Year’s Eve it is already 2028 in Istanbul
const eve = Date.UTC(2027, 11, 31, 21, 15);
assert.equal(localText(eve, 'Europe/Istanbul'), 'Sat 1 Jan 2028, 00:15');
assert.equal(at('today', '19:45', 'Europe/London', eve), '2027-12-31T19:45');
assert.equal(at('today', '19:45', 'Europe/Istanbul', eve), '2028-01-01T16:45');
assert.equal(at('1.1.', '19:45', 'Europe/London', eve), '2028-01-01T19:45');

/* Clocks go forward on 28 March 2027 at 01:00 UTC, everywhere but Istanbul */
for (const [zone, skipped] of [['Europe/London', '1:30'], ['Europe/Berlin', '2:30'], ['Europe/Helsinki', '3:30']]) bad(() => toMoment('28.3.2027', skipped, zone, now), /clocks go forward/);
assert.equal(at('28.3.2027', '2:30', 'Europe/Istanbul'), '2027-03-27T23:30');
assert.equal(at('28.3.2027', '1:59', 'Europe/Berlin'), '2027-03-28T00:59');
assert.equal(at('28.3.2027', '3:00', 'Europe/Berlin'), '2027-03-28T01:00');

/* Clocks go back on 31 October 2027 at 01:00 UTC: the hour that comes twice means the first one */
assert.equal(at('31.10.2027', '2:30', 'Europe/Berlin'), '2027-10-31T00:30');
assert.equal(at('31.10.2027', '1:30', 'Europe/London'), '2027-10-31T00:30');
assert.equal(at('31.10.2027', '3:00', 'Europe/Berlin'), '2027-10-31T02:00');

/* Every quarter hour for 14 months survives the trip there and back, in every zone */
for (const zone of Object.keys(ZONES)) {
  for (let t = now; t < now + 425 * DAY; t += HOUR / 4) {
    const wall = t + offset(t, zone), back = fromWall(wall, zone);
    assert.ok(back === t || (back === t - HOUR && offset(back, zone) > offset(t, zone)), `${iso(t)} ${zone}`);
  }
}

/* The strips: 27 hours in winter, 26 in summer, exact on both days the clocks change */
const hours = (day) => { const { start, end } = dayWindow(day); return [iso(start), (end - start) / HOUR]; };
assert.deepEqual(hours(today), ['2027-02-08T21:00', 27]);
assert.deepEqual(hours(Date.UTC(2027, 6, 1)), ['2027-06-30T21:00', 26]);
assert.deepEqual(hours(Date.UTC(2027, 2, 28)), ['2027-03-27T21:00', 26]);
assert.deepEqual(hours(Date.UTC(2027, 9, 31)), ['2027-10-30T21:00', 27]);

/* The visitor’s zone */
for (const [mine, want] of [['Europe/London', 'Europe/London'], ['Europe/Lisbon', 'Europe/London'], ['Europe/Prague', 'Europe/Berlin'], ['Europe/Athens', 'Europe/Helsinki'],
  ['Europe/Moscow', 'Europe/Istanbul'], ['America/New_York', 'Europe/Berlin'], ['Atlantic/Reykjavik', 'Europe/Berlin'], ['Asia/Kolkata', 'Europe/Berlin']]) assert.equal(guessZone((t) => offset(t, mine), now), want, mine);

/* 10 minutes to 120 days */
checkAhead(now + 10 * 6e4, now);
checkAhead(now + 120 * DAY, now);
bad(() => checkAhead(now + 10 * 6e4 - 1, now), /less than 10 minutes/);
bad(() => checkAhead(now + 120 * DAY + 1, now), /within the next 120 days/);

/* The match */
const KINGS = 'Harbour Kings', GOATS = 'Fog Hill Goats', one = now + DAY, two = now + 2 * DAY, show = (t) => `[${t}]`;
const lead = (match) => statusOf(match, show).lead;
assert.equal(lead(NEW_MATCH), 'No time yet');
let match = press(NEW_MATCH, 'propose', KINGS, one);
assert.equal(`${lead(match)} ${statusOf(match, show).text}`, 'Time proposed by Harbour Kings, waiting for Fog Hill Goats');
assert.match(statusOf(press(match, 'decline', GOATS), show).text, /^Fog Hill Goats declined \[/);
assert.equal(lead(press(match, 'withdraw', KINGS)), 'Withdrawn');
assert.equal(lead(press(match, 'expire', GOATS)), 'No answer');
match = press(match, 'propose', GOATS, two);        // the other side answers with another time
assert.deepEqual(match.proposal, { team: GOATS, at: two });
match = press(match, 'accept', KINGS);
assert.equal(lead(match), 'Scheduled');
match = press(match, 'propose', KINGS, one);
assert.equal(lead(match), 'New time proposed');
assert.equal(lead(press(match, 'decline', GOATS)), 'Scheduled');       // the agreed time stands
match = press(match, 'accept', GOATS);
assert.deepEqual([match.time, statusOf(match, show).lead, statusOf(match, show).was], [one, 'Rescheduled', show(two)]);
match = press(press(match, 'propose', GOATS, one), 'accept', KINGS);
assert.equal(match.was, two);                         // agreeing on the same time again changes nothing

console.log('when: ok');
