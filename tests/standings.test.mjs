// node tests/standings.test.mjs
import assert from 'node:assert/strict';
import { standings } from '../js/demos.js';

const order = (results, teams = ['A', 'B', 'C', 'D']) => standings(teams, results).map((row) => row.team).join('');

// Points: 2:0 gives 3 and 0, 2:1 gives 2 and 1
let rows = standings(['A', 'B', 'C', 'D'], [['A', 'B', 2, 0], ['C', 'D', 1, 2]]);
assert.deepEqual(rows.map((r) => [r.team, r.points]), [['A', 3], ['D', 2], ['C', 1], ['B', 0]]);
assert.deepEqual(rows[1], { team: 'D', played: 1, won: 1, lost: 0, gamesWon: 2, gamesLost: 1, points: 2, headToHead: 0 });

// Head-to-head beats games won: B and A have 3 each, B won their series, A has more games
assert.equal(order([['A', 'B', 1, 2], ['A', 'C', 2, 1], ['B', 'D', 1, 2]], ['A', 'B', 'C', 'D']), 'BADC');

// Three level on points and on head-to-head: games won decides
rows = standings(['A', 'B', 'C'], [['A', 'B', 2, 0], ['B', 'C', 2, 0], ['C', 'A', 2, 0]]);
assert.deepEqual(rows.map((r) => [r.points, r.headToHead, r.gamesWon]), [[3, 3, 2], [3, 3, 2], [3, 3, 2]]);

// Level on points, never met: games won decides. A 3 points from one 2:0, D 3 points from 2:1 and 1:2
assert.equal(order([['A', 'B', 2, 0], ['D', 'C', 2, 1], ['D', 'B', 1, 2]]).slice(0, 2), 'DA');

// All 256 ways to finish the demo's last four series give a full, sane table
const scores = [[2, 0], [2, 1], [1, 2], [0, 2]];
for (let n = 0; n < 256; n++) {
  const pick = (i) => scores[(n >> (i * 2)) & 3];
  rows = standings(['A', 'B', 'C', 'D'], [['A', 'B', 1, 2], ['C', 'D', 2, 0], ['A', 'C', ...pick(0)], ['D', 'B', ...pick(1)], ['B', 'C', ...pick(2)], ['D', 'A', ...pick(3)]]);
  assert.ok(rows.every((r) => r.played === 3 && r.won + r.lost === 3));
  assert.equal(rows.reduce((sum, r) => sum + r.points, 0), 18);
  assert.ok(rows.every((r, i) => !i || rows[i - 1].points >= r.points));
}
console.log('standings: ok');
