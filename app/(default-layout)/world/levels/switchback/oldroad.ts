// THE SWITCHBACK: THE OLD SUMMIT ROAD
// Left of the bend the old road over the summit goes on along the mountainside.
// It is shut for the winter. The plough keeps the first stretch of it open as
// somewhere to turn round, as far as the snow gate: a counterweighted boom,
// down across the carriageway, with the round sign and an amber lamp hung on
// it. Beyond that nobody has ploughed since the first snow. It lies deep and
// unbroken from the cutting to the rail, drifted across in places, and the one
// thing written on it is a single line of boot prints between the runners of a
// hand sledge: the pilot, who takes his fuel from where the delivery truck
// leaves it at the gate and hauls it along to the head of his path. They go
// round the end of the boom by the gap a walker uses. Anybody who would rather
// take the truck can lift the boom: it swings up on its weight and stays up.
//
// Where the spur that walls the road in falls away there is a board (an
// aeroplane and an arrow), the first of the pilot's lamps, and a level place he
// has dug out on the brink with a bench on it, from which the whole of his
// field can be seen below. From there steps go down across the flank of the
// spur: treads levelled out of the snow and held by split logs pegged in
// front, a rope on stakes down the outside where it is steep, a lamp on a
// stake every so often, all the way to his yard (see airfield.ts).
import { Mesh, Vector3 } from 'three';
import type { BakedLight } from '../../engine/builder';
import { Builder, type V3 } from '../../engine/builder';
import type { Interactable } from '../../engine/engine';
import type { RGB } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { BANK, BARK, type FieldKit, type FieldLamp, IRON, SNOW, Sheet, TIMBER, bar, faceQuad, lampStake, log, mixc, mulc, onLand, rope, sm, upQuad } from './fieldkit';
import type { P3 } from './road';
import { D, N, at, nOf, tOf } from './terrain';

/** where the plough turns round and the closed road begins: the snow gate */
export const GATE_T = -26;
/** the boom's pivot, and its two ends, across the road (n) */
const PIVOT_N = 1.2;
const TIP_N = -7.5;
const TAIL_N = 2.1;
/** how high the boom lies, and how far it swings up (radians) */
const BOOM_Y = 1.02;
const BOOM_UP = 1.42;
/** as far as the snow over the road is built: beyond, it is the mountain's own ledge */
const END_T = -116;
/** the line the pilot walks, hauling his sledge: along the rail side of the road */
const LANE_N = 2.75;
/** The level place on the brink: its inner edge runs along the mountainside, and it is this deep. */
const BRINK = { t: -74.9, n0: 4.4, n1: 8.4, deep: 1.8 };
/** The way down: one edge of it, in road coordinates. The steps are laid out from this line to its left. */
const WAY: [number, number][] = [[BRINK.t, BRINK.n1], [-106.4, 36.1], [-111.2, 39.7], [-115.6, 41.8], [-120.2, 42.6], [-124.8, 42.6]];
const WAY_W = 1.15;

const ICE: RGB = [0.78, 0.92, 1.16];
const ROCK_A: RGB = [0.2, 0.21, 0.27];
const ROCK_B: RGB = [0.46, 0.48, 0.58];
const RED: RGB = [0.95, 0.24, 0.17];
const WHITE: RGB = [1.1, 1.1, 1.15];
const STEEL: RGB = [0.5, 0.53, 0.62];
const TROD: RGB = [0.66, 0.72, 0.9];
const PRINT: RGB = [0.42, 0.47, 0.64];

/** a way along the mountainside (t) and out over the valley (n), as a way in the world */
const dir = (dt: number, dn: number): [number, number] => [dt * D[0] + dn * N[0], dt * D[1] + dn * N[1]];
const YAW_T = Math.atan2(D[0], D[1]);

export interface OldRoad {
  /** the board at the head of the way down */
  board: P3;
  /** where the way down comes out, in road coordinates, and the snow there */
  foot: { t: number; n: number; y: number };
  interactables: Interactable[];
  update(dt: number, time: number, shown: boolean): void;
  tick(dt: number, pl: Player, v: Vehicle | null): void;
  /** somebody has stepped in, or back out: on the way out the boom is down again */
  explore(on: boolean): void;
}

