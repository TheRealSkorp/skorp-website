// The Desue x Skorp Cup: a silver bowl held between two sticks that face off over a puck.
import * as THREE from 'three';
import {
  createStage, dragSpin, outline, lathe, geometry, hairlines, mask, blur, normals, pixels, letteringReady, LETTERING, pause, calm,
} from './metal.js';

const PLINTH_TOP = 0.46;
const FRICTION = 1.7;   // per second; a throw travels velocity / FRICTION radians in total

/* ---------- Profiles: radius, height ---------- */

const plinthPath = outline([[0, 0], [1.3, 0, 0.05], [1.3, 0.055], [1.3, 0.405], [1.3, PLINTH_TOP, 0.05], [1.12, PLINTH_TOP]]);
const footPath = outline([[1.12, 0.46], [1.12, 0.535, 0.03], [1.03, 0.55, 0.015], [1.0, 0.585]]);
const seasonPath = outline([[1.0, 0.585], [1.0, 0.8]]);
const shoulderPath = outline([[1.0, 0.8], [1.03, 0.825, 0.015], [1.03, 0.875, 0.025], [0.96, 0.88]]);
const stemPath = new THREE.Path().moveTo(0.96, 0.88);
stemPath.lineTo(0.5, 0.92);
stemPath.bezierCurveTo(0.3, 0.94, 0.17, 1.02, 0.13, 1.42);
stemPath.lineTo(0.17, 1.45);
stemPath.bezierCurveTo(0.34, 1.47, 0.34, 1.67, 0.17, 1.69);
stemPath.lineTo(0.125, 1.72);
stemPath.bezierCurveTo(0.115, 1.78, 0.115, 1.8, 0.13, 1.84);
const bowlPath = new THREE.Path().moveTo(0.13, 1.84);
bowlPath.bezierCurveTo(0.62, 1.9, 1.12, 2.25, 1.175, 3.1);
bowlPath.bezierCurveTo(1.24, 3.1, 1.24, 3.165, 1.195, 3.165);
const namePath = outline([[1.195, 3.165], [1.195, 3.525]]);
const lipPath = new THREE.Path().moveTo(1.195, 3.525);
lipPath.bezierCurveTo(1.24, 3.525, 1.24, 3.59, 1.17, 3.59);
lipPath.bezierCurveTo(1.17, 3.85, 1.23, 4.12, 1.42, 4.32);
lipPath.bezierCurveTo(1.45, 4.36, 1.4, 4.39, 1.37, 4.35);
const insidePath = new THREE.Path().moveTo(1.37, 4.35);
insidePath.bezierCurveTo(1.18, 4.14, 1.12, 3.9, 1.12, 3.59);
insidePath.lineTo(1.12, 3.1);
insidePath.bezierCurveTo(1.07, 2.35, 0.6, 1.96, 0, 1.93);

/* ---------- Sticks ---------- */

// Right-hand stick, butt end first. The left one is this turned half a turn, so the
// blades pass the stem on opposite sides, like a face-off.
const stickPath = new THREE.CurvePath();
stickPath.add(new THREE.CubicBezierCurve(new THREE.Vector2(1.78, 5.0), new THREE.Vector2(1.7, 4.1), new THREE.Vector2(1.92, 2.4), new THREE.Vector2(1.12, 1.37)));
stickPath.add(new THREE.CubicBezierCurve(new THREE.Vector2(1.12, 1.37), new THREE.Vector2(0.92, 1.115), new THREE.Vector2(0.84, 1.09), new THREE.Vector2(0.6, 1.09)));
stickPath.add(new THREE.LineCurve(new THREE.Vector2(0.6, 1.09), new THREE.Vector2(-0.12, 1.11)));
const STICK = stickPath.getLength();
const HEEL = stickPath.getCurveLengths()[0];
const smooth = THREE.MathUtils.smoothstep;
const bladeCurve = (x) => 0.32 * Math.max(0, (0.86 - x) / 0.98) ** 1.7;

function stickAt(s) {
  const p = stickPath.getPointAt(THREE.MathUtils.clamp(s / STICK, 0, 0.9999));
  const blade = smooth(s, HEEL - 0.25, HEEL + 0.3);
  return {
    p: new THREE.Vector3(p.x, p.y, bladeCurve(p.x)),
    h: 0.085 + 0.08 * blade,
    t: 0.058 - 0.026 * blade,
  };
}

