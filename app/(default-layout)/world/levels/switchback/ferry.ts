// THE CHAIN FERRY
// Before the bridge, a flat-bottomed punt wound itself across on a chain.
// It's up on chocks for the winter. The river's frozen solid around the
// mooring booms, but not around the three big timber fenders between them.
import { Group, Mesh } from 'three';
import { pointLight } from '../../engine/atmos';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { GlowBatch } from '../../engine/fx';
import { type RGB, TAU, clamp, rad, rng } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import { Batch, Frame, type Mats } from './make';
import { D, N, at, nOf, tOf } from './terrain';
import { ICE_Y } from './town';

const [X, Z] = at(295, 2406);
const F = new Frame(X, ICE_Y, Z, Math.atan2(-N[0], -N[1])); // x along the river, z toward town
const HALF = 30;
const NEAR = 18;
const R = 1.66;
const TOP = 0.48;
const RUBBER: RGB = [0.09, 0.12, 0.16];
const OIL: RGB = [0.16, 0.26, 0.33];
const IRON: RGB = [0.41, 0.47, 0.56];
const IVORY: RGB = [1.02, 1.02, 0.9];
const RUST: RGB = [0.71, 0.25, 0.16];
const SNOW: RGB = [1.03, 1.08, 1.17];
const WOOD: RGB = [0.72, 0.53, 0.35];
const GOLD: RGB = [1.2, 0.74, 0.16];
const SODIUM: RGB = [1.94, 0.99, 0.43];
const GREEN: RGB = [0.39, 1.39, 1.26];
const COLD: RGB = [0.43, 0.87, 1.58];

const vector = (x: number, y: number, z: number): V3 => {
  const p = F.pt(x, y, z);
  return [p.x, p.y, p.z];
};
const put = (b: Builder, x: number, y: number, z: number) => F.at(b).translate(x, y, z);

interface Float {
  deck: Deck;
  x: number; z: number;
  vx: number; vz: number;
  yaw: number; spin: number;
  light: number;
  note: number;
  flash: number;
  hiss: number;
}
const START = [[17, 9], [-6, 0], [-14, -9]];

export class Ferry {
  private root = new Group();
  private lights: GlowBatch;
  private floats: Float[] = [];
  private pulse = 20;
  private colors: { id: number; x: number; z: number; color: RGB }[] = [];
  private origin = { x: 0, z: 0 };
  private rand = rng(256);
  private quiet = 0;

  constructor(private c: Ctx, mats: Mats) {
    c.root.add(this.root);
    this.lights = new GlowBatch(c.engine.shared, 96);
    this.root.add(this.lights.mesh);
    const k = new Batch(mats);
    this.boat(k);
    this.staging(k);
    this.booms(k);
    this.ice();
    k.finish(this.root, c.ground);
    const colors = [SODIUM, GREEN, COLD];
    const shape = new DeckShape();
    for (let i = 0; i < 12; i++) {
      const p = (n: number): V3 => [Math.cos(n * TAU / 12) * R, TOP, Math.sin(n * TAU / 12) * R];
      shape.face([0, TOP, 0], p(i), p(i + 1), [0, TOP, 0]);
    }
    const disc = shape.build();
    for (let i = 0; i < colors.length; i++) {
      const color = colors[i];
      // A tyre, two bands of paint, a round of boards with the old towing eye let into it.
      const b = new Builder();
      b.prism(1.45, R, 0.19, 12, { color: RUBBER });
      b.translate(0, 0.19, 0).prism(R, R, 0.18, 12, { color: RUBBER });
      b.translate(0, 0.18, 0).prism(R, 1.52, 0.11, 12, { color, capTop: true, colorTop: WOOD });
      for (let j = 0; j < 12; j++) {
        const start = () => b.reset().rotateY(j * TAU / 12);
        start().translate(1.595, 0.22, 0).box(0.034, 0.093, 0.76, color);
        start().translate(1.39, TOP, 0).box(0.116, 0.04, 0.56, j % 2 ? color : IVORY);
      }
      for (let z = -1.12; z < 1.2; z += 0.32) b.reset().translate(0, TOP, z).box(2 * Math.sqrt(1.7 - z * z), 0.01, 0.019, OIL);
      b.reset().translate(0, TOP, 0).prism(0.44, 0.44, 0.035, 10, { color: IRON, colorTop: color, capTop: true });
      b.translate(0, 0.037, 0).prism(0.26, 0.26, 0.012, 10, { color: OIL, capTop: true });
      b.bake([{ pos: [1.2, 2, 0], color, range: 6 }]);
      const mesh = new Mesh(b.build(), mats.panel);
      this.root.add(mesh);
      const deck = new Deck(mesh, disc);
      this.floats.push({ deck, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, light: this.lights.add(X, ICE_Y, Z, 1.2, color), flash: 0, hiss: 0, note: [2, 7, 14][i] });
    }
    this.reset();
  }

