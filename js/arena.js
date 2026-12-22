// Hero rink: a goal seen from the slot, with five targets to shoot at.
// World units are metres. Goal line at z = 0, the shooter stands on +z, ice at y = 0.
import * as THREE from 'three';
import { sharpness } from './sharpness.js';

const POST_X = 0.945, BAR_Y = 1.25, PIPE_R = 0.03;   // 6 x 4 ft opening, 2 3/8 in pipe
const BOARD_Z = -3.35, BOARD_H = 1.07, CORNER_R = 8.53, CORNER_X = 4.42;
const PUCK_SCALE = 1.35, PUCK_R = 0.0381 * PUCK_SCALE, PUCK_H = 0.0254 * PUCK_SCALE;
const TARGET_R = 0.15, POOL = 10, REST = 2;
const LAMP = new THREE.Vector3(0.62, 1.86, -3.62);
const STEP = 1 / 240, GRAVITY = 9.81;
const BEST_KEY = 'skorp-arena-best';

const SPOTS = [
  { name: 'Top left', x: -0.7, y: 1.0 },
  { name: 'Top right', x: 0.7, y: 1.0 },
  { name: 'Bottom left', x: -0.7, y: 0.2 },
  { name: 'Bottom right', x: 0.7, y: 0.2 },
  { name: 'Five-hole', x: 0, y: 0.24 },
];

// Seeded, so the scratches and the shards look the same on every visit
let seed = 7;
const rnd = (a = 0, b = 1) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296);
};
const clamp = THREE.MathUtils.clamp;

/* ---------- Shaders ---------- */

