// Meltwater in the garden. The old spill runs over the bedding in two
// drops and widens into a pool at the foot. The ice at the edges of
// the pool continues under the bridge, right up to the carp pond.
import { Mesh } from 'three';
import { Builder } from '../../engine/builder';
import { type RGB, lerp, rng } from '../../engine/math';
import { customMaterial, ripple } from '../../engine/shaders';
import { ledge } from '../../engine/strata';
import type { Ctx } from './afield';
import type { Batch, V } from './make';
import { pine } from './niwaki';
import type { Pond } from './pond';
import { FROST, STONE, WET, WHITE, place, snowRock } from './stones';
import { GARDEN_Y } from './terrain';
import { joinery, shadow } from './village';

const FIR: RGB = [0.48, 0.37, 0.28];
const GRAIN: RGB = [0.77, 0.62, 0.46];
const LACQUER: RGB = [0.63, 0.19, 0.105];
const BRONZE: RGB = [0.39, 0.48, 0.46];
const ice: RGB = [0.66, 0.83, 0.91];
const bridge = place(-10.92, 81.68);
export const spill = place(-21.18, 83.97);

// A low segment of a circle. Planks run crosswise on three stringers,
// with wider ties that project to take the feet of the balustrades.
function crossing(k: Batch) {
  const { pos, box, beam } = joinery(k, bridge);
  const end = 3.74, radius = 7.3;
  const height = (z: number) => 0.161 + Math.sqrt(radius * radius - z * z) - Math.sqrt(radius * radius - end * end);
  for (let i = 0; i < 32; ++i) {
    const z = end * (i / 16 - 1), d = end / 16, mid = z + d / 2;
    const rise = height(z + d) - height(z);
    const length = Math.hypot(d, rise);
    pos('boards', 0, height(mid) - 0.096, mid).rotateX(-Math.atan2(rise, d))
      .box(2.16, 0.09, length - 0.012, FIR, i % 3 === 0 ? GRAIN : [0.64, 0.51, 0.42]);
    if (i % 2) continue;
    const a = height(z), b = height(z + 2 * d), z1 = z + 2 * d;
    bridge.at(k.col).quad([-1.07, b, z1], [1.07, b, z1], [1.07, a, z], [-1.07, a, z]);
    for (const x of [-0.91, 0, 0.91]) {
      beam([x, a - 0.207, z], [x, b - 0.207, z1], 0.265, FIR);
      if (x === 0) continue;
      const side = Math.sign(x);
      for (const [y, w, offset, c] of [[0.08, 0.12, 0, FIR], [0.51, 0.058, 0.049, FIR],
        [0.826, 0.128, 0.049, LACQUER], [0.92, 0.108, 0.049, WHITE]] as const) {
        const u = x + offset * side;
        beam([u, a + y, z], [u, b + y, z1], w, c, c === WHITE ? 'snow' : 'wood');
      }
      bridge.at(k.fence).translate(x, Math.min(a, b) - 0.25, mid + d / 2).box(0.127, 1.15, d * 2);
    }
  }
  for (let i = -4; i <= 4; ++i) {
    const z = i * end / 4, h = height(z);
    const heavy = Math.abs(i) === 4 || i === 0;
    box('wood', 0, h - 0.26, z, 2.45, 0.162, 0.167, FIR, GRAIN);
    for (const s of [-1, 1]) {
      const x = s * 0.959;
      const w = heavy ? 0.187 : 0.118;
      box('wood', x, h - 0.32, z, w, heavy ? 1.355 : 1.15, w, FIR, heavy ? LACQUER : FIR);
      if (!heavy) continue;
      pos('enamel', x, h + 1.03, z).prism(0.153, 0.11, 0.13, 8, { color: BRONZE, colorTop: STONE });
      pos('snow', x, h + 1.13, z).prism(0.13, 0.036, 0.15, 8, { color: FROST, colorTop: WHITE, capTop: true });
      box('panel', x, h + 0.22, z, w + 0.022, 0.107, w + 0.022, BRONZE);
      if (i === 0) continue;
      box('conc', x, -0.21, z, 0.42, 0.451, 0.47, WET, STONE);
      shadow(k, bridge, x, 0.025, z, 1.51, 1.42);
    }
  }
  // A pair of small, hooded lights on opposite newels, facing down.
  for (const s of [-1, 1]) {
    const x = 0.834 * s, z = 3.7 * s;
    pos('panel', x, 0.62, z).prism(0.103, 0.052, 0.119, 8, { color: BRONZE, colorTop: STONE, capTop: true });
    pos('glow', x, 0.56, z).prism(0.074, 0.086, 0.07, 8, { color: [0.82, 0.64, 0.43], capBottom: true });
    k.light(bridge.pt(x * 0.81, 0.63, z), [0.76, 0.55, 0.38], 2.67);
  }
  k.light(bridge.pt(0, 3.45, 0), [0.46, 0.51, 0.6], 5.2);
}