  private lamp(k: Batch, x: number, y: number, z: number, color: RGB, size: number, range = 0) {
    const p = F.pt(x, y, z);
    this.colors.push({ id: this.lights.add(p.x, p.y, p.z, size, color), x, z, color });
    if (range) k.light(p, color, range);
  }

  private boat(k: Batch) {
    // On the far bank, one end of the hull still on the greased ways. A little
    // wheelhouse and the two great horns in which the chain used to run.
    const m = k.on('panel'), w = k.on('wood'), s = k.on('snow'), l = k.on('glow');
    const place = (b: Builder, x: number, y: number, z: number) => put(b, x - 9, y, z - 26);
    for (const x of [-6, -2, 2, 6]) {
      for (const b of [w, k.col]) place(b, x, -2.5, 0).box(0.63, 3.35, 7.6, WOOD);
    }
    place(m, 0, 0.79, 0).box(16, 0.7, 5, OIL, RUST);
    place(m, 0, 1.49, 0).box(16, 0.85, 5.48, RUST, RUST);
    place(m, 0, 2.03, 0).box(16.08, 0.18, 5.56, IVORY);
    place(s, 0, 2.34, 0).box(16.21, 0.16, 5.65, SNOW);
    place(k.col, 0, 0.75, 0).box(16, 1.75, 5.56);
    for (const e of [-1, 1]) {
      const r = (b: Builder) => place(b, e * 8, 2.39, 0).rotateZ(e * 0.24).translate(e * 1.53, -0.25, 0);
      r(m).box(3.25, 0.26, 4.7, IRON);
      r(s).translate(0, 0.26, 0).box(3.25, 0.1, 4.67, SNOW);
      r(k.col).box(3.25, 0.36, 4.7);
      for (const z of [-2.41, 2.41]) {
        place(m, e * 7.23, 2.32, z).box(0.31, 1.02, 0.37, GOLD);
        place(m, e * 7.23, 3.23, z).box(0.63, 0.26, 0.56, GOLD);
        place(l, e * 7.23, 3.49, z).box(0.25, 0.22, 0.3, e < 0 ? GREEN : SODIUM);
      }
      this.lamp(k, e * 7.23 - 9, 3.58, -23.44, e < 0 ? GREEN : SODIUM, 0.95, 8);
      for (let j = 0; j < 5; j++) {
        const x = j * 3 - 6;
        place(m, x, 1.8, e * 2.85).helm(0.43, RUBBER, 0.18);
        place(m, x, 2.2, e * 2.83).box(0.09, 0.54, 0.1, WOOD);
      }
    }
    place(m, -1, 2.5, -0.18).box(5.2, 1.22, 3.1, OIL, IRON);
    place(l, -1, 3.72, -0.18).box(5.13, 1.15, 3.04, [1.48, 0.78, 0.3]);
    place(k.col, -1, 2.5, -0.18).box(5.2, 2.42, 3.1);
    for (const z of [-1.75, 1.4]) {
      for (let i = 0; i <= 5; i++) place(m, -3.57 + i * 1.022, 3.69, z).box(0.15, 1.25, 0.15, IRON);
      place(m, -1, 3.65, z).box(5.36, 0.1, 0.15, IVORY);
    }
    place(m, -1, 4.87, -0.18).box(5.88, 0.24, 3.7, OIL);
    place(s, -1, 5.11, -0.18).box(5.91, 0.21, 3.74, SNOW);
    place(k.col, -1, 4.87, -0.18).box(5.88, 0.45, 3.7);
    this.lamp(k, -10, 4.19, -24.15, SODIUM, 2.85, 10);
    place(m, -4.98, 2.5, -0.4).prism(0.55, 0.46, 3.85, 8, { color: OIL });
    for (const y of [5.24, 5.76]) place(m, -4.98, y, -0.4).prism(0.51, 0.51, 0.23, 8, { color: RUST });
    place(m, -4.98, 6.33, -0.4).prism(0.58, 0.56, 0.18, 8, { color: IRON, capTop: true });
    place(m, 2.25, 2.47, -0.42).prism(0.13, 0.07, 7.3, 7, { color: GOLD });
    place(m, 2.25, 8.63, -0.42).box(0.16, 0.12, 3.2, IVORY);
    place(l, 2.25, 9.77, -0.42).box(0.19, 0.24, 0.22, GREEN);
    this.lamp(k, -6.75, 9.95, -26.42, GREEN, 1);
    for (const x of [-7.9, 7.9]) bar(m, vector(-6.75, 9, -26.42), vector(x - 9, 2.52, -26.42), 0.04, OIL);
    // The gangway from the ice.
    for (const b of [w, k.col]) place(b, 3.9, 2.49, 2.66).rotateX(0.48).translate(0, -0.19, 2.86).box(2.25, 0.19, 5.76, WOOD);
  }

