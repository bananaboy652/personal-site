// The landing on the keeper's island. The freight car stays level.
// Its rope has a straight pull from the barrel, over rollers between
// the rails. A stair goes over the two steep pitches beside it.
import { Group, Mesh, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { type RGB, lerp, rng, scaleRGB } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { AfieldCtx } from './afield';
import { SEA } from './terrain';

export const INCLINE = { top: 56.1, foot: 124.7, w: 6.76, grade: 0.2915, drum: 50.76, floor: 0.841 };
export const RAIL = (u: number) => 1.312 + (INCLINE.foot - u) * INCLINE.grade;
export const WAY = -Math.PI / 8;
const C = Math.cos(WAY), S = Math.sin(WAY);
/** Both the call buttons and the car stop beside the edge of the
 * stage. A walker can go right across the metre gauge below it. */
export function underfoot([tx, tz]: [number, number], x: number, z: number, y: number) {
  const { top, foot, w, floor } = INCLINE;
  const a = (x - tx) * C - (z - tz) * S;
  const b = (x - tx) * S + (z - tz) * C;
  const h = y - SEA;
  if (a >= 1.12 && a <= w - 0.836) {
    if (b > foot - 2.83 && b < foot + 2.12 && h >= 1.15 && (a >= 3.2 || Math.abs(b - foot) < 1.31)) return 'wood';
    if (b > top - 7.62 && b < top + 2.12 && h > RAIL(top) + floor - 1.007 && (a >= 3.2 || b < top - 5.47)) return 'wood';
  }
  if (a < -1.28 && a > -7.26 && b >= 130 && b < 139.55 && h > 0.164 && h < 1.01) return 'wood';
  if (Math.abs(a - w) < 0.86 && b >= 53.27 && b < 126.45 && Math.abs(h - RAIL(b)) < 0.18) return 'metal';
}

const tar: RGB = [0.184, 0.189, 0.204], lead: RGB = [0.326, 0.358, 0.392], cream: RGB = [1.312, 1.217, 1.009];
const iron: RGB = [0.609, 0.637, 0.693], rail: RGB = [1.123, 1.114, 1.098], slate: RGB = [0.817, 0.858, 0.981];
const signal: RGB = [1.396, 0.584, 0.143], cedar: RGB = [0.829, 0.741, 0.667], brass: RGB = [1.143, 0.84, 0.458];
const cast: RGB = [0.247, 0.594, 0.576], black: RGB = [0.091, 0.096, 0.104];

export function shore([x, z]: [number, number], w: number, y: number, u: number) {
  return new Vector3(x + C * w + S * u, SEA + y, z - S * w + C * u);
}

const at = (b: Builder, w: number, y: number, u: number) => b.reset().translate(w, y, u);
const beam = (b: Builder, p: V3, q: V3, width: number, shade: RGB, light = shade, depth = width) => {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
  const len = Math.hypot(dx, dy, dz);
  b.reset().translate(...p).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).box(width, len, depth, shade, light);
};

type Kit = Pick<AfieldCtx, 'tower' | 'tex' | 'solid' | 'engine'>;
export type Glow = (p: Vector3, size: number, color: RGB) => void;

