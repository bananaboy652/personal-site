// The two terraces of the spring. The road goes to the lower one (bath.ts).
// On foot the way takes you round the pond, past the room on its bank and
// out to the old lantern way. The stones continue down to the bath below.
import { Mesh, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import { Detail } from '../../engine/detail';
import type { Interactable } from '../../engine/engine';
import { type RGB, TAU, rng, lerp } from '../../engine/math';
import { ripple } from '../../engine/shaders';
import type { Surface } from '../../engine/surface';
import type { Ctx } from './afield';
import { Bamboo } from './bamboo';
import { SILL, closeJoinery, veranda } from './engawa';
import { Batch, Frame, type V, makeMats } from './make';
import { pine } from './niwaki';
import { Pond } from './pond';
import { bathSteps, onFlight, stairs, upperSteps } from './springWalk';
import { D, GARDEN_Y, at, nOf, tOf } from './terrain';
import { joinery, pollard, shadow } from './village';

const FROST: RGB = [0.69, 0.78, 0.87];
const WHITE: RGB = [1.1, 1.15, 1.22];
const WET: RGB = [0.21, 0.25, 0.29];
const STONE: RGB = [0.51, 0.56, 0.64];
const ASH: RGB = [0.42, 0.38, 0.33];
const yaw = -Math.atan2(D[1], D[0]);

const place = (t: number, n: number, turn = 0, y = GARDEN_Y) => {
  const [x, z] = at(t, n);
  return new Frame(x, y, z, yaw + turn);
};
const HOUSE = place(11.3, 93, -0.21);
const WATER = place(0, 83);
const LAMP = place(4.72, 86.67, 0.41);
const SPRING = place(-5.54, 83.56, -0.18);

function snowRock(k: Batch, f: Frame, w: number, h: number, d: number, seed: number) {
  const { pos } = joinery(k, f);
  const lift = h * 0.29;
  const sq: V = [w, h - lift, d];
  pos('conc', 0, lift, 0).blob(1, { detail: 0, squash: sq, jitter: 0.23, seed, color: WET, colorTop: STONE });
  pos('snow', -0.03, h * 0.77, 0.065).blob(1, { detail: 0, squash: [w * 0.87, h * 0.32, d * 0.88], jitter: 0.18, seed, color: FROST, colorTop: WHITE });
  if (h > 0.56) f.at(k.col).translate(0, -0.1, 0).prism(w * 0.8, w * 0.53, h + 0.13, 6, { capTop: true });
  shadow(k, f, 0, 0.018, 0, w * 3, d * 3);
}

// A yukimi lantern. A broad shallow cap and four feet open to the water.
function lantern(k: Batch) {
  const { box, pos } = joinery(k, LAMP);
  for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) {
    pos('conc', x, 0.06, z).rotateY(Math.atan2(x, z)).rotateX(-0.31).box(0.17, 0.58, 0.16, WET, STONE);
    box('conc', x * 0.86, 0.7, z * 0.86, 0.089, 0.51, 0.092, STONE);
  }
  pos('conc', 0, 0.51, 0).prism(0.38, 0.56, 0.15, 8, { color: WET, colorTop: STONE, capTop: true });
  pos('snow', 0, 0.66, 0).prism(0.58, 0.51, 0.055, 8, { color: WHITE, capTop: true });
  box('glow', 0, 0.71, 0, 0.36, 0.38, 0.36, [0.71, 0.55, 0.32], [1.19, 0.99, 0.73]);
  box('conc', 0, 0.695, 0, 0.66, 0.083, 0.66, WET, STONE);
  box('conc', 0, 1.09, 0, 0.66, 0.112, 0.66, WET, STONE);
  pos('conc', 0, 1.18, 0).prism(0.86, 0.18, 0.26, 8, { color: WET, colorTop: STONE, capBottom: true });
  pos('snow', 0, 1.215, 0).prism(0.865, 0.61, 0.19, 8, { color: FROST, colorTop: WHITE });
  pos('snow', 0, 1.405, 0).prism(0.61, 0.16, 0.12, 8, { color: WHITE, capTop: true });
  pos('conc', 0, 1.48, 0).prism(0.091, 0.16, 0.2, 8, { color: STONE });
  pos('snow', 0, 1.68, 0).prism(0.18, 0.015, 0.18, 8, { color: WHITE });
  LAMP.at(k.col).prism(0.44, 0.41, 1.43, 6, { capTop: true });
  k.light(LAMP.pt(0, 0.94, 0), [1.32, 0.96, 0.51], 5.8);
}

