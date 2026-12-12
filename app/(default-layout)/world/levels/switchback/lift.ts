// THE COUNTERWEIGHT
// Above the wreck, a pair of chairs on one rope still makes the short climb to
// the pilot's ridge. Somebody has turned the snow pushed off the boarding apron
// into a little ski jump, right under the old brass warning bell.
import { Group, Mesh } from 'three';
import { pointLight } from '../../engine/atmos';
import { Builder } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { type RGB, clamp, lerp, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import { Batch, type Mats } from './make';
import { type P3, banks, nearest, ribbon } from './road';
import { N, at, nOf, tOf } from './terrain';

const YAW = Math.atan2(-N[0], -N[1]); // local x along the rope, z back towards the bend
const BLUE: RGB = [0.17, 0.28, 0.39];
const IRON: RGB = [0.32, 0.39, 0.47];
const CREAM: RGB = [1.16, 1.1, 0.93];
const RED: RGB = [1.08, 0.29, 0.11];
const ORANGE: RGB = [1.2, 0.54, 0.12];
const BRASS: RGB = [1.15, 0.76, 0.35];
const OXIDE: RGB = [0.32, 0.47, 0.45];
const SNOW: RGB = [1.04, 1.1, 1.22];
const WARM: RGB = [1.85, 1.03, 0.39];
const FROST: RGB = [0.48, 1.14, 1.56];
const TIMBER: RGB = [0.71, 0.52, 0.38];

const LINE = 51.5;
const GAUGE = 1.95; // rope to centre
const LOW = { t: 26, y: -25.32, end: 1 };
const HIGH = { t: -39.5, y: 13.75, end: -1 };
const HEIGHT = 3.65;
const TRIP = 9;
const BELL = { t: 38.6, n: 54.5, y: -19.55 };
const HANDLE = 3.68;
const STRIKE = 0.59;
const LIP = 56;
const FACE = -24.05;

const point = (t: number, n: number, y: number): P3 => {
  const [x, z] = at(t, n);
  return { x, y, z };
};
const put = (b: Builder, t: number, n: number, y: number) => {
  const [x, z] = at(t, n);
  return b.reset().translate(x, y, z).rotateY(YAW);
};
const span = (b: Builder, a: P3, z: P3, w: number, color: RGB) =>
  bar(b, [a.x, a.y, a.z], [z.x, z.y, z.z], w, color);

/** No ridge across the mouth of the jump or across the run back onto the road. */
export const liftTurn = (p: P3) => {
  const n = nOf(p.x, p.z);
  return smooth(5.5, 10, Math.min(Math.abs(n - 45), Math.abs(n - 72)));
};

/** The chairs and the rope follow the same catenaries. */
const SUPPORTS = [[LOW.t - 1.62, LOW.y + HEIGHT], [8, -13], [-19, 5.4], [HIGH.t + 1.82, HIGH.y + HEIGHT]];
function wire(t: number) {
  let i = 1;
  while (i < SUPPORTS.length - 1 && t < SUPPORTS[i][0]) i++;
  const [a, y] = SUPPORTS[i - 1], [b, z] = SUPPORTS[i];
  const u = clamp((t - a) / (b - a));
  return lerp(y, z, u) - 0.11 * (a - b) * u * (1 - u);
}

export class Lift {
  readonly decks: Deck[] = [];
  private root = new Group();
  private lamps: { id: number; color: RGB; delay: number }[] = [];
  private wheels: Mesh[] = [];
  private handle: Mesh;
  private spark: number;
  private position = 0;
  private direction = 0;
  private dwell = 0;
  private motor = 0;
  private swing = 0;
  private rate = 0;
  private hit = 0;
  private flash = 10;
  private smoke = 0;

  constructor(private c: Ctx, mats: Mats, bench: P3[]) {
    c.root.add(this.root);
    const k = new Batch(mats);
    this.terminals(k);
    this.cable(k);
    this.apron(k, bench);
    this.belfry(k);
    k.finish(this.root, c.ground);

    // Both sheaves turn with the rope. The two chairs are each other's counterweight.
    const rim = new Builder().rotateX(Math.PI / 2).helm(GAUGE, ORANGE, 0.21);
    rim.bake([{ pos: [0, -2, 0], color: WARM, range: 6 }]);
    const wheel = rim.build();
    for (const { t, y, end } of [LOW, HIGH]) {
      const m = new Mesh(wheel, mats.panel);
      const [x, z] = at(t + end * 2.35, LINE);
      m.position.set(x, y + HEIGHT, z);
      this.root.add(m);
      this.wheels.push(m);
    }
    const seat = new Builder();
    seat.box(1.05, 0.15, 2.14, BLUE, RED);
    seat.reset().translate(0, 0.15, 0).box(0.99, 0.07, 2.08, RED, ORANGE);
    for (const s of [-1, 1]) {
      seat.reset().translate(0, 0.05, s * 1.06).box(0.075, 1.47, 0.08, CREAM);
      seat.reset().translate(0, 1.52, s * 1.06).rotateX(-s * 0.82).box(0.075, 1.46, 0.075, CREAM);
      seat.reset().translate(0, 0.56, s * 1.06).box(1.12, 0.08, 0.08, IRON);
      seat.reset().translate(s * 0.59, -0.16, 0).box(0.21, 0.055, 1.82, IRON);
      for (const z of [-0.74, 0.74]) seat.reset().translate(s * 0.59, -0.11, z).rotateZ(s * 0.65).box(0.08, 0.3, 0.08, IRON);
    }
    seat.reset().translate(0, 2.46, 0).box(0.1, HEIGHT - 2.68, 0.1, IRON);
    seat.reset().translate(0, HEIGHT - 0.42, 0).box(0.52, 0.16, 0.2, RED);
    seat.bake([{ pos: [0, 1.5, 0], color: [1.3, 0.96, 0.7], range: 4 }]);
    const chair = seat.build();
    const shape = new DeckShape().floor(-0.56, 0.56, -1.07, 1.07, 0.22).build();
    for (const s of [-1, 1]) {
      const mesh = new Mesh(chair, mats.panel);
      mesh.rotation.y = YAW;
      this.root.add(mesh);
      this.decks.push(new Deck(mesh, shape, 'metal'));
    }

    // A steel clapper inside the bell, with a striped tow bar hanging from it.
    const rod = new Builder();
    rod.translate(0, -HANDLE, 0).box(0.12, HANDLE, 0.12, CREAM);
    rod.reset().translate(0, -1.72, 0).prism(0.24, 0.2, 0.39, 8, { color: IRON, capBottom: true });
    for (let i = 0; i < 4; i++) rod.reset().translate(0, -HANDLE + 0.26 + i * 0.42, 0).box(0.14, 0.22, 0.14, RED);
    rod.reset().translate(0, -HANDLE - 0.1, 0).box(2.64, 0.22, 0.22, RED, ORANGE);
    for (const s of [-1, 1]) for (const x of [0.42, 0.78, 1.14]) rod.reset().translate(x * s, -HANDLE - 0.11, 0).box(0.18, 0.24, 0.24, CREAM);
    rod.bake([{ pos: [0, -2.3, 1], color: WARM, range: 6 }]);
    this.handle = new Mesh(rod.build(), mats.panel);
    const [x, z] = at(BELL.t, BELL.n);
    this.handle.position.set(x, BELL.y, z);
    this.root.add(this.handle);
    this.spark = c.glows.add(x, BELL.y - HANDLE, z, 0.64, [0, 0, 0]);
    this.reset();
  }

  private light(k: Batch, t: number, n: number, y: number, size: number, color = WARM, range = 0) {
    const p = point(t, n, y);
    if (range) k.light(p, color, range);
    this.lamps.push({ id: this.c.glows.add(p.x, y, p.z, size, [0, 0, 0]), color, delay: Math.max(0, BELL.t - t) * 0.022 });
  }

  private terminals(k: Batch) {
    const m = k.on('panel'), w = k.on('wood'), snow = k.on('snow'), lit = k.on('glow');
    for (const { t, y, end } of [LOW, HIGH]) {
      const mid = t + end * 1.94;
      // A platform on piles. The chairs arrive just over the edge of it.
      put(w, mid, LINE, y - 0.28).box(6.8, 0.28, 7.9, TIMBER, [0.96, 0.82, 0.72], 0.65);
      put(k.col, mid, LINE, y - 0.28).box(6.8, 0.28, 7.9);
      if (end === 1) {
        put(w, mid, LINE, y - 1.36).box(6.67, 1.08, 7.74, BLUE, IRON);
        put(k.fence, mid, LINE, y - 1.36).box(6.67, 1.08, 7.74);
      }
      for (const d of [-1.15, 2.3, 5]) {
        const x = t + d * end;
        for (const s of [-1, 1]) {
          const n = LINE + s * 3.52;
          const base = this.c.floor(...at(x, n)) - 0.4;
          if (base < y) {
            put(w, x, n, base).box(0.31, y - base, 0.31, IRON, TIMBER);
            put(k.col, x, n, base).box(0.31, y - base, 0.31);
          }
          if (y - base > 2) span(w, point(x, n, y - 1.9), point(x, n - s * 1.7, y - 0.26), 0.18, TIMBER);
          if (d !== 5) continue;
          put(m, x, n, y).box(0.18, 1.1, 0.18, RED);
          put(lit, x, n, y + 1.1).box(0.18, 0.17, 0.18, WARM);
          this.light(k, x, n, y + 1.2, 0.48);
          put(snow, x - 0.27 * end, n, y).blob(0.6, { seed: 18 + s, squash: [1.1, 0.4, 0.79], color: SNOW, jitter: 0.12 });
        }
      }
      for (const s of [-1, 1]) {
        put(m, t, LINE + s * GAUGE, y + 0.005).box(1.8, 0.02, 2.38, BLUE);
        for (const q of [-1, 1]) put(m, t, LINE + s * GAUGE + q * 1.14, y + 0.026).box(1.8, 0.012, 0.08, ORANGE);
      }
      const drive = t + end * 2.35;
      put(m, drive, LINE, y).box(1.02, 0.85, 1.02, BLUE, IRON);
      put(m, drive, LINE, y + 0.85).box(0.58, HEIGHT, 0.58, RED, ORANGE);
      put(k.col, drive, LINE, y).box(0.83, HEIGHT + 0.85, 0.83);
      for (const h of [1.25, 1.64]) put(m, drive, LINE, y + h).box(0.61, 0.19, 0.61, CREAM);
      // Hood over the wheel: a downturned nose, a racing stripe, and a deep cake of snow on top.
      put(m, drive, LINE, y + 4.14).box(4.9, 0.78, 5, BLUE, IRON);
      put(m, drive, LINE, y + 4.48).box(4.96, 0.18, 5.06, CREAM);
      put(m, drive, LINE, y + 4.66).box(5.08, 0.32, 5.16, RED, ORANGE);
      put(snow, drive, LINE, y + 4.98).box(5.04, 0.27, 5.14, SNOW);
      put(k.col, drive, LINE, y + 4.14).box(5.04, 1.11, 5.14);
      for (const s of [-1, 1]) {
        put(lit, drive, LINE + s * 2.52, y + 4.22).box(2.85, 0.095, 0.05, WARM);
        this.light(k, t + end * 1.18, LINE + s * 2.48, y + 3.95, 1.01, WARM, 9);
        for (let i = 0; i < 5; i++) {
          const h = 0.2 + 0.12 * (i * 3 % 5);
          put(snow, drive + 1.47 + i * 0.2, LINE + s * 2.54, y + 4.72 - h).prism(0, 0.075, h, 4, { color: [0.58, 0.74, 1], colorTop: SNOW });
        }
      }
      put(m, drive + 0.83, LINE, y + 5.25).prism(0.08, 0.03, 1.7, 5, { color: IRON });
      put(lit, drive + 0.83, LINE, y + 6.94).box(0.12, 0.15, 0.12, RED);
      this.light(k, drive + 0.83, LINE, y + 7.03, 0.67, RED);
    }

    // The shutter is down, but there's light behind the slats.
    const t = 32.15, n = 49.5, y = LOW.y;
    put(w, t, n, y - 1.2).box(3.3, 4.2, 4.2, TIMBER, [0.88, 0.73, 0.52]);
    put(k.col, t, n, y - 1.2).box(3.3, 4.2, 4.2);
    put(m, t, n, y + 3).box(3.99, 0.22, 5, BLUE);
    put(snow, t, n, y + 3.22).box(3.95, 0.23, 4.98, SNOW);
    put(k.col, t, n, y + 3).box(3.99, 0.45, 5);
    put(m, t + 0.95, n + 1.25, y + 3.45).prism(0.145, 0.135, 1.38, 6, { color: IRON });
    put(m, t + 0.95, n + 1.25, y + 4.83).prism(0.31, 0.08, 0.18, 6, { color: RED });
    for (const s of [0, 1]) {
      const window = (b: Builder) => put(b, t + 1.66 * s, n - 2.11 * (1 - s), y + 1.05).rotateY(s * Math.PI / 2);
      window(lit).box(2.4, 1.28, 0.05, [1.36, 0.74, 0.36]);
      for (let i = 0; i < 5; i++) window(w).translate(0, i * 0.27, 0.048).box(2.52, i === 2 ? 0.1 : 0.22, 0.09, TIMBER);
      for (const x of [-1.2, 1.2]) window(w).translate(x, -0.1, 0.08).box(0.12, 1.48, 0.15, IRON);
      window(m).translate(0, -0.2, 0.15).box(2.74, 0.13, 0.34, RED);
      this.light(k, t + 1.93 * s, n - 2.35 * (1 - s), y + 1.7, 0.8, WARM, 6);
    }
    // Service door on the platform side, always a thin line of light under it.
    const door = (b: Builder) => put(b, t - 1.68, n + 0.3, y).rotateY(-Math.PI / 2);
    door(m).box(1.31, 2.26, 0.1, BLUE, IRON);
    door(lit).translate(0, 0.03, 0.06).box(1.26, 0.055, 0.026, WARM);
    door(m).translate(0.44, 1.06, 0.11).box(0.23, 0.06, 0.1, BRASS);
    for (const h of [1.44, 1.62, 1.8]) door(lit).translate(0, h, 0.055).box(0.78, 0.121, 0.022, WARM);
    door(w).translate(0, 2.3, 0.03).box(1.59, 0.13, 0.41, TIMBER);
    // Two pairs of skis leaning together under the eaves.
    for (let i = 0; i < 4; i++) {
      const ski = () => put(m, 30.72 + i * 0.17, n - 2.66, y - 0.56).rotateX(-0.18).rotateZ(i < 2 ? -0.09 : 0.13);
      ski().box(0.14, 2.03, 0.064, i < 2 ? ORANGE : BLUE);
      ski().translate(0, 2.03, 0).rotateX(0.6).box(0.14, 0.2, 0.063, CREAM);
      ski().translate(0, 0.67, 0.03).box(0.14, 0.27, 0.095, IRON);
    }
  }

  private cable(k: Batch) {
    const m = k.on('panel');
    for (const [t, y] of SUPPORTS.slice(1, -1)) {
      const low = this.c.floor(...at(t, LINE)) - 0.6;
      put(m, t, LINE, low).box(1.42, 2.1, 1.42, IRON);
      put(m, t, LINE, low + 2.1).prism(0.49, 0.31, y - low - 2.1, 7, { color: RED, colorTop: ORANGE });
      put(k.col, t, LINE, low).box(0.85, y - low, 0.85);
      put(m, t, LINE, y - 0.51).box(0.45, 0.34, 5.43, IRON);
      put(k.col, t, LINE, y - 0.51).box(0.45, 0.34, 5.43);
      for (let h = low + 2.45; h < y - 0.65; h += 0.6) put(m, t + 0.43, LINE, h).box(0.19, 0.065, 0.64, CREAM);
      for (const s of [-1, 1]) {
        span(m, point(t, LINE, y - 2.6), point(t, LINE + s * 1.8, y - 0.51), 0.2, IRON);
        const n = LINE + s * GAUGE;
        for (const d of [-0.42, 0.42]) put(m, t + d, n - 0.12, wire(t + d) - 0.26).rotateX(-Math.PI / 2).prism(0.265, 0.265, 0.24, 7, { color: BLUE, capTop: true, capBottom: true });
        put(k.on('glow'), t, LINE + s * 2.7, y - 0.46).box(0.43, 0.28, 0.18, FROST);
        this.light(k, t, LINE + s * 2.78, y - 0.26, 1, FROST, 7);
      }
    }
    for (const s of [-1, 1]) {
      const n = LINE + GAUGE * s;
      let last = point(LOW.t + 2.35, n, wire(LOW.t));
      for (let i = 0; i <= 32; i++) {
        const t = lerp(LOW.t, HIGH.t, i / 32);
        const next = point(t, n, wire(t));
        span(m, last, next, 0.077, BLUE);
        if (s < 0 && i % 4 === 2) {
          put(k.on('glow'), t, n, next.y - 0.1).box(0.19, 0.19, 0.19, WARM);
          this.light(k, t, n, next.y, 0.62);
        }
        last = next;
      }
      span(m, last, point(HIGH.t - 2.35, n, wire(HIGH.t)), 0.077, BLUE);
    }
  }

  private apron(k: Batch, bench: P3[]) {
    const floor = this.c.floor;
    const pad = (t: number, n: number) => {
      const [x, z] = at(t, n);
      const road = nearest(bench, x, z);
      return point(t, n, lerp(road.y + 0.015, floor(x, z) + 0.18, smooth(2.7, 7.5, road.d)));
    };
    // The fork, the jump and the gentler bank on its way out.
    const way = [pad(44.8, 37), pad(41.4, 42), pad(38.9, 46), point(BELL.t, 49, -25.66), point(BELL.t, 52, -25.12), point(BELL.t, BELL.n, -24.48), point(BELL.t, LIP, FACE)];
    const lane = k.on('road');
    ribbon(lane, way, 4.15, [0.68, 0.73, 0.9]);
    ribbon(k.col, way, 4.15, SNOW);
    const slope = [...way, point(BELL.t, LIP + 3.8, -26.69)];
    for (const b of [k.on('snow'), k.col]) {
      banks(b, slope, 4.15, SNOW, floor, 1.57);
      ribbon(b, slope.slice(-2), 4.15, SNOW);
    }
    for (const s of [-1, 1]) {
      const line = way.map((p) => point(tOf(p.x, p.z) + s * 0.72, nOf(p.x, p.z), p.y + 0.023));
      ribbon(k.on('mark'), line, 0.24, [0.47, 0.52, 0.63]);
      for (const n of [46, 49, 52, 63, 69, 75]) {
        const t = BELL.t + s * 2.46 + Math.max(0, n - 65) * 0.16;
        const y = n < LIP ? nearest(way, ...at(t, n)).y - 0.16 : floor(...at(t, n));
        put(k.on('panel'), t, n, y - 0.16).box(0.09, 1.08, 0.09, RED);
        put(k.on('glow'), t, n, y + 0.92).box(0.092, 0.19, 0.092, CREAM);
        this.light(k, t, n, y + 1.04, 0.32, WARM, 4);
      }
    }
    // The scuffed path from the old truck, in the lee of the lift.
    const track = [];
    for (let i = 0; i <= 20; i++) {
      const t = 14 + i * 0.61 + Math.sin(i * 0.31) * 0.76, n = 28 + i;
      track.push(point(t, n, floor(...at(t, n)) + 0.03));
      if (i % 6 === 3) {
        put(k.on('wood'), t - 0.94, n, track[i].y - 0.24).box(0.19, 1.16, 0.19, TIMBER);
        put(k.on('glow'), t - 0.94, n, track[i].y + 0.92).box(0.18, 0.2, 0.18, WARM);
        this.light(k, t - 0.94, n, track[i].y + 1.06, 0.55, WARM, 5);
      }
    }
    ribbon(lane, track, 1.23, [0.73, 0.79, 0.97]);
  }

  private belfry(k: Batch) {
    const { t, n, y } = BELL;
    const m = k.on('panel'), glow = k.on('glow');
    for (const s of [-1, 1]) {
      const a = t + s * 2.72;
      put(m, a, n, y - 7).box(0.46, 7.85, 0.52, RED, ORANGE);
      put(k.col, a, n, y - 7).box(0.46, 7.85, 0.52);
      put(m, a, n, y - 7).box(0.75, 3.4, 0.86, BLUE, IRON);
      for (const d of [-4.06, -2.7, -2.15]) put(m, a, n, y + d).box(0.49, 0.27, 0.56, CREAM);
      span(m, point(a, n, y - 1.8), point(a - s * 1.8, n, y + 0.49), 0.27, IRON);
      put(glow, a, n, y - 3.58).box(0.55, 0.16, 0.63, WARM);
      this.light(k, a, n - 0.52, y - 3.46, 0.93, WARM, 6);
      put(m, a, n, y + 1.34).prism(0.26, 0.2, 0.27, 7, { color: BLUE });
      put(glow, a, n, y + 1.61).prism(0.17, 0.15, 0.25, 7, { color: ORANGE, capTop: true });
      this.light(k, a, n, y + 1.83, 0.76);
    }
    put(m, t, n, y + 0.31).box(6.8, 0.62, 1.16, BLUE, IRON);
    put(k.on('snow'), t, n, y + 0.93).box(6.82, 0.41, 1.21, SNOW);
    put(k.col, t, n, y + 0.31).box(6.8, 1.03, 1.2);
    // The mouth is open. A lit seam catches the lower rim from the road.
    const ring = (h: number, a: number, b: number, len: number, color: RGB, lit = false) =>
      put(lit ? glow : m, t, n, y + h).prism(a, b, len, 12, { color, capTop: h === 0 });
    ring(0, 0.25, 0.18, 0.35, BRASS);
    ring(-0.25, 0.66, 0.21, 0.26, BRASS);
    ring(-1.02, 0.84, 0.66, 0.77, OXIDE);
    ring(-1.29, 1.12, 0.84, 0.27, BRASS);
    ring(-1.45, 1.12, 1.12, 0.16, OXIDE);
    ring(-1.51, 1.14, 1.14, 0.06, WARM, true);
    ring(-0.55, 0.77, 0.76, 0.09, BRASS);
    this.light(k, t, n - 1.07, y - 1.39, 1.6, WARM, 7);
    k.light(point(t, n - 2, y - 0.25), [1.8, 1.28, 0.72], 6);
    // The signal wire droops between the bell and the hut.
    span(m, point(t - 2.72, n, y + 0.33), point(33.9, 53, y - 0.88), 0.053, BLUE);
    span(m, point(33.9, 53, y - 0.88), point(LOW.t + 3.18, LINE, LOW.y + 6.74), 0.053, BLUE);
  }

  onBoards(x: number, z: number, y: number) {
    if (Math.abs(nOf(x, z) - LINE) > 3.95) return false;
    const { t, end, y: top } = y < 0 ? LOW : HIGH;
    return Math.abs(tOf(x, z) - t - end * 1.94) < 3.4 && Math.abs(y - top) < 0.32;
  }

  private move() {
    this.decks.forEach(({ object }, i) => {
      const t = lerp(LOW.t, HIGH.t, i ? 1 - this.position : this.position);
      const [x, z] = at(t, LINE + (i ? 1 : -1) * GAUGE);
      object.position.set(x, wire(t) - HEIGHT + 0.26, z);
    });
    for (const m of this.wheels) m.rotation.y = this.position * (LOW.t - HIGH.t) / GAUGE;
  }

  /** Move before the walker, like the plough, so the jump off keeps the lift's momentum. */
  before(dt: number) {
    if (!this.direction || dt <= 0) return;
    const edge = Math.min(this.position, 1 - this.position);
    const pace = Math.sqrt(0.027 + smooth(0, 0.092, edge));
    this.position = clamp(this.position + this.direction * dt * pace / TRIP);
    this.move();
    if (this.position === 0 || this.position === 1) {
      this.direction = 0;
      this.dwell = 3.2;
    }
    this.motor -= dt;
    if (this.motor > 0 && this.direction) return;
    this.motor = 0.34;
    const { camera, audio } = this.c.engine;
    const d = Math.min(...this.decks.map((deck) => camera.position.distanceTo(deck.object.position)));
    const gain = clamp(1 - d / 34) ** 2;
    if (gain < 0.01) return;
    if (!this.direction) {
      audio.noise({ dur: 0.19, gain: 0.1 * gain, type: 'lowpass', f: [510, 110] });
      audio.chime(7, { gain: 0.052 * gain, decay: 1.6 });
    } else {
      audio.tone({ f: [70 + pace * 32, 70 + pace * 29], type: 'triangle', dur: 0.54, gain: 0.04 * gain, attack: 0.14, send: 0.16 });
      audio.noise({ dur: 0.07, type: 'bandpass', f: 1100, q: 2, gain: 0.028 * gain });
    }
  }

  tick(dt: number, pl: Player, v: Vehicle | null) {
    if (dt <= 0) return;
    if (!this.direction) {
      this.dwell -= dt;
      if (this.dwell <= 0 && !v && pl.onGround && !pl.flying && this.decks.some((deck) => Math.abs(deck.floor(pl.x, pl.z) - pl.y) < 0.08)) {
        this.direction = this.position === 0 ? 1 : -1;
        const a = this.c.engine.audio;
        a.noise({ dur: 0.075, gain: 0.12, type: 'lowpass', f: [320, 110] });
        a.tone({ f: [134, 89], type: 'square', dur: 0.095, gain: 0.04, lp: 650, at: 0.1, send: 0.35 });
      }
    }
    this.hit -= dt;
    this.flash += dt;
    this.bump(v ?? pl, dt);
    // A truck rolled off without its driver can still ring the bell.
    if (this.c.drive.away && v !== this.c.drive.vehicle) this.bump(this.c.drive.vehicle, dt);
    this.rate -= (4.4 * Math.sin(this.swing) + 0.57 * this.rate) * dt;
    this.swing += this.rate * dt;
    if (Math.abs(this.swing) > STRIKE) {
      this.swing = Math.sign(this.swing) * STRIKE;
      this.rate *= -0.46;
      this.ring();
    }
    this.handle.rotation.set(this.swing, YAW, 0, 'YXZ');
  }

  private bump(p: Player | Vehicle, dt: number) {
    const t = tOf(p.x, p.z) - BELL.t;
    if (Math.abs(t) > 3) return;
    const n = nOf(p.x, p.z);
    const pace = nOf(p.vx, p.vz);
    const truck = 'heading' in p;
    const gap = n - BELL.n - HANDLE * Math.sin(this.swing);
    const reach = truck ? 1.46 : 0.46;
    const over = BELL.y - HANDLE * Math.cos(this.swing) - p.y;
    // Only the clapper hitting the rim makes the bell ring. A walk sets it swaying.
    if (this.hit <= 0 && Math.abs(t) < (truck ? 2.12 : 1.62) && over > -0.24 && over < 2.12 && Math.abs(pace) > 1 &&
        Math.abs(gap - pace * dt * 0.5) < reach + Math.abs(pace) * dt * 0.5) {
      this.rate = clamp(this.rate + pace * 0.21, -3.95, 3.95);
      this.hit = 0.54;
      const a = this.c.engine.audio;
      a.tone({ f: [212, 84], dur: 0.115, gain: 0.12, type: 'triangle', lp: 790, send: 0.24 });
      a.noise({ dur: 0.048, gain: 0.09, f: [2200, 530], q: 1.5 });
    }
    if (pace > 6.2 && n >= LIP - 1.1 && n - pace * dt < LIP - 1.1 && Math.abs(t) < 2.14 && Math.abs(p.y - FACE) < 0.97) {
      p.vy = Math.min(24, 0.72 * pace + (truck ? 1.2 : 3.8));
      if (!truck) p.onGround = false;
    }
  }

  private ring() {
    const { engine, puffs, rand } = this.c;
    const a = engine.audio;
    const { t, n, y } = BELL;
    a.noise({ dur: 0.062, gain: 0.13, f: [2250, 710], q: 2.2, send: 0.64 });
    for (const [ratio, gain, length] of [[1, 0.14, 4], [2.03, 0.078, 2.7], [2.7, 0.036, 1.45], [4.11, 0.02, 1]]) {
      a.tone({ f: a.hz(-5) * ratio, type: 'sine', gain, dur: length, send: 0.73 });
    }
    for (let i = 0; i < 19; i++) {
      const [x, z] = at(t + rand() * 5.8 - 2.9, n + rand() - 0.5);
      puffs.spawn({ x, y: y + 0.63, z, vz: rand() * 2 - 1, vy: -rand() * 3, vx: rand() * 2 - 1, gravity: 6, life: 0.51 + rand() * 0.63, size: 0.095 + rand() * 0.12, grow: 2.6, color: SNOW, alpha: 0.69 });
    }
    this.flash = 0;
    this.c.answer();
  }

  update(shown: boolean, dt: number, time: number) {
    const { glows, engine } = this.c;
    const p = engine.camera.position;
    const near = shown && Math.hypot(p.x, p.z + 54) < 305;
    if (!near && !this.root.visible) return;
    this.root.visible = near;
    if (near && (this.smoke -= dt) <= 0) {
      this.smoke = 0.37;
      const [x, z] = at(33.1, 50.75);
      this.c.puffs.spawn({ x, y: LOW.y + 5, z, vx: 0.58, vy: 0.84, vz: 0.31, life: 3.1, size: 0.26, grow: 5, color: [0.6, 0.62, 0.76], fade: [0.29, 0.35, 0.48], alpha: 0.2, wander: 0.22 });
    }
    for (const { id, color, delay } of this.lamps) {
      const pulse = clamp(1 - Math.abs(this.flash - delay) * 2);
      const k = near ? 0.52 + pulse * 2 : 0;
      glows.setColor(id, color[0] * k, color[1] * k, color[2] * k);
    }
    const { t, n, y } = BELL;
    const [x, z] = at(t, n + HANDLE * Math.sin(this.swing));
    const h = y - HANDLE * Math.cos(this.swing);
    glows.setPos(this.spark, x, h, z);
    const beat = near ? 0.52 + Math.sin(time * 2.5) * 0.14 + Math.abs(this.rate) * 0.35 : 0;
    glows.setColor(this.spark, beat, 0.42 * beat, 0.08 * beat);
    if (near && Math.hypot(p.x - x, p.y - h, p.z - z) < 31) {
      const fl = 1 + 1.6 * clamp(1 - this.flash * 1.8);
      pointLight(engine.shared, 1, x, h + 1, z, 8.5, fl, 0.53 * fl, 0.21 * fl);
      const [wx, wz] = at(29, LINE);
      pointLight(engine.shared, 3, wx, LOW.y + 3, wz, 12, 1.5, 0.83, 0.4);
    }
  }

  reset() {
    this.position = this.direction = this.swing = this.rate = this.hit = this.dwell = this.motor = 0;
    this.flash = 10;
    this.handle.rotation.set(0, YAW, 0);
    this.move();
  }
}