// Left and right shores in the survey. Keep the same section for the
// sheet of water, the ice, little splashes and boot sounds.
const banks = [
  [-6.4, 81.62, 0.87], [-7.58, 81.52, 1.146], [-8.73, 81.41, 1.29],
  [-10.37, 81.62, 1.78], [-11.56, 81.7, 1.81], [-12.65, 81.87, 1.4],
  [-13.84, 82.51, 1.19], [-14.75, 82.9, 1.06], [-15.91, 83.45, 1.04],
  [-17.19, 83.54, 1.37], [-18.53, 83.69, 2.01], [-19.49, 84.12, 2.29],
  [-20.67, 84.07, 2.15], [-21.71, 84.48, 1.84], [-22.92, 84.93, 1.63],
];

export function brook(t: number, n: number, y: number) {
  if (Math.abs(t + 10.92) < 1.09 && Math.abs(n - 81.68) < 3.76 && y > GARDEN_Y + 0.113) return 'wood';
  if (y > GARDEN_Y + 0.21 || t > banks[0][0]) return null;
  for (let i = 1; i < banks.length; i++) {
    const [u, v, r] = banks[i - 1], [x, z, w] = banks[i];
    if (t < x) continue;
    const k = (t - u) / (x - u);
    return Math.abs(n - lerp(v, z, k)) < lerp(r, w, k) ? 'water' : null;
  }
  return null;
}

function bed(k: Batch, b: Builder, mouth: V[]) {
  const r = rng(8412);
  const point = (t: number, n: number, h: number): V => {
    const p = place(t, n);
    return [p.x, p.y + h, p.z];
  };
  const lip = (a: V, n: number, h: number): V => {
    const p = place(0, n);
    return [a[0] + p.x, GARDEN_Y + h, a[2] + p.z];
  };
  const rim = (row: V[], m: number, size: number) => {
    const p = row[m], s = m ? 1 : -1;
    return [p, lip(p, s * 0.03, 0.221), lip(p, size * s * 0.41, 0.246),
      lip(p, size * s, 0.28 + r() * 0.12), lip(p, (size + 0.91) * s, -0.09)];
  };
  let line = mouth;
  let previous = [rim(line, 0, 0.43), rim(line, 4, 0.43)];
  for (let i = 1; i < banks.length; ++i) {
    const [t, n, w] = banks[i];
    const row = Array.from({ length: 5 }, (_, j) => point(t, n + w * (j / 2 - 1), 0.178));
    for (let j = 0; j < 4; ++j) b.quad(line[j], line[j + 1], row[j + 1], row[j]);
    const edge = [rim(row, 0, 0.52 + r() * 0.41), rim(row, 4, 0.61 + r() * 0.37)];
    for (const side of [0, 1]) {
      const [a, d] = side ? [previous[side], edge[side]] : [edge[side], previous[side]];
      for (let j = 0; j < 4; ++j) {
        const hi = [ice, FROST, WHITE, STONE][j], lo = [STONE, ice, FROST, WHITE][j];
        k.on(j < 2 ? 'panel' : 'snow').reset().quad(a[j], d[j], d[j + 1], a[j + 1], [0, 0, 0.92, 0.64], lo, lo, hi, hi);
      }
      if (i < 2 || i === 3 || i === 4 || r() < 0.42) continue;
      const size = 0.33 + r() * 0.57;
      snowRock(k, place(t, n + (side ? 1 : -1) * (w + 0.34), r()), size, 0.33 + size * r() * 0.6, size * 0.8, 262 + i);
    }
    previous = edge;
    line = row;
  }
  for (const [t, n, size] of [[-13.14, 81.6, 0.8], [-15.45, 84.83, 1.03], [-19.52, 81.81, 1.38],
    [-17.98, 86.18, 1.01], [-15.71, 82.42, 0.53], [-18.3, 83.06, 0.57], [-19, 85.94, 0.58]]) {
    snowRock(k, place(t, n, t), size, size * 0.65, size * 0.77, Math.floor(89 * size));
  }
}

