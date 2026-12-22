// node tests/sharpness.test.mjs
import assert from 'node:assert/strict';
import { sharpness } from '../js/sharpness.js';

function play(secondsPerFrame, seconds = 20) {
  const s = sharpness(2, () => {});
  for (let t = 0; t < seconds; ) { const dt = secondsPerFrame(s.ratio); s.frame(dt); t += dt; }
  return s.ratio;
}
assert.equal(play(() => 1 / 60), 2, 'fast enough: stays sharp');
assert.equal(play(() => 1 / 30), 2, 'capped at 30 fps: goes back to sharp');
assert(play((ratio) => ratio ** 2 / 90) < 1.5, 'slow GPU: gives up pixels');
assert(play((ratio) => ratio ** 2 / 10) === 0.75, 'very slow GPU: stops at the floor');
console.log('sharpness: ok');