// Rounded-rectangle section swept from s0 to s1, both ends rounded over `end`
function sweep(s0, s1, { grow = 0, end = 0.02, toe = end } = {}) {
  const around = 44, sharp = 2.8, pos = [], nor = [], uv = [], idx = [];
  const rings = [];
  for (let i = 0; i <= 8; i++) rings.push([s0 + end * (1 - Math.cos(i / 8 * Math.PI / 2)), i / 8, -1]);
  const n = Math.ceil((s1 - s0 - end - toe) / 0.03);
  for (let i = 1; i < n; i++) rings.push([s0 + end + (s1 - s0 - end - toe) * i / n, 1, 0]);
  for (let i = 14; i >= 0; i--) rings.push([s1 - toe * (1 - Math.cos(i / 14 * Math.PI / 2)), i / 14, 1]);

  rings.forEach(([s, q, dir], row) => {
    const { p, h, t } = stickAt(s);
    const T = stickAt(Math.min(s + 0.01, STICK)).p.sub(stickAt(Math.min(s, STICK - 0.01) - 0.01).p).normalize();
    const N = new THREE.Vector3(0, 0, 1).cross(T).normalize(), B = T.clone().cross(N);
    const k = Math.sin(q * Math.PI / 2), tip = Math.cos(q * Math.PI / 2) * dir;
    // The toe narrows in height only, like a real blade
    const kh = Math.max(k, 0.001), kt = toe > 0.05 && dir > 0 ? Math.max(k ** 0.3, 0.001) : kh;
    for (let j = 0; j <= around; j++) {
      const a = j / around * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** (2 / sharp), z = Math.sign(sn) * Math.abs(sn) ** (2 / sharp);
      const v = p.clone().addScaledVector(N, x * (h + grow) * kh).addScaledVector(B, z * (t + grow) * kt);
      const m = new THREE.Vector3()
        .addScaledVector(N, Math.sign(x) * Math.abs(x) ** (sharp - 1) / h)
        .addScaledVector(B, Math.sign(z) * Math.abs(z) ** (sharp - 1) / t).normalize()
        .multiplyScalar(k).addScaledVector(T, tip).normalize();
      pos.push(v.x, v.y, v.z);
      nor.push(m.x, m.y, m.z);
      uv.push(s, j / around);
      if (row && j < around) {
        const d = row * (around + 1) + j, b = d - around - 1;
        idx.push(b, b + 1, d + 1, b, d + 1, d);
      }
    }
  });
  return geometry(pos, nor, uv, idx);
}

/* ---------- Reflections of the cup in itself ---------- */

// Distance to the cup, baked into one texture: R for the turned parts (radius, height),
// G for the outline of the right-hand stick (x + toe, height). Reflected rays march through it.
const FIELD = { w: 112, h: 208, rx: 2.3, y: 5.2, toe: 0.2 };