  private staging(k: Batch) {
    const w = k.on('wood'), m = k.on('panel'), s = k.on('snow'), l = k.on('glow');
    // The old slip and the capstan. Its near end is level with the river street.
    const slip = [vector(14, -1.56, 52), vector(21, -1.56, 52), vector(21, 0.08, 23), vector(14, 0.08, 23)];
    for (const b of [k.on('road'), k.col]) b.reset().quad(slip[0], slip[1], slip[2], slip[3], [0, 0, 2, 9], [0.5, 0.56, 0.69]);
    for (const side of [-1, 1]) {
      const x = 17.5 + side * 3.5;
      const foot = 17.5 + side * 5.7;
      for (const b of [s, k.col]) {
        const a = vector(x, -1.56, 52), c = vector(x, 0.08, 23), d = vector(foot, -0.45, 23), e = vector(foot, -1.79, 52);
        if (side < 0) b.reset().quad(a, c, d, e, [0, 0, 6, 1], SNOW);
        else b.reset().quad(e, d, c, a, [0, 0, 6, 1], SNOW);
      }
    }
    for (const x of [14, 21]) {
      bar(w, vector(x, -1.61, 52), vector(x, 0.04, 23), 0.19, WOOD);
      for (const z of [26, 36, 47]) {
        const y = (52 - z) / 29 * 1.64 - 1.56;
        put(m, x, y - 0.7, z).box(0.13, 1.54, 0.13, RUST);
        put(l, x, y + 0.84, z).box(0.14, 0.22, 0.14, GREEN);
        this.lamp(k, x, y + 1, z, GREEN, 0.58, 5);
      }
    }
    for (const b of [w, k.col]) put(b, 5, -1.8, 25).box(15.6, 2.66, 7, WOOD);
    for (let i = 0; i < 15; i++) put(w, -2 + i, 0.86, 25).box(0.97, 0.045, 7, [0.91, 0.71, 0.57], WOOD, 0.78);
    for (const x of [-2.8, 12.8]) {
      for (const z of [22, 28]) {
        put(m, x, -0.48, z).prism(0.24, 0.24, 2.02, 7, { color: OIL, capTop: true });
        put(s, x, 1.54, z).prism(0.27, 0.21, 0.12, 7, { color: SNOW, capTop: true });
      }
    }
    // The retired chain drum and diagonal loading boom.
    for (const b of [m, k.col]) put(b, 6, 0.9, 24.42).box(4.21, 0.94, 2.68, IRON);
    put(m, 6, 1.84, 24.42).prism(1.14, 0.81, 1.37, 10, { color: GOLD, capTop: true });
    put(m, 6, 1.9, 24.42).prism(1.18, 1.19, 0.16, 10, { color: OIL });
    for (const x of [4.9, 7.1]) {
      put(m, x, 1.84, 24.42).box(0.36, 2.2, 0.35, RUST);
      for (const z of [24.02, 24.64]) bar(m, vector(x, 2.86, z), vector(x, 8.86, z - 6.66), 0.19, GOLD);
      for (let j = 0; j < 7; j++) bar(m, vector(x, 2.86 + 0.85 * j, (j % 2 ? 24.02 : 24.64) - 0.95 * j), vector(x, 3.71 + 0.85 * j, (j % 2 ? 24.64 : 24.02) - 0.95 * (j + 1)), 0.07, OIL);
      bar(m, vector(x, 3.05, 25.7), vector(x, 8.83, 17.9), 0.057, OIL);
    }
    put(m, 6, 8.66, 17.72).box(3.02, 0.38, 1.18, GOLD);
    put(k.col, 6, 8.66, 17.72).box(3.02, 0.38, 1.18);
    put(l, 6, 8.52, 17.72).box(2.56, 0.16, 0.73, SODIUM);
    this.lamp(k, 6, 8.33, 17.72, SODIUM, 1.79, 15);
    bar(m, vector(6, 8.6, 17.55), vector(6, 5.27, 17.55), 0.057, OIL);
    for (let i = 0; i < 12; i++) put(m, 6, 4.6, 17.55).rotateZ(i * TAU / 12).translate(0.77, -0.22, 0).box(0.18, 0.45, 0.19, GOLD);
    for (let i = 0; i < 3; i++) put(l, 6, 4.6, 17.55).rotateZ(i * TAU / 3).translate(0.12, 0.21, 0).rotateZ(0.55).box(0.12, 0.36, 0.14, GREEN);
    this.lamp(k, 6, 4.74, 17.55, GREEN, 0.87, 7);
    // The boards are open to the sky. A rail along the road side of the drum.
    for (let j = 0; j < 7; j++) put(m, -2.19 + j * 2.34, 0.91, 27.95).box(0.08, 1.04, 0.08, GOLD);
    for (const y of [1.67, 1.96]) put(m, 4.81, y, 27.95).box(14.16, 0.069, 0.08, GOLD);
  }