// Footing in the snow, flattened by a lot of winters.
function stepping(k: Batch, path: [number, number][], r: () => number) {
  for (let i = 1; i < path.length; i++) {
    const [u, v] = path[i - 1];
    const [t, n] = path[i];
    const m = Math.max(1, Math.round(Math.hypot(t - u, n - v) / 0.98));
    for (let j = 0; j < m; j++) {
      // A slight left-right gait, with a larger stone every few paces.
      const q = (j + (r() - 0.5) * 0.28) / m;
      const offset = ((j + i) % 2 ? -1 : 1) * (0.08 + r() * 0.134);
      const x = lerp(u, t, q) + ((n - v) / m) * offset;
      const z = lerp(v, n, q) - ((t - u) / m) * offset;
      const near = Math.hypot(x * 0.111, (z - 83) * 0.158);
      const h = (near < 1.03 ? 0.31 : near < 1.29 ? 0.17 : 0.048) + 0.058 * r();
      const f = place(x, z, TAU * r());
      const w = 0.31 + 0.24 * r(), d = 0.3 + r() * 0.22;
      const edge: V[] = [];
      const sides = 5 + Math.floor(3 * r());
      for (let j = 0; j < sides; j++) {
        const a = (j + r() * 0.22) * TAU / sides;
        edge.push([w * Math.cos(a) * (0.89 + r() * 0.44), h - 0.043 * r(), d * Math.sin(a)]);
      }
      // A patch of snow up to the worn middle on the uphill edge.
      const slab = f.at(k.on('conc')), snow = f.at(k.on('snow'));
      const foot = f.at(k.col);
      for (let j = 0; j < sides; j++) {
        const a = edge[j], b = edge[(j + 1) % sides];
        const base = (p: V): V => [p[0] * 1.08, -0.13, p[2] * 1.06];
        slab.quad(base(a), a, b, base(b), [0, 0, 0.3, 0.21], WET, STONE, STONE, WET);
        for (const m of [slab, foot]) m.tri([0, h, 0], b, a, [0, 0], [1, 0], [1, 1], STONE, STONE, STONE);
        if (j > (near < 1 ? 0 : sides * 0.54)) continue;
        const cap = (p: V, scale: number): V => [p[0] * scale, h + 0.016, p[2] * scale];
        snow.quad(cap(a, 1.04), cap(b, 1.04), cap(b, 0.81), cap(a, 0.52), [0, 0, 0.32, 0.17], FROST, WHITE, WHITE, FROST);
      }
      shadow(k, f, 0, 0.019, 0, w * 3.41, d * 3.41);
    }
  }
}

// Clumps of last year's sedges poking out through a drift. Keep the
// crowns of the rocks clear. Snow catches against the woven fence.
function edgeGarden(k: Batch) {
  const r = rng(979);
  const drift = (x: number, n: number, w: number, d: number, h: number) => {
    const f = place(x, n, 0.7 * r() - 0.35);
    const { pos } = joinery(k, f);
    const seed = Math.floor(r() * 5550);
    for (const part of [k.on('snow'), k.col]) {
      f.at(part).translate(0, -0.29, 0).blob(1, { seed, jitter: 0.19, detail: 1, squash: [w, h + 0.29, d], color: FROST, colorTop: WHITE });
    }
    for (let j = 0; j < 13; j++) {
      const a = TAU * r(), sx = Math.cos(a) * w * 0.79, sz = Math.sin(a) * d * 0.78;
      const clump = pos('wood', sx, 0, sz).rotateY(a + r());
      const high = (0.51 + r() * 0.41) * h;
      for (let blade = 0; blade < 7; blade++) {
        const x = (r() - 0.5) * 0.63, z = (r() - 0.5) * 0.39;
        clump.tri([x, 0, z], [x + 0.072, 0, z], [x * 1.73, high + r() * 0.34, z * 1.61], [0, 0], [1, 0], [0, 1], WET, ASH, [0.91, 0.83, 0.57]);
      }
    }
  };
  for (const [t, n, w, d, h] of [
    [-1.9, 91.4, 4.16, 2.31, 0.58], [-7.5, 90.07, 2.09, 3.63, 0.37],
    [-6.8, 74.1, 2.5, 1.31, 0.77], [-12.7, 81.1, 2.62, 6.81, 1.21],
    [-14.8, 74.6, 4.29, 3.48, 0.88], [-4.86, 67.71, 2.13, 4.99, 0.81],
    [12, 82.46, 4.23, 2.23, 0.92], [6.8, 73.31, 3.47, 3.38, 0.79],
    [17.75, 89.05, 2.11, 5.63, 1.28], [6.67, 102.8, 4.47, 2.39, 0.57],
    [16.89, 95.55, 2.04, 3.82, 0.82], [12, 111.4, 3.18, 6.53, 1.23],
  ]) drift(t, n, w, d, h);
  for (const [x, n, turn, size] of [[-12.34, 81.42, 0.36, 7.74], [16.99, 87, 0.06, 5.03], [-11.7, 72.3, 0.74, 4.62], [13.96, 103.98, 0.81, 6.64]]) {
    pollard(k, place(x, n, turn), size, Math.floor(size * 93));
  }
  for (const [t, n, turn, spans] of [[-14.6, 90.71, 1.25, 5], [17.92, 79.24, 1.66, 6], [18.33, 103.94, 1.5, 7], [-7.11, 65.32, 0.052, 6]]) {
    const f = place(t, n, turn);
    const { box, pos } = joinery(k, f);
    const width = spans * 1.74;
    for (let i = 0; i <= spans; i++) {
      const x = i * 1.74 - width / 2;
      pos('wood', x, -0.22, 0).prism(0.069, 0.055, 1.67, 6, { color: ASH, colorTop: [0.89, 0.79, 0.65] });
      pos('snow', x, 1.44, 0).prism(0.071, 0.06, 0.027, 6, { color: WHITE, capTop: true });
      if (i === spans) continue;
      for (const q of [0.38, 1.25]) box('wood', x + q, 0, -0.047, 0.045, 1.29, 0.04, ASH);
    }
    for (const y of [0.32, 0.7, 1.13]) box('wood', 0, y, 0.02, width + 0.46, 0.052, 0.055, [0.91, 0.8, 0.59]);
    box('snow', 0, 1.19, 0.02, width + 0.41, 0.029, 0.058, WHITE);
    f.at(k.fence).translate(0, -0.1, 0).box(width, 1.33, 0.08);
  }
}