function distanceField() {
  const ring = [];
  for (const path of [plinthPath, footPath, seasonPath, shoulderPath, stemPath, bowlPath, namePath, lipPath, insidePath]) {
    for (const c of path.curves) for (const p of c.getPoints(c.isLineCurve ? 1 : 8)) ring.push(p);
  }
  ring.push(ring[0]);
  const stick = [];
  for (let i = 0; i <= 48; i++) stick.push(stickAt(STICK * i / 48));

  const { w, h, rx, y } = FIELD;
  const data = new Uint16Array(w * h * 2);
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const px = (col + 0.5) / w * rx, py = (row + 0.5) / h * y;
    let best = 1e9, inside = false;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      const ex = b.x - a.x, ey = b.y - a.y, wx = px - a.x, wy = py - a.y;
      const t = Math.min(Math.max((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0), 1);
      best = Math.min(best, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      if ((a.y > py) !== (b.y > py) && px < ex * (py - a.y) / ey + a.x) inside = !inside;
    }
    let rod = 1e9;
    for (let i = 1; i < stick.length; i++) {
      const a = stick[i - 1], b = stick[i];
      const ex = b.p.x - a.p.x, ey = b.p.y - a.p.y, wx = px - FIELD.toe - a.p.x, wy = py - a.p.y;
      const t = Math.min(Math.max((wx * ex + wy * ey) / (ex * ex + ey * ey), 0), 1);
      rod = Math.min(rod, Math.hypot(wx - ex * t, wy - ey * t) - a.h - (b.h - a.h) * t);
    }
    const o = (row * w + col) * 2;
    data[o] = THREE.DataUtils.toHalfFloat(inside ? -Math.sqrt(best) : Math.sqrt(best));
    data[o + 1] = THREE.DataUtils.toHalfFloat(rod);
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const TRACE = /* glsl */`
  uniform sampler2D uField;
  uniform vec2 uTurn;   // cos, sin of the cup's angle
  varying vec3 vAt;

  vec3 toCup(vec3 v) { return vec3(v.x * uTurn.x - v.z * uTurn.y, v.y, v.x * uTurn.y + v.z * uTurn.x); }
  vec3 fromCup(vec3 v) { return vec3(v.x * uTurn.x + v.z * uTurn.y, v.y, -v.x * uTurn.y + v.z * uTurn.x); }

  const vec2 size = vec2(${FIELD.rx.toFixed(3)}, ${FIELD.y.toFixed(3)});
  float stick(vec3 p) {
    vec2 q = p.xy + vec2(${FIELD.toe.toFixed(3)}, 0.0), inside = clamp(q, vec2(0.0), size);
    float g = textureLod(uField, inside / size, 0.0).g + distance(q, inside);
    float z = abs(p.z - 0.32 * pow(max(0.0, (0.86 - p.x) / 0.98), 1.7)) - 0.045;
    return length(max(vec2(g, z), 0.0)) + min(max(g, z), 0.0);
  }
  float turned(vec3 p) {
    vec2 q = vec2(length(p.xz), p.y), inside = clamp(q, vec2(0.0), size);
    return textureLod(uField, inside / size, 0.0).r + distance(q, inside);
  }
  float sticks(vec3 p) { return min(stick(p), stick(vec3(-p.x, p.y, -p.z))); }
  float cup(vec3 p) { return min(turned(p), sticks(p)); }

  // What a surface at at sees along dir: marches a cone through the field, and
  // blends in the cup by how much of the cone it fills
  vec3 look(vec3 at, vec3 dir, vec3 n, float rough) {
    vec3 sky = textureLod(envMap, dir, roughnessToMip(rough)).rgb;
    vec3 ro = toCup(at) + toCup(n) * 0.03, rd = toCup(dir);
    float cone = 0.03 + 0.9 * rough * rough, t = 0.02, open = 1.0, near = 0.0;
    for (int i = 0; i < 36; i++) {
      float d = cup(ro + rd * t);
      float o = d / (t * cone);
      if (o < open) { open = o; near = t; }
      if (d < 0.004 || t > 5.0) break;
      t += max(d * 0.95, 0.014);
    }
    if (open >= 1.0) return sky;

    vec3 p = ro + rd * near;
    const vec2 e = vec2(0.03, 0.0);
    vec3 m = normalize(vec3(cup(p + e.xyy) - cup(p - e.xyy), cup(p + e.yxy) - cup(p - e.yxy), cup(p + e.yyx) - cup(p - e.yyx)));
    float free = clamp(cup(p + m * 0.3) / 0.3, 0.0, 1.0);
    float black = smoothstep(${(PLINTH_TOP + 0.02).toFixed(2)}, ${(PLINTH_TOP - 0.02).toFixed(2)}, p.y);
    if (sticks(p) < turned(p)) black = max(smoothstep(0.88, 0.84, abs(p.x)), smoothstep(4.46, 4.5, p.y));
    vec3 tint = p.y > 1.93 && length(p.xz) < 1.13 ? vec3(0.90, 0.56, 0.20) : vec3(0.93, 0.92, 0.90);
    vec3 lit = textureLod(envMap, fromCup(reflect(rd, m)), roughnessToMip(mix(0.2, 0.6, black))).rgb;
    return mix(lit * mix(tint, vec3(0.035), black) * mix(0.18, 1.0, free), sky, max(smoothstep(0.0, 1.0, open), 2.2 * rough * rough));
  }

  // Four looks per pixel, spread along the screen derivatives: thin reflections on
  // tight curves shimmer without this
  vec3 trace(vec3 at, vec3 dir, vec3 n, float rough) {
    vec3 sum = vec3(0.0);
    if (rough > 0.48) {
      // Rubber and cloth only need to know that something is near
      sum = textureLod(envMap, dir, roughnessToMip(rough)).rgb * clamp(cup(toCup(at) + toCup(dir) * 0.4) / 0.4, 0.1, 1.0);
    } else {
      vec3 ax = dFdx(at), ay = dFdy(at), dx = dFdx(dir), dy = dFdy(dir);
      for (int i = 0; i < 4; i++) {
        vec2 o = i == 0 ? vec2(-0.125, -0.375) : i == 1 ? vec2(0.375, -0.125) : i == 2 ? vec2(0.125, 0.375) : vec2(-0.375, 0.125);
        sum += min(look(at + ax * o.x + ay * o.y, normalize(dir + dx * o.x + dy * o.y), n, rough), 4.0) * 0.25;
      }
    }
    return sum;
  }
`;

// Adds the trace to a standard material: mirror reflections and ambient shadow
function selfReflect(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const ibl = THREE.ShaderChunk.envmap_physical_pars_fragment
      .replace('return envMapColor.rgb * envMapIntensity;', `
        vec3 n = transformNormalByInverseViewMatrix(normal, viewMatrix);
        return trace(vAt, reflectVec, n, roughness) * envMapIntensity;`)
      .replace('return PI * envMapColor.rgb * envMapIntensity;', `
        float open = clamp(cup(toCup(vAt) + toCup(worldNormal) * 0.35) / 0.35, 0.0, 1.0);
        return PI * envMapColor.rgb * envMapIntensity * open;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', TRACE + ibl);
  };
  return material;
}

/* ---------- Engraved bands ---------- */

// One texture covers half the band and repeats, so the lettering faces front and back
function engrave(text, radius, height, letter, w) {
  const h = Math.round(w * height / (Math.PI * radius)), px = h / height;
  const cut = mask(w, h, (ctx) => {
    ctx.font = `600 expanded ${letter * px}px ${LETTERING}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, w / 2, h / 2 + letter * px * 0.35);
  });
  const groove = blur(cut, w, h, Math.max(1, Math.round(px * 0.006)));
  // Turned finish: hairlines around the band
  const grain = mask(w, h, (ctx) => {
    for (let i = 0; i < h * 2.2; i++) {
      ctx.globalAlpha = Math.random() * 0.4;
      ctx.fillRect(0, Math.random() * h, w, 0.6 + Math.random());
    }
  });
  const relief = groove.map((g, i) => grain[i] * 0.05 - g);
  return {
    map: pixels(w, h, (d, o, i) => { d[o] = d[o + 1] = d[o + 2] = 255 * (1 - 0.9 * cut[i]); }, { srgb: true, repeat: true }),
    normalMap: normals(relief, w, h, 1.4, { repeat: true }),
    roughnessMap: pixels(w, h, (d, o, i) => { d[o + 1] = 255 * Math.min(1, 0.55 + grain[i] * 0.35 + groove[i] * 0.6); }, { repeat: true }),
  };
}

