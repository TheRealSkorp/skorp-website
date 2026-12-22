// A cast medal on a ribbon. The visitor types a league name and picks the metal.
import * as THREE from 'three';
import {
  createStage, dragSpin, outline, lathe, geometry, hairlines, mask, blur, normals, pixels, letteringReady, LETTERING, pause, calm,
} from './metal.js';

const METALS = {
  gold:   { color: new THREE.Color(1.0, 0.68, 0.23), rough: 1 },
  silver: { color: new THREE.Color(0.93, 0.93, 0.94), rough: 0.9 },
  bronze: { color: new THREE.Color(0.74, 0.35, 0.14), rough: 1.15 },
};
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;

/* ---------- Face relief ---------- */

const N = 768, FACE = 0.9;               // the drawn square covers -FACE to FACE
const at = (r) => r * N / (2 * FACE);     // medal units to pixels
const RING = 0.63;                        // bead between the emblem and the lettering

const centered = (draw) => mask(N, N, (ctx) => { ctx.translate(N / 2, N / 2); draw(ctx); });

function drawStick(ctx, flip) {
  ctx.save();
  ctx.translate(0, -at(0.015));
  ctx.scale(flip * at(0.94), at(0.94));
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.062;
  ctx.beginPath();
  ctx.moveTo(-0.36, -0.44);
  ctx.lineTo(0.235, 0.27);
  ctx.stroke();
  // Blade: heel, along the ice, rounded toe
  ctx.beginPath();
  ctx.moveTo(0.19, 0.255);
  ctx.lineTo(0.245, 0.215);
  ctx.quadraticCurveTo(0.30, 0.275, 0.37, 0.272);
  ctx.lineTo(0.485, 0.258);
  ctx.quadraticCurveTo(0.535, 0.262, 0.525, 0.32);
  ctx.quadraticCurveTo(0.515, 0.368, 0.47, 0.372);
  ctx.lineTo(0.32, 0.38);
  ctx.quadraticCurveTo(0.255, 0.375, 0.19, 0.255);
  ctx.fill();
  ctx.restore();
}

