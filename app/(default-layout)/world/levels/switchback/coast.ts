// The far side of the pass. Snow catches behind the catch fence. The
// sea can reach the base of the retaining wall right along the line.
// A timber crossing goes down to the landing. Every third line pole
// has a scramble stair on the other side of the parapet.
import { type Group, InstancedMesh, Matrix4 } from 'three';
import { Forest } from '../../engine/forest';
import { type RGB, TAU, clamp, ridged, rng, smooth } from '../../engine/math';
import type { Solid } from '../../engine/solid';
import type { Ctx } from './afield';
import { type FlagStop, SEAT } from './flag';
import { bore } from './bore';
import { Batch, Frame, type Mats, type V, lantern, wall } from './make';
import { FIRST, HEADLAND, LAST, MOUTH, PIER, PORTAL, SECTIONS, SPAN } from './railway';
import { buildTrack } from './station';
import { SNOW, STONE_A, STONE_B } from './town';

export const WATER = -2.2;
const I = new Frame(0, 0, 0, 0);
const DARK: RGB = [0.22, 0.26, 0.32];
const WOOD: RGB = [0.62, 0.53, 0.47];
const IRON: RGB = [0.51, 0.56, 0.62];
type Glow = (x: number, y: number, z: number, size: number, color: RGB, blink?: number) => void;

/** Rock breaking the water either side of the bay. Near the line give
 * the cliff its true opening, so it can be reached from the water too. */
function cap(k: Batch, start: number) {
  const end = start + 240;
  buildTrack(k, I, start, end);
  k.col.reset().translate(start + 120, -0.31, 0).box(240, 0.11, 4.6);
  bore(k, I, start + 120, 120);
  const xs = [-58, 0, 42, 80, 143, 189, 240, 277];
  const zs = [-820, -509, -337, -210, -100, -45, -24, -14, 14, 26, 52, 129, 235, 375];
  const pt = (i: number, j: number): V => {
    const z = zs[j];
    const edge = i === 0 || i === xs.length - 1;
    const x = start + xs[i];
    const tail = smooth(-820, -323, z) * (1 - smooth(151, 375, z));
    const crest = 45 + 113 * ridged(x * 0.005, z * 0.005, 11, 4);
    const fall = smooth(-44, 90, xs[i]) * (1 - smooth(163, 267, xs[i]));
    const y = WATER - 1.37 + crest * tail * fall;
    if (Math.abs(z) <= 14) {
      return [clamp(x, start, end), edge ? WATER - 0.7 : i === 1 || i === xs.length - 2 ? 12.5 : Math.max(14, y), z];
    }
    const lean = smooth(14, 246, Math.abs(z));
    return [x + lean * (49 * Math.sin(z * 0.032 + start) + 0.266 * (xs[i] - 120)), y, z];
  };
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      if (zs[j] === -14 && (i === 0 || i === xs.length - 2)) continue;
      const a = pt(i, j + 1), b = pt(i + 1, j + 1), c = pt(i + 1, j), d = pt(i, j);
      const hue = (v: V): RGB => v[1] > 28 ? [0.89, 0.93, 1.02] : v[1] > 6 ? [0.58, 0.62, 0.72] : [0.26, 0.29, 0.39];
      for (const m of [k.on('snow'), k.col]) m.reset().quad(a, b, c, d, [0, 0, 9, 9], hue(a), hue(b), hue(c), hue(d));
    }
  }
  const stone = { b: k.on('conc'), c: STONE_A, top: STONE_B, uv: 0.27 };
  for (const x of [start, end]) {
    const s = x === start ? -1 : 1;
    const p = (b: typeof k.col) => b.reset().translate(x, 0, 0).rotateY(s * Math.PI / 2);
    for (const face of [stone, { ...stone, b: k.col }]) {
      wall(p, -14, 14, WATER - 0.65, 12.5, 1.6, [[-3, 3, WATER - 0.65, PORTAL]], face, face);
    }
    p(k.on('snow')).translate(0, 12.5, 0).box(28.4, 0.31, 2, SNOW);
    p(k.on('conc')).translate(0, 7.41, 0.17).box(9.8, 0.91, 0.8, STONE_A, STONE_B);
    p(k.on('snow')).translate(0, 8.32, 0.17).box(9.82, 0.17, 0.84, SNOW);
    for (const u of [-1, 1]) {
      p(k.on('conc')).translate(3.81 * u, -0.7, 0.18).box(0.98, 8.2, 0.8, STONE_A);
      for (let n = 0; n < 7; n++) p(k.on('panel')).translate(3.68 * u, 0.37 + n * 0.42, 0.6).rotateZ(-u * 0.32).box(0.47, 0.19, 0.06, n % 2 ? DARK : [1.54, 1.12, 0.39]);
    }
  }
}