const each = (maps, fn) => { for (const key in maps) fn(maps[key]); return maps; };

/* ---------- Rubber and tape ---------- */

function knurl() {
  const n = 128, h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) {
    const x = (i % n) / n, y = ((i / n) | 0) / n;
    const a = Math.abs(((x + y) % 1) - 0.5) * 2, b = Math.abs(((x - y + 1) % 1) - 0.5) * 2;
    h[i] = Math.min(a, 0.75) * Math.min(b, 0.75);
  }
  return normals(h, n, n, 26, { repeat: true });
}

// Cloth hockey tape: overlapping turns with a fine weave
function tape() {
  const n = 256, h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) {
    const x = (i % n) / n, y = ((i / n) | 0) / n;
    const wrap = (x + y) % 1;
    h[i] = Math.min(wrap * 14, 1) * (1 - wrap * 0.35) + 0.05 * Math.sin(x * Math.PI * 2 * 20) * Math.sin(y * Math.PI * 2 * 40);
  }
  return normals(h, n, n, 5, { repeat: true });
}

/* ---------- Ice ---------- */

// The floor is only what the cup does to it: a contact shadow and a soft reflection
function ice(uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { ...uniforms, envMap: { value: null }, uShade: { value: 0 }, uGloss: { value: 0 }, uLight: { value: 0 } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: /* glsl */`
      uniform samplerCube envMap;
      uniform float uShade, uGloss, uLight;
      float roughnessToMip(float r) { return (1.0 - (1.0 - r) * (1.0 - r)) * 7.0; }
      ${TRACE}
      void main() {
        vec3 up = vec3(0.0, 1.0, 0.0);
        float fade = smoothstep(2.15, 1.0, length(vAt.xz * vec2(1.0, vAt.z > 0.0 ? 1.15 : 0.6)));

        float shade = 0.0, sum = 0.0;
        for (int i = 1; i <= 5; i++) {
          float y = 0.045 * float(i * i);
          shade += (1.0 - clamp(cup(toCup(vAt) + up * y) / (y * 1.9 + 0.05), 0.0, 1.0)) / float(i);
          sum += 1.0 / float(i);
        }
        shade *= uShade / sum;

        gl_FragColor = vec4(trace(vAt, reflect(normalize(vAt - cameraPosition), up), up, 0.3), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Light on the ice, then the shadow over it, then the reflection
        vec4 c = vec4(0.72, 0.82, 1.0, 1.0) * uLight;
        c = mix(c, vec4(0.0, 0.0, 0.0, 1.0), shade);
        c = mix(c, vec4(gl_FragColor.rgb, 1.0), uGloss) * fade;
        gl_FragColor = vec4(c.rgb / max(c.a, 0.001), c.a);
      }`,
  });
}