// Tape on the grips and the blades, cut into the sticks
function drawTape(ctx) {
  ctx.lineWidth = at(0.007);
  for (const flip of [1, -1]) {
    ctx.save();
    ctx.translate(0, -at(0.015));
    ctx.scale(flip * 0.94, 0.94);
    for (let i = 0; i < 6; i++) {
      const x = at(-0.33 + i * 0.021), y = at(-0.405 + i * 0.025);
      ctx.beginPath(); ctx.moveTo(x - at(0.04), y + at(0.026)); ctx.lineTo(x + at(0.04), y - at(0.026)); ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = at(0.345 + i * 0.034);
      ctx.beginPath(); ctx.moveTo(x, at(0.24)); ctx.lineTo(x + at(0.012), at(0.40)); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPuck(ctx, part) {
  const x = 0, y = at(0.385), a = at(0.145), b = at(0.053), h = at(0.072);
  ctx.beginPath();
  if (part === 'top') ctx.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
  else {
    ctx.ellipse(x, y, a, b, 0, Math.PI, 0);
    ctx.lineTo(x + a, y + h);
    ctx.ellipse(x, y + h, a, b, 0, 0, Math.PI);
  }
  ctx.fill();
}

// Two branches of leaves that meet at the bottom, under the lettering
function drawLaurel(ctx, reach) {
  const r = at(0.76);
  for (const flip of [1, -1]) {
    for (let a = 0.10; a < reach; a += 0.105) {
      for (const side of [1, -1]) {
        ctx.save();
        ctx.scale(flip, 1);
        ctx.rotate(-a);
        ctx.translate(side * 0, r + side * at(0.036));
        ctx.rotate(-side * 0.5);
        ctx.beginPath();
        ctx.moveTo(at(0.045), 0);
        ctx.quadraticCurveTo(0, -at(0.034), -at(0.045), 0);
        ctx.quadraticCurveTo(0, at(0.034), at(0.045), 0);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

// Lettering along the top of the ring. Returns the half angle it takes up.
function layoutName(name) {
  const ctx = document.createElement('canvas').getContext('2d');
  const letters = [...new Intl.Segmenter().segment(name)].map((s) => s.segment);
  const size = at(0.182), limit = 3.5;
  ctx.font = `800 expanded ${size}px ${LETTERING}`;
  const r = at(0.714);                    // baseline
  const width = (s) => ctx.measureText(s).width;
  const spacing = size * 0.045;
  let done = '';
  const spots = letters.map((letter) => {
    const start = width(done);
    done += letter;
    return { letter, mid: (start + width(done)) / 2 + spacing * (done.length - 0.5) };
  });
  const total = width(done) + spacing * letters.length;
  const k = Math.min(1, limit * r / (total || 1));
  return { spots, total, size: size * k, k, r: r + (size * (1 - k)) * 0.35, half: total * k / r / 2 };
}

function drawName(ctx, { spots, total, size, k, r }) {
  ctx.font = `800 expanded ${size}px ${LETTERING}`;
  ctx.textAlign = 'center';
  for (const { letter, mid } of spots) {
    ctx.save();
    ctx.rotate((mid - total / 2) * k / r);
    ctx.fillText(letter, 0, -r);
    ctx.restore();
  }
}

// Everything that does not change with the name, as heights
let emblem;
async function drawEmblem() {
  const round = (m, r) => blur(m, N, N, r);
  const back = round(centered((ctx) => drawStick(ctx, -1)), 6), front = round(centered((ctx) => drawStick(ctx, 1)), 6);
  const gap = round(centered((ctx) => { ctx.lineJoin = 'round'; drawStick(ctx, 1); ctx.save(); ctx.translate(0, -at(0.015)); ctx.scale(at(0.94), at(0.94)); ctx.lineWidth = 0.095; ctx.beginPath(); ctx.moveTo(-0.36, -0.44); ctx.lineTo(0.235, 0.27); ctx.stroke(); ctx.restore(); }), 2);
  await pause();
  const tape = round(centered(drawTape), 1);
  const side = round(centered((ctx) => drawPuck(ctx, 'side')), 3), top = round(centered((ctx) => drawPuck(ctx, 'top')), 3);
  const grit = blur(Float32Array.from({ length: N * N }, Math.random), N, N, 1);
  await pause();
  const height = new Float32Array(N * N), polish = new Float32Array(N * N);
  for (let i = 0; i < height.length; i++) {
    const x = ((i % N) + 0.5 - N / 2) / at(1), y = (((i / N) | 0) + 0.5 - N / 2) / at(1), r = Math.hypot(x, y);
    const raised = Math.max(front[i], back[i] * (1 - gap[i]) * 0.92);
    const puck = Math.max(side[i] * 0.72, top[i]);
    const bead = Math.max(0, 1 - ((r - RING) / 0.02) ** 2) ** 0.5;
    // Struck rays on the inner field
    const rays = r < RING - 0.02 ? Math.abs(((Math.atan2(y, x) / Math.PI * 72 + 144) % 1) - 0.5) * 0.005 * Math.min(1, r * 2.2) : 0;
    height[i] = 0.05 * raised * (1 - 0.10 * tape[i]) + 0.05 * puck + 0.024 * bead
      + rays * (1 - raised) * (1 - puck)
      + 0.002 * grit[i] * (r > RING ? 1 : 0)
      - 0.07 * r * r;                    // the whole face is slightly domed
    polish[i] = Math.max(raised, puck, bead);
  }
  return { height, polish };
}

async function faceMaps(name) {
  emblem ??= await drawEmblem();
  const layout = layoutName(name);
  const letters = blur(centered((ctx) => drawName(ctx, layout)), N, N, 3).map((h) => smooth(h, 0.05, 0.75));
  const laurel = blur(centered((ctx) => drawLaurel(ctx, Math.min(1.35, Math.PI - layout.half - 0.16))), N, N, 4);
  const height = emblem.height.map((h, i) => h + 0.012 * letters[i] + 0.022 * laurel[i]);
  const around = blur(height, N, N, 10);
  const pit = (i) => Math.min(1, Math.max(0, (around[i] - height[i]) * 55));
  await pause();
  const shine = (i) => Math.max(emblem.polish[i], letters[i], laurel[i] * 0.9);
  return {
    normalMap: normals(height, N, N, at(1) * 0.32),
    // Recesses keep a darker patina, raised parts are polished
    map: pixels(N, N, (d, o, i) => { d[o] = d[o + 1] = d[o + 2] = 255 * (1 - 0.55 * pit(i)) * (0.6 + 0.4 * shine(i)); }, { srgb: true }),
    roughnessMap: pixels(N, N, (d, o, i) => { d[o + 1] = 255 * lerp(0.46, 0.25, shine(i)); }),
    displacementMap: pixels(N, N, (d, o, i) => { d[o] = (height[i] + 0.012 * letters[i] + 0.07) / 0.14 * 255; }),
  };
}

// A disc with enough rings for the relief to stand up when the medal turns
function disc(radius) {
  const rings = 110, turns = 400, pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= turns; j++) {
    const r = radius * i / rings, a = j / turns * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
    pos.push(x, y, 0);
    nor.push(0, 0, 1);
    uv.push(x / FACE / 2 + 0.5, y / FACE / 2 + 0.5);
    if (i && j < turns) {
      const d = i * (turns + 1) + j, b = d - turns - 1;
      idx.push(b, d, d + 1, b, d + 1, b + 1);
    }
  }
  return geometry(pos, nor, uv, idx);
}

/* ---------- Ribbon ---------- */

const BAR = 1.29, WIDTH = 0.68, LEAN = 0.36, TOP = 5.2;
const ACROSS = 20, ALONG = 150;

// One strip: down the front, around the bar of the medal, up behind it.
// v runs 0 to 1 along it, u from -1 to 1 across.
function ribbonPoint(u, v, out) {
  const loop = 0.05, r = 0.075;
  const turnA = 0.5 - loop / 2, turnB = 0.5 + loop / 2;
  if (v > turnA && v < turnB) {
    const a = (v - turnA) / loop * Math.PI;
    return out.set(u * WIDTH / 2, BAR - Math.sin(a) * r, Math.cos(a) * r);
  }
  const front = v < 0.5 ? 1 : -1;
  const up = (front > 0 ? 1 - v / turnA : (v - turnB) / (1 - turnB)) ** 1.35 * (TOP - BAR);
  // Leaves the bar straight, then leans out towards its shoulder. cx is the integral
  // of the lean, so the edges stay square to the cloth.
  const t = Math.min(up / 0.8, 1), lean = LEAN * t * t * (3 - 2 * t);
  const cx = -front * Math.tan(LEAN) * (0.8 * (t ** 3 - t ** 4 / 2) + Math.max(0, up - 0.8));
  const w = u * WIDTH / 2;
  // Cloth: pleats where the bar gathers it, a soft cup across, slow waves along
  const pleat = 0.05 * Math.sin(u * 5.2 + front * 1.1 + up * 1.4) * smooth(up, 0, 0.3) * Math.exp(-up * 1.1);
  const cup = 0.05 * u * u * smooth(up, 0.05, 0.8);
  const wave = 0.08 * Math.sin(up * 2.6 + front * 0.9 + u * 0.7) * smooth(up, 0.1, 1.2);
  const roll = 0.22 * Math.sin(up * 1.7 + front * 1.2) * smooth(up, 0.2, 1.4);
  return out.set(
    cx + w * Math.cos(lean * front * -1),
    BAR + up + w * Math.sin(lean * front),
    front * (r + 0.012 + 0.11 * smooth(up, 0.1, 1.0)) + cup + wave + pleat + w * roll);
}

function ribbon() {
  const pos = [], uv = [], idx = [], p = new THREE.Vector3();
  for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= ACROSS; j++) {
    ribbonPoint(j / ACROSS * 2 - 1, i / ALONG, p);
    pos.push(p.x, p.y, p.z);
    uv.push(j / ACROSS, 0);
    if (i && j < ACROSS) {
      const d = i * (ACROSS + 1) + j, b = d - ACROSS - 1;
      idx.push(b, d, d + 1, b, d + 1, b + 1);
    }
  }
  // Length along the cloth, so the weave does not stretch
  for (let j = 0; j <= ACROSS; j++) {
    let run = 0;
    for (let i = 1; i <= ALONG; i++) {
      const a = (i * (ACROSS + 1) + j) * 3, b = a - (ACROSS + 1) * 3;
      run += Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]);
      uv[(a / 3) * 2 + 1] = run;
    }
  }
  const g = geometry(pos, new Array(pos.length).fill(0), uv, idx);
  g.computeVertexNormals();
  g.userData.rest = new Float32Array(pos);
  return g;
}

// The medal turns; the cloth follows less and less towards the shoulders
function twist(g, angle) {
  const { rest } = g.userData, pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
    const a = angle * (1 - smooth(y, BAR, BAR + 1.9)), c = Math.cos(a), s = Math.sin(a);
    pos.setXYZ(i, x * c + z * s, y, z * c - x * s);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
}

function weave() {
  const w = 512, h = 64, blue = [22, 62, 172], white = [232, 236, 243];
  // Two thin white lines, like the ones a rink has
  const stripe = (x) => (Math.abs(Math.abs(x - 0.5) - 0.315) < 0.042 ? 1 : 0);
  const height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) {
    const x = (i % w) / w, y = ((i / w) | 0) / h;
    const rib = Math.abs(Math.sin(y * Math.PI * 4)) ** 0.6;             // grosgrain ribs across
    const thread = 0.25 * Math.sin(x * Math.PI * 2 * 64 + (Math.floor(y * 4) % 2) * Math.PI);
    const edge = Math.min(1, Math.min(x, 1 - x) / 0.018);
    height[i] = rib + thread * rib + edge * 0.8;
  }
  return {
    map: pixels(w, h, (d, o, i) => {
      const s = stripe((i % w) / w), dim = 0.72 + 0.28 * Math.min(1, height[i] - 0.8);
      for (let c = 0; c < 3; c++) d[o + c] = lerp(blue[c], white[c], s) * dim;
    }, { repeat: true, srgb: true }),
    normalMap: normals(height, w, h, 1.1, { repeat: true }),
  };
}

/* ---------- Loop at the top of the medal ---------- */

function lug() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.40, 0.90);
  shape.quadraticCurveTo(-0.30, 1.06, -0.44, 1.10);
  shape.quadraticCurveTo(-0.475, 1.115, -0.475, 1.16);
  shape.lineTo(-0.475, 1.36);
  shape.quadraticCurveTo(-0.475, 1.41, -0.425, 1.41);
  shape.lineTo(0.425, 1.41);
  shape.quadraticCurveTo(0.475, 1.41, 0.475, 1.36);
  shape.lineTo(0.475, 1.16);
  shape.quadraticCurveTo(0.475, 1.115, 0.44, 1.10);
  shape.quadraticCurveTo(0.30, 1.06, 0.40, 0.90);
  const slot = new THREE.Path();
  slot.moveTo(-0.36, 1.18);
  slot.lineTo(-0.36, 1.30);
  slot.lineTo(0.36, 1.30);
  slot.lineTo(0.36, 1.18);
  shape.holes.push(slot);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 5, curveSegments: 16 }).translate(0, 0, -0.022);
}

