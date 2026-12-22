// Every THREE.something in js/ must exist in the trimmed copy of three.js
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

export function usedNames() {
  const js = new URL('../js/', import.meta.url);
  const code = readdirSync(js).map((file) => readFileSync(new URL(file, js), 'utf8')).join('\n');
  return [...new Set([...code.matchAll(/THREE\.(\w+)/g)].map((match) => match[1]))].sort();
}

if (process.argv[1]?.endsWith('three.test.mjs')) {
  const three = await import('../vendor/three/three.module.min.js');
  for (const name of usedNames()) assert(name in three, `THREE.${name} is missing: run design/three.mjs`);
  console.log('three: ok');
}