/* ---------- Mount ---------- */

export function mountCup(root) {
  root.innerHTML = `
    <div class="cup-stage" role="img" tabindex="0" aria-describedby="cup-hint"
      aria-label="The Desue x Skorp Cup: a polished silver bowl held between two hockey sticks, standing on a black puck. Its name is engraved around the bowl, and Season 2 on the foot."></div>
    <p class="cup-hint" id="cup-hint">Drag to spin<span class="keys-hint">, or use the arrow keys</span></p>`;
  const el = root.querySelector('.cup-stage');
  // Starts turned away by exactly as far as the opening throw will carry it
  const opening = calm.matches ? 0 : 3.1;
  const spin = { angle: -opening / FRICTION, velocity: 0, held: false };
  const turn = { uField: { value: distanceField() }, uTurn: { value: new THREE.Vector2(1, 0) } };
  const cup = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), ice(turn));

  const stage = createStage(el, {
    fov: 20,
    frame(camera, aspect) {
      const fit = Math.max(5.95, 4.3 / aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(10));
      const pitch = THREE.MathUtils.degToRad(9);
      camera.position.set(0, 2.33 + fit * Math.sin(pitch), fit * Math.cos(pitch));
      camera.lookAt(0, 2.33, 0);
    },
    step(dt) {
      if (!spin.held) {
        spin.angle += spin.velocity * (1 - Math.exp(-FRICTION * dt)) / FRICTION;
        spin.velocity *= Math.exp(-FRICTION * dt);
        if (Math.abs(spin.velocity) < 0.004) spin.velocity = 0;
      }
      cup.rotation.y = spin.angle;
      turn.uTurn.value.set(Math.cos(spin.angle), Math.sin(spin.angle));
      return !spin.held && spin.velocity !== 0;
    },
    onEnter() { spin.velocity = opening; },
    onTheme(isDark) {
      const { envMap, uShade, uGloss, uLight } = floor.material.uniforms;
      envMap.value = stage.scene.environment;
      uShade.value = isDark ? 0.8 : 0.45;
      uGloss.value = isDark ? 0.12 : 0.08;
      uLight.value = isDark ? 0.07 : 0;
    },
  });

  stage.scene.add(cup, floor);
  (async () => {
    build(cup, turn);
    await letteringReady('Desue x Skorp Cup Season 2');
    cup.add(
      band('Desue x Skorp Cup', namePath, 1.195, 0.36, 0.212, 2048, turn),
      band('Season 2', seasonPath, 1.0, 0.215, 0.15, 1536, turn));
    await pause();
    stage.start();
  })();

  dragSpin(el, spin, {
    invalidate: stage.invalidate,
    nudge(way) {
      if (calm.matches) spin.angle += way * Math.PI / 6;
      else spin.velocity += way * FRICTION * Math.PI / 6;
    },
  });
}