function outcrop(k: Batch) {
  for (const [t, n, y, w, d, turn] of [
    [-30.41, 88.53, 6.84, 4.1, 2.35, -0.1], [-30.6, 79.41, 6.01, 5.26, 2.47, 0.35],
    [-27.42, 88.47, 5.3, 2.25, 1.34, -0.7], [-26.93, 83.56, 5.92, 1.21, 1.13, 0.87],
    [-28.23, 86.35, 4.74, 2.17, 1.48, -0.46], [-25.37, 85.12, 2.18, 2.84, 1.8, -0.21],
    [-25.18, 81.72, 3.31, 1.46, 1.51, 0.11], [-25.54, 92.4, 3.62, 2.87, 2.13, -0.69],
    [-26.76, 76.53, 2.91, 2.56, 1.29, -0.66], [-23.63, 80.04, 1.48, 2.61, 1.48, 0.42],
    [-23.54, 87.37, 2.68, 2.01, 1.22, -0.25], [-24.3, 84.71, 1.74, 2.21, 1.35, -0.14],
    [-22.8, 82.63, 1.09, 1.43, 0.94, -0.43], [-22.14, 88.51, 1.07, 2.16, 1.28, 0.06],
    [-21.37, 89.91, 0.76, 1.11, 0.85, 0.51], [-20.85, 79.47, 1.63, 1.73, 1.25, 0.37],
    [-19.72, 78.26, 0.78, 1.22, 0.94, 0.06],
  ]) {
    const f = place(t, n, Math.PI / 2 + turn);
    const opts = { at: [f.x, f.y + y, f.z] as V, w, h: Math.min(y, 3.3), d, yaw: f.yaw,
      lean: 0.084, dip: -0.08, footY: f.y - 1, snow: 0.217, color: STONE };
    const seed = Math.floor(y * 541);
    ledge(k.on('conc'), k.on('snow'), opts, seed);
    ledge(k.col, k.col, opts, seed);
  }
  const r = rng(138);
  // Thin, frost-wedged fins breaking off the larger blocks. All the
  // edges on one face have the same dip, even down at the waterline.
  for (const [t, n, y, w, h] of [
    [-25.9, 83.26, 4.19, 0.68, 3.1], [-26.59, 82.4, 4.63, 0.69, 2.98], [-24.54, 82.81, 1.39, 0.49, 1.63],
    [-24.93, 89.16, 2.67, 1.13, 2.05], [-24.44, 87.49, 2.92, 0.74, 3.41], [-22.42, 86.31, 1.32, 0.84, 1.93],
    [-21.89, 84.83, 0.65, 0.73, 1.13], [-21.4, 83.4, 0.54, 0.29, 0.85], [-22.64, 83.09, 1.37, 0.68, 1.88],
    [-20.67, 84.31, 0.31, 0.39, 0.3], [-21.39, 86.31, 0.6, 0.71, 0.86],
    [-21.01, 87.1, 0.76, 1.41, 1.42], [-22.51, 90.56, 1.72, 0.96, 2.32],
  ]) {
    const f = place(t, n, r() * 3);
    const { pos } = joinery(k, f);
    pos('conc', 0, y - h * 0.58, 0).rotateZ(-0.15 - r() * 0.45).blob(1,
      { detail: 0, squash: [w * 1.1, h * 0.77, w], seed: Math.floor(r() * 63), color: WET, colorTop: STONE, jitter: 0.24 });
    if (y > 1.37) pos('snow', w * 0.17, y - 0.16, 0).blob(1,
      { detail: 0, squash: [w * 0.9, 0.21, w * 0.78], seed: Math.floor(r() * 73), color: FROST, colorTop: WHITE });
  }
  pine(k, place(-24.6, 92.63, 0.3, GARDEN_Y + 3.36), 0.79, 873, true);
  pine(k, place(-20.04, 77.55, -1.8), 0.58, 513);
  pine(k, place(-26.61, 83.6, 1.46, GARDEN_Y + 5.62), 0.59, 741);
  k.light(spill.pt(-1.3, 3, 0.58), [0.48, 0.61, 0.72], 7.6);
  k.light(spill.pt(-4.3, 6, -2.25), [0.39, 0.51, 0.69], 5.52);
}