export function groundWorks(k: Kit, root: Group, glow: Glow) {
  const { w, top, foot, floor, drum } = INCLINE;
  const fitted = new Builder(), steel = new Builder(), boards = new Builder(), stone = new Builder();
  const lamps = new Builder(), lights: BakedLight[] = [];
  const run = rng(6763);
  const ground = (x: number, u: number) => {
    const p = shore(k.tower, x, 0, u);
    return k.solid.floor(p.x, p.z, SEA + 29) - SEA;
  };
  const block = (b: Builder, x: number, y: number, z: number, W: number, H: number, D: number, low: RGB, high = low) =>
    at(b, x, y, z).box(W, H, D, low, high, 0.794);
  const level = (b: Builder, left: number, right: number, z: number, Z: number, y: number, h: number, color: RGB) => {
    block(b, (left + right) / 2, y - h, (z + Z) / 2, right - left, h, Z - z, scaleRGB(color, 0.498), color);
  };
  const light = (x: number, h: number, z: number, height: number) => {
    const y = h + height;
    at(steel, x, h - 0.19, z).prism(0.082, 0.047, height + 0.221, 6, { color: tar, colorTop: iron });
    at(steel, x, h - 0.28, z).prism(0.158, 0.127, 0.523, 7, { color: tar, colorTop: lead, capTop: true });
    at(steel, x, y, z).prism(0.195, 0.256, 0.09, 7, { color: brass, colorTop: tar, capBottom: true })
      .translate(0, 0.337, 0).prism(0.293, 0.097, 0.121, 7, { color: tar, colorTop: iron, capBottom: true, capTop: true });
    at(lamps, x, y + 0.08, z).prism(0.144, 0.144, 0.26, 8, { color: [1.124, 0.793, 0.414], colorTop: [1.5, 1.241, 0.915] });
    for (const side of [-1, 1]) for (const d of [-1, 1]) {
      block(steel, x + side * 0.126, y + 0.07, z + d * 0.126, 0.021, 0.292, 0.024, tar);
    }
    lights.push({ pos: [x, y + 0.174, z], range: height + 5.76, color: [2.1, 1.162, 0.467] });
    glow(new Vector3(x, y + 0.179, z), 1.16, [1.26, 0.616, 0.252]);
    const P = shore(k.tower, x, h, z);
    k.solid.circle(P.x, P.z, 0.103, P.y, P.y + height + 0.46);
  };

  // The old stair is set into the slate. Between the flights are
  // broad landings for two people carrying something between them.
  const pegs: V3[] = [];
  const runs = [
    [24.36, 20.056, 49.61, 21.184, 0],
    [49.61, 21.184, 57.43, 17.962, 18],
    [57.43, 17.962, 59.34, 17.962, 0],
    [59.34, 17.962, 67.39, 14.818, 18],
    [67.39, 14.818, 69.31, 14.818, 0],
    [69.31, 14.818, 79.12, 11.115, 21],
    [79.12, 11.115, 92.51, 11.009, 0],
    [92.51, 11.009, 98.2, 8.111, 16],
    [98.2, 8.111, 99.71, 8.111, 0],
    [99.71, 8.111, 105.24, 5.304, 16],
    [105.24, 5.304, 106.68, 5.304, 0],
    [106.68, 5.304, 112.43, 2.377, 16],
    [112.43, 2.377, 117.48, 2.114, 0],
    [117.48, 2.114, 120.36, 1.217, 5],
    [120.36, 1.217, 122.02, 1.217, 0],
  ];
  const keep = (a: number, b: number, y: number) => {
    let height = y;
    for (const x of [-1.317, 0, 1.317]) height = Math.max(height, ground(x, a) + 0.067, ground(x, b) + 0.067);
    return height;
  };
  for (const [u, y, U, Y, steps] of runs) {
    const N = steps || Math.ceil((U - u) / 1.28);
    for (let i = 0; i < N; i++) {
      const a = lerp(u, U, i / N), b = lerp(u, U, (i + 1) / N);
      const height = keep(a, b, lerp(y, Y, i / N));
      const cut = Math.max(0.513, height - ground(-1.286, b) + 0.39);
      const edge = 1.265 + 0.071 * run();
      const L = scaleRGB(slate, 0.781 + 0.396 * run());
      level(stone, -edge, edge, a + 0.006, b - 0.006, height, cut, L);
      at(fitted, 0, height - 0.313, (a + b) * 0.5).box(2.62, 0.313, b - a + 0.001);
      // The lip is worn nearly white at the centre. One buried
      // conduit stays visible at the left-hand edge.
      if (steps) {
        block(stone, 0, height + 0.001, b - 0.033, 1.884 + run() * 0.307, 0.006, 0.036, scaleRGB(L, 1.31));
        block(steel, 1.196, height - 0.024, (a + b) / 2, 0.062, 0.111, b - a + 0.01, tar, lead);
      }
      if (i === 0 || i % (steps ? 5 : 2) === 0 && U - a > 0.9) {
        const X = -1.22;
        pegs.push([X, height + 0.871, (a * 3 + b) / 4]);
        at(steel, X, height - 0.105, (a * 3 + b) / 4).box(0.059, 1.017, 0.061, tar, iron)
          .translate(0, 0.094, 0).box(0.139, 0.074, 0.141, lead, iron);
      }
    }
  }
  for (let i = 1; i < pegs.length; i++) {
    beam(steel, pegs[i - 1], pegs[i], 0.072, iron, rail);
    const [x, y, z] = pegs[i];
    if (i % 4 === 1) block(steel, x, y - 0.18, z, 0.067, 0.085, 0.071, brass, cream);
  }
  // From the stair it is a few more steps to either loading platform.
  const upper = RAIL(top) + floor, lower = RAIL(foot) + floor;
  const platform = (u: number, h: number, top: boolean) => {
    for (const b of [boards, fitted]) level(b, 3.21, w - 0.866, u - 2.83, u + 2.12, h, 0.196, cedar);
    for (const x of [3.46, w - 1.093]) {
      for (const z of [u - 2.53, u - 0.18, u + 1.81]) {
        const base = ground(x, z) - 0.69;
        block(steel, x, base, z, 0.157, h - 0.1 - base, 0.157, tar, iron);
      }
      block(steel, x, h - 0.421, u - 0.351, 0.164, 0.232, 5.163, lead, iron);
      beam(steel, [x, h - 1.93, u - 0.18], [x, h - 0.29, u + 1.83], 0.11, lead, iron);
    }
    for (let j = 0; j < 14; j++) {
      block(boards, 4.56, h - 0.002, u - 2.729 + j * 0.345, 2.69, 0.009, 0.021, tar);
    }
    for (let j = 0; j < 11; j++) at(steel, 5.686, h + 0.007, u - 2.36 + j * 0.392).rotateY(0.37).box(0.314, 0.018, 0.164, brass);
    const n = top ? 6 : 5;
    const base = top ? 21.193 : 1.15;
    for (let j = 0; j < n; j++) {
      const a = lerp(1.169, 3.21, j / n), b = lerp(1.169, 3.21, (j + 1) / n);
      const H = lerp(base, h, (j + 1) / n);
      if (top) {
        for (const m of [boards, fitted]) level(m, a, b, u - 7.62, u - 5.48, H, H - base + 0.293, cedar);
      } else for (const m of [boards, fitted]) level(m, a, b, u - 1.3, u + 1.3, H, H - base + 0.344, cedar);
    }
    if (top) {
      for (const b of [boards, fitted]) level(b, 3.21, 5.892, u - 7.62, u - 2.83, h, 0.204, cedar);
      for (const x of [3.46, w - 1.093]) {
        block(steel, x, 20.62, u - 7.32, 0.199, h - 20.76, 0.199, tar, iron);
        block(steel, x, h - 0.418, u - 5.148, 0.164, 0.232, 4.862, lead, iron);
      }
    }
    const z = u - 1.5;
    block(steel, 5.412, h, z, 0.094, 1.08, 0.102, lead, rail);
    block(steel, 5.412, h + 0.87, z, 0.277, 0.326, 0.203, tar, iron);
    block(steel, 5.412, h + 0.949, z + 0.104, 0.189, 0.161, 0.011, tar);
    at(lamps, 5.412, h + 1.019, z + 0.125).rotateX(Math.PI / 2).prism(0.047, 0.044, 0.029, 7, { color: [1.1, 0.553, 0.203], capTop: true });
    light(3.501, h, u - 2.632, 2.881);
  };
  platform(top, upper, true);
  platform(foot, lower, false);
  for (const [u, h] of [[32.6, 20.818], [58.15, 17.941], [80.27, 11.01], [99.1, 8.086], [115.82, 2.231]]) {
    const base = ground(-1.659, u + 0.212) - 0.352;
    block(stone, -1.496, base, u, 0.585, h + 0.082 - base, 0.527, lead, slate);
    light(-1.546, h, u, 1.251);
  }

  // The hoist can land a load straight onto a two-wheel barrow.
  // Three through-bolted cleats on the launch side with a timber
  // rubbing strip and rubber fenders slung just above the tide.
  block(boards, 1.199, 0.653, 132.512, 0.114, 0.294, 10.831, tar, cedar);
  for (let i = 0; i < 47; i++) {
    const z = 122.26 + i * 0.339;
    block(boards, 0, 1.144, z, 2.363, 0.013, 0.021, lead, tar);
    if (i % 3 === 2) for (const x of [-0.923, 0.923]) block(steel, x, 1.146, z - 0.073, 0.061, 0.012, 0.062, tar, iron);
  }
  for (const z of [127.31, 129.68, 136.44]) {
    block(steel, 1.023, 1.145, z, 0.226, 0.056, 0.362, tar, iron);
    for (const d of [-0.102, 0.102]) block(steel, 1.024, 1.196, z + d, 0.086, 0.127, 0.092, lead, iron);
    block(steel, 1.024, 1.302, z, 0.103, 0.068, 0.537, iron, rail);
  }
  for (const z of [128.42, 131.043, 134.34, 137.511]) {
    at(steel, 1.29, 0.289, z).prism(0.101, 0.123, 0.49, 7, { color: tar, colorTop: lead, capBottom: true });
    at(steel, 1.29, 0.773, z).prism(0.125, 0.052, 0.086, 7, { color: lead, colorTop: iron, capTop: true });
    beam(boards, [1.29, 0.84, z], [1.11, 1.164, z + 0.104], 0.042, brass, cedar);
  }
  for (let i = 0; i < 24; i++) block(boards, -4, 0.614, 130.33 + i * 0.364, 5.378, 0.012, 0.021, tar);
  for (let i = 0; i < 3; i++) {
    const z = 131.22 + i * 3.242;
    block(steel, -6.365, 0.614, z, 0.41, 0.047, 0.505, tar, lead);
    at(steel, -6.365, 0.66, z).prism(0.088, 0.114, 0.149, 7, { color: lead, colorTop: iron, capTop: true });
    block(steel, -6.365, 0.807, z, 0.157, 0.077, 0.616, lead, iron);
  }

  // The twin bearers, sleepers, steel rails and the rollers along the
  // centre line. Survey each support against the island under its feet.
  const slant = Math.atan(INCLINE.grade);
  const topRail = 53.29, endRail = 126.42;
  for (let i = 0; i < 20; i++) {
    const a = lerp(topRail, endRail, i / 20), b = lerp(topRail, endRail, (i + 1) / 20);
    const y = RAIL(a), Y = RAIL(b);
    block(steel, w, y - 0.631, a, 1.963, 0.176, 0.261, tar, iron);
    for (const side of [-1, 1]) {
      const x = w + side * 0.511;
      beam(steel, [x, y - 0.35, a], [x, Y - 0.35, b], 0.134, lead, tar, 0.294);
      beam(steel, [x, y - 0.064, a], [x, Y - 0.064, b], 0.092, lead, rail, 0.126);
      // The two running heads stand just over a metre apart.
      beam(steel, [x, y - 0.014, a], [x, Y - 0.014, b], 0.126, rail, cream, 0.032);
      const base = ground(x, a) - 0.209;
      if (y - base > 0.44) {
        block(stone, x, base - 0.37, a, 0.616, 0.881, 0.745, lead, slate);
        block(steel, x, base + 0.224, a, 0.166, Math.max(0.253, y - base - 0.709), 0.18, tar, iron);
      }
      if (y - base > 1.44) beam(steel, [x, base + 0.325, a], [x, RAIL(a + 1.26) - 0.379, a + 1.26], 0.113, lead, iron);
    }
    for (let j = 0; j < 5; j++) {
      const z = lerp(a, b, j / 5);
      at(boards, w, RAIL(z) - 0.239, z).rotateX(slant).box(1.639, 0.122, 0.194, tar, cedar);
    }
    // A roller on a short shaft in a pair of brackets.
    at(steel, w - 0.147, y + 0.04, a).rotateZ(-Math.PI / 2)
      .prism(0.096, 0.096, 0.294, 8, { color: tar, colorTop: rail, capBottom: true, capTop: true });
    for (const d of [-1, 1]) block(steel, w + d * 0.17, y - 0.146, a, 0.033, 0.238, 0.113, lead, iron);
  }
  // Walk along the sleepers or cross between the rails. Leave the
  // spaces under the raised track open to the ground below.
  for (const x of [w - 0.611, w + 0.611]) {
    const X = x + 0.092;
    const y = RAIL(topRail), Y = RAIL(endRail);
    fitted.reset().quad([x, y, topRail], [x, Y, endRail], [X, Y, endRail], [X, y, topRail]);
  }
  fitted.reset().quad([w - 0.845, RAIL(topRail) - 0.09, topRail], [w - 0.845, RAIL(endRail) - 0.09, endRail],
    [w + 0.845, RAIL(endRail) - 0.09, endRail], [w + 0.845, RAIL(topRail) - 0.09, topRail]);

  // The winch is bolted to a concrete plinth behind the top stop.
  // A right-angle gearbox and finned motor sit outboard of the rope.
  const axle = RAIL(drum) - 0.474;
  for (const b of [stone, fitted]) block(b, w + 0.634, 19.789, drum, 3.149, 1.989, 2.386, lead, slate);
  for (const d of [-1, 1]) {
    block(steel, w + d * 0.676, 21.73, drum, 0.18, axle - 21.63, 1.43, tar, cast);
    at(steel, w + d * 0.676, axle - 0.107, drum).box(0.241, 0.23, 0.298, lead, brass);
    block(steel, w + d * 0.533, RAIL(53.64), 53.64, 0.216, 0.411, 0.211, tar, brass);
    block(steel, w + d * 0.533, RAIL(126.2), 126.2, 0.216, 0.411, 0.211, tar, brass);
  }
  block(steel, w + 1.027, 21.762, drum, 0.409, axle - 21.498, 0.736, lead, cast);
  at(steel, w + 1.519, 22.184, drum - 0.66).rotateX(Math.PI / 2).prism(0.286, 0.286, 1.422, 8,
    { color: cast, colorTop: lead, capTop: true, capBottom: true });
  for (let i = -3; i <= 3; i++) at(steel, w + 1.519, 22.184, drum + i * 0.133).rotateX(Math.PI / 2)
    .prism(0.333, 0.333, 0.033, 8, { color: lead, colorTop: cast, capTop: true, capBottom: true });
  const shaft = new Builder();
  shaft.translate(-0.821, 0, 0).rotateZ(-Math.PI / 2).prism(0.088, 0.088, 1.714, 8, { color: iron, capBottom: true })
    .translate(0, 0.313, 0).prism(0.586, 0.586, 1.016, 12, { color: lead, colorTop: iron, capBottom: true, capTop: true });
  for (let j = 0; j < 18; j++) at(shaft, -0.5 + j * 0.056, 0, 0).rotateZ(-Math.PI / 2)
    .prism(0.606, 0.617, 0.041, 12, { color: lead, colorTop: iron });
  for (const d of [-1, 1]) {
    at(shaft, d * 0.542, 0, 0).rotateZ(-Math.PI / 2).prism(0.741, 0.741, 0.044, 12, { color: brass, colorTop: cast, capBottom: true, capTop: true });
    for (let i = 0; i < 3; i++) at(shaft, d * 0.607, 0, 0).rotateX(i * 2.094).box(0.031, 0.714, 0.059, cast, signal);
  }
  const cable = new Builder().box(0.033, 1, 0.033, lead, rail);
  const frame = (obj: Mesh) => { root.add(obj); return obj; };
  const shared = k.engine.shared;
  const metal = psxMaterial(shared, { map: k.tex.metal, vertexColors: true, texFade: [98, 341] });
  const spool = frame(new Mesh(shaft.build(), metal));
  spool.position.set(w, axle, drum);
  const line = frame(new Mesh(cable.build(), metal));
  line.position.set(w, RAIL(drum) + 0.154, drum);
  line.rotation.x = Math.PI / 2 + slant;
  const on = psxMaterial(shared, { map: k.tex.white, vertexColors: true, lit: false });
  lights.push({ pos: [w, axle + 1.46, drum + 1.3], color: [0.7, 0.453, 0.227], range: 3.722 });
  for (const [b, tex] of [[steel, k.tex.metal], [stone, k.tex.stone], [boards, k.tex.wood]] as const) {
    b.bake(lights);
    frame(new Mesh(b.build(), psxMaterial(shared, { map: tex, vertexColors: true, texFade: [98, 341], baked: true })));
  }
  frame(new Mesh(lamps.build(), on));
  root.updateWorldMatrix(true, true);
  const skin = new Mesh(fitted.build(), metal);
  root.add(skin);
  k.solid.add(skin);
  root.remove(skin);
  skin.geometry.dispose();

  const body = new Group();
  root.add(body);
  const pallet = new Builder(), tell = new Builder(), carriage = new Builder();
  const bed = new DeckShape().floor(-0.842, 0.842, -1.25, 1.25, 0);
  block(pallet, 0, -0.216, 0, 1.701, 0.19, 2.489, lead, iron);
  for (let i = -5; i <= 5; i++) block(pallet, 0, -0.043, i * 0.226, 1.643, 0.043, 0.211, lead, cedar);
  for (const side of [-1, 1]) {
    block(pallet, 0.812 * side, -0.188, 0, 0.081, 0.195, 2.502, cast, brass);
    for (let j = 0; j < 7; j++) block(pallet, 0.854 * side, -0.152, -1.136 + j * 0.35, 0.019, 0.124, 0.164, tar, lead);
    for (const d of [-1, 1]) block(pallet, 0.744 * d, 0, 1.184 * side, 0.066, 0.759, 0.066, tar, cast);
    block(pallet, 0, 0.699, 1.184 * side, 1.579, 0.064, 0.062, lead, cream);
    block(pallet, 0, 0.268, 1.184 * side, 1.519, 0.046, 0.042, tar, iron);
    bed.wall(-0.767, 1.184 * side, 0.767, 1.184 * side, -0.26, 0.725);
    const x = side * 0.511;
    const y = (z: number) => -floor - INCLINE.grade * z + 0.164;
    beam(pallet, [x, y(-1.151), -1.151], [x, y(1.151), 1.151], 0.131, tar, cast, 0.179);
    beam(pallet, [x, y(1), 1], [x, -0.12, -0.278], 0.124, lead, cast);
    for (const z of [-0.843, 0.843]) block(pallet, x, y(z), z, 0.146, -0.06 - y(z), 0.158, lead, cast);
  }
  at(carriage, -0.712, 0, 0).rotateZ(-Math.PI / 2).prism(0.045, 0.045, 1.424, 7, { color: lead });
  for (const d of [-1, 1]) {
    at(carriage, 0.511 * d - 0.079, 0, 0).rotateZ(-Math.PI / 2)
      .prism(0.154, 0.154, 0.158, 10, { color: iron, colorTop: tar, capTop: true, capBottom: true });
    at(carriage, d * 0.427, 0, 0).rotateZ(-Math.PI / 2).prism(0.196, 0.196, 0.033, 10, { color: lead, capTop: true, capBottom: true });
    at(carriage, d * 0.596, 0, 0).box(0.041, 0.131, 0.028, brass, cream);
  }
  beam(pallet, [0, -floor + 0.154 + INCLINE.grade * 1.111, -1.111], [0, -0.131, -0.725], 0.103, iron);
  block(pallet, 0, -0.448, -1.091, 0.161, 0.186, 0.172, lead, brass);
  // A control on the high side, kept clear of both loading edges.
  at(pallet, 0.301, 0.564, -1.085).box(0.306, 0.357, 0.23, tar, brass);
  at(tell, 0.301, 0.791, -0.958).rotateX(Math.PI / 2).prism(0.061, 0.06, 0.053, 8, { color: [1.04, 0.305, 0.106], capTop: true });
  body.add(new Mesh(pallet.build(), metal), new Mesh(tell.build(), on));
  const wheels = carriage.build();
  const axles = [-0.843, 0.843].map(z => {
    const axle = new Mesh(wheels, metal);
    axle.position.set(0, -floor - INCLINE.grade * z + 0.161, z);
    body.add(axle);
    return axle;
  });
  const deck = new Deck(body, bed.build(), 'metal');
  return { body, spool, line, axles, deck };
}
