// Shared by the cup and the medal: a render-on-demand stage, a studio to
// reflect, drag to spin, and helpers that turn drawings into relief maps.
import * as THREE from 'three';
import { sharpness } from './sharpness.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Stage ---------- */

// Draws a frame only after invalidate(), and keeps going while step(dt) returns true.
// Nothing is drawn before start(), which the caller runs once its scene is complete.
// Throws when WebGL is unavailable.
export function createStage(el, { fov, frame, step, onTheme, onEnter }) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 1, 60);
  let raf = 0, last = 0, visible = false, ready = false, env;
  const quality = sharpness(2, () => resize());     // 2 even on 1x screens: thin metal edges need the samples

  function invalidate() {
    if (visible && ready && !raf) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    const moving = step(last ? Math.min((now - last) / 1000, 0.05) : 1 / 60);
    if (moving && last) quality.frame((now - last) / 1000); else quality.rest();
    last = moving ? now : 0;
    if (!renderer.getContext().isContextLost()) renderer.render(scene, camera);
    if (moving) invalidate();
  }
  function relight() {
    env?.dispose();
    env = studio(renderer, dark.matches);
    scene.environment = env.texture;
    onTheme(dark.matches);
    invalidate();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = el;
    if (!w || !h) return;
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    frame(camera, w / h);
    camera.updateProjectionMatrix();
    // Same frame as the resize, so the canvas never flashes empty
    if (visible && ready) renderer.render(scene, camera);
  }
  new ResizeObserver(resize).observe(el);

  new IntersectionObserver((entries) => {
    const entry = entries.at(-1);       // a busy page delivers several at once
    visible = entry.isIntersecting;
    if (!visible) { cancelAnimationFrame(raf); raf = last = 0; return; }
    if (entry.intersectionRatio >= 0.4) { onEnter?.(); onEnter = null; }
    invalidate();
  }, { threshold: [0, 0.4] }).observe(el);

  canvas.addEventListener('webglcontextrestored', relight);
  dark.addEventListener('change', () => { if (ready) relight(); });

  el.append(canvas);
  async function start() {
    relight();
    await renderer.compileAsync(scene, camera);     // off the main thread where supported
    ready = true;
    invalidate();
  }
  return { renderer, scene, invalidate, start };
}

/* ---------- Studio ---------- */

// One shader on a sphere: an ice floor, dark boards, softboxes and a narrow strip
// light. Lights are rectangles seen from the origin, so their edges stay crisp.
const STUDIO = /* glsl */`
  varying vec3 vDir;
  uniform float uDark;

  // az 0 is behind the camera, positive to the right; el is up
  float box(vec3 d, float az, float el, vec2 size, float soft) {
    az = radians(az); el = radians(el);
    vec3 c = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
    float k = dot(d, c);
    if (k < 0.02) return 0.0;
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), c));
    vec2 p = vec2(dot(d, r), dot(d, cross(c, r))) / k;
    return smoothstep(soft, 0.0, length(max(abs(p) - size + soft, 0.0)))
      * mix(0.45, 1.0, smoothstep(1.3, 0.0, length(p / size)));
  }

  vec3 lights(vec3 d) {
    vec3 warm = vec3(1.0, 0.97, 0.93), ice = vec3(0.62, 0.80, 1.0);
    vec3 c = warm * box(d, -56.0, 24.0, vec2(0.50, 1.10), 0.10) * mix(3.4, 3.0, uDark);          // key
    c += ice  * box(d, 70.0, 16.0, vec2(0.30, 1.20), 0.12) * mix(2.2, 1.5, uDark);               // fill
    c += warm * box(d, 31.0, 20.0, vec2(0.045, 1.30), 0.02) * mix(6.0, 7.0, uDark);              // strip
    c += vec3(1.0) * box(d, 0.0, 74.0, vec2(1.1, 0.40), 0.10) * mix(3.0, 2.4, uDark);            // overhead
    c += ice  * box(d, 138.0, 14.0, vec2(0.16, 1.4), 0.06) * mix(0.9, 5.0, uDark);               // rims
    c += warm * box(d, -142.0, 14.0, vec2(0.13, 1.4), 0.06) * mix(0.9, 4.0, uDark);
    return c;
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 up = vec3(d.x, abs(d.y), d.z);
    float below = smoothstep(0.004, -0.004, d.y);

    vec3 wall = mix(vec3(0.085, 0.095, 0.115), vec3(0.62, 0.65, 0.70), smoothstep(0.0, 0.8, up.y));
    wall = mix(wall, vec3(0.010, 0.013, 0.020) + vec3(0.045, 0.055, 0.075) * smoothstep(0.0, 0.9, up.y), uDark);
    // On the light page a dark flag behind the object holds its silhouette
    wall *= mix(mix(0.10, 1.0, smoothstep(-0.95, -0.30, d.z)), 1.0, uDark);

    // Ice: a pool of light that falls off towards the boards, and a dimmer
    // mirror image of the lamps
    vec2 spot = d.xz / max(up.y, 0.05) - vec2(-0.25, 0.55);
    float pool = exp(-dot(spot, spot) * 0.55);
    vec3 floorC = mix(vec3(0.09, 0.10, 0.12), vec3(1.0, 1.04, 1.10), pool);
    floorC = mix(floorC, vec3(0.012, 0.016, 0.026) + vec3(0.25, 0.28, 0.33) * pool, uDark);

    vec3 c = mix(wall, floorC, below) + lights(up) * mix(1.0, 0.42, below);
    // Dark boards at the horizon
    c *= 1.0 - 0.85 * smoothstep(0.055, 0.03, abs(d.y - 0.02));
    gl_FragColor = vec4(c, 1.0);
  }`;