  private booms(k: Batch) {
    const m = k.on('panel'), w = k.on('wood'), l = k.on('glow');
    for (const sign of [-1, 1]) {
      // Ice booms: a line of low logs, just high enough to turn one of the fenders.
      for (let i = 0; i < 10; i++) {
        const x = -HALF + 3 + i * 6;
        put(w, x, 0, sign * NEAR).box(5.96, 0.22, 0.35, WOOD, IVORY);
        put(k.col, x, 0, sign * NEAR).box(6, 0.22, 0.35);
        put(m, x + 2.8, 0, sign * NEAR).box(0.32, 0.24, 0.39, IRON);
        put(l, x + 2.8, 0.24, sign * NEAR).box(0.25, 0.08, 0.21, GREEN);
        this.lamp(k, x + 2.8, 0.36, sign * NEAR, GREEN, 0.47);
      }
      for (let i = 0; i < 6; i++) {
        const z = -NEAR + 3 + i * 6;
        put(w, sign * HALF, 0, z).box(0.35, 0.22, 5.96, WOOD, IVORY);
        put(k.col, sign * HALF, 0, z).box(0.35, 0.22, 6);
        put(m, sign * HALF, 0, z + 2.8).box(0.39, 0.24, 0.32, IRON);
        put(l, sign * HALF, 0.24, z + 2.8).box(0.21, 0.08, 0.25, SODIUM);
        this.lamp(k, sign * HALF, 0.36, z + 2.8, SODIUM, 0.47);
      }
      // A string of lamps is still lit over the old way across.
      const x = sign * 27;
      for (const z of [-20.5, 20.5]) {
        for (const b of [w, k.col]) put(b, x, -1.2, z).box(0.34, 8.52, 0.34, OIL, WOOD);
        put(m, x, 6.89, z).box(1.22, 0.31, 0.23, IRON);
        put(m, x, 1.25, z).box(0.39, 0.5, 0.39, GOLD);
      }
      const height = (z: number) => 5.15 + 1.87 * (z / 20.5) ** 2;
      for (let i = 0; i < 10; i++) {
        const z = -20.5 + i * 4.1, u = z + 4.1;
        bar(m, vector(x, height(z), z), vector(x, height(u), u), 0.047, OIL);
        put(m, x, height(u) - 0.11, u).box(0.33, 0.13, 0.35, IRON);
        put(l, x, height(u) - 0.41, u).prism(0.12, 0.16, 0.3, 6, { color: SODIUM, capBottom: true });
        this.lamp(k, x, height(u) - 0.32, u, SODIUM, 0.82, 11);
      }
    }
  }

  /** Sodium and sea glass broken into little shards of light under the surface. */
  private ice() {
    const b = new Builder();
    const black: RGB = [0, 0, 0];
    const shine = (x: number, z: number, w: number, d: number, color: RGB, scale: number) => {
      const c: RGB = [color[0] * scale, color[1] * scale, color[2] * scale];
      const pt = (t: number): V3 => vector(x + w * Math.cos(t), 0.054, z + d * Math.sin(t));
      for (let i = 0; i < 8; i++) b.tri(vector(x, 0.054, z), pt((i + 1) * TAU / 8), pt(i * TAU / 8), [0, 0], [0.5, 1], [1, 0], c, black, black);
    };
    for (const { x, z, color } of this.colors) {
      if (Math.abs(z) > 23) continue;
      const high = Math.abs(x) === 27 || x === 6;
      shine(x, z, high ? 6.7 : 2.6, high ? 6.4 : 2.1, color, high ? 0.103 : 0.16);
      for (let j = 0; j < 4; j++) shine(x + this.rand() * 1.6 - 0.8, z + this.rand() * 2 - 1, 0.34 + this.rand(), 0.07, color, 0.18);
    }
    shine(-10, -21, 9, 6.2, SODIUM, 0.24);
    shine(6, 15.8, 6.5, 6, GREEN, 0.12);
    const m = new Mesh(b.build(), psxMaterial(this.c.engine.shared, { map: this.c.tex.white, vertexColors: true, lit: false, blend: 'add' }));
    m.renderOrder = 9;
    this.root.add(m);
  }