const VERT = /* glsl */`
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const COMMON = /* glsl */`
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
uniform float uDark, uAmb, uKey, uGoal, uSpin;
uniform vec3 uIce, uPage, uRed, uBlue, uBoard, uKick, uNet, uLamp;
uniform vec2 uRes, uFade;
float sat(float v) { return clamp(v, 0., 1.); }
float aaw(float d) { return max(length(vec2(dFdx(d), dFdy(d))), 1e-5); }
float fill(float d) { return sat(.5 - d / aaw(d)); }
float stripe(float d, float hw) { float w = aaw(d); return sat((hw - abs(d)) / w + .5) * min(1., 2. * hw / w); }
// The overhead light: one soft pool on the crease
float pool(vec3 p) { vec2 q = vec2(p.x / 2.8, (p.z - .5) / 3.3); return exp(-dot(q, q)); }
// The goal light: a reflector turning behind the glass
// It tints rather than adds: red light on top of blue ice would turn purple.
vec3 beacon(vec3 c, vec3 p, float gain) {
  vec3 d = p - uLamp;
  float lobe = pow(max(dot(normalize(d.xz), vec2(cos(uSpin), sin(uSpin))), 0.), 3.);
  float k = sat(uGoal * gain * (.18 + lobe) / (1. + dot(d, d) * .035));
  float grey = dot(c, vec3(.3, .5, .2));
  return mix(c, grey * vec3(1.9, .3, .26) + vec3(.05, .003, .002), k * .85);
}
// Toward the text everything dissolves into the page
float textSide(float shift) { return smoothstep(uFade.x + shift, uFade.y + shift * .5, gl_FragCoord.x / uRes.x); }
float dither() { return (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; }`;

const ICE_FRAG = /* glsl */`
${COMMON}
uniform sampler2D tRefl, tScratch, tShadow;
uniform vec4 uPucks[${POOL + REST}];
uniform float uScratch, uShade;

void lines(vec2 q, out float red, out float blue) {
  float ax = abs(q.x);
  red = stripe(q.y, .025);
  // Crease
  float front = step(0., q.y);
  red = max(red, stripe(ax - 1.22, .025) * front * step(q.y, 1.364));
  red = max(red, stripe(length(q) - 1.83, .025) * step(1.364, q.y));
  red = max(red, stripe(q.y - 1.22, .025) * step(1.09, ax) * step(ax, 1.22));
  blue = front * fill(max(ax - 1.22, length(q) - 1.83));
  // Faceoff circles, dots, hash marks
  vec2 c = abs(vec2(ax - 6.71, q.y - 6.1));
  red = max(red, stripe(length(c) - 4.57, .025));
  red = max(red, fill(length(c) - .305));
  red = max(red, stripe(c.y - .85, .025) * step(4.57, c.x) * step(c.x, 5.18));
  red = max(red, stripe(c.x - .53, .025) * step(.61, c.y) * step(c.y, 1.83));
  red = max(red, stripe(c.y - .61, .025) * step(.53, c.x) * step(c.x, 1.45));
  // Trapezoid behind the goal line
  red = max(red, stripe((ax - 3.35 + q.y * .2746) * .964, .025) * step(q.y, 0.));
}

void main() {
  vec3 V = vW - cameraPosition;
  float dist = length(V); V /= dist;
  vec2 p = vW.xz;

  float s1 = texture2D(tScratch, p / 3.7).r;
  float s2 = texture2D(tScratch, vec2(p.x * .8 - p.y * .6, p.x * .6 + p.y * .8) / 5.9 + .37).r;
  float scratch = s1 * .65 + s2 * .5;
  float cloud = textureLod(tScratch, p / 9., 5.5).r - textureLod(tScratch, p / 4.3 + .2, 6.).r;

  // Paint sits under the surface, so it slides a little against the scratches
  float red, blue;
  lines(p + V.xz / max(-V.y, .06) * .014, red, blue);
  vec3 albedo = mix(uIce, mix(uIce, uBlue + vec3(0., .3, .1), mix(.2, .24, uDark)), blue);
  albedo = mix(albedo, uRed * mix(1., .8, uDark), red * .9);

  float P = pool(vW);
  float light = uAmb + uKey * P * (1. + cloud * 1.6);
  float shade = texture2D(tShadow, vec2(p.x / 6. + .5, .5 - (p.y - .2) / 4.5)).r;
  light *= 1. - uShade * shade;
  for (int i = 0; i < ${POOL + REST}; i++) {
    vec4 k = uPucks[i];
    float soft = .012 + k.z * .55;
    float d = length(p - k.xy - vec2(.12, -.22) * k.z) - ${PUCK_R.toFixed(4)};
    light *= 1. - .8 * k.w * smoothstep(soft + .02, -soft, d) / (1. + k.z * k.z * 40.);
  }
  vec3 col = albedo * light + uScratch * scratch * (.25 + P);

  // Reflection: sharp where a thing touches the ice, streaked further away from it
  float hitZ = p.y > -.45 ? -.2 : ${BOARD_Z.toFixed(2)};
  float along = (hitZ - p.y) / min(p.y - cameraPosition.z, -.01);
  float travel = along * dist;
  float blur = travel / (travel + dist) * .19 + .002;
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.x += (cloud * .5 + (scratch - .15) * .02) * blur * .25;
  float lod = clamp(log2(blur * uRes.y * .05), 0., 5.);
  vec4 r = vec4(0.); float wsum = 0.;
  for (int i = -5; i <= 5; i++) {
    float o = float(i) / 5.;
    float w = exp(-o * o * 2.2);
    r += textureLod(tRefl, uv + vec2(0., o * blur), lod) * w; wsum += w;
  }
  r /= wsum;
  float F = .03 + .97 * pow(1. - sat(-V.y), 5.);
  F *= mix(.62, .9, uDark) * (1. - scratch * .55);
  vec3 sky = mix(vec3(.70, .80, .88), uPage * 1.5, uDark);
  // Rows of ceiling lights, far off, smeared by the ice into long soft streaks
  float az = -V.x / V.z + (cloud * .5 + (scratch - .15) * .05), el = V.y / V.z, lights = 0.;
  for (int i = 0; i < 4; i++) { float d = (az - .33 + float(i) * .2) / .032; lights += exp(-d * d); }
  lights *= smoothstep(.1, .4, el) * smoothstep(.7, .36, el);
  sky += lights * mix(.45, .75, uDark);
  vec3 mirror = r.rgb + (1. - r.a) * sky;
  col += uDark * scratch * lights * .05;
  col = mix(col, mirror, F);

  col = beacon(col, vW, .95);
  float fade = 1. - smoothstep(.55, 1.05, length(vec2(p.x / 9.5, min(0., p.y - 4.) / 12.)));
  gl_FragColor = vec4(col, fade * textSide(0.) * smoothstep(0., .13, gl_FragCoord.y / uRes.y));
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither();
}`;

const BOARD_FRAG = /* glsl */`
${COMMON}
void main() {
  float s = vUv.x, y = vUv.y;
  float seam = stripe(mod(s + 1.05, 2.44) - 1.22, .004);
  vec3 c = uBoard;
  c = mix(c, uKick, smoothstep(.206, .2, y));
  c *= 1. - .35 * smoothstep(.012, 0., abs(y - .203));
  c = mix(c, c * .55, seam);
  c *= mix(.72, 1., smoothstep(0., .5, y));                       // the ice bounces less light up low
  c = mix(c, uBlue * mix(.9, .75, uDark), smoothstep(1., 1.004, y));   // dasher cap
  c *= 1. + .35 * smoothstep(1.045, 1.07, y);
  float P = exp(-pow(vW.x / 3.4, 2.));
  vec3 col = c * (uAmb + uKey * P * .62);
  col = beacon(col, vec3(vW.x, abs(vW.y), vW.z + .5), 1.);
  float a = textSide(.13);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb += dither();
}`;

const GLASS_FRAG = /* glsl */`
${COMMON}
void main() {
  float s = vUv.x, y = vUv.y;
  float g = mod(s + .61, 1.22) - .61;
  float edge = stripe(g, .011);
  float P = exp(-pow(vW.x / 3.2, 2.));
  float streak = smoothstep(.5, .0, abs(fract((s * .8 + y * .35) * .41) - .5)) * .5;
  vec3 tint = mix(vec3(.62, .69, .78), vec3(.55, .64, .78), uDark);
  float a = mix(.10, .035, uDark) + streak * mix(.05, .03, uDark);
  a = mix(a, mix(.5, .34, uDark), edge);
  a *= P * smoothstep(3.1, 1.5, y) * textSide(.1);
  vec3 col = beacon(tint * mix(1., .3 + .7 * P, uDark), vec3(vW.x, abs(vW.y), vW.z + .4), 1.);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

// Cords are drawn from the pattern's own derivatives (after Ben Golus' pristine grid): thinner than a
// pixel fades out instead of breaking up, so there is no moire at any distance
const NET_FRAG = /* glsl */`
${COMMON}
uniform float uCell, uCord;
void main() {
  vec2 g = vec2(vUv.x + vUv.y, vUv.x - vUv.y) / uCell;
  vec2 d = vec2(aaw(g.x), aaw(g.y));
  vec2 w = vec2(uCord / uCell);
  vec2 dw = clamp(w, d, vec2(.5)), aa = d * 1.2;
  vec2 v = abs(fract(g) - .5) * 2.;
  vec2 l = smoothstep(dw + aa, dw - aa, 1. - v) * clamp(w / dw, 0., 1.);
  l = mix(l, w, clamp(d * 2. - 1., 0., 1.));
  float a = l.x + l.y - l.x * l.y;
  vec3 N = normalize(vN); N.y *= sign(vW.y + 1e-4);
  float up = .5 + .5 * dot(N * sign(dot(N, vec3(0., .35, 1.))), normalize(vec3(.25, .75, .6)));
  float h = abs(vW.y);
  float light = uAmb + uKey * (.42 + .5 * up) * mix(.72, 1., smoothstep(0., .9, h));
  vec3 col = beacon(uNet * light, vec3(vW.x, h, vW.z), .8);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

/* ---------- Textures ---------- */

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Skate marks: long shallow arcs, drawn wrapped so the tile has no seams
const scratchTexture = () => canvasTexture(1024, 1024, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = '#fff';
  for (let i = 0; i < 420; i++) {
    const x = rnd(0, 1024), y = rnd(0, 1024), a = rnd(0, Math.PI * 2), len = rnd(60, 520), bend = rnd(-0.35, 0.35) * len;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    g.lineWidth = rnd(0.6, 1.7);
    g.globalAlpha = rnd(0, 1) ** 2 * 0.6 + 0.05;
    for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + dx / 2 - dy / len * bend, y + oy + dy / 2 + dx / len * bend, x + ox + dx, y + oy + dy);
      g.stroke();
    }
  }
});

const knurlTexture = () => canvasTexture(1024, 64, (g) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 64);
  g.strokeStyle = '#000'; g.lineWidth = 3;
  g.beginPath();
  for (let x = -64; x < 1088; x += 16) { g.moveTo(x, 14); g.lineTo(x + 36, 50); g.moveTo(x + 36, 14); g.lineTo(x, 50); }
  g.stroke();
});

function drawTarget(g, blue) {
  const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); };
  g.fillStyle = '#e9edf3'; g.fillRect(0, 0, 256, 256);
  disc(140, blue); disc(94, '#f4f7fb'); disc(48, blue);
  g.fillStyle = '#e9edf3'; g.fillRect(0, 0, 10, 10);
}

/* ---------- Geometry ---------- */

function goalFrame() {
  const bend = 0.11, p = new THREE.CurvePath(), v = (x, y) => new THREE.Vector3(x, y, 0);
  p.add(new THREE.LineCurve3(v(-POST_X, 0), v(-POST_X, BAR_Y - bend)));
  p.add(new THREE.QuadraticBezierCurve3(v(-POST_X, BAR_Y - bend), v(-POST_X, BAR_Y), v(-POST_X + bend, BAR_Y)));
  p.add(new THREE.LineCurve3(v(-POST_X + bend, BAR_Y), v(POST_X - bend, BAR_Y)));
  p.add(new THREE.QuadraticBezierCurve3(v(POST_X - bend, BAR_Y), v(POST_X, BAR_Y), v(POST_X, BAR_Y - bend)));
  p.add(new THREE.LineCurve3(v(POST_X, BAR_Y - bend), v(POST_X, 0)));
  return new THREE.TubeGeometry(p, 220, PIPE_R, 20);
}

const rim = (half) => new THREE.CatmullRomCurve3(
  [...half, ...half.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])].map((a) => new THREE.Vector3(...a)), false, 'centripetal');
const TOP_RIM = rim([[-0.9, 1.205, -0.02], [-0.915, 1.225, -0.2], [-0.86, 1.235, -0.42], [-0.6, 1.23, -0.53], [0, 1.225, -0.5]]);
const BASE_RIM = rim([[-POST_X, 0.03, 0], [-1.03, 0.03, -0.4], [-1.0, 0.03, -0.8], [-0.72, 0.03, -1.08], [-0.35, 0.03, -1.08], [0, 0.03, -0.98]]);

// The back and sides of the net: a small Verlet cloth laced to the frame on all four edges
class Net {
  constructor(material) {
    const nx = this.nx = 57, ny = this.ny = 19, n = nx * ny;
    this.pos = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), index = [], a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = i / (nx - 1), t = j / (ny - 1), k = j * nx + i;
      TOP_RIM.getPointAt(s, a); BASE_RIM.getPointAt(s, b);
      a.lerp(b, t).toArray(this.pos, k * 3);
      uv.set([s * 3.25, t * 1.33], k * 2);
      if (i && j) index.push(k - nx - 1, k - 1, k - nx, k - nx, k - 1, k);
    }
    // Constraints: pairs plus rest length, with slack so the cords hang
    const pairs = [], rest = [];
    const link = (p, q, slack) => { pairs.push(p, q); rest.push(this.gap(p, q) * slack); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (i) link(k - 1, k, 1.02);
      if (j) link(k - nx, k, 1.05 + 0.03 * Math.sin(i * 0.9));
    }
    this.pairs = Uint16Array.from(pairs); this.rest = Float32Array.from(rest);
    this.free = Uint8Array.from({ length: n }, (_, k) => { const i = k % nx, j = (k / nx) | 0; return i && j && i < nx - 1 && j < ny - 1 ? 1 : 0; });
    this.prev = this.pos.slice();
    for (let i = 0; i < 160; i++) this.step(0.92);
    this.prev.set(this.pos);
    this.awake = 0;
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
  }
  gap(p, q) {
    const P = this.pos; p *= 3; q *= 3;
    return Math.hypot(P[p] - P[q], P[p + 1] - P[q + 1], P[p + 2] - P[q + 2]);
  }
  step(damp) {
    const { pos: P, prev: O, free, pairs, rest } = this, g = GRAVITY * (2 * STEP) ** 2;
    let most = 0;
    for (let k = 0; k < free.length; k++) {
      if (!free[k]) continue;
      for (let a = k * 3; a < k * 3 + 3; a++) {
        const v = (P[a] - O[a]) * damp;
        O[a] = P[a]; P[a] += v - (a % 3 === 1 ? g : 0);
        if (Math.abs(v) > most) most = Math.abs(v);
      }
    }
    for (let it = 0; it < 5; it++) for (let c = 0; c < rest.length; c++) {
      const p = pairs[c * 2], q = pairs[c * 2 + 1], i = p * 3, j = q * 3;
      const dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);   // hypot is far slower here
      if (d <= rest[c] && d > rest[c] * 0.8) continue;   // slack until pulled tight, but no bunching up
      const share = free[p] + free[q];
      if (!share) continue;
      const f = (d - (d > rest[c] ? rest[c] : rest[c] * 0.8)) / (d || 1) / share, fp = f * free[p], fq = f * free[q];
      P[i] += dx * fp; P[i + 1] += dy * fp; P[i + 2] += dz * fp;
      P[j] -= dx * fq; P[j + 1] -= dy * fq; P[j + 2] -= dz * fq;
    }
    return most;
  }
  // The blow of a landing puck: cords around it are thrown along with it, and the wave runs out from there
  blow(q, v) {
    const { pos: P, prev: O, free } = this;
    for (let k = 0; k < free.length; k++) {
      if (!free[k]) continue;
      const a = k * 3, d2 = (P[a] - q.x) ** 2 + (P[a + 1] - q.y) ** 2 + (P[a + 2] - q.z) ** 2, f = Math.exp(-d2 / 0.05) * STEP * 1.1;
      O[a] -= v.x * f; O[a + 1] -= v.y * f; O[a + 2] -= v.z * f;
    }
  }
  // Push the cords out of the way of a puck. Returns how hard they push back.
  catch(q) {
    const { pos: P, free } = this, R = 0.1;
    let hit = 0;
    for (let k = 0; k < free.length; k++) {
      if (!free[k]) continue;
      const a = k * 3, dx = P[a] - q.x, dy = P[a + 1] - q.y, dz = P[a + 2] - q.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= R) continue;
      const f = (R - d) / (d || 1);
      P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += Math.min(dz * f, 0) - 0.004;
      hit = Math.max(hit, R - d);
    }
    if (hit) this.awake = 1;
    return hit;
  }
}

function topNet(material) {
  const nx = 25, ny = 8, pos = [], uv = [], index = [], p = new THREE.Vector3();
  const depth = (x) => {
    let z = 0;
    for (let i = 0; i <= 80; i++) { TOP_RIM.getPoint(i / 80, p); if (Math.abs(p.x - x) < 0.05) z = Math.min(z, p.z); }
    return z;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i / (nx - 1) * 2 - 1) * (POST_X - 0.035), t = j / (ny - 1), z = depth(x) * t, k = j * nx + i;
    pos.push(x, BAR_Y - 5 * Math.max(0, Math.abs(x) - 0.8) ** 2 - 0.02 * t - 0.055 * Math.sin(Math.PI * t) * Math.cos(x * 1.5), z);
    uv.push(x, z);
    if (i && j) index.push(k - nx - 1, k - 1, k - nx, k - nx, k - 1, k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

// A ribbon along the end boards and into both corners. uv is metres: along the wall, up the wall.
function wall(y0, y1) {
  const pts = [];
  for (let a = 60; a > 0; a -= 4) pts.push([-CORNER_X - Math.sin(a * Math.PI / 180) * CORNER_R, BOARD_Z + CORNER_R * (1 - Math.cos(a * Math.PI / 180)), -CORNER_X - a * Math.PI / 180 * CORNER_R]);
  for (let x = -CORNER_X; x <= CORNER_X + 0.01; x += CORNER_X / 4) pts.push([x, BOARD_Z, x]);
  for (let a = 4; a <= 60; a += 4) pts.push([CORNER_X + Math.sin(a * Math.PI / 180) * CORNER_R, BOARD_Z + CORNER_R * (1 - Math.cos(a * Math.PI / 180)), CORNER_X + a * Math.PI / 180 * CORNER_R]);
  const pos = [], uv = [], index = [];
  pts.forEach(([x, z, s], i) => {
    pos.push(x, y0, z, x, y1, z); uv.push(s, y0, s, y1);
    if (i) { const k = i * 2; index.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function puckGeometry() {
  const r = 0.0381, h = 0.0127, b = 0.0022;
  const prof = [[0, -h], [r - b, -h], [r - b * 0.3, -h + b * 0.3], [r, -h + b], [r, h - b], [r - b * 0.3, h - b * 0.3], [r - b, h], [0, h]];
  const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 48);
  // Knurl only on the rim: everything else reads a flat part of the bump map
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, Math.hypot(pos.getX(i), pos.getZ(i)) > r - 1e-5 ? (pos.getY(i) + h) / (2 * h) : 0.02);
  return geo.scale(PUCK_SCALE, PUCK_SCALE, PUCK_SCALE);
}

// One disc, plus the same disc cut into pieces. Pieces keep their offset from the disc centre.
function targetPieces() {
  const depth = 0.015, R = TARGET_R, faceUv = (g, ox, oy) => {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const face = Math.abs(n.getZ(i)) > 0.3 || ox === undefined;
      if (face) uv.setXY(i, (p.getX(i) + (ox || 0)) / (2 * R) * 0.97 + 0.5, (p.getY(i) + (oy || 0)) / (2 * R) * 0.97 + 0.5);
      else uv.setXY(i, 0.012, 0.988);   // broken edges show the white core
    }
    return g;
  };
  // The face is slightly domed so it catches the light
  const prof = [[0, -depth / 2], [R - 0.003, -depth / 2], [R, -depth / 2 + 0.003], [R, depth / 2 - 0.004], [R - 0.004, depth / 2]];
  for (const k of [0.8, 0.6, 0.4, 0.2, 0]) prof.push([R * k, depth / 2 + 0.022 * (1 - k * k)]);
  const disc = faceUv(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 56).rotateX(Math.PI / 2).toNonIndexed());

  const N = 11, ang = [], inner = [];
  for (let i = 0; i < N; i++) { ang.push((i + rnd(-0.3, 0.3)) / N * Math.PI * 2); inner.push(R * rnd(0.3, 0.62)); }
  const at = (a, r) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  const polys = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a0 = ang[i], a1 = ang[j] + (j ? 0 : Math.PI * 2);
    polys.push([at(a0, inner[i]), at(a0, R), at(a0 + (a1 - a0) / 3, R), at(a0 + (a1 - a0) * 2 / 3, R), at(a1, R), at(a1, inner[j])]);
  }
  const mid = at(1, 0.012);
  for (let i = 0; i < N - 1; i += 2) polys.push([mid, at(ang[i], inner[i]), at(ang[i + 1], inner[i + 1]), at(ang[(i + 2) % N], inner[(i + 2) % N])]);
  polys.push([mid, at(ang[N - 1], inner[N - 1]), at(ang[0], inner[0])]);
  const shards = polys.map((poly) => {
    const c = poly.reduce((s, q) => s.add(q), new THREE.Vector2()).divideScalar(poly.length);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map((q) => q.clone().sub(c))), { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return { offset: c, geometry: faceUv(g, c.x, c.y) };
  });
  return { disc, shards };
}

/* ---------- Mount ---------- */

export async function mountArena(root) {
  root.innerHTML = `
    <canvas class="arena-canvas" tabindex="0" role="application" aria-label="Hockey goal with five targets. Arrow keys move the aim, Space or Enter shoots."></canvas>
    <div class="arena-hud">
      <p class="arena-hint">Hit all five targets</p>
      <div class="arena-board">
        <dl class="arena-stats">
          <div><dt>Time</dt><dd data-time>0.00 s</dd></div>
          <div data-hits-cell><dt>Targets</dt><dd data-hits>0 of 5</dd></div>
          <div data-best-cell hidden><dt>Best</dt><dd data-best></dd></div>
        </dl>
        <button class="arena-button" type="button">Shoot</button>
      </div>
      <p class="arena-live" aria-live="polite"></p>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas'), button = $('button'), live = $('.arena-live'), hint = $('.arena-hint'), hitsCell = $('[data-hits-cell]');
  const timeEl = $('[data-time]'), hitsEl = $('[data-hits]'), bestEl = $('[data-best]'), bestCell = $('[data-best-cell]');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { root.replaceChildren(); throw e; }
  renderer.autoClear = false;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const darkMode = matchMedia('(prefers-color-scheme: dark)');

  /* Shared uniforms: every custom material points at these same objects */
  const col = () => ({ value: new THREE.Color() }), num = (v = 0) => ({ value: v });
  const U = {
    uDark: num(), uAmb: num(), uKey: num(), uGoal: num(), uSpin: num(), uScratch: num(), uShade: num(),
    uIce: col(), uPage: col(), uRed: col(), uBlue: col(), uBoard: col(), uKick: col(), uNet: col(),
    uLamp: { value: LAMP }, uFade: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() },
    uCell: num(0.052), uCord: num(0.0036),
    uPucks: { value: Array.from({ length: POOL + REST }, () => new THREE.Vector4()) },
    tRefl: num(null), tShadow: num(null), tScratch: num(scratchTexture()),
  };
  const shader = (fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader, transparent: true, side: THREE.DoubleSide, ...extra });

  /* Scene. Everything that has a mirror image lives in `world`; the ice does not. */
  const scene = new THREE.Scene(), world = new THREE.Group(), goal = new THREE.Group();
  scene.add(world); world.add(goal);

  const ice = new THREE.Mesh(new THREE.PlaneGeometry(26, 15).rotateX(-Math.PI / 2).translate(0, 0, 15 / 2 + BOARD_Z), shader(ICE_FRAG));
  ice.renderOrder = -2;
  scene.add(ice);

  const boards = new THREE.Mesh(wall(0, BOARD_H), shader(BOARD_FRAG));
  boards.renderOrder = -3;
  const glass = new THREE.Mesh(wall(BOARD_H, 3.1), shader(GLASS_FRAG, { depthWrite: false }));
  glass.renderOrder = -1;
  world.add(boards, glass);

  const std = (o) => new THREE.MeshPhysicalMaterial(o);
  const paint = std({ roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.12 });
  const steel = std({ color: '#dfe5ec', roughness: 0.4, metalness: 0.1 });
  const pad = std({ color: '#e8ecf1', roughness: 0.55 });
  const rubber = std({ color: '#0d0f13', roughness: 0.5, specularIntensity: 0.6, bumpMap: knurlTexture(), bumpScale: 1.5 });
  const enamel = std({ roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.2 });
  const cordMat = new THREE.MeshBasicMaterial();

  const frame = new THREE.Mesh(goalFrame(), paint);
  const topBar = new THREE.Mesh(new THREE.TubeGeometry(TOP_RIM, 90, 0.019, 10), steel);
  const basePad = new THREE.Mesh(new THREE.TubeGeometry(BASE_RIM, 110, 0.036, 12).scale(1, 1.5, 1), pad);
  const netMat = shader(NET_FRAG, { depthWrite: false });
  const net = new Net(netMat), roof = topNet(netMat);
  goal.add(frame, topBar, basePad, net.mesh, roof);

  /* Goal light: a red dome on a post behind the glass */
  const domeMat = std({ roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.92, emissiveIntensity: 0 });
  const dome = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.06, 8, 24), domeMat);
  dome.position.copy(LAMP);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.07, 28).translate(LAMP.x, LAMP.y - 0.12, LAMP.z), std({ color: '#2a2f3a', roughness: 0.5 }));
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 12).translate(LAMP.x, LAMP.y - 0.65, LAMP.z), lampBase.material);
  world.add(dome, lampBase, lampPole);
  const lamp = new THREE.PointLight('#ff1408', 0, 9, 1.4);
  lamp.position.copy(LAMP).add(new THREE.Vector3(0, 0, 0.6));
  world.add(lamp);

  const key = new THREE.DirectionalLight('#ffffff', 1);
  key.position.set(1.4, 5, 3.2);
  world.add(key);

  /* Targets: discs and their pieces in one batch, hung on cords from the crossbar */
  const { disc, shards: pieces } = targetPieces();
  const nPieces = pieces.length;
  const vertices = disc.attributes.position.count + pieces.reduce((s, p) => s + p.geometry.attributes.position.count, 0);
  const batch = new THREE.BatchedMesh(SPOTS.length * (nPieces + 1), vertices, 0, enamel);
  batch.frustumCulled = false; batch.sortObjects = false; batch.perObjectFrustumCulled = false;
  const discId = batch.addGeometry(disc), pieceIds = pieces.map((p) => batch.addGeometry(p.geometry));
  goal.add(batch);
  const targets = SPOTS.map((spot) => ({
    ...spot, alive: true, swing: 0, swingV: 0,
    id: batch.addInstance(discId),
    shards: pieces.map((p, i) => ({
      id: batch.addInstance(pieceIds[i]), home: p.offset, live: false, asleep: true,
      p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
    })),
  }));
  const cords = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0028, 0.0028, 1, 6).translate(0, -0.5, 0), cordMat, SPOTS.length);
  cords.frustumCulled = false;
  goal.add(cords);

  /* Pucks: a pool to shoot, plus a couple left lying on the ice */
  const puckMesh = new THREE.InstancedMesh(puckGeometry(), rubber, POOL + REST);
  puckMesh.frustumCulled = false;
  world.add(puckMesh);
  const pucks = Array.from({ length: POOL + REST }, () => ({
    on: false, asleep: true, inNet: false, caught: false,
    p: new THREE.Vector3(), v: new THREE.Vector3(), spin: 0, spinV: 0, tx: 0, tz: 0, wx: 0, wz: 0,
  }));

  /* Aim */
  const aimMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false });
  const aim = new THREE.Group();
  aim.add(new THREE.Mesh(new THREE.RingGeometry(0.05, 0.057, 48), aimMat), new THREE.Mesh(new THREE.CircleGeometry(0.009, 20), aimMat));
  aim.renderOrder = 5; aim.visible = false;
  aim.children.forEach((m) => { m.renderOrder = 5; });
  aim.position.set(0, 0.62, 0.02);
  scene.add(aim);

  /* Camera: level, so posts stay vertical. The goal is moved off centre by shifting the lens. */
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const eye = new THREE.Vector3(), look = { x: 0, y: 0, tx: 0, ty: 0 };
  let kick = 0, kickV = 0;
  const reflRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  U.tRefl.value = reflRT.texture;

  /* Soft shadow of the goal: flatten it onto the ice from many points of a wide light and add them up. Baked once. */
  const shadowRT = new THREE.WebGLRenderTarget(1024, 768, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  U.tShadow.value = shadowRT.texture;
  function bakeShadow() {
    const N = 80, cam = new THREE.OrthographicCamera(-3, 3, 2.25, -2.25, 0, 10);
    cam.position.set(0, 5, 0.2); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0.2);
    // Flattened surfaces share one depth, so a strict depth test counts every spot once per light
    const flat = (k) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(k / N, k / N, k / N, THREE.LinearSRGBColorSpace), blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthFunc: THREE.LessDepth, side: THREE.DoubleSide, transparent: true });
    const solid = flat(1), mesh = flat(0.2), saved = [];
    const hide = [boards, glass, dome, lampBase, lampPole, puckMesh, batch, cords, ice, aim];
    hide.forEach((o) => { saved.push(o.visible); o.visible = false; });
    const mats = goal.children.map((o) => o.material);
    goal.children.forEach((o) => { o.material = o === net.mesh || o === roof ? mesh : solid; });
    world.matrixAutoUpdate = false;
    renderer.setRenderTarget(shadowRT);
    renderer.setClearColor(0x000000, 1); renderer.clear();
    for (let i = 0; i < N; i++) {
      // One strong bank of ceiling lights behind the goal, two weaker ones
      const bank = [0, 1, 0, 2, 0][i % 5], a = i * 2.39996, r = Math.sqrt((i + 0.5) / N) * [0.07, 0.14, 0.14][bank];
      const lx = [-0.3, 0.1, 0.45][bank] + Math.cos(a) * r, lz = [-0.52, 0.4, -0.2][bank] + Math.sin(a) * r;
      world.matrix.set(1, -lx, 0, 0, 0, 0, 0, 0, 0, -lz, 1, 0, 0, 0, 0, 1);
      world.matrixWorldNeedsUpdate = true;
      renderer.clearDepth();
      renderer.render(scene, cam);
    }
    renderer.setRenderTarget(null);
    world.matrix.identity(); world.matrixAutoUpdate = true;
    goal.children.forEach((o, i) => { o.material = mats[i]; });
    hide.forEach((o, i) => { o.visible = saved[i]; });
    solid.dispose(); mesh.dispose();
  }

  /* Light studio for the glossy parts */
  let envRT;
  function bakeEnvironment(dark) {
    const room = new THREE.Scene(), box = new THREE.BoxGeometry();
    const slab = (c, k, x, y, z, sx, sy, sz, side) => {
      const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side ?? THREE.FrontSide }));
      m.position.set(x, y, z); m.scale.set(sx, sy, sz); room.add(m);
    };
    if (dark) {
      slab('#8fa3c4', 0.05, 0, 4, 0, 24, 12, 24, THREE.BackSide);
      slab('#cfdcf2', 0.28, 0, -2, 0, 14, 0.1, 14);
      slab('#ffffff', 9, 0, 9, 3, 7, 0.1, 1.6);
      slab('#ffffff', 5, -5, 8, -3, 3, 0.1, 1.2);
      slab('#ffffff', 5, 7, 2.5, 7, 0.9, 8, 0.1);
      slab('#ffffff', 3.5, -8, 2.5, 6, 0.8, 8, 0.1);
    } else {
      slab('#cfdaea', 0.42, 0, 4, 0, 24, 12, 24, THREE.BackSide);
      slab('#ffffff', 0.9, 0, -2, 0, 24, 0.1, 24);
      slab('#ffffff', 7, 0, 9, 3, 9, 0.1, 2.4);
      slab('#ffffff', 5, -7, 2.5, 9, 2.4, 8, 0.1);
      slab('#5d6a80', 0.12, 3, 2, 11, 9, 9, 0.1);
      slab('#ffffff', 3, 10, 2.5, 3, 0.1, 8, 2);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT?.dispose();
    envRT = pmrem.fromScene(room, 0.02);
    scene.environment = envRT.texture;
    pmrem.dispose();
  }

  const targetTex = canvasTexture(256, 256, (g) => drawTarget(g, '#000'));
  targetTex.colorSpace = THREE.SRGBColorSpace;
  enamel.map = targetTex;

  function applyTheme() {
    const css = getComputedStyle(root), dark = darkMode.matches;
    const token = (name) => css.getPropertyValue(name).trim();
    U.uDark.value = dark ? 1 : 0;
    U.uPage.value.setStyle(token('--page'));
    U.uRed.value.setStyle(token('--rink-red'));
    U.uBlue.value.setStyle(token('--rink-blue'));
    U.uIce.value.setStyle(dark ? '#a6bbdc' : '#e8f3fb');
    U.uBoard.value.setStyle(dark ? '#9dadc9' : '#ffffff');
    U.uKick.value.setStyle(dark ? '#4a5a78' : '#aebfdb');
    U.uNet.value.setStyle(dark ? '#ffffff' : '#9aa7ba');
    U.uAmb.value = dark ? 0.012 : 0.88;
    U.uKey.value = dark ? 0.78 : 0.2;
    U.uScratch.value = dark ? 0.09 : -0.26;
    U.uShade.value = dark ? 0.85 : 0.5;
    paint.color.copy(U.uRed.value).multiplyScalar(dark ? 0.75 : 0.9);
    domeMat.color.copy(U.uRed.value).multiplyScalar(dark ? 0.4 : 0.6);
    domeMat.emissive.copy(U.uRed.value);
    rubber.envMapIntensity = dark ? 1 : 0.3;
    cordMat.color.set(dark ? '#7d8aa3' : '#8995a8');
    aimMat.color.setStyle(token('--text'));
    key.intensity = dark ? 1.6 : 1.4;
    drawTarget(targetTex.image.getContext('2d'), token('--rink-blue'));
    targetTex.needsUpdate = true;
    bakeEnvironment(dark);
    draw();
  }

  /* ---------- Size ---------- */

  let W = 0, H = 0, wide = true;
  const quality = sharpness(Math.min(devicePixelRatio, 2), () => resize());
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    wide = W >= 900;
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(W, H, false);
    const size = renderer.getDrawingBufferSize(U.uRes.value);
    reflRT.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    const goalPx = wide ? Math.min(H * 0.48, W * 0.3) : Math.min(W * 0.66, H * 0.8);
    eye.set(wide ? -0.95 : -0.55, 1.15, 7);
    const scale = goalPx / (POST_X * 2);                            // pixels per metre at the goal
    camera.fov = 2 * Math.atan(H / 2 / (scale * Math.hypot(eye.x, eye.z))) * 180 / Math.PI;
    camera.aspect = W / H;
    const fx = wide ? 0.71 : 0.5, mid = (wide ? 0.47 : 0.5) * H;
    const horizon = mid + (BAR_Y / 2 - eye.y) * scale;
    camera.setViewOffset(W, H, W * (0.5 - fx), H / 2 - horizon, W, H);
    if (wide) U.uFade.value.set(0.26, 0.56); else U.uFade.value.set(-2, -1);
    // The two loose pucks lie wherever this framing has room for them
    (wide ? [[-1.42, 2.9], [-1.0, 3.6]] : [[-0.8, 1.75], [0.42, 2.15]]).forEach(([x, z], i) => pucks[POOL + i].p.set(x, PUCK_H / 2, z));
    if (!lost) render();   // resizing clears the canvas, so do not wait for the next frame
  }

  /* ---------- Loop ---------- */

  let raf = 0, last = 0, dirty = true, onScreen = false, lost = false;
  const awake = () => onScreen && !document.hidden && !lost;
  const wake = () => { if (!raf && awake()) { last = performance.now(); quality.rest(); raf = requestAnimationFrame(tick); } };
  const draw = () => { dirty = true; wake(); };

  function tick(now) {
    raf = 0;
    const real = Math.max(0, now - last) / 1000;
    last = now;
    const moving = update(Math.min(real, 0.05));
    if (moving || dirty) { dirty = false; render(); }
    if (startedAt) {
      timeEl.textContent = clock((now - startedAt) / 1000);
      if (now - lastShot > 30000) reset();                         // the player walked off
    }
    if (moving) quality.frame(real);
    if ((moving || startedAt || dirty) && !raf && awake()) raf = requestAnimationFrame(tick);
  }

  function render() {
    camera.position.set(eye.x + look.x * 0.28, eye.y + look.y * 0.1, eye.z + kick);
    camera.lookAt(0, camera.position.y, 0);
    syncPucks();
    // Mirror pass: the same view of an upside down world
    ice.visible = false;
    const showAim = aim.visible;
    aim.visible = false;
    world.scale.y = -1;
    renderer.setRenderTarget(reflRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    world.scale.y = 1;
    ice.visible = true; aim.visible = showAim;
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, camera);
  }

  /* ---------- Simulation ---------- */

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
  const T = new THREE.Vector3(), T2 = new THREE.Vector3(), E = new THREE.Euler();
  let shake = 0, shakeV = 0, left = 0, odd = false, lampT = 0;

  function syncPucks() {
    pucks.forEach((k, i) => {
      E.set(k.tx, k.spin, k.tz);
      M.compose(k.p, Q.setFromEuler(E), k.on ? ONE : T.set(0, 0, 0));
      puckMesh.setMatrixAt(i, M);
      U.uPucks.value[i].set(k.p.x, k.p.z, Math.max(0, k.p.y - PUCK_H / 2), k.on ? 1 : 0);
    });
    puckMesh.instanceMatrix.needsUpdate = true;
  }

  function placeTarget(t, i) {
    batch.setVisibleAt(t.id, t.alive);
    // Swings on its cord from the crossbar
    const drop = BAR_Y - t.y;
    M.compose(T.set(t.x, BAR_Y - drop * Math.cos(t.swing), drop * Math.sin(t.swing)), Q.setFromAxisAngle(T2.set(1, 0, 0), -t.swing), ONE);
    batch.setMatrixAt(t.id, M);
    M.compose(T.set(t.x, BAR_Y - PIPE_R, 0), Q, T2.set(1, t.alive ? drop - PIPE_R - TARGET_R : 0.0001, 1));
    cords.setMatrixAt(i, M);
    cords.instanceMatrix.needsUpdate = true;
  }

  function resetTargets() {
    targets.forEach((t, i) => {
      t.alive = true; t.swing = t.swingV = 0;
      t.shards.forEach((s) => { s.live = false; batch.setVisibleAt(s.id, false); });
      placeTarget(t, i);
    });
  }

  function smash(t, k) {
    t.alive = false;
    placeTarget(t, targets.indexOf(t));
    const hx = k.p.x - t.x, hy = k.p.y - t.y;
    for (const s of t.shards) {
      const dx = s.home.x - hx, dy = s.home.y - hy, d = Math.hypot(dx, dy) + 0.03, push = 0.16 / d;
      s.live = true; s.asleep = false;
      s.p.set(t.x + s.home.x, t.y + s.home.y, 0);
      s.q.identity();
      s.v.set(dx / d * push * rnd(0.7, 1.5) + k.v.x * 0.05, dy / d * push * rnd(0.7, 1.5) + rnd(0.2, 1.2), rnd(-0.5, 2.6) * (0.5 + 0.12 / d));
      s.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-9, 9));
      batch.setVisibleAt(s.id, true);
    }
    // The neighbours feel it
    targets.forEach((o) => { if (o.alive) o.swingV += rnd(-0.5, 0.5); });
  }

  function stepShards() {
    let moving = false;
    for (const t of targets) for (const s of t.shards) {
      if (!s.live || s.asleep) continue;
      moving = true;
      s.v.y -= GRAVITY * STEP;
      s.p.addScaledVector(s.v, STEP);
      const wl = s.w.length();
      if (wl > 1e-4) s.q.premultiply(Q.setFromAxisAngle(T.copy(s.w).divideScalar(wl), wl * STEP));
      if (s.p.y < 0.011) {
        s.p.y = 0.011;
        if (s.v.y < -0.5) { s.v.y *= -0.28; s.w.multiplyScalar(0.6); s.w.y += rnd(-3, 3); } else s.v.y = 0;
        // Settle onto the nearest flat side, keep sliding
        const n = T.set(0, 0, 1).applyQuaternion(s.q), up = n.y >= 0 ? 1 : -1;
        Q2.setFromUnitVectors(n, T2.set(0, up, 0));
        s.q.premultiply(Q.identity().slerp(Q2, 0.06));
        s.w.x *= 0.9; s.w.z *= 0.9; s.w.y *= 0.992;
        const v = Math.hypot(s.v.x, s.v.z), f = Math.max(0, 1 - (0.9 + v * 0.7) * STEP / (v || 1));
        s.v.x *= f; s.v.z *= f;
        if (v < 0.02 && Math.abs(n.y) > 0.999 && Math.abs(s.w.y) < 0.2 && s.v.y === 0) s.asleep = true;
      }
      batch.setMatrixAt(s.id, M.compose(s.p, s.q, ONE));
    }
    return moving;
  }

  // Distance from a point to the red frame, treated as three straight pipes
  function pipeHit(p, out) {
    const cy = clamp(p.y, 0, BAR_Y), cx = clamp(p.x, -POST_X, POST_X);
    const side = p.x < 0 ? -POST_X : POST_X;
    const dPost = Math.hypot(p.x - side, p.y - cy, p.z), dBar = Math.hypot(p.x - cx, p.y - BAR_Y, p.z);
    if (dPost < dBar) out.set(p.x - side, p.y - cy, p.z); else out.set(p.x - cx, p.y - BAR_Y, p.z);
    return Math.min(dPost, dBar);
  }

  function clang(k, n) {
    const into = k.v.dot(n), hard = Math.min(1, -into / 14);
    k.v.addScaledVector(n, -1.62 * into).multiplyScalar(0.72);
    k.wx = rnd(-26, 26) * hard; k.wz = rnd(-26, 26) * hard; k.spinV += rnd(-30, 30);
    if (!reduced.matches) shakeV += -0.42 * hard;
    targets.forEach((t) => { if (t.alive) t.swingV += rnd(0.5, 1.6) * hard * (rnd() < 0.5 ? -1 : 1); });
  }

  function stepPuck(k) {
    const { p, v } = k, before = p.z, reach = PUCK_R * 0.8;
    v.y -= GRAVITY * STEP;
    p.addScaledVector(v, STEP);
    k.spin += k.spinV * STEP; k.tx += k.wx * STEP; k.tz += k.wz * STEP;

    if (Math.abs(p.z) < 0.4 && !k.inNet) {
      // Targets hang in the mouth, so they come first
      if (before > 0.02 && p.z <= 0.02) {
        const t = targets.find((o) => o.alive && Math.hypot(p.x - o.x, p.y - o.y) < TARGET_R + PUCK_R * 0.5);
        if (t) { smash(t, k); v.multiplyScalar(0.62); k.wx += rnd(-12, 12); k.wz += rnd(-12, 12); scoreHit(t); }
      }
      const d = pipeHit(p, T);
      if (d < PIPE_R + reach && T.dot(v) < 0) {
        T.divideScalar(d || 1);
        p.addScaledVector(T, PIPE_R + reach - d);
        clang(k, T);
      } else if (before > 0 && p.z <= 0 && Math.abs(p.x) < POST_X && p.y < BAR_Y) k.inNet = true;
    }

    if (k.inNet) {
      if (v.lengthSq() > 0.6 && net.catch(p)) {
        if (!k.caught) { k.caught = true; net.blow(p, v); }
        v.multiplyScalar(0.8); k.wx *= 0.9; k.wz *= 0.9;
      }
      // The frame is the last word: nothing leaves through the back
      const back = -0.98 + 0.42 * clamp(p.y / BAR_Y, 0, 1), side = 0.93 - PUCK_R;
      if (p.z < back - 0.22) { p.z = back - 0.22; v.z = Math.abs(v.z) * 0.1; }
      if (p.y < 0.12 && p.z < -0.9 + PUCK_R) { p.z = -0.9 + PUCK_R; v.z = Math.abs(v.z) * 0.25; }
      if (Math.abs(p.x) > side + 0.1 * clamp(p.y * 4, 0, 1)) { p.x = Math.sign(p.x) * (side + 0.1 * clamp(p.y * 4, 0, 1)); v.x *= -0.25; }
      if (p.y > BAR_Y - 0.09) { p.y = BAR_Y - 0.09; v.y = Math.min(0, v.y) * 0.5; }
      if (p.z > -0.12 && p.y < 0.3) { p.z = -0.12; v.z = -Math.abs(v.z) * 0.3; }
    } else if (p.z < 0 && p.y < BAR_Y + 0.05) {
      // Coming back off the boards into the outside of the net
      const back = -1.12 + 0.55 * clamp(p.y / BAR_Y, 0, 1);
      if (Math.abs(p.x) < 1.02 && p.z > back && p.z < back + 0.3) { p.z = back; v.z = -Math.abs(v.z) * 0.2; }
      else if (Math.abs(p.x) < 1.07 && p.z > back) { p.x = Math.sign(p.x) * 1.07; v.x = Math.sign(p.x) * Math.abs(v.x) * 0.3; }
    }
    if (p.z < BOARD_Z + PUCK_R) {
      p.z = BOARD_Z + PUCK_R; v.z = Math.abs(v.z) * 0.24; v.x *= 0.6; v.y *= 0.5;
      k.wx = rnd(-12, 12); k.wz = rnd(-12, 12);
    }

    if (p.y < PUCK_H / 2) {
      p.y = PUCK_H / 2;
      if (v.y < -0.4) { v.y *= -0.3; k.wx *= 0.5; k.wz *= 0.5; } else v.y = 0;
      const flat = (a) => a - (a - Math.round(a / Math.PI) * Math.PI) * 0.09;
      k.tx = flat(k.tx); k.tz = flat(k.tz);
      k.wx *= 0.88; k.wz *= 0.88; k.spinV *= 0.985;
      const s = Math.hypot(v.x, v.z), f = Math.max(0, 1 - (0.8 + s * 0.6) * STEP / (s || 1));
      v.x *= f; v.z *= f;
      for (const o of pucks) {
        if (o === k || !o.on || o.p.y > PUCK_H * 0.9) continue;
        const dx = p.x - o.p.x, dz = p.z - o.p.z, d = Math.hypot(dx, dz);
        if (d >= PUCK_R * 2) continue;
        const f2 = (PUCK_R * 2 - d) / (d || 1) * 0.5, ux = d ? dx : 0.01;
        p.x += ux * f2; p.z += dz * f2; o.p.x -= ux * f2; o.p.z -= dz * f2;
        o.v.x -= ux * 1.5; o.v.z -= dz * 1.5; v.x += ux * 1.5; v.z += dz * 1.5;
        o.asleep = false;
      }
      if (s < 0.03 && v.y === 0 && Math.abs(k.spinV) < 0.3) { k.asleep = true; k.tx = Math.round(k.tx / Math.PI) * Math.PI; k.tz = Math.round(k.tz / Math.PI) * Math.PI; }
    }
    if (Math.abs(p.x) > 7 || p.z > 9) k.on = false;
  }

  function update(dt) {
    let moving = false;
    left += dt;
    while (left >= STEP) {
      left -= STEP; odd = !odd;
      for (const k of pucks) if (k.on && !k.asleep) { stepPuck(k); moving = true; }
      if (stepShards()) moving = true;
      if (odd && net.awake) { moving = true; if (net.step(0.985) < 4e-5) net.awake = 0; net.dirty = true; }
      // Goal shake and the camera's nudge on a hit: damped springs
      shakeV += (-shake * 5200 - shakeV * 26) * STEP; shake += shakeV * STEP;
      kickV += (-kick * 420 - kickV * 34) * STEP; kick += kickV * STEP;
      targets.forEach((t) => { if (t.alive) { t.swingV += (-t.swing * GRAVITY / (BAR_Y - t.y) * 1.4 - t.swingV * 1.7) * STEP; t.swing += t.swingV * STEP; } });
    }
    if (net.dirty) { net.dirty = false; net.geo.attributes.position.needsUpdate = true; net.geo.computeVertexNormals(); }
    if (Math.abs(shake) + Math.abs(shakeV) * 0.02 > 2e-5) moving = true; else shake = shakeV = 0;
    if (Math.abs(kick) + Math.abs(kickV) * 0.05 > 1e-4) moving = true; else kick = kickV = 0;
    goal.position.z = shake;
    goal.rotation.x = shake * 0.35;
    targets.forEach((t, i) => {
      if (!t.alive || (!t.swing && !t.swingV)) return;
      if (Math.abs(t.swing) + Math.abs(t.swingV) < 0.004) t.swing = t.swingV = 0;
      placeTarget(t, i); moving = true;
    });

    const ease = 1 - Math.exp(-dt * 5), gx = look.tx - look.x, gy = look.ty - look.y;
    if (Math.abs(gx) + Math.abs(gy) > 0.002) { look.x += gx * ease; look.y += gy * ease; moving = true; }

    if (lampT > 0) {
      lampT = Math.max(0, lampT - dt); moving = true;
      U.uGoal.value = clamp(lampT / 0.35, 0, 1) * clamp((LAMP_TIME - lampT) / 0.08, 0, 1);
      // Reduced motion: the light comes on without turning, facing the ice
      U.uSpin.value = reduced.matches ? Math.PI / 2 : Math.PI / 2 + (LAMP_TIME - lampT) * 11;
      lamp.intensity = U.uGoal.value * 9 * (0.15 + Math.max(0, Math.sin(U.uSpin.value)) ** 3);
      domeMat.emissiveIntensity = U.uGoal.value * 1.1;
    }
    return moving;
  }

  /* ---------- Game ---------- */

  const LAMP_TIME = 1.7;
  let startedAt = 0, lastShot = -1e9, next = 0, hits = 0, done = false, best = null;
  try { best = parseFloat(localStorage.getItem(BEST_KEY)) || null; } catch { /* storage blocked: no best time */ }
  const clock = (s) => `${s.toFixed(2)} s`;
  const showBest = () => { bestCell.hidden = best === null; if (best !== null) bestEl.textContent = clock(best); };

  function reset() {
    startedAt = 0; hits = 0; done = false;
    resetTargets();
    for (let i = 0; i < POOL; i++) pucks[i].on = false;
    timeEl.textContent = clock(0); hitsEl.textContent = '0 of 5'; button.textContent = 'Shoot';
    hint.textContent = 'Hit all five targets'; hitsCell.hidden = false;
    draw();
  }

  function shoot(x, y) {
    const now = performance.now();
    if (now - lastShot < 240) return;
    lastShot = now;
    if (!startedAt && !done) startedAt = now;
    const k = pucks[next]; next = (next + 1) % POOL;
    const time = 0.34, from = T.set(eye.x * 0.42 + 0.12, 0.06, 4.9);
    k.on = true; k.asleep = k.inNet = k.caught = false;
    k.p.copy(from);
    k.v.set((x - from.x) / time, (y - from.y + 0.5 * GRAVITY * time * time) / time, -from.z / time);
    k.spin = rnd(0, 6); k.spinV = 46; k.tx = 0.12; k.tz = -0.08; k.wx = k.wz = 0;
    wake();
  }

  function scoreHit(t) {
    hits++;
    hitsEl.textContent = `${hits} of 5`;
    if (!reduced.matches) kickV -= 0.55;
    if (hits < SPOTS.length) { live.textContent = `${t.name} hit, ${SPOTS.length - hits} to go`; return; }
    const time = (performance.now() - startedAt) / 1000, record = best === null || time < best;
    startedAt = 0; done = true;
    timeEl.textContent = clock(time);
    if (record) { best = Number(time.toFixed(2)); try { localStorage.setItem(BEST_KEY, best); } catch { /* same */ } }
    showBest();
    button.textContent = 'Play again';
    hint.textContent = record ? 'All five down, your best time' : 'All five down';
    hitsCell.hidden = true;
    live.textContent = `All five targets in ${time.toFixed(2)} seconds${record ? ', your best time' : ''}`;
    lampT = LAMP_TIME;
  }

  button.addEventListener('click', () => {
    if (done) { reset(); return; }
    const t = targets.find((o) => o.alive), a = rnd(0, 6.28), r = Math.sqrt(rnd()) * 0.2;
    if (t) shoot(t.x + Math.cos(a) * r, Math.max(0.05, t.y + Math.sin(a) * r));
  });

  /* ---------- Input ---------- */

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ndc = new THREE.Vector2();
  // Where a pointer meets the goal plane, or null when it is nowhere near the net
  function pointAt(e) {
    const b = canvas.getBoundingClientRect();
    ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    ray.setFromCamera(ndc, camera);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!p || Math.abs(p.x) > 2.3 || p.y > 2.3 || p.y < -1.2) return null;
    p.y = Math.max(p.y, 0.05);
    return p;
  }
  function aimAt(p) {
    if (p) aim.position.set(p.x, p.y, 0.02);
    if (aim.visible !== !!p || p) { aim.visible = !!p; draw(); }
    canvas.classList.toggle('is-aiming', !!p);
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!reduced.matches) { look.tx = clamp(e.offsetX / W * 2 - 1, -1, 1); look.ty = clamp(1 - e.offsetY / H * 2, -1, 1); }
    aimAt(pointAt(e));
  });
  canvas.addEventListener('pointerleave', () => { look.tx = look.ty = 0; aimAt(null); wake(); });
  // Mouse shoots on press for speed. Touch waits for the click, so a swipe still scrolls the page.
  const trigger = (e) => { const p = pointAt(e); if (p) shoot(p.x, p.y); };
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) trigger(e); });
  canvas.addEventListener('click', (e) => { if (e.pointerType !== 'mouse') trigger(e); });
  // A mouse press must not focus the canvas, or Space and the arrows would stop scrolling the page
  canvas.addEventListener('mousedown', (e) => e.preventDefault());

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  canvas.addEventListener('keydown', (e) => {
    const move = ARROWS[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey || (!move && e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault();
    const { x, y } = aim.position;
    if (move) aimAt({ x: clamp(x + move[0] * 0.07, -1.6, 1.6), y: clamp(y + move[1] * 0.07, 0.05, 1.9) });
    else if (!e.repeat) { if (done) reset(); else { aimAt({ x, y }); shoot(x, y); } }
  });
  canvas.addEventListener('focus', () => { if (canvas.matches(':focus-visible')) aimAt(aim.position); });
  canvas.addEventListener('blur', () => aimAt(null));

  /* ---------- Start ---------- */

  [0.4, 2.1].forEach((spin, i) => Object.assign(pucks[POOL + i], { on: true, spin }));
  resetTargets();
  showBest();
  bakeShadow();
  applyTheme();
  darkMode.addEventListener('change', applyTheme);
  reduced.addEventListener('change', () => { look.tx = look.ty = 0; draw(); });
  document.addEventListener('visibilitychange', draw);
  canvas.addEventListener('webglcontextlost', () => { lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; bakeShadow(); applyTheme(); });

  // Compile the shaders for both passes first, off the main thread where the browser can
  for (const target of [reflRT, null]) {
    renderer.setRenderTarget(target);
    await renderer.compileAsync(scene, camera);
  }
  new ResizeObserver(resize).observe(canvas);
  if (!reduced.matches) canvas.animate({ opacity: [0, 1] }, 400);
  new IntersectionObserver((entries) => { onScreen = entries.at(-1).isIntersecting; draw(); }).observe(canvas);
}