function studio(renderer, isDark) {
  const room = new THREE.Scene();
  const walls = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uDark: { value: +isDark } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: STUDIO,
    }));
  room.add(walls);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0, 0.1, 100, { size: 512 });
  pmrem.dispose();
  walls.geometry.dispose();
  walls.material.dispose();
  return target;
}

/* ---------- Drag and keys ---------- */

// Writes to spin.angle and spin.velocity (radians, per second). What happens after
// release is up to the caller's step(). nudge is one arrow key press.
export function dragSpin(el, spin, { invalidate, nudge }) {
  const perPixel = 0.011;
  let lastX = 0, lastT = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.button || spin.held) return;
    el.setPointerCapture(e.pointerId);
    spin.held = true;
    spin.velocity = 0;
    lastX = e.clientX;
    lastT = e.timeStamp;
  });
  el.addEventListener('pointermove', (e) => {
    if (!spin.held) return;
    const turn = (e.clientX - lastX) * perPixel;
    const dt = Math.max((e.timeStamp - lastT) / 1000, 0.004);
    spin.angle += turn;
    spin.velocity += (turn / dt - spin.velocity) * 0.35;
    lastX = e.clientX;
    lastT = e.timeStamp;
    invalidate();
  });
  const release = (e) => {
    if (!spin.held) return;
    spin.held = false;
    // Held still before letting go, or motion is unwelcome: no throw
    if (calm.matches || e.timeStamp - lastT > 80) spin.velocity = 0;
    invalidate();
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!way) return;
    e.preventDefault();
    nudge(way);
    invalidate();
  });
}

/* ---------- Turned shapes ---------- */

