// node tests/transfer.test.mjs
import assert from 'node:assert/strict';
import { TEAMS, closedBecause, register, sections, sign } from '../js/transfer.js';

const fields = (over) => ({ name: 'Rookie', number: '17', positions: ['Attacker'], ...over });

// The form: names are tidied, numbers go from 0 to 99, at least one position, always in the same order
assert.deepEqual(register(fields({ name: '  Two   words ', number: '07', positions: ['Goalie', 'Attacker'] })), {
  player: { name: 'Two words', number: 7, positions: ['Attacker', 'Goalie'] }, errors: {},
});
for (const number of ['0', '99', ' 5 ']) assert.deepEqual(register(fields({ number })).errors, {});
for (const number of ['', ' ', '-1', '100', '1.', '1e', 'ab']) assert.deepEqual(Object.keys(register(fields({ number })).errors), ['number'], number);
assert.deepEqual(Object.keys(register({ name: '  ', number: 'x', positions: ['Coach'] }).errors), ['name', 'number', 'positions']);

// Signing: 12 players in every phase, 5 signings in the regular season, none in the play-offs
const team = (size, used) => ({ roster: Array.from({ length: size }, () => ({})), used });
assert.equal(closedBecause(team(11, 4), 'regular'), '');
assert.match(closedBecause(team(11, 5), 'regular'), /last signing/);
assert.equal(closedBecause(team(11, 5), 'preseason'), '');
assert.match(closedBecause(team(12, 0), 'preseason'), /12 players/);
assert.match(closedBecause(team(3, 0), 'playoffs'), /closed/);

// Only the regular season counts, and the team it started from is left alone
const before = team(9, 3), player = { name: 'Rookie' };
assert.equal(sign(before, player, 'regular').used, 4);
assert.equal(sign(before, player, 'preseason').used, 3);
assert.equal(sign(before, player, 'regular').roster.at(-1), player);
assert.equal(before.roster.length, 9);

// Sections: management first, GM before AM, more than one position is Flex, sorted by number and then name
const p = (name, number, positions, role) => ({ name, number, positions, role });
const names = sections([
  p('b', 9, ['Attacker']), p('A', 9, ['Attacker']), p('c', 2, ['Attacker']), p('am', 1, ['Goalie'], 'AM'), p('gm', 50, ['Goalie'], 'GM'),
  p('g', 30, ['Goalie']), p('f', 3, ['Attacker', 'Goalie']),
]).map(([title, players]) => [title, players.map(({ name }) => name).join(' ')]);
assert.deepEqual(names, [['Management', 'gm am'], ['Goalies', 'g'], ['Attackers', 'c A b'], ['Flex', 'f']]);

// Every team can make an offer when the demo starts, and its GM comes first
for (const { name, roster, used } of TEAMS) {
  assert.equal(closedBecause({ roster, used }, 'regular'), '', name);
  assert.equal(roster[0].role, 'GM', name);
  assert.equal(sections(roster).flatMap(([, players]) => players).length, roster.length, name);
}
console.log('transfer: ok');