// Work out the profile once for each strip. Trunks are planted after
// the terrain is solid, directly on the triangles they grow from.
function bank(k: Batch) {
  const zs = [2.3, 3.3, 7.4, 15, 26, 42, 59, 86, 126, 185, 246, 323];
  const point = (x: number, n: number): V => {
    const z = zs[n];
    const slope = [ -0.2, -0.45, 3.3, 4.3, 4.82, 7.4, 13, 18, 27, 16, 7, WATER - 2 ][n];
    const shape = [0, 0, 0.18, 0.74, 2.5, 6, 12, 17, 23, 16, 6, 0][n];
    const v = shape * (ridged(1 + x * 0.012, 5 + z * 0.021, 93, 4) * 2 - 0.45);
    const shoulder = smooth(PIER - 16, PIER - 6, x) * (1 - smooth(PIER + 76, PIER + 86, x));
    const face = n === 2 ? slope - 1.94 * shoulder : slope;
    return [x, face + v * smooth(4, 26, Math.abs(x - PIER)), z];
  };
  const land = k.on('snow');
  for (let x = MOUTH; x < HEADLAND; x += 12) {
    for (let j = 0; j + 1 < zs.length; j++) {
      const tint = 0.93 - (j === 1 ? 0.18 : 0.04) + 0.08 * Math.sin(7.13 * x + j);
      const color: RGB = [tint, tint + 0.04, tint + 0.16];
      for (const b of [land, k.col]) b.reset().quad(point(x, j + 1), point(x + 12, j + 1), point(x + 12, j), point(x, j), [0, 0, 2, (zs[j + 1] - zs[j]) / 6], color);
    }
  }
  const fence = k.on('wood');
  for (let x = MOUTH; x < HEADLAND; x += 6) {
    if (x >= PIER - 6 && x <= PIER + 72) continue;
    fence.reset().translate(x, -0.5, 3.1).box(0.09, 1.3, 0.09, WOOD);
    for (const y of [0.13, 0.55]) fence.reset().translate(x + 3, y, 3.1).box(6, 0.052, 0.04, WOOD);
    k.fence.reset().quad([x, -0.44, 3.1], [x + 6, -0.44, 3.1], [x + 6, 0.56, 3.1], [x, 0.56, 3.1]);
  }
}

// A fixed run of identical civil engineering. Build the 1,800 sleepers
// and the fittings on the sea wall once, instance them six times.
function line(group: Group, mats: Mats) {
  const k = new Batch(mats);
  buildTrack(k, I, 0, SPAN);
  k.on('conc').reset().translate(SPAN / 2, WATER - 1.9, -2.88).box(SPAN, 2.25 - WATER, 1.25, STONE_A, STONE_B, 0.3);
  k.on('snow').reset().translate(SPAN / 2, 0.35, -2.88).box(SPAN, 0.048, 1.18, SNOW);
  for (let x = 6; x < SPAN; x += 12) {
    k.on('conc').reset().translate(x, 0.35, -3).box(0.34, 0.5, 0.34, STONE_A, STONE_B, 0.5);
    k.on('snow').reset().translate(x, 0.85, -3).box(0.4, 0.09, 0.4, SNOW);
  }
  for (let x = 20; x < SPAN; x += 40) {
    const post = k.on('wood');
    post.reset().translate(x, 0.2, -3).prism(0.12, 0.08, 6.6, 7, { color: WOOD, colorTop: IRON });
    post.reset().translate(x, 6.2, -3).box(0.1, 0.11, 1.5, WOOD);
    for (const z of [-3.62, -2.38]) {
      k.on('panel').reset().translate(x, 6.31, z).prism(0.067, 0.061, 0.16, 6, { color: IRON });
      k.on('panel').reset().translate(x, 6.44, z).box(40, 0.019, 0.02, DARK);
    }
    for (const y of [0.52, 0.77, 5.9]) k.on('panel').reset().translate(x, y, -3).prism(0.126, 0.126, 0.093, 7, { color: DARK });
  }
  for (const [name, shape] of k.shapes()) {
    const mesh = new InstancedMesh(shape, k.material(name), SECTIONS);
    for (let i = 0; i < SECTIONS; i++) mesh.setMatrixAt(i, new Matrix4().makeTranslation(MOUTH + i * SPAN, 0, 0));
    group.add(mesh);
  }
}