/* ---------- Mount ---------- */

export function mountMedal(root) {
  root.innerHTML = `
    <div class="medal-stage" role="img" tabindex="0" aria-describedby="medal-hint"></div>
    <p class="medal-hint" id="medal-hint">Drag to turn it<span class="keys-hint">, or use the arrow keys</span></p>
    <div class="medal-controls">
      <label class="medal-label">League name
        <input class="medal-input" type="text" maxlength="24" value="Your league" autocomplete="off" spellcheck="false">
      </label>
      <fieldset class="medal-metals">
        <legend class="medal-label">Metal</legend>
        <div class="medal-options">
          ${Object.keys(METALS).map((m, i) => `<label><input type="radio" name="medal-metal" value="${m}"${i ? '' : ' checked'}><span>${m[0].toUpperCase() + m.slice(1)}</span></label>`).join('')}
        </div>
      </fieldset>
    </div>`;
  const el = root.querySelector('.medal-stage'), input = root.querySelector('.medal-input');

  const spin = { angle: 0, velocity: 0, held: false };
  const medal = new THREE.Group(), cloth = ribbon();
  const grain = hairlines();
  const metal = METALS.gold, look = { color: metal.color.clone(), rough: metal.rough };
  let goal = metal, fade = 1, from = look, turned = 0;

  const face = new THREE.MeshStandardMaterial({ metalness: 1, displacementScale: 0.14, displacementBias: -0.05 });
  const body = new THREE.MeshStandardMaterial({ metalness: 1, ...grain, normalScale: new THREE.Vector2(0.03, 0.03) });
  const paint = () => {
    face.color.copy(look.color);
    body.color.copy(look.color);
    face.roughness = look.rough;
    body.roughness = 0.24 * look.rough;
  };
  paint();

  const stage = createStage(el, {
    fov: 18,
    // The medal keeps its place above the controls; spare height goes to the ribbon
    frame(camera, aspect) {
      const height = Math.max(3.6, 2.95 / aspect), y = -1.25 + height / 2;
      camera.position.set(0, y, height / 2 / Math.tan(THREE.MathUtils.degToRad(9)));
      camera.lookAt(0, y, 0);
    },
    step(dt) {
      if (!spin.held) {
        // Critically damped: back to the front without swinging past
        const k = 7, x = spin.angle, v = spin.velocity, decay = Math.exp(-k * dt);
        spin.angle = (x + (v + k * x) * dt) * decay;
        spin.velocity = (v - k * (v + k * x) * dt) * decay;
        if (calm.matches || Math.abs(spin.angle) + Math.abs(spin.velocity) < 0.002) spin.angle = spin.velocity = 0;
      }
      // Cloth resists: the further it turns, the harder it gets
      const angle = 0.95 * Math.tanh(spin.angle / 0.95);
      if (angle !== turned) {
        turned = medal.rotation.y = angle;
        twist(cloth, angle);
      }
      if (fade < 1) {
        fade = calm.matches ? 1 : Math.min(1, fade + dt / 0.3);
        const e = 1 - (1 - fade) ** 3;
        look.color.lerpColors(from.color, goal.color, e);
        look.rough = lerp(from.rough, goal.rough, e);
        paint();
      }
      return fade < 1 || (!spin.held && (spin.angle !== 0 || spin.velocity !== 0));
    },
    onTheme(isDark) {
      stage.scene.environmentRotation.y = THREE.MathUtils.degToRad(45);
      wall.material.opacity = isDark ? 0.55 : 0.24;
      sun.intensity = isDark ? 1.6 : 2.2;
      strap.material.envMapIntensity = isDark ? 0.9 : 0.5;
    },
  });
  const { scene, renderer } = stage;
  renderer.toneMapping = THREE.NeutralToneMapping;     // keeps the gold saturated
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const front = new THREE.Mesh(disc(FACE), face);
  const rim = outline([[0, -0.09], [0.975, -0.09, 0.02], [1.0, -0.065, 0.02], [1.0, 0.06, 0.03], [0.965, 0.092, 0.02], [0.915, 0.092, 0.012], [0.885, -0.06]]);
  const edge = new THREE.Mesh(lathe(rim).rotateX(Math.PI / 2), body);
  medal.add(front, edge, new THREE.Mesh(lug(), body));
  const strap = new THREE.Mesh(cloth, new THREE.MeshPhysicalMaterial({
    ...weave(), side: THREE.DoubleSide, roughness: 0.7, sheen: 0.5, sheenRoughness: 0.4, sheenColor: 0x6f8fe0,
  }));
  strap.material.map.repeat.y = strap.material.normalMap.repeat.y = 16;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 16), new THREE.ShadowMaterial({ color: 0x050912 }));
  wall.position.set(0, 1, -0.45);
  const sun = new THREE.DirectionalLight(0xfffaf2, 2);
  sun.position.set(-2.6, 5.2, 6);
  sun.target.position.set(0, 1, 0);
  sun.castShadow = true;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -4;
  sun.shadow.camera.right = sun.shadow.camera.top = 4;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.radius = 10;
  sun.shadow.blurSamples = 25;
  sun.shadow.bias = -0.0005;
  for (const m of [front, edge, medal.children[2], strap]) m.castShadow = true;
  wall.receiveShadow = strap.receiveShadow = true;
  // Rakes across from the left, to bring out the folds and the relief
  const rake = new THREE.DirectionalLight(0xffffff, 1.6);
  rake.position.set(-7, 1.5, 2.6);
  scene.add(medal, strap, wall, sun, sun.target, rake);

  async function engrave() {
    const name = input.value.trim();
    await letteringReady(name);
    const maps = await faceMaps(name);
    if (name !== input.value.trim()) return;           // a newer name is on its way
    for (const key in maps) { face[key]?.dispose(); face[key] = maps[key]; }
    describe();
    stage.invalidate();
  }
  function describe() {
    const name = input.value.trim(), kind = root.querySelector(':checked').value;
    el.setAttribute('aria-label', `A ${kind} medal on a blue ribbon with two crossed hockey sticks and a puck${name ? `. It reads ${name}` : ''}`);
  }
  engrave().then(stage.start);

  let typing;
  input.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(engrave, 140);
  });
  root.querySelector('.medal-metals').addEventListener('change', (e) => {
    from = { color: look.color.clone(), rough: look.rough };
    goal = METALS[e.target.value];
    fade = 0;
    describe();
    stage.invalidate();
  });
  dragSpin(el, spin, { invalidate: stage.invalidate, nudge(way) { if (!calm.matches) spin.velocity += way * 8; } });
}