  private place(f: Float) {
    const p = F.pt(f.x, 0, f.z);
    f.deck.object.position.set(p.x, p.y, p.z);
    f.deck.object.rotation.y = F.yaw + f.yaw;
    this.lights.setPos(f.light, p.x, p.y + TOP + 0.07, p.z);
  }

  reset() {
    this.floats.forEach((f, i) => {
      Object.assign(f, { x: START[i][0], z: START[i][1], vx: 0, vz: 0, yaw: 0, spin: 0, flash: 0, hiss: 0 });
      this.place(f);
    });
    this.pulse = 20;
    for (const { id, color } of this.colors) this.lights.setColor(id, ...color);
  }

  get decks() {
    return this.floats.map((f) => f.deck);
  }

  /** Collisions happen in river coordinates. Move each deck before the walker. */
  before(dt: number) {
    if (!this.root.visible || dt <= 0) return;
    this.quiet -= dt;
    this.pulse += dt;
    const n = Math.ceil(dt * 60);
    for (let i = 0; i < n; i++) this.slide(dt / n);
    for (const f of this.floats) {
      this.place(f);
      const speed = Math.hypot(f.vx, f.vz);
      if (speed > 2 && (f.hiss -= dt) <= 0) {
        f.hiss = 0.085;
        const p = F.pt(f.x, 0.16, f.z);
        this.c.puffs.spawn({ x: p.x, y: p.y, z: p.z, vy: 0.42, life: 0.62, size: 0.3, grow: 3, color: SNOW, alpha: 0.25 });
      }
    }
  }

  private slide(h: number) {
    const drag = Math.exp(-0.34 * h);
    const floats = this.floats;
    for (let i = 0; i < floats.length; i++) {
      const f = floats[i];
      f.x += (f.vx *= drag) * h;
      f.z += (f.vz *= drag) * h;
      f.yaw += (f.spin *= drag) * h;
      f.flash = Math.max(0, f.flash - h * 2);
      if (Math.abs(f.x) > HALF - R - 0.14) {
        f.x = Math.sign(f.x) * (HALF - R - 0.14);
        if (f.vx * f.x > 0) this.strike(f, Math.abs(f.vx));
        f.vx = -Math.sign(f.x) * Math.abs(f.vx) * 0.87;
      }
      if (Math.abs(f.z) > NEAR - R - 0.14) {
        f.z = Math.sign(f.z) * (NEAR - R - 0.14);
        if (f.vz * f.z > 0) this.strike(f, Math.abs(f.vz));
        f.vz = -Math.sign(f.z) * Math.abs(f.vz) * 0.87;
      }
      for (let j = 0; j < i; j++) {
        const g = floats[j];
        const x = f.x - g.x, z = f.z - g.z, d = Math.hypot(x, z);
        if (d >= R * 2 || d < 1e-5) continue;
        const nx = x / d, nz = z / d;
        const impulse = ((g.vx - f.vx) * nx + (g.vz - f.vz) * nz) * 0.94;
        const out = (R * 2 - d) / 2;
        f.x += nx * out;
        g.x -= nx * out;
        f.z += nz * out;
        g.z -= nz * out;
        if (impulse <= 0) continue;
        f.vx += impulse * nx;
        g.vx -= impulse * nx;
        f.vz += impulse * nz;
        g.vz -= impulse * nz;
        f.spin = -g.spin * 0.7;
        this.strike(f, impulse);
      }
    }
  }