/** Stairs set into the sea face. The first step is below the surface
 * even for a swimmer. A white stripe marks each one from the water. */
function steps(k: Batch, x: number) {
  const iron = k.on('panel');
  k.col.reset().quad([x - 0.89, 0.38, -3.47], [x + 0.89, 0.38, -3.47], [x + 0.89, -3.96, -9.47], [x - 0.89, -3.96, -9.47]);
  for (let i = 0; i < 20; i++) iron.reset().translate(x, 0.24 - i * 0.217, -3.62 - 0.3 * i).box(1.81, 0.097, 0.32, IRON);
  for (const s of [-1, 1]) {
    iron.reset().translate(x + s * 0.89, -2.06, -6.47).rotateX(-0.626).box(0.09, 0.18, 7.46, DARK);
    iron.reset().translate(x + s * 0.89, -0.94, -6.47).rotateX(-0.626).box(0.053, 0.053, 7.55, [1.41, 0.84, 0.19]);
    for (const i of [0, 8, 16]) iron.reset().translate(x + s * 0.89, 0.18 - i * 0.217, -3.56 - 0.3 * i).box(0.063, 1.12, 0.063, IRON);
  }
  iron.reset().translate(x, WATER + 1.01, -3.52).box(2.26, 0.33, 0.032, [1.37, 1.35, 1.24]);
}

function landing(k: Batch, glow: Glow) {
  const f = new Frame(PIER, 0, 0, 0);
  const planks = k.on('wood'), iron = k.on('panel');
  for (const b of [k.on('mark'), k.col]) f.at(b).quad([-2.6, 0.012, 2.4], [2.6, 0.012, 2.4], [2.6, 0.012, -2.4], [-2.6, 0.012, -2.4], [0, 0, 3, 2.5], [0.83, 0.76, 0.72]);
  for (const b of [k.on('road'), k.col]) {
    f.at(b).quad([-2.2, 3.59, 7.6], [2.2, 3.59, 7.6], [2.2, 0, 2.4], [-2.2, 0, 2.4], [0, 0, 1, 2], [0.5, 0.54, 0.66]);
    f.at(b).quad([-2.2, 4.5, 16], [2.2, 4.5, 16], [2.2, 3.59, 7.6], [-2.2, 3.59, 7.6], [0, 0, 1, 2], [0.5, 0.54, 0.66]);
  }
  for (const [x, z, n] of [[3.4, 3.4, 0], [-3.4, -2.2, 1]]) {
    for (const b of [iron, k.fence]) f.at(b).translate(x, -0.23, z).box(0.12, 3.96, 0.12, IRON);
    for (const q of [0.62, -0.62]) {
      const mount = (b: typeof iron) => f.at(b).translate(x, 3.17, z).rotateZ(q);
      mount(iron).translate(0, -0.08, 0).box(1.52, 0.16, 0.065, [1.34, 1.26, 1.19]);
      for (const u of [-1, 1]) mount(iron).translate(0.52 * u, -0.08, 0).box(0.21, 0.16, 0.076, [0.98, 0.28, 0.17]);
    }
    f.at(iron).translate(x, 2.06, z).box(0.97, 0.39, 0.24, DARK);
    f.at(iron).translate(x, 3.78, z).prism(0.184, 0.121, 0.13, 8, { color: IRON });
    for (const s of [-0.24, 0.24]) {
      f.at(iron).translate(x + s, 2.27, z).rotateX(1.57).translate(0, -0.14, 0).prism(0.14, 0.14, 0.28, 9, { color: [0.65, 0.025, 0.019] });
      glow(PIER + x + s, 2.27, z, 0.59, [1.5, 0.12, 0.08], n + (s > 0 ? 1 : 0));
    }
  }
  // Short joists and wet boards with an extra head at the mooring.
  for (let i = 0; i < 61; i++) {
    const z = -3.6 - 0.249 * i;
    const grey = 0.67 + 0.11 * Math.sin(i * 5.256);
    f.at(planks).translate(0, 0.19, z).box(i < 46 ? 2.76 : 6.2, 0.14, 0.244, [grey, grey * 0.89, grey * 0.81], [grey, grey, grey + 0.03], 1.4);
  }
  f.at(k.col).translate(0, 0.17, -9.2).box(2.76, 0.16, 11.5);
  f.at(k.col).translate(0, 0.17, -16.83).box(6.2, 0.16, 3.86);
  for (const x of [-1.12, 1.12]) {
    f.at(planks).translate(x, -0.012, -11.1).box(0.144, 0.204, 15.2, WOOD);
    for (const z of [-3.92, -7.7, -11.5, -15.2, -18.3]) {
      const xx = z < -14 ? 2.31 * x : x;
      for (const b of [planks, k.col]) f.at(b).translate(xx, WATER - 2.3, z).prism(0.17, 0.155, 5.14, 8, { color: WOOD });
      f.at(iron).translate(xx, 0.43, z).prism(0.171, 0.172, 0.101, 8, { color: DARK });
      f.at(k.on('snow')).translate(xx, 0.63, z).prism(0.155, 0.131, 0.065, 8, { color: SNOW });
    }
  }
  for (const b of [planks, k.fence]) f.at(b).translate(1.07, 0.26, -15.73).box(0.143, 2.76, 0.143, WOOD);
  lantern(k, b => f.at(b).translate(1.07, 2.97, -15.73), 0.47);
  k.light(f.pt(1.07, 3.05, -15.73), [1.16, 0.89, 0.6], 10);
  glow(PIER + 1.07, 3.16, -15.73, 1, [1.3, 1, 0.63]);
  for (const s of [-1, 1]) {
    f.at(iron).translate(1.86 * s, 0.31, -18.33).box(0.12, 0.17, 0.12, DARK);
    f.at(iron).translate(1.86 * s, 0.46, -18.33).box(0.44, 0.055, 0.1, IRON);
  }
}

