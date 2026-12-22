// node tests/contrast.test.mjs
import assert from 'node:assert/strict';
import { contrast, nudge, palette, lowestContrast } from '../js/demos.js';

// Known WCAG values
assert.equal(contrast('#000000', '#ffffff'), 21);
assert.equal(contrast('#767676', '#ffffff').toFixed(2), '4.54');
assert.equal(contrast('#ff0000', '#ffffff').toFixed(2), '4.00');

// A color that already passes is left alone
assert.equal(nudge('#1f4fd1', '#ffffff', 4.5), '#1f4fd1');

// Every text pair in both themes, for 18 steps per channel (5832 colors)
const steps = Array.from({ length: 18 }, (_, i) => (i * 15).toString(16).padStart(2, '0'));
let worst = [99], moved = 0, count = 0;
for (const r of steps) for (const g of steps) for (const b of steps) {
  const hex = `#${r}${g}${b}`, p = palette(hex);
  count++;
  if (p.light.field !== hex) moved++;
  for (const theme of ['light', 'dark']) {
    const low = lowestContrast(p[theme]);
    assert.ok(low >= 4.5, `${hex} ${theme} only reaches ${low}`);
    if (low < worst[0]) worst = [low, hex, theme];
  }
  assert.ok(contrast(p.dark.button, p.dark.surface) >= 2.9, `${hex} button is lost on the dark surface`);
}
console.log(`contrast: ${count} colors pass, ${moved} needed a new shade, lowest ${worst[0].toFixed(3)} (${worst[1]}, ${worst[2]})`);