  private strike(f: Float, force: number) {
    if (force < 1.5) return;
    f.flash = 1;
    this.pulse = 0;
    this.origin.x = f.x;
    this.origin.z = f.z;
    const p = F.pt(f.x, TOP, f.z);
    const r = this.rand;
    for (let i = 0; i < 8; i++) this.c.puffs.spawn({ x: p.x, y: p.y, z: p.z, vx: r() * 8 - 4, vy: 1 + r() * 4, vz: r() * 8 - 4, gravity: 8, life: 0.46, color: [0.71, 1.35, 1.81], size: 0.14, grow: 0.3, alpha: 0.85 });
    const e = this.c.engine;
    const gain = clamp(1 - e.camera.position.distanceTo(f.deck.object.position) / 95) ** 2;
    if (gain < 0.015 || this.quiet > 0) return;
    this.quiet = 0.05;
    const a = e.audio;
    a.tone({ type: 'sine', f: [172, 60], dur: 0.17, gain: 0.18 * gain, send: 0.24 });
    a.noise({ type: 'bandpass', f: [1900, 240], q: 1.3, dur: 0.11, gain: 0.14 * gain });
    a.tone({ type: 'square', f: a.hz(f.note, 1), lp: 1320, dur: 0.069, at: 0.02, gain: 0.046 * gain, send: 0.4 });
    a.chime(f.note + 7, { at: 0.105, gain: 0.08 * gain, decay: 2.1 });
  }

  tick(pl: Player, v: Vehicle | null) {
    if (!this.root.visible) return;
    if (!v && !pl.flying) this.shove(pl);
    if (v) this.shove(v);
    const truck = this.c.drive.vehicle;
    if (truck !== v && this.c.drive.away) this.shove(truck);
  }

  private shove(body: Player | Vehicle) {
    if (Math.abs(body.y - ICE_Y) > 1) return;
    const [x, z] = F.local(body.x, body.z);
    const car = 'heading' in body;
    const vx = tOf(body.vx, body.vz), vz = -nOf(body.vx, body.vz);
    for (const f of this.floats) {
      const dx = f.x - x, dz = f.z - z;
      const d = Math.hypot(dx, dz);
      if (d > R + (car ? 1.32 : 0.29)) continue;
      if (!car && body.y >= ICE_Y + 0.27) {
        // Stamping on a fender sends it skating the way you're looking.
        if (body.landed > 3 && f.deck.floor(body.x, body.z) > ICE_Y) {
          const a = rad(body.yaw - 14);
          const kick = Math.min(body.landed + 3, 19);
          f.vx += Math.sin(a) * kick;
          f.vz -= Math.cos(a) * kick;
          f.spin *= 0.28;
          this.strike(f, kick);
        }
        continue;
      }
      if (d < 1e-5) continue;
      const nx = dx / d, nz = dz / d;
      const approach = (vx - f.vx) * nx + (vz - f.vz) * nz;
      if (approach <= 0.2) continue;
      const impulse = Math.min(44, approach * (car ? 1.55 : 1.12));
      f.vx += nx * impulse;
      f.vz += nz * impulse;
      f.spin = clamp((vx * nz - vz * nx) * 0.23, -2, 2);
      if (car) body.slow(0.92);
      else {
        body.vx -= (nx * D[0] - nz * N[0]) * approach * 0.35;
        body.vz -= (nx * D[1] - nz * N[1]) * approach * 0.35;
      }
      this.strike(f, impulse);
    }
  }

  update() {
    const e = this.c.engine;
    const p = e.camera.position;
    this.root.visible = Math.hypot(p.x - X, p.z - Z) < 480;
    if (!this.root.visible) return;
    if (this.pulse < 3) {
      for (const q of this.colors) {
        const dt = this.pulse - Math.hypot(this.origin.x - q.x, this.origin.z - q.z) / 32;
        const k = clamp(1 - Math.abs(dt) * 4);
        const c = q.color;
        this.lights.setColor(q.id, c[0] + 0.44 * k, c[1] + 1.55 * k, c[2] + 2 * k);
      }
    }
    for (const f of this.floats) {
      const v = f.flash;
      const color = f.note === 2 ? SODIUM : f.note === 7 ? GREEN : COLD;
      this.lights.setColor(f.light, color[0] * 0.36 + v * 0.7, color[1] * 0.36 + v * 1.6, color[2] * 0.36 + v * 2.3);
      if (v > 0) {
        const at = f.deck.object.position;
        pointLight(e.shared, 1, at.x, ICE_Y + 1, at.z, 7, 0.3 * v, 1.63 * v, 2.27 * v);
      }
    }
    this.lights.commit();
  }
}

/** Nothing on the river is built for the view from the bend. */
export const nearFerry = (p: { x: number; z: number }) => Math.hypot(p.x - X, p.z - Z) < 460;
