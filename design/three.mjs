// Rebuilds vendor/three/three.module.min.js with only the parts of three.js that js/ uses.
// Run it after using a new THREE.something:
//   npm install --no-save three@0.188 esbuild && node design/three.mjs
import { build } from 'esbuild';
import { usedNames } from '../tests/three.test.mjs';

await build({
  stdin: { contents: `export { ${usedNames().join(', ')} } from 'three';`, resolveDir: '.' },
  bundle: true, minify: true, format: 'esm', legalComments: 'inline',
  outfile: 'vendor/three/three.module.min.js',
});