function band(text, path, radius, height, letter, w, turn) {
  const maps = each(engrave(text, radius, height, letter, w), (t) => {
    t.repeat.set(2, 1 / height);
    t.offset.x = 0.5;
  });
  const material = new THREE.MeshStandardMaterial({ color: 0xf2f1ee, metalness: 1, roughness: 0.42, ...maps });
  return new THREE.Mesh(lathe(path), selfReflect(material, turn));
}

function build(cup, turn) {
  const polish = hairlines();
  const silver = selfReflect(new THREE.MeshStandardMaterial({
    color: 0xf4f2ee, metalness: 1, roughness: 0.13, ...each(polish, (t) => t.repeat.set(5, 0.6)), normalScale: new THREE.Vector2(0.03, 0.03),
  }), turn);
  const gilt = selfReflect(new THREE.MeshStandardMaterial({ color: 0xe39d38, metalness: 1, roughness: 0.2 }), turn);
  const satin = selfReflect(new THREE.MeshStandardMaterial({ color: 0xe9e9e8, metalness: 1, roughness: 0.26 }), turn);
  const matte = selfReflect(new THREE.MeshStandardMaterial({ color: 0xe9e9e8, metalness: 1, roughness: 0.4 }), turn);
  const rubber = selfReflect(new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.55 }), turn);
  const knurled = selfReflect(new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.5, normalMap: knurl() }), turn);
  knurled.normalMap.repeat.set(92, 92 / (Math.PI * 2 * 1.3));
  const cloth = selfReflect(new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.8, normalMap: tape() }), turn);
  cloth.normalMap.repeat.set(8, 1);

  const add = (geometry, material) => cup.add(new THREE.Mesh(geometry, material));

  // The wall of the puck is knurled between two plain edges
  const wall = new THREE.Path(), edges = new THREE.Path();
  for (const c of plinthPath.curves) (c.isLineCurve && c.v1.x === 1.3 && c.v2.x === 1.3 && c.v2.y - c.v1.y > 0.2 ? wall : edges).curves.push(c);
  add(lathe(wall), knurled);
  add(lathe(edges), rubber);
  const plate = new THREE.Path(), stem = new THREE.Path();
  stemPath.curves.forEach((c, i) => (i < 2 ? plate : stem).curves.push(c));
  add(lathe(plate), matte);
  for (const path of [footPath, shoulderPath, stem, bowlPath, lipPath]) add(lathe(path), silver);
  add(lathe(insidePath), gilt);

  // Post from the name band to the shaft, with a collar where it meets it
  const y = 3.345, s = STICK * 0.345;
  const shaft = stickAt(s).p;
  const post = outline([[0.13, 0], [0.13, 0.03, 0.01], [0.06, 0.05, 0.015], [0.055, 0.2], [0.055, shaft.x - 1.185]]);
  for (const half of [0, Math.PI]) {
    const side = new THREE.Group();
    side.rotation.y = half;
    const mesh = (g, m) => side.add(new THREE.Mesh(g, m));
    mesh(sweep(0.02, STICK, { toe: 0.1 }), satin);
    mesh(sweep(0, 0.52, { grow: 0.012 }), cloth);
    mesh(sweep(0, 0.09, { grow: 0.03, end: 0.03 }), cloth);
    mesh(sweep(HEEL + 0.22, STICK + 0.005, { grow: 0.008, end: 0.008, toe: 0.1 }), cloth);
    mesh(sweep(s - 0.1, s + 0.1, { grow: 0.02 }), silver);
    const arm = new THREE.Mesh(lathe(post, 48), silver);
    arm.rotation.z = -Math.PI / 2;
    arm.position.set(1.185, y, 0);
    side.add(arm);
    cup.add(side);
  }
}