export function buildShore(c: Ctx, f: Frame, mats: Mats, group: Group, trees: Group, solid: Solid, flag: FlagStop, glow: Glow) {
  const k = new Batch(mats);
  for (const middle of [FIRST, LAST]) {
    cap(k, middle - 120);
    c.roofs.add([middle, 3.17, 0], [240, 6.99, 6.5], 0, group);
  }
  line(group, mats);
  bank(k);
  landing(k, glow);
  flag.build(k, group, mats);
  c.roofs.add([SEAT, 2.4, 3.9], [4.31, 2.72, 1.98], 0, group);
  glow(SEAT, 3.4, 3.87, 0.54, [0.72, 0.95, 1.23]);
  const mid = (HEADLAND + MOUTH) / 2, len = HEADLAND - MOUTH;
  k.col.reset().translate(mid, -0.31, 0).box(len, 0.11, 4.6);
  k.col.reset().translate(mid, WATER - 2.2, -2.88).box(len, 2.573 - WATER, 1.25);
  for (let x = MOUTH + 6; x < HEADLAND; x += 12) k.col.reset().translate(x, 0.35, -3).box(0.34, 0.56, 0.34);
  for (let x = MOUTH + 20; x < HEADLAND; x += 40) k.fence.reset().translate(x, 0.31, -3).box(0.22, 6.48, 0.22);
  for (let x = MOUTH + 72; x < HEADLAND; x += 120) steps(k, x === PIER ? x + 8.8 : x);
  k.finish(group);
  k.solidify(solid, m => {
    m.position.copy(group.position);
    m.rotation.copy(group.rotation);
  });
  const r = rng(220493);
  const firs: ConstructorParameters<typeof Forest>[4] = [];
  for (let n = 0; n < 980; n++) {
    const x = MOUTH + r() * len, z = 8.34 + 140 * r() ** 1.7;
    if (x > PIER - 8 && x < PIER + 77 && z < 13) continue;
    if (Math.sin(x * 0.023 + z * 0.071) + Math.cos(x * 0.045) < -0.42) continue;
    const p = f.pt(x, 0, z);
    const y = solid.floor(p.x, p.z);
    if (!Number.isFinite(y) || y < f.y || y > f.y + 38) continue;
    const h = 5.1 + 12.6 * r(), tint = 0.72 + 0.32 * r();
    firs.push({ x: p.x, y: y - 0.31, z: p.z, h, w: 0.76 + 0.36 * r(), tint: [tint, tint, tint * 1.07], rot: r() * TAU });
    solid.circle(p.x, p.z, 0.22, y - 1, y + 0.5 * h);
  }
  return new Forest(trees, c.engine.shared, c.tex, c.local, firs);
}