export function buildOldRoad(kit: FieldKit, lamps: FieldLamp[], lights: BakedLight[]): OldRoad {
  const { wood, stone, snow, bits, hull, ground, engine } = kit;
  const interactables: Interactable[] = [];
  const g = (t: number, n: number) => ground(...at(t, n));
  const w3 = (t: number, n: number, y: number): V3 => {
    const [x, z] = at(t, n);
    return [x, y, z];
  };
  /** the road as the plough left it (or the ledge as the mountain did), under the middle of the carriageway */
  const roadY = (t: number) => Math.max(g(t, -4.2), g(t, -2.4), g(t, -0.6));

  /* ---- the snow over the closed road ---- */

  const ns = [-9.7, -8.6, -7.6, -6.4, -5.0, -3.6, -2.2, -0.8, 0.6, 1.6, 2.1, LANE_N, 3.1, 3.7, 4.7];
  const ts: number[] = [];
  for (let t = GATE_T + 1.9; t > END_T - 0.1; t -= t > GATE_T - 5 ? 0.86 : 2.25) ts.push(t);
  /** how deep it lies */
  const depth = (t: number, n: number) => {
    let d = 0.36 + 0.5 * sm(-5.2, -8.4, n) + (t > -44.5 ? 0.34 : 0.1) * sm(1.4, 3.4, n);
    d += 0.1 * Math.sin(t * 0.42 + n * 0.35) + 0.06 * Math.sin(t * 0.17 - n * 0.6 + 1.3);
    // drifts that the wind has laid across it from the foot of the cutting
    for (const [t0, hi] of [[-40, 0.42], [-57.5, 0.36], [-88, 0.44], [-100, 0.3]]) d += hi * Math.exp(-(((t - t0 - (n + 8) * 0.5) / 2.3) ** 2)) * sm(3.6, -6.5, n);
    // (trodden a little where he walks)
    d -= 0.07 * Math.exp(-(((n - LANE_N) / 0.5) ** 2)) * sm(-80, -77, t);
    // a slide has come down off the cutting further along, and lies across the road
    d += 1.7 * Math.exp(-(((t + 106) / 4.6) ** 2)) * (0.4 + 0.6 * sm(4.5, -8, n));
    // It thins out to nothing where the plough turns round, a little short of the gate (with the low
    // ridge the plough leaves there), and to nothing again where it gives out.
    return 0.03 + d * sm(GATE_T + 1.6, GATE_T - 4.8, t) * sm(END_T, END_T + 4.5, t) + 0.17 * Math.exp(-(((t - GATE_T - 0.75) / 0.55) ** 2));
  };
  const sheet = Sheet.make(ts.length, ns.length, (r, c) => {
    const [t, n] = [ts[r], ns[c]];
    const base = Math.max(roadY(t) + depth(t, n), g(t, n) + 0.08);
    // (its edges go into the cutting on one side, over the rim or into the spur on the other, and into the road at the near end)
    const y = c === 0 || c === ns.length - 1 ? Math.min(base, g(t, n) - 0.25) : r === 0 ? g(t, n) - 0.06 : base;
    return w3(t, n, y);
  });
  hull.add(snow, () => sheet.draw(snow, (r, c) => {
    const k = 0.5 + 0.5 * Math.sin(ts[r] * 0.42 + ns[c] * 0.35);
    return mixc([0.84, 0.9, 1.04], SNOW, k);
  }, 0.3), true, false);
  /** rows and columns of that sheet for a place on the road */
  const row = (t: number) => {
    let i = 0;
    while (i < ts.length - 2 && ts[i + 1] > t) i++;
    return i + (ts[i] - t) / (ts[i] - ts[i + 1]);
  };
  const col = (n: number) => {
    let i = 0;
    while (i < ns.length - 2 && ns[i + 1] < n) i++;
    return i + (n - ns[i]) / (ns[i + 1] - ns[i]);
  };
  const onSnow = (t: number, n: number) => sheet.at(row(t), col(n));
  // his line along it: the two runners of the sledge, and his boots between them, there and back
  const laneN = (t: number) => LANE_N - (0.3 + 0.22 * Math.sin(t * 0.21)) * sm(-46, -52, t) * sm(-73.5, -68, t) + 0.4 * sm(-69, -74, t);
  const TURN = BRINK.t - 0.75;
  for (let t = GATE_T - 1.2; t > TURN; t -= 0.75) {
    const t1 = Math.max(t - 0.75, TURN);
    for (const s of [-0.27, 0.27]) sheet.mark(snow, row(t), col(laneN(t) + s), row(t1), col(laneN(t1) + s), 0.05, mixc(PRINT, SNOW, 0.3));
  }
  let left = false;
  for (let t = GATE_T - 1.5; t > TURN; t -= 0.39) {
    left = !left;
    const n = laneN(t) + (left ? -0.11 : 0.11);
    sheet.mark(snow, row(t), col(n), row(t - 0.22), col(n), 0.095, PRINT, 0.034);
  }

  /* ---- the snow gate ---- */

  const gy = Math.max(g(GATE_T, PIVOT_N), g(GATE_T, 0)) - 0.02;
  const pivot = w3(GATE_T, PIVOT_N, gy + BOOM_Y);
  // Its post: stout, on a pad of concrete, standing beside the boom (which hangs on a pin from the
  // post's flank, so that the short arm and its weight swing down past it).
  const [px, pz] = [pivot[0] - D[0] * 0.3, pivot[2] - D[1] * 0.3];
  stone.reset().translate(px, gy - 0.28, pz).rotateY(YAW_T).box(0.62, 0.3, 0.62, [0.5, 0.52, 0.6], [0.72, 0.74, 0.82], 0.5);
  hull.add(bits, () => bits.reset().translate(px, gy - 0.1, pz).rotateY(YAW_T).box(0.2, BOOM_Y + 0.3, 0.2, mulc(STEEL, 0.62), STEEL), false);
  bits.reset().translate(px, gy + BOOM_Y + 0.2, pz).rotateY(YAW_T).box(0.25, 0.05, 0.25, IRON);
  snow.reset().translate(px, gy + BOOM_Y + 0.25, pz).rotateY(YAW_T).box(0.22, 0.07, 0.22, SNOW);
  bits.reset().translate(px, gy + BOOM_Y, pz).rotateY(YAW_T).rotateX(Math.PI / 2).translate(0, 0.08, 0).prism(0.04, 0.04, 0.34, 6, { color: IRON, capTop: true });
  // the post its far end rests on, with a fork at the top
  const rest = onLand(kit, GATE_T, TIP_N + 0.12);
  hull.add(bits, () => bits.reset().translate(rest.x, rest.y - 0.3, rest.z).rotateY(YAW_T).box(0.14, BOOM_Y + 0.2, 0.14, mulc(STEEL, 0.62), STEEL), false);
  for (const s of [-1, 1]) bits.reset().translate(rest.x + D[0] * s * 0.085, rest.y + BOOM_Y - 0.1, rest.z + D[1] * s * 0.085).rotateY(YAW_T).box(0.14, 0.26, 0.035, STEEL);
  // snow has drifted against it, and lies deep in the gap a walker uses
  for (const [n, r, seed] of [[PIVOT_N + 0.1, 0.62, 31], [TIP_N - 0.3, 0.9, 32], [-3.4, 0.55, 33]] as const) {
    const p = onLand(kit, GATE_T - 0.75, n);
    snow.reset().translate(p.x, p.y - r * 0.22, p.z).blob(r, { seed, jitter: 0.12, detail: 0, squash: [1.25, 0.5, 1], color: [0.86, 0.92, 1.05], colorTop: SNOW, uvScale: 0.9 });
  }
  // the boom itself, on its own so that it can swing: in its own space it lies along +z from the pivot
  const gb = new Builder();
  const cap = new Builder();
  const LEN = PIVOT_N - TIP_N;
  const TAIL = TAIL_N - PIVOT_N;
  for (let i = 0, z = -0.3; z < LEN; i++) {
    const len = Math.min(0.87, LEN - z);
    const w = z > LEN * 0.55 ? 0.085 : 0.11;
    gb.reset().translate(0, -w / 2, z + len / 2).box(w, w, len, i % 2 ? mulc(WHITE, 0.82) : mulc(RED, 0.8), i % 2 ? WHITE : RED);
    z += len;
  }
  // (the short arm, and the block of iron on the end of it that all but balances the long one)
  gb.reset().translate(0, -0.07, -TAIL / 2 - 0.15).box(0.14, 0.14, TAIL - 0.3, mulc(STEEL, 0.6), STEEL);
  gb.reset().translate(0, -0.3, -TAIL + 0.16).box(0.3, 0.46, 0.36, [0.14, 0.14, 0.17], [0.3, 0.3, 0.36]);
  // a king post over the pivot and a stay out to the middle of the long arm
  gb.reset().translate(0, 0.02, 0).box(0.07, 0.62, 0.07, mulc(STEEL, 0.7), STEEL);
  bar(gb, [0, 0.62, 0], [0, 0.05, LEN * 0.52], 0.028, IRON);
  bar(gb, [0, 0.62, 0], [0, 0.05, -TAIL + 0.3], 0.028, IRON);
  // the sign, over the middle of the carriageway, facing whoever comes from the bend (its own +x):
  // white, ringed in red, struck through
  const SIGN_Z = PIVOT_N + 4.2;
  const disc = (r: number, out: number, thick: number, c: RGB, back: RGB = c) =>
    gb.reset().translate(out, 0.06, SIGN_Z).rotateZ(-Math.PI / 2).prism(r, r, thick, 12, { color: back, colorTop: c, capTop: true, capBottom: true });
  disc(0.4, 0.06, 0.03, RED, [0.42, 0.44, 0.5]);
  disc(0.305, 0.08, 0.03, WHITE, RED);
  gb.reset().translate(0.12, 0.06, SIGN_Z).rotateX(Math.PI / 4).translate(0, -0.3, 0).box(0.02, 0.6, 0.085, RED);
  for (const s of [-0.2, 0.2]) gb.reset().translate(0.03, -0.05, SIGN_Z + s).box(0.04, 0.3, 0.04, IRON);
  // the lamp: an amber road lantern hung from the boom beside the sign
  const LAMP: V3 = [0.02, -0.36, SIGN_Z - 0.66];
  bar(gb, [LAMP[0], -0.05, LAMP[2]], [LAMP[0], LAMP[1] + 0.2, LAMP[2]], 0.016, IRON);
  gb.reset().translate(LAMP[0], LAMP[1] + 0.13, LAMP[2]).box(0.15, 0.07, 0.15, IRON, [0.3, 0.3, 0.36]);
  gb.reset().translate(LAMP[0], LAMP[1] - 0.03, LAMP[2]).rotateY(Math.PI / 8).prism(0.062, 0.062, 0.16, 8, { color: [1.7, 0.8, 0.16], colorTop: [1.9, 1.05, 0.3] });
  gb.reset().translate(LAMP[0], LAMP[1] - 0.09, LAMP[2]).box(0.15, 0.06, 0.15, IRON, [0.3, 0.3, 0.36]);
  // (what it lights: itself, the sign, the boom either side)
  gb.bake([{ pos: [LAMP[0] + 0.3, LAMP[1] + 0.02, LAMP[2] + 0.05], color: [2.6, 1.35, 0.4], range: 2.6 }, { pos: [LAMP[0] - 0.3, LAMP[1] + 0.02, LAMP[2]], color: [2.2, 1.1, 0.3], range: 1.6 }]);
  // the snow lying along the top of it (until it is lifted, and that slides off)
  for (let z = 0.2; z < LEN - 0.3; z += 0.87) cap.reset().translate(0, 0.055, z + 0.4).box(0.09, 0.045, 0.8, SNOW);
  cap.reset().translate(0, 0.16, -TAIL + 0.16).box(0.36, 0.06, 0.3, SNOW);
  const boomYaw = Math.atan2(-N[0], -N[1]);
  const boom = new Mesh(gb.build(), psxMaterial(engine.shared, { map: kit.local.panel, vertexColors: true, baked: true }));
  const boomCap = new Mesh(cap.build(), psxMaterial(engine.shared, { map: kit.local.snow, vertexColors: true }));
  for (const m of [boom, boomCap]) {
    m.frustumCulled = false;
    m.position.set(pivot[0], pivot[1], pivot[2]);
    m.rotation.set(0, boomYaw, 0, 'YXZ');
    kit.root.add(m);
  }
  const gate = { want: 0, k: 0, shed: false, glow: kit.glows.add(0, -1e4, 0, 0.6, [0, 0, 0]), at: new Vector3() };
  lights.push({ pos: [pivot[0] - N[0] * (SIGN_Z - 0.6) + D[0] * 0.5, gy + 0.9, pivot[2] - N[1] * (SIGN_Z - 0.6) + D[1] * 0.5], color: [1.5, 0.8, 0.25], range: 6.5 });
  /** where a point of the boom is in the world, swung up by a (radians) */
  const boomPoint = (p: V3, a: number, out: Vector3) => {
    const y = p[1] * Math.cos(a) + p[2] * Math.sin(a);
    const z = -p[1] * Math.sin(a) + p[2] * Math.cos(a);
    return out.set(pivot[0] + D[0] * p[0] - N[0] * z, pivot[1] + y, pivot[2] + D[1] * p[0] - N[1] * z);
  };
  const handle = boomPoint([0, -0.1, -TAIL + 0.2], 0, new Vector3());
  interactables.push({
    id: 'snow-gate',
    label: () => (gate.want ? 'Lower the barrier' : 'Raise the barrier'),
    center: handle,
    radius: 0.75,
    reach: 4.5,
    walkOnly: true,
    marker: false,
    onClick: () => {
      gate.want = gate.want ? 0 : 1;
      const a = engine.audio;
      a.noise({ dur: 0.07, gain: 0.11, f: 1100, q: 3 });
      a.tone({ f: gate.want ? [150, 210] : [210, 140], dur: 2.1, type: 'sawtooth', gain: 0.018, lp: 520, attack: 0.3, send: 0.3 });
      if (gate.want && !gate.shed) {
        // the snow that lay along it goes
        gate.shed = true;
        boomCap.visible = false;
        for (let i = 0; i < 9; i++) {
          const p = boomPoint([0, 0.1, 0.6 + i * 0.9], 0, gate.at);
          kit.puffs.spawn({ x: p.x, y: p.y, z: p.z, vx: (kit.rand() - 0.5) * 0.5, vy: 0.2, vz: (kit.rand() - 0.5) * 0.5, life: 0.9 + kit.rand() * 0.5, size: 0.16, grow: 2.4, color: [0.92, 0.95, 1], fade: [0.7, 0.76, 0.9], alpha: 0.5, gravity: 2.6, drag: 0.6 });
        }
      }
    },
  });

  /* ---- what stands along the closed road ---- */

  // poles for finding the edge by when it is all white: red and white, a reflector near the top
  const pole = (t: number, n: number, lean: number, turn: number) => {
    const p = onSnow(t, n);
    const put = () => bits.reset().translate(p[0], p[1] - 0.5, p[2]).rotateY(turn).rotateZ(lean);
    hull.add(bits, () => put().box(0.055, 2.3, 0.055, WHITE), false);
    for (const y of [0.95, 1.45, 1.95]) put().translate(0, y, 0).box(0.062, 0.24, 0.062, RED);
    put().translate(0, 2.06, 0.04).box(0.1, 0.1, 0.02, [1.5, 1.0, 0.3]);
  };
  for (let t = -47.5, i = 0; t > END_T + 6; t -= 9.5, i++) {
    if (Math.abs(t - BRINK.t) < 4 || Math.abs(t + 106) < 6) continue;
    pole(t, 3.25, ((i * 37) % 9) * 0.014 - 0.05, i * 1.3);
  }
  for (let t = -34, i = 0; t > END_T + 8; t -= 19, i++) pole(t, -7.25, 0.03 + (i % 3) * 0.04, i * 2.1);
  // the cutting: here and there its rock shows through the snow, hung with ice
  const outcrop = (t: number, up: number, r: number, seed: number) => {
    const road = roadY(t);
    let n = -8.2;
    while (n > -14 && g(t, n) < road + up) n -= 0.25;
    const y = g(t, n);
    // (most of it is in the mountain: a brow of it stands out of the snow)
    const c = w3(t, n - r * 0.5, y - r * 0.3);
    stone.reset().translate(c[0], c[1], c[2]).rotateY(seed).blob(r, { seed, jitter: 0.26, detail: 1, squash: [1.3, 0.7, 0.95], color: ROCK_A, colorTop: ROCK_B, uvScale: 0.6 });
    stone.reset().translate(c[0] + D[0] * r * 0.9, c[1] - r * 0.3, c[2] + D[1] * r * 0.9).rotateY(seed * 2).blob(r * 0.62, { seed: seed + 3, jitter: 0.3, detail: 0, squash: [1.2, 0.8, 0.9], color: ROCK_A, colorTop: ROCK_B, uvScale: 0.6 });
    snow.reset().translate(c[0], c[1] + r * 0.5, c[2]).blob(r * 0.85, { seed: seed + 7, jitter: 0.1, detail: 0, squash: [1.35, 0.34, 1.1], color: [0.86, 0.92, 1.05], colorTop: SNOW, uvScale: 0.9 });
    // ice, where melt has run off its lip
    for (let i = 0; i < 7; i++) {
      const k = (i - 3) / 3;
      const len = 0.35 + ((seed * 7 + i * 13) % 10) * 0.07;
      const [x, z] = [c[0] + D[0] * k * r * 0.95 + N[0] * r * (0.8 - Math.abs(k) * 0.22), c[2] + D[1] * k * r * 0.95 + N[1] * r * (0.8 - Math.abs(k) * 0.22)];
      snow.reset().translate(x, c[1] + r * 0.06 - Math.abs(k) * 0.1, z).rotateX(Math.PI).prism(0.05, 0, len, 4, { color: SNOW, colorTop: ICE });
    }
  };
  ([[-32.5, 1.5, 1.2, 11], [-49, 2.4, 1.5, 12], [-63.5, 1.7, 1.15, 13], [-83, 2.2, 1.6, 14], [-96, 1.4, 1.1, 15]] as const).forEach(([t, up, r, seed]) => outcrop(t, up, r, seed));
  // boards on the slope above, to hold the snow back off the road (they stop short of where it slid)
  for (const t of [-38, -52, -68]) {
    const road = roadY(t);
    let n = -11;
    while (n > -22 && g(t, n) < road + 9) n -= 0.5;
    for (let k = -1; k <= 1; k++) {
      const a = onLand(kit, t + k * 3.1 - 1.45, n), b2 = onLand(kit, t + k * 3.1 + 1.45, n);
      for (const p of [a, b2]) wood.reset().translate(p.x, p.y - 0.5, p.z).rotateY(YAW_T).box(0.1, 2.4, 0.1, BARK, TIMBER);
      for (let j = 0; j < 4; j++) {
        const lift = 0.45 + j * 0.42;
        bar(wood, [a.x, a.y + lift, a.z], [b2.x, b2.y + lift, b2.z], 0.13, TIMBER, [0.66, 0.5, 0.42]);
      }
      const m = onLand(kit, t + k * 3.1, n - 0.9);
      snow.reset().translate(m.x, m.y + 0.2, m.z).rotateY(YAW_T).blob(1.5, { seed: 60 + k, jitter: 0.1, detail: 0, squash: [0.75, 0.5, 1.25], color: [0.86, 0.92, 1.05], colorTop: SNOW, uvScale: 0.9 });
    }
  }

  /* ---- the board, and the level place on the brink ---- */

  // the board: an aeroplane seen from above, and an arrow off the road the way the steps go
  const bp = onSnow(BRINK.t + 2.3, 3.7);
  const board = { x: bp[0], y: bp[1] + 1.95, z: bp[2] };
  hull.add(bits, () => bits.reset().translate(bp[0], bp[1] - 0.5, bp[2]).box(0.11, 3.05, 0.11, mulc(STEEL, 0.75), STEEL), false);
  const onBoard = (out: number) => bits.reset().translate(board.x, board.y, board.z).rotateY(YAW_T).translate(0, 0, out);
  onBoard(0.06).translate(0, -0.42, 0).box(1.34, 0.84, 0.03, WHITE);
  onBoard(0.085).translate(0, -0.37, 0).box(1.24, 0.74, 0.02, [0.2, 0.36, 0.85]);
  const ink = (pts: [number, number][]) => {
    // (a flat shape on the face of the board, given counter-clockwise as it is read)
    const v = pts.map(([x, y]): V3 => [x, y, 0]);
    onBoard(0.115);
    if (v.length === 3) bits.tri(v[0], v[1], v[2], [0, 0], [1, 0], [0.5, 1], WHITE);
    else bits.quad(v[0], v[1], v[2], v[3], [0, 0, 1, 1], WHITE);
  };
  const PX = -0.3;
  ink([[PX - 0.036, -0.2], [PX + 0.036, -0.2], [PX + 0.036, 0.17], [PX - 0.036, 0.17]]);            // the body
  ink([[PX - 0.036, 0.17], [PX + 0.036, 0.17], [PX, 0.27]]);                                         // its nose
  ink([[PX - 0.27, 0.03], [PX, 0.0], [PX, 0.115], [PX - 0.27, 0.095]]);                              // one wing
  ink([[PX, 0.0], [PX + 0.27, 0.03], [PX + 0.27, 0.095], [PX, 0.115]]);                              // the other
  ink([[PX - 0.11, -0.2], [PX + 0.11, -0.2], [PX + 0.09, -0.135], [PX - 0.09, -0.135]]);             // the tailplane
  ink([[0.05, -0.015], [0.33, -0.015], [0.33, 0.065], [0.05, 0.065]]);                               // the arrow's shaft
  ink([[0.33, -0.1], [0.5, 0.025], [0.33, 0.15]]);                                                   // and its head
  snow.reset().translate(board.x, board.y + 0.42, board.z).rotateY(YAW_T).translate(0, 0, 0.06).box(1.3, 0.07, 0.1, SNOW);

  // the level place: dug out along the brink, its outer edge built up and held by a log
  const WEST = BRINK.t - BRINK.deep;
  // (the corner where the steps leave it is cut off along their first tread)
  const pd = dir(-0.66, -0.75);
  const cutN = BRINK.n1 - (BRINK.deep / 0.66) * 0.75;
  let ly = -Infinity;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 8; j++) ly = Math.max(ly, g(BRINK.t - (BRINK.deep * i) / 6, BRINK.n0 + ((BRINK.n1 - BRINK.n0) * j) / 8));
  ly += 0.06;
  const corners: [number, number][] = [[BRINK.t, BRINK.n0], [BRINK.t, BRINK.n1], [WEST, cutN], [WEST, BRINK.n0]];
  hull.add(snow, () => {
    snow.reset();
    upQuad(snow, w3(...corners[0], ly), w3(...corners[1], ly), w3(...corners[2], ly), w3(...corners[3], ly), [0, 0, 1, 0.6], TROD, TROD, mulc(TROD, 1.08), mulc(TROD, 1.08));
    // its banks, down to the land on every side (but not where the first of the steps lies against it)
    corners.forEach(([t0, n0], i) => {
      const [t2, n2] = corners[(i + 1) % 4];
      const [t, n] = i === 1 ? [t0 - 0.66 * (WAY_W + 0.2), n0 - 0.75 * (WAY_W + 0.2)] : [t0, n0];
      const len = Math.hypot(t2 - t, n2 - n);
      const [ot, on2] = [(n2 - n) / len, -(t2 - t) / len];
      const foot = (pt: number, pn: number): V3 => {
        // (further out the higher it stands over the land)
        let o = 0.4;
        for (let k = 0; k < 3; k++) o = 0.4 + 0.75 * Math.max(0, ly - g(pt + ot * o, pn + on2 * o));
        return w3(pt + ot * o, pn + on2 * o, Math.min(ly - 0.05, g(pt + ot * o, pn + on2 * o) - 0.2));
      };
      upQuad(snow, w3(t, n, ly), w3(t2, n2, ly), foot(t2, n2), foot(t, n), [0, 0, 1, 0.5], BANK, BANK, mulc(BANK, 0.86), mulc(BANK, 0.86));
    });
    // and the way onto it from the road
    const [a, b2] = [onSnow(BRINK.t - 0.1, 3.55), onSnow(WEST + 0.15, 3.55)];
    upQuad(snow, a, b2, w3(WEST + 0.15, BRINK.n0 + 0.05, ly), w3(BRINK.t - 0.1, BRINK.n0 + 0.05, ly), [0, 0, 1, 0.4], TROD);
  }, true, false);
  log(wood, w3(WEST + 0.05, BRINK.n0 - 0.2, ly - 0.02), w3(WEST + 0.05, cutN + 0.1, ly - 0.02), 0.11);
  // a bench, its back to the bank: a split log on two short ones
  const BENCH = { t: BRINK.t - 0.32, n: 5.85 };
  for (const s of [-0.55, 0.55]) hull.add(wood, () => log(wood, w3(BENCH.t, BENCH.n + s, ly - 0.05), w3(BENCH.t, BENCH.n + s, ly + 0.38), 0.13, 0.12), false);
  hull.add(wood, () => wood.reset().translate(...w3(BENCH.t, BENCH.n, ly + 0.37)).rotateY(YAW_T).box(1.6, 0.09, 0.34, TIMBER, [0.74, 0.6, 0.48], 1.2), false);
  snow.reset().translate(...w3(BENCH.t + 0.04, BENCH.n - 0.42, ly + 0.46)).rotateY(YAW_T).box(0.6, 0.05, 0.3, SNOW);
  const seat = w3(BENCH.t - 0.04, BENCH.n + 0.25, ly + 0.46);

  /* ---- the way down ---- */

  // the line, by how far along it
  const legs: { t: number; n: number; s: number; dt: number; dn: number; len: number }[] = [];
  let total = 0;
  for (let i = 0; i < WAY.length - 1; i++) {
    const len = Math.hypot(WAY[i + 1][0] - WAY[i][0], WAY[i + 1][1] - WAY[i][1]);
    legs.push({ t: WAY[i][0], n: WAY[i][1], s: total, dt: (WAY[i + 1][0] - WAY[i][0]) / len, dn: (WAY[i + 1][1] - WAY[i][1]) / len, len });
    total += len;
  }
  /** a place on it: `out` is metres to the left of the line (where the treads lie); and which way it runs there */
  const way = (s: number, out = 0): [number, number] => {
    const l = legs.find((q) => s <= q.s + q.len) ?? legs[legs.length - 1];
    const k = s - l.s;
    return [l.t + l.dt * k - l.dn * out, l.n + l.dn * k + l.dt * out];
  };
  const heading = (s: number) => legs.find((q) => s <= q.s + q.len) ?? legs[legs.length - 1];
  /** the land across the path at a place along it: the highest of it */
  const across = (s: number, w = WAY_W) => Math.max(g(...way(s)), g(...way(s, w * 0.5)), g(...way(s, w)));
  const treads: { s0: number; s1: number; y: number }[] = [];
  for (let s = 0; s < total - 0.2; ) {
    // each tread runs on until the land has fallen a step's height under it (sooner where it is steep)
    let run = 0.44;
    while (run < 2.3 && across(s) - across(s + run + 0.1) < 0.26) run += 0.1;
    const s1 = Math.min(s + run, total);
    treads.push({ s0: s, s1, y: Math.max(across(s), across((s + s1) / 2), across(s1)) + 0.1 });
    s = s1;
  }
  // (never more than a step up or down from the level place to the first of them)
  treads[0].y = Math.min(treads[0].y, ly - 0.12);
  const treadAt = (s: number) => treads.find((q) => s < q.s1) ?? treads[treads.length - 1];
  hull.add(snow, () => {
    snow.reset();
    treads.forEach((q, i) => {
      const [a0, a1, b0, b1] = [way(q.s0), way(q.s1), way(q.s0, WAY_W), way(q.s1, WAY_W)];
      const k = 0.94 + 0.1 * Math.sin(i * 1.7);
      upQuad(snow, w3(...a0, q.y), w3(...a1, q.y), w3(...b1, q.y), w3(...b0, q.y), [0, i * 0.3, 0.5, i * 0.3 + 0.3], mulc(TROD, k));
      // its banks: a little one on the side the land is, a longer one on the side it falls away
      for (const [e0, e1, sgn] of [[a0, a1, -1], [b0, b1, 1]] as const) {
        const foot = (s: number, e: [number, number]): V3 => {
          const [ot, on2] = [way(s, sgn)[0] - way(s)[0], way(s, sgn)[1] - way(s)[1]];
          let o = 0.35;
          for (let j = 0; j < 3; j++) o = 0.35 + 0.8 * Math.max(0, q.y - g(e[0] + ot * o, e[1] + on2 * o));
          return w3(e[0] + ot * o, e[1] + on2 * o, Math.min(q.y - 0.04, g(e[0] + ot * o, e[1] + on2 * o) - 0.18));
        };
        upQuad(snow, w3(...e0, q.y), w3(...e1, q.y), foot(q.s1, e1), foot(q.s0, e0), [0, 0, 0.5, 0.5], BANK, BANK, mulc(BANK, 0.86), mulc(BANK, 0.86));
      }
    });
  }, true, false);
  // What is walked on is not the treads but one even slope laid over them (never drawn), from the edge
  // of each to the edge of the next: it leaves the level place at that place's own height and comes
  // to the ground at the last tread's, and nobody's eye drops a step at a time on the way down.
  {
    const ramp = new Builder();
    const edge = (s: number, y: number): [V3, V3] => [w3(...way(s, -0.12), y), w3(...way(s, WAY_W + 0.12), y)];
    let [a0, b0] = edge(0, Math.max(ly, treads[0].y));
    for (const q of treads) {
      const [a1, b1] = edge(q.s1, q.y);
      upQuad(ramp, a0, a1, b1, b0, [0, 0, 1, 1], [1, 1, 1]);
      [a0, b0] = [a1, b1];
    }
    kit.solid.add(new Mesh(ramp.build()), { wall: false });
  }
  treads.forEach((q, i) => {
    const next = treads[i + 1];
    const h = heading(q.s1 - 0.01);
    const fwd = dir(h.dt, h.dn);
    const [a, b2] = [way(q.s1, -0.14), way(q.s1, WAY_W + 0.14)];
    if (next && q.y - next.y > 0.07) {
      // the riser: packed snow, with a split log pegged along the top of it
      const [a1, b1] = [way(q.s1), way(q.s1, WAY_W)];
      faceQuad(snow.reset(), w3(...a1, next.y - 0.05), w3(...b1, next.y - 0.05), w3(...b1, q.y), w3(...a1, q.y), [fwd[0], 0, fwd[1]], [0, 0, 0.5, 0.2], mulc(TROD, 0.7), mulc(TROD, 0.7), mulc(TROD, 0.9), mulc(TROD, 0.9));
      log(wood, w3(a[0] + h.dt * 0.05, a[1] + h.dn * 0.05, q.y - 0.07), w3(b2[0] + h.dt * 0.05, b2[1] + h.dn * 0.05, q.y - 0.07), 0.085, 0.08);
      for (const k of [0.1, 0.9]) {
        const [pt, pn] = [a[0] + (b2[0] - a[0]) * k + h.dt * 0.17, a[1] + (b2[1] - a[1]) * k + h.dn * 0.17];
        wood.reset().translate(...w3(pt, pn, next.y - 0.25)).prism(0.032, 0.026, q.y - next.y + 0.31, 4, { color: BARK, colorTop: TIMBER, capTop: true });
      }
    }
    // where he has trodden
    for (const [k, o] of [[0.3, 0.42], [0.72, 0.7]] as const) {
      const [pt, pn] = way(q.s0 + (q.s1 - q.s0) * k, o);
      const c = w3(pt, pn, q.y + 0.03);
      snow.reset().translate(c[0], c[1], c[2]).rotateY(Math.atan2(fwd[0], fwd[1])).quad([-0.06, 0, 0.14], [0.06, 0, 0.14], [0.06, 0, -0.14], [-0.06, 0, -0.14], [0, 0, 0.2, 0.2], PRINT);
    }
  });
  // a rope down the outside of it where it is steep, on stakes; and what stops anybody walking through it
  const fence = new Builder();
  const steepEnd = (treads.find((q) => q.s1 - q.s0 > 1.0 && q.s0 > 12) ?? treads[treads.length - 1]).s0;
  let prevTop: V3 | null = null;
  let prevFoot: V3 | null = null;
  for (let s = 0.1; s < steepEnd + 2.4; s += 2.45) {
    const [pt, pn] = way(s, WAY_W + 0.2);
    const y = treadAt(s).y;
    const top = w3(pt, pn, y + 0.92);
    const foot = w3(pt, pn, Math.min(y, g(pt, pn)) - 0.5);
    hull.add(wood, () => log(wood, foot, top, 0.05, 0.04), false);
    if (prevTop && prevFoot) {
      rope(wood, [prevTop[0], prevTop[1] - 0.06, prevTop[2]], [top[0], top[1] - 0.06, top[2]], 0.12);
      fence.quad(prevFoot, foot, top, prevTop);
    }
    prevTop = top;
    prevFoot = foot;
  }
  // (nothing stands along the open edge of the level place but the log: a rail there would be across the view from the bench)
  kit.solid.add(new Mesh(fence.build()), { floor: false });
  // his lamps: one where the steps begin, then one every so often down the inside of them
  const lampAt = (s: number, h: number, glow: number) => {
    const [pt, pn] = way(s, -0.6);
    const inward = dir(...([way(s, 1)[0] - way(s)[0], way(s, 1)[1] - way(s)[1]] as [number, number]));
    return lampStake(kit, lamps, lights, onLand(kit, pt, pn), h, Math.atan2(inward[0], inward[1]), { glow, range: 8 });
  };
  {
    // (the first: taller, at the corner of the level place, to be seen from along the road)
    const p = w3(BRINK.t + 0.25, BRINK.n1 + 0.5, 0);
    lampStake(kit, lamps, lights, { x: p[0], y: ground(p[0], p[2]), z: p[2] }, 2.1, Math.atan2(pd[0], pd[1]), { glow: 0.62, range: 9.5, s: 1.2 });
  }
  for (let s = 8.5; s < total - 3; s += 8.6) lampAt(s, 1.55, 0.46);

  // sitting down on the bench: the field below, framed
  const lookAt = at(-134, 44);
  const seatYaw = (Math.atan2(lookAt[0] - seat[0], -(lookAt[1] - seat[2])) * 180) / Math.PI;
  interactables.push({
    id: 'brink-bench',
    label: 'Sit down',
    center: new Vector3(seat[0], seat[1] + 0.15, seat[2]),
    radius: 0.6,
    reach: 3.6,
    walkOnly: true,
    marker: false,
    hidden: () => engine.down,
    onClick: () => {
      engine.sit(seat, seatYaw, -15);
      engine.audio.noise({ dur: 0.2, gain: 0.06, type: 'lowpass', f: [800, 300], attack: 0.04 });
    },
  });

  /* ---- what happens there ---- */

  const tmp = new Vector3();
  let wasShown = false;
  const swing = () => {
    const k = gate.k * gate.k * (3 - 2 * gate.k);
    boom.rotation.x = boomCap.rotation.x = -BOOM_UP * k;
    return BOOM_UP * k;
  };
  return {
    board: { x: board.x + D[0] * 0.15, y: board.y, z: board.z + D[1] * 0.15 },
    foot: { t: way(total)[0], n: way(total, WAY_W / 2)[1], y: treads[treads.length - 1].y },
    interactables,
    update(dt, time, shown) {
      if (!shown && !wasShown) return;
      wasShown = shown;
      if (gate.k !== gate.want) {
        const before = gate.k;
        gate.k = Math.min(1, Math.max(0, gate.k + (gate.want ? dt : -dt) / 2.3));
        // (it comes to rest with a knock)
        if (gate.k === gate.want && before !== gate.k) engine.audio.noise({ dur: 0.09, gain: 0.12, type: 'lowpass', f: 420 });
      }
      const a = swing();
      const p = boomPoint([LAMP[0] + 0.1, LAMP[1] + 0.03, LAMP[2]], a, tmp);
      kit.glows.setPos(gate.glow, p.x, p.y, p.z);
      const on = shown ? 0.92 + 0.08 * Math.sin(time * 11) * Math.sin(time * 6.3) : 0;
      kit.glows.setColor(gate.glow, 1.6 * on, 0.82 * on, 0.2 * on);
    },
    tick(_dt, pl, v) {
      // While it is down (or not far up) the boom is as solid as it looks: to whatever is being
      // driven, and to somebody on foot, who can go round the end of it or over the top.
      if (gate.k > 0.55) return;
      const who = v ?? pl;
      const t = tOf(who.x, who.z);
      const n = nOf(who.x, who.z);
      const reach = v ? v.o.half[1] + 0.2 : 0.36;
      const side = v ? v.o.half[0] : 0.3;
      if (Math.abs(t - GATE_T) >= reach || n < TIP_N - side || n > TAIL_N + side) return;
      const bar0 = pivot[1];
      if (!v && (pl.y > bar0 + 0.05 || pl.y + 1.75 < bar0 - 0.2)) return;
      if (v && Math.abs(v.y - (bar0 - BOOM_Y)) > 2.2) return;
      const push = (reach - Math.abs(t - GATE_T)) * (t < GATE_T ? -1 : 1);
      who.x += D[0] * push;
      who.z += D[1] * push;
      if (v) v.slow(0.55);
      else {
        // (what was carrying them into it is gone)
        const into = pl.vx * D[0] + pl.vz * D[1];
        if (into * push < 0) {
          pl.vx -= D[0] * into;
          pl.vz -= D[1] * into;
        }
      }
    },
    explore(on) {
      if (on) return;
      gate.want = gate.k = 0;
      gate.shed = false;
      boomCap.visible = true;
      swing();
    },
  };
}