function pond(c: Ctx, k: Batch) {
  const pool = new Pond(c.engine, new Vector3(WATER.x, WATER.y + 0.178, WATER.z), c.tex);
  const b = new Builder();
  const r = rng(4232);
  const { point } = joinery(k, WATER);
  const rim: V[][] = [];
  const stones = 58;
  for (let i = 0; i < stones; i++) {
    const a = i * TAU / stones;
    const w = 1 + 0.106 * Math.sin(2 * a) + 0.117 * Math.cos(3 * a) + 0.053 * Math.sin(7 * a);
    const x = w * Math.cos(a) * 7.78, z = w * Math.sin(a) * 5.13;
    const edge = 0.99 - 0.19 * Math.max(0, Math.sin(a + 0.19)) - 0.12 * r();
    const ray = (q: number, h = 0.178) => point([q * x, h, q * z]);
    rim.push([ray(0), ray(0.23), ray(0.48), ray(0.68), ray(edge), ray(edge, 0.208), ray(1, 0.25), ray(1.07, 0.29 + 0.18 * r()), ray(1.32 + r() * 0.31, -0.07)]);
    if (i % 4 === 2 || z > 3 || Math.hypot(x + 5.54, z + 0.56) < 1.32 || Math.hypot(x - 4.72, z + 3.67) < 1.1) continue;
    const size = 0.38 + 0.82 * r();
    const height = (z < 0 ? 0.61 : 0.36) * size + r() * 0.21;
    snowRock(k, place(x * 1.021, 83 - z * 1.021, -a), size, height, size * 0.73, 44 + i);
  }
  for (let i = 0; i < stones; i++) {
    const a = rim[i], d = rim[(i + 1) % stones];
    b.tri(a[0], d[1], a[1], [0, 0], [1, 1], [0, 1]);
    for (let j = 1; j < 4; j++) b.quad(a[j], d[j], d[j + 1], a[j + 1]);
    for (let j = 4; j <= 7; j++) {
      const from = [WET, STONE, FROST, WHITE][j - 4], to = [STONE, FROST, WHITE, WHITE][j - 4];
      k.on(j < 6 ? 'panel' : 'snow').reset().quad(a[j], d[j], d[j + 1], a[j + 1], [0, 0, 0.67, 0.43], from, from, to, to);
    }
  }
  const m = new Mesh(b.build(), pool.water);
  c.root.add(m);
  return pool;
}

export class Garden {
  readonly interactables: Interactable[] = [];
  private detail = new Detail();
  readonly pond;
  private bamboo: Bamboo;
  private splash = 0;

  private lowerSteps;