function spilling(c: Ctx, k: Batch) {
  const b = new Builder();
  const r = rng(618);
  // A pair of narrow tongues on each lip. The height falls quadratically
  // with distance from the lip so the thin strands turn down very fast.
  for (const [t, n, y, h, reach, width] of [
    [-27.43, 86.46, 5.03, 2.34, 3.55, 0.779], [-27.03, 85.72, 4.91, 2.29, 2.84, 0.31],
    [-26.83, 86.89, 4.87, 2.33, 2.61, 0.23],
    [-24.46, 85.34, 2.54, 0.17, 3.99, 0.72], [-24.53, 84.31, 2.45, 0.17, 3.22, 0.48],
    [-24.54, 85.14, 2.39, 0.17, 3.59, 0.46], [-24.56, 85.86, 2.39, 0.17, 3.39, 0.25],
  ]) {
    const f = place(t, n, 1.18);
    const { point, pos } = joinery(k, f);
    for (let i = 0; i < 6; i++) {
      const x = (r() - 0.5) * (width + 0.23);
      const z = reach * 0.32 + r() * 0.26;
      const len = 0.12 + r() * r() * 0.69;
      pos('panel', x, y - 0.06 - len, z).prism(0.005, 0.05 + r() * 0.07, len, 5, { color: FROST, colorTop: ice, capTop: true });
    }
    const units = Math.ceil(8 * width);
    for (let j = 0; j < units; j++) {
      const x = (j / units - 0.5) * width, w = width / units;
      const distance = reach * (0.97 + r() * 0.149);
      const u = 0.34 + 0.43 * r();
      const p = (q: number, dx: number) =>
        point([(x + dx) * (1 + q * 0.33), lerp(y, h - 0.074, Math.pow(Math.max(0, (q - 0.34) / 0.66), 2)), q * distance]);
      const ink: RGB = [u, j === 0 || j === units - 1 ? 0.32 : 0.16, 0];
      for (let i = 0; i < 8; i++) {
        const a = i / 8, d = (i + 1) / 8;
        b.quad(p(a, 0), p(a, w * 1.22), p(d, w * 1.22), p(d, 0), [j * 0.05, a, j * 0.05 + 0.055, d], ink);
      }
    }
  }
  const mesh = new Mesh(b.build(), customMaterial(c.engine.shared, {
    twoSided: true, uniforms: { uNoise: { value: c.tex.waterNoise } },
    vertex: `
      attribute vec3 color;
      varying vec4 vRun;
      varying vec4 vHaze;
      void main(){
        vec4 w = modelMatrix * vec4(position,1.);
        vec3 p = w.xyz - cameraPosition;
        vRun = vec4(uv,color.rg);
        vHaze = vec4(fogColor(p),fogAmount(w.xyz,length(p)));
        gl_Position = psxSnap(projectionMatrix * viewMatrix * w);
      }
    `,
    fragment: `
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec4 vRun;
      varying vec4 vHaze;
      void main(){
        float x = vRun.x, t = vRun.y;
        float a = texture2D(uNoise,vec2(x,t*.35-uTime*.47)).r;
        float b = texture2D(uNoise,vec2(x*.33,t*.67-uTime*1.1)).r;
        float streak = texture2D(uNoise,vec2(x*2.,t*.77-uTime*.86)).r;
        float foam = (a*.5 + b*.38 + streak*.36 + vRun.z*.22)*.69;
        if (foam < vRun.w*(1.+.38*t)) discard;
        float shine = smoothstep(.48,.78,foam) + max(0.,streak-.63)*.66;
        vec3 ice = vec3(.083,.16,.223) + vec3(.57,.61,.62) * (shine*.74+t*.26) * vRun.z;
        gl_FragColor = vec4(mix(ice,vHaze.rgb,vHaze.a),1.);
      }
    `,
  }));
  c.root.add(mesh);
  return mesh;
}

export class Cascade {
  private due = 0;
  private ring = 0;
  private r = rng(427);
  constructor(private c: Ctx, k: Batch, private pool: Pond, b: Builder, mouth: V[]) {
    crossing(k);
    bed(k, b, mouth);
    outcrop(k);
    pool.reflect([spilling(c, k)]);
  }

  update(time: number) {
    if (time < this.due) return;
    const e = this.c.engine.camera.position, r = this.r;
    if (Math.hypot(e.x - spill.x, e.y - spill.y, e.z - spill.z) > 46) return;
    this.due = time + 0.031;
    for (let i = 0; i < 6; ++i) {
      const upper = i < 2;
      const p = spill.pt(upper ? -2.79 : 0.21 + r() * 0.47, upper ? 2.42 : 0.16, (upper ? -1.24 : 0) + (r() - 0.5) * 1.55);
      const fine = i === 1 || i === 2 || i === 4;
      this.c.puffs.spawn({ ...p, vx: r() * 1.93, vz: r() - 0.5, vy: r() * 2.35 + 0.6, life: fine ? 0.87 : 0.44,
        alpha: fine ? 0.33 : 0.74, size: fine ? 0.5 : 0.032 + r() * 0.096, gravity: fine ? 1.6 : 8.44, color: ice });
      if (!upper && time > this.ring) {
        ripple(this.pool.water, time, p.x, p.z, 0.47);
        this.ring = time + 0.79;
      }
    }
  }
}