// Straight runs with small filleted corners: [r, y, fillet]
export function outline(pts) {
  const path = new THREE.Path();
  const v = pts.map(([x, y, r = 0]) => ({ p: new THREE.Vector2(x, y), r }));
  path.moveTo(v[0].p.x, v[0].p.y);
  for (let i = 1; i < v.length; i++) {
    const { p, r } = v[i];
    if (!r) { path.lineTo(p.x, p.y); continue; }
    const a = p.clone().lerp(v[i - 1].p, r / p.distanceTo(v[i - 1].p));
    const b = p.clone().lerp(v[i + 1].p, r / p.distanceTo(v[i + 1].p));
    path.lineTo(a.x, a.y);
    path.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  return path;
}

// Like THREE.LatheGeometry, but normals come from the curve itself, so creases stay
// crisp and flats stay flat. uv is (turns, length along the profile).
export function lathe(path, turns = 192) {
  const pos = [], nor = [], uv = [], idx = [];
  let rows = 0, length = 0;
  for (const curve of path.curves) {
    const n = curve.isLineCurve ? 1 : 28;
    for (let i = 0; i <= n; i++, rows++) {
      const p = curve.getPoint(i / n), t = curve.getTangent(i / n);
      if (i) length += p.distanceTo(curve.getPoint((i - 1) / n));
      for (let j = 0; j <= turns; j++) {
        const a = j / turns * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
        pos.push(p.x * s, p.y, p.x * c);
        nor.push(t.y * s, -t.x, t.y * c);
        uv.push(j / turns, length);
        if (i && j < turns) {
          const d = rows * (turns + 1) + j, b = d - turns - 1;
          idx.push(b, b + 1, d + 1, b, d + 1, d);
        }
      }
    }
  }
  return geometry(pos, nor, uv, idx);
}

export function geometry(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---------- Relief maps ---------- */

// Draws in white on black and returns the brightness as floats, top row first
export function mask(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  draw(ctx);
  const px = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3] / 255;
  return out;
}

// Two box passes each way. Floats, because 8-bit heights leave terraces in the normals.
export function blur(src, w, h, r) {
  let a = src, b = new Float32Array(src.length);
  const pass = (from, to, n, lines, stride, lineStride) => {
    for (let l = 0; l < lines; l++) {
      const o = l * lineStride;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[o + Math.min(Math.max(i, 0), n - 1) * stride];
      for (let i = 0; i < n; i++) {
        to[o + i * stride] = sum / (2 * r + 1);
        sum += from[o + Math.min(i + r + 1, n - 1) * stride] - from[o + Math.max(i - r, 0) * stride];
      }
    }
  };
  for (let k = 0; k < 2; k++) {
    pass(a, b, w, h, 1, w);
    if (a === src) a = new Float32Array(src.length);
    pass(b, a, h, w, w, 1);
  }
  return a;
}

// rgba(i) writes four bytes per pixel
export function pixels(w, h, write, { repeat, srgb } = {}) {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (let i = 0; i < w * h; i++) write(data, i * 4, i);
  const tex = new THREE.DataTexture(data, w, h);
  tex.flipY = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Heights to a tangent-space normal map. slope is height units per pixel.
export function normals(height, w, h, slope, opts) {
  return pixels(w, h, (data, o, i) => {
    const x = i % w, y = (i / w) | 0;
    const l = y * w + (x + w - 1) % w, r = y * w + (x + 1) % w;
    const u = ((y + h - 1) % h) * w + x, d = ((y + 1) % h) * w + x;
    const nx = (height[l] - height[r]) * slope, ny = (height[d] - height[u]) * slope;
    const k = 127.5 / Math.hypot(nx, ny, 1);
    data[o] = nx * k + 127.5;
    data[o + 1] = ny * k + 127.5;
    data[o + 2] = k + 127.5;
  }, opts);
}

// Hairlines left by polishing: long ones along x, a few stray scratches
export function hairlines() {
  const n = 512;
  const h = mask(n, n, (ctx) => {
    for (let i = 0; i < 520; i++) {
      ctx.globalAlpha = Math.random() * 0.3;
      ctx.fillRect(0, Math.random() * n, n, 0.5 + Math.random());
    }
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = 0.15 + Math.random() * 0.5;
      ctx.lineWidth = 0.5 + Math.random() * 0.5;
      const x = Math.random() * n, y = Math.random() * n, a = (Math.random() - 0.5) * 1.6, len = 20 + Math.random() * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y + len * a * 0.3, x + len, y + len * a);
      ctx.stroke();
    }
  });
  const smudge = blur(h, n, n, 24);
  return {
    normalMap: normals(h, n, n, 1, { repeat: true }),
    roughnessMap: pixels(n, n, (d, o, i) => { d[o + 1] = 255 * Math.min(1, 0.55 + h[i] * 0.5 + (smudge[i] - 0.1) * 1.2); }, { repeat: true }),
  };
}

// Archivo at its widest, close to the site's jersey lettering. Canvas only takes named widths.
export const LETTERING = 'Archivo, system-ui, sans-serif';
export const letteringReady = (text) => document.fonts.load(`600 expanded 40px ${LETTERING}`, text || 'a').catch(() => {});

// Lets the page breathe between heavy steps
export const pause = () => new Promise((done) => setTimeout(done));