  constructor(private c: Ctx, bathY: number) {
    c.roofs.add([HOUSE.x, HOUSE.y + 1.68, HOUSE.z], [13.05, 3.64, 8.17], HOUSE.yaw);
    const { engine: e, root, ground, tex, local } = c;
    const mats = makeMats(e.shared, tex, local);
    const k = new Batch(mats);
    this.lowerSteps = bathSteps(bathY);
    stairs(c, k, upperSteps);
    stairs(c, k, this.lowerSteps);
    veranda(k, HOUSE);
    this.pond = pond(c, k);
    edgeGarden(k);
    // A little skylight from the snow beneath the branches.
    k.light(HOUSE.pt(-2.12, 1.93, 1.59), [0.21, 0.27, 0.39], 5.43);
    k.light(WATER.pt(-1.27, 3.4, 0.3), [0.39, 0.49, 0.64], 8.24);
    k.light(WATER.pt(-4.01, 8.83, -2.45), [0.43, 0.58, 0.79], 8.32);
    snowRock(k, place(-6.05, 83.47, 0), 1.15, 0.25, 0.75, 143);
    snowRock(k, place(-6.8, 84.22, 0.13), 0.83, 0.78, 0.72, 61);
    this.bamboo = new Bamboo(c, SPRING, k, mats, this.pond.water);
    this.interactables.push(this.bamboo.turn);
    lantern(k);
    const p = LAMP.pt(0, 0.93, 0);
    c.glows.add(p.x, p.y, p.z, 0.47, [0.8, 0.57, 0.36]);
    pine(k, place(-2.21, 89.04, -0.26), 1.02, 963, true);
    pine(k, place(10.24, 73.04, 1.02), 0.62, 319);
    pine(k, place(-12.47, 89.56, -1.13), 0.49, 428);
    const r = rng(2096);
    const path = (p: [number, number][]) => stepping(k, p, r);
    path([[3.36, 61.31], [1.7, 64], [-1, 72], [-7.7, 76.06], [-10.5, 82.5], [-9.46, 90], [-4.1, 97.3], [-5.4, 104.5]]);
    path([[-1, 72], [1.48, 75], [2.26, 80.13], [4.44, 81.9], [7.1, 85.7], [7.23, 89.9]]);
    path([[-4.1, 97.3], [1.87, 96.84], [6.82, 98.52], [13.18, 98.2], [17.24, 102.95], [16.21, 111.19], [18.65, 114.12]]);
    for (const [x, z, w, h, d] of [
      [-4.9, 89.8, 1.72, 2.41, 1.49], [-6.36, 88.55, 1.17, 1.06, 1.03], [-4.01, 88.42, 1.14, 1.08, 1.19],
      [3.93, 90.9, 1.34, 1.04, 0.91], [0.28, 90.2, 1.31, 0.72, 1.31], [-8, 78.2, 1.87, 1.21, 1.16],
      [8.7, 82.2, 1.42, 1.13, 1.35], [9.63, 82.77, 1.11, 0.6, 1.06], [11.9, 81.32, 0.61, 0.71, 0.62],
    ]) snowRock(k, place(x, z, r()), w, h, d, Math.floor(r() * 273));
    this.pond.reflect(k.finish(root, ground));

    this.detail.add({
      at: [WATER.x, WATER.y, WATER.z], within: 54,
      build: () => {
        const fine = new Batch(mats);
        fine.lights.push(...k.lights);
        closeJoinery(fine, HOUSE);
        return fine.finish(root);
      },
    });
    const seat = HOUSE.pt(-0.67, SILL, 2.57);
    const head = HOUSE.pt(-0.67, SILL + 0.14, 2.57);
    this.interactables.push({
      id: 'veranda', label: 'Sit', radius: 1.21, marker: false, walkOnly: true,
      center: new Vector3(head.x, head.y, head.z),
      onClick: () => e.sit([seat.x, seat.y, seat.z], Math.atan2(WATER.x - seat.x, seat.z - WATER.z) * 180 / Math.PI, -5),
    });
  }

  surface(x: number, z: number, y: number): Surface | null {
    const t = tOf(x, z), n = nOf(x, z);
    if (t > 0 && t < 34 && n > 12 && n < 141 && onFlight(t, n, y, n < 70 ? upperSteps : this.lowerSteps)) return 'wood';
    if (Math.abs(y - GARDEN_Y) > 1.24) return null;
    if (t < -15 || t > 20 || n < 60 || n > 116) return null;
    const [a, b] = HOUSE.local(x, z);
    if (Math.abs(a) < 5.71 && b > -2.94 && b < 3.47) return 'wood';
    if (Math.hypot(t / 7.8, (n - 83) / 5.12) < 0.94 && y < GARDEN_Y + 0.24) return 'water';
    if (y > GARDEN_Y + 0.088) return 'rock';
    return null;
  }

  update(dt: number, time: number) {
    const { engine: e } = this.c;
    this.detail.update(e.camera.position);
    this.bamboo.update(dt, time);
    const pl = e.player;
    if (this.splash <= time && e.exploring && !e.explore.vehicle && pl.onGround && this.surface(pl.x, pl.z, pl.y) === 'water') {
      ripple(this.pond.water, time, pl.x, pl.z, 0.47);
      this.splash = time + (Math.hypot(pl.vx, pl.vz) > 0.9 ? 0.31 : 1.9);
    }
  }
}
