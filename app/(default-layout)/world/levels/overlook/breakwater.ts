// A row of wave chambers across the reefs west of the jetty. The sea
// comes in through the two arches, squeezes air out through the reliefs
// and runs back out down the middle. Everything is measured from the
// opening, with x towards shore and z into the hill.
import { type Parts, assemble } from '../../engine/approach';
import { Group, Mesh, type Texture, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import { Survey } from '../../engine/cable';
import type { Engine, Interactable } from '../../engine/engine';
import { type GlowBatch, Particles } from '../../engine/fx';
import { hearing } from '../../engine/hearing';
import { type RGB, TAU, rng } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import { ledge } from '../../engine/strata';
import { HALF } from '../../engine/tailrace';
import type { Textures } from '../../engine/textures';
import { Updraft } from '../../engine/thermal';
import { box, line } from './steelwork';
import { SEA, type Tree } from './terrain';

export const OUTLET = new Survey(-123, SEA + 1.65, -310, -0.94, -0.342);
export const QUAY = new Survey(...OUTLET.point(0, 0, -HALF), OUTLET.dx, OUTLET.dz);
const salt: RGB = [0.98, 1, 0.96];
const grey: RGB = [0.67, 0.71, 0.74];
const damp: RGB = [0.32, 0.36, 0.4];
const lead: RGB = [0.21, 0.24, 0.27];
const bronze: RGB = [0.54, 0.32, 0.21];
const rust: RGB = [0.73, 0.26, 0.125];
const yellow: RGB = [0.98, 0.63, 0.23];
const blue: RGB = [0.44, 1.04, 1.26];
const green: RGB = [0.23, 1.03, 0.82];
const honey: RGB = [1.32, 0.76, 0.28];
// The bedrock breaks surface again on the far side of the channel.
// Leave both sluices open from face to face, even below the water.
function reef() {
  const b = new Builder();
  const r = rng(9016);
  let seed = 1269;
  const bed = (u: number, z: number, y: number, w: number, d: number, yaw: number, dip = 0.19) => {
    ledge(b, null, { at: QUAY.point(u, y, z), w, h: y + 3.2, d,
      yaw: QUAY.yaw + yaw, lean: 0.064, dip, footY: SEA - 3.2 }, ++seed);
  };
  // Short, steep steps shelter the crown. The long back disappears
  // into the rock. Split it lengthwise to keep the conduit hollow.
  for (const [u, z, y, w, d, yaw] of [
    [-65, 0, 6, 8, 8, 0.24], [-71, 4, 13, 6, 7, 0.15], [-72, 8, 11, 6, 8, -0.14],
    [-58, 9, 8.3, 5, 6, 0.31], [-68, 13, 7, 8, 9, -0.8],
    [-37, 15, 11, 5.3, 6.63, 0], [-32, 18, 8.1, 5.7, 5.8, 0.7],
    [-11.5, 23, 10.1, 4.1, 7.8, 0.06], [13.71, 24.7, 13, 5.45, 8, -0.1],
    [23, 29, 6, 6.7, 6.8, 0.2], [36, 12, 4.8, 6.1, 7.3, 0.47],
    [-38, 53, 6.4, 7.1, 12.3, 0.22], [-25, 68, 11.6, 7, 9, 0.2],
    // A race outside the wall. Lean into the narrow notch between
    // these two skerries to come back on line for the outer arch.
    [-66, -41, 12.6, 4.4, 7, 0.24], [-74, -46, 3.2, 7.1, 5.4, 0.74],
    [-39, -36, 7.2, 5.71, 4.1, 0.59], [-34, -42, 4.3, 5.3, 7.2, -0.1],
    [-24, -77, 12.68, 4.3, 7.1, -0.84], [-30, -85, 6.4, 4, 5.33, 0.61],
  ]) {
    bed(u, z, y, w, d, yaw);
    for (let j = 0; j < 5; j++) {
      const px = u + (2 * r() - 1) * w, pz = z + (2 * r() - 1) * d;
      if (Math.abs(px) < 11.5 || Math.abs(px + 50) < 8.4) continue;
      const k = 0.29 + r() * 0.53;
      bed(px, pz, y * k, w * k, d * 0.52, yaw + 0.25 * r(), -0.23);
    }
  }
  // Fissures run obliquely to the works. Leave at least a metre
  // between the bottom of the rock and the inside of the vault.
  for (let i = 0; i < 12; i++) {
    const z = 29 + i * 5.84;
    const rise = 0.79 * Math.sin(Math.PI * i / 13) + 0.33 * Math.sin(0.99 * i);
    for (const side of [-1, 1]) {
      const y = 7.6 + 4.12 * r() + 11 * rise;
      bed(side * (13.81 + r()), z, y, 4.37, 6.1, -side * 0.27, -side * 0.47);
      if (i % 3 !== 2 && (side === 1 || i >= 4)) bed(side * (20.1 + r() * 2.98), z, y * 0.55, 6.3, 7.72, -0.26 * side, -side * 0.54);
      if (side === 1 && i > 0) {
        bed(24 + r() * 3, z + 4, 1.16 + r() * 5.3, 6, 4.5, 0.91, -0.41);
      }
    }
    const y = 12.77 + r() * 4.2 + 9 * rise + (i === 6 ? 5 : 0);
    ledge(b, null, { at: QUAY.point((r() - 0.5) * 3.8, y, z + r() * 3), w: 12.85, d: 7.56, h: y - 10.04,
      yaw: QUAY.yaw - 0.31 * r(), dip: (r() - 0.63) * 0.15, lean: 0.034 }, ++seed);
  }
  bed(-4, 111.29, 11.7, 18.7, 9.16, 0.01, 0.21);
  // Narrow uprights along the joint and the wave-cut ledges below.
  for (const [u, z, y] of [[-65, 1, 7], [-71, 10, 13], [-37, 15, 11], [-66, -41, 12], [-37, -37, 7], [-24, -77, 12]]) {
    for (let i = 0; i < 8; i++) {
      const j = (r() - 0.44) * 11;
      const w = 0.7 + 1.75 * r();
      bed(u + j, z + (r() - 0.51) * 13, Math.max(-1.25, y * (0.32 + r()) - Math.abs(j) * 1.68),
        w, 0.61 * w, r() * 0.92, r() * 0.43);
    }
  }
  return b;
}

interface Vent {
  u: number;
  z: number;
  air: Updraft;
  at: Vector3;
  phase: number;
  next: number;
  horn: number;
}

const vent = (u: number, z: number, rise: number, phase: number): Vent => {
  const p = QUAY.point(u, 9.02, z);
  return { u, z, at: new Vector3(...p), air: new Updraft(...p, 6.71, rise, 23.1),
    phase, next: 0, horn: 0 };
};

export class Breakwater {
  readonly root = new Group();
  readonly reflect: Mesh[] = [];
  private mist!: Particles;
  private jets = [vent(25, 3, 92, 0), vent(-35, 3, 121, 3.19)];
  private r = rng(136);
  private bleeder = new Group();
  private held = 0;
  private pos = new Vector3(...QUAY.point(-6.65, 1.16, -5.66));

  constructor(private e: Engine, root: Group, private tex: Textures, stone: Texture, private solid: Solid,
    glows: GlowBatch, stops: Interactable[], parts?: Parts) {
    assemble(parts, this.prepare(root, stone, glows, stops));
  }

  private *prepare(root: Group, stone: Texture, glows: GlowBatch, stops: Interactable[]) {
    const { e, solid } = this;
    const m = new Mesh(reef().build(), psxMaterial(e.shared, { map: stone, vertexColors: true, texFade: [79, 284] }));
    root.add(m);
    solid.add(m);
    this.reflect.push(m);
    this.root.position.set(QUAY.x, QUAY.y, QUAY.z);
    this.root.rotation.y = QUAY.yaw;
    root.add(this.root);
    this.mist = new Particles(e.shared, 183, 'alpha', 37, 1);
    root.add(this.mist.points);
    yield;
    yield* this.works(glows);

    stops.push({ id: 'release', label: 'Blow the reliefs', center: this.pos, walkOnly: true, marker: false,
      reach: 4.7, radius: 0.81, hidden: () => this.held > 0, onClick: () => {
        this.held = 18;
        e.audio.noise({ gain: 0.24, f: [1930, 410], dur: 0.64, type: 'bandpass', q: 2, send: 0.65 });
        for (const a of [0, 0.23, 0.44]) e.audio.tone({ f: [311, 216], type: 'triangle', at: a, dur: 0.123, gain: 0.13, send: 0.58 });
      } });
  }

  // Spruce has taken on the old spoil, but out on the reefs there is
  // only stone. Use the same tree stands as the rest of the coast.
  pines() {
    const trees: Tree[] = [];
    const r = rng(138);
    for (let i = 0; i < 108; i++) {
      const u = (r() - 0.54) * 43, v = 26 + 87 * r();
      const [x, , z] = QUAY.point(u, 0, v);
      const y = this.solid.surface(x, z);
      if (y < QUAY.y + 8.6 || trees.some(p => Math.abs(x - p.x) + Math.abs(z - p.z) < 3.47)) continue;
      const k = 0.72 + r() * 0.27;
      trees.push({ x, z, y: y - 0.29, w: 0.86 + r() * 0.28,
        h: 3.49 + 8.46 * r(), rot: r() * TAU, tint: [k * 0.8, k, k * 0.86] });
    }
    return trees;
  }

  private *works(glows: GlowBatch) {
    const b = new Builder(), d = new Builder(), lit = new Builder();
    const pool: BakedLight[] = [];
    const glow = (x: number, y: number, z: number, c: RGB, s: number) => {
      glows.add(...QUAY.point(x, y, z), s, [c[0] * 0.54, c[1] * 0.54, c[2] * 0.54]);
      pool.push({ pos: [x, y, z], range: 6 + 4 * s, color: c });
    };
    // Two mouths to the sea. The soffits leave nearly ten metres
    // over the water. In a straight dive both sides are clear.
    for (const [u, w] of [[-62, 6], [-35, 10], [-10, 8], [11.5, 11], [25, 16]]) {
      box(b, u, -11, 3, w, 9.5, 13.5, lead, damp);
      box(b, u, -1.5, 3, w, 3.3, 13.5, damp, grey);
      box(b, u, 1.8, 3, w, 7.45, 13.5, grey, salt);
      for (const side of [-1, 1]) {
        const a = u + (w / 2 - 0.81) * side;
        box(b, a, -4, -4.46, 1.63, 13.6, 1.42, damp, salt);
        box(d, a, 0.46, -5.21, 1.63, 0.36, 0.08, side < 0 ? rust : salt);
        for (let i = -3; i <= 4; i++) box(d, a, 2 * i, -5.22, 1.64, 0.09, 0.09, damp);
      }
    }
    for (const x of [-49.5, -22]) {
      const w = x < -30 ? 19 : 16;
      box(b, x, 7.88, 3, w, 1.37, 13.5, damp, salt);
      for (const z of [-3.35, 2.85, 9.4]) {
        for (let i = 0; i < 12; i++) {
          const at = (j: number): V3 => [x - 0.5 * w * Math.cos(j * Math.PI / 12), 2.77 + 4.92 * Math.sin(j * Math.PI / 12), z];
          const a = at(i), v = at(i + 1);
          const A: V3 = [a[0], 7.88, z], V: V3 = [v[0], 7.88, z];
          b.reset().quad(a, A, V, v, [0, 0, 0.44, 1.38], grey, damp, damp, grey);
          b.translate(0, 0, 0.22).quad(v, V, A, a, [0, 0, 0.44, 1.38], grey, damp, damp, grey);
          line(d, a, v, 0.4, salt);
          line(b, a, v, 0.3, grey);
        }
        for (const s of [-1, 1]) box(lit, x + s * (w * 0.5 - 0.32), 2.98, z - 0.1, 0.7, 0.151, 0.52, green);
      }
      glow(x, 6.71, -3.81, blue, 1.19);
      box(lit, x, 6.84, -3.8, 1.56, 0.23, 0.166, blue);
    }
    // The soffit projects just past the pier faces. Salt water
    // stains the gauge at the bottom of every leaf slot.
    for (const x of [-59.34, -39.74, -30.21, -13.69]) {
      box(d, x, -1.12, -5.24, 0.59, 8.94, 0.22, lead, damp);
      for (let i = 0; i < 13; i++) {
        const y = -1.1 + 0.39 * i;
        box(d, x, y, -5.38, i % 4 === 0 ? 0.48 : 0.24, 0.095, 0.11, i > 10 ? rust : salt);
      }
      box(d, x, 6.21, -5.38, 0.072, 1.24, 0.23, salt);
    }
    for (const u of [-49.5, -22]) {
      const span = u === -22 ? 16.8 : 19.8;
      box(d, u, 8.22, -4.06, span, 0.51, 0.72, lead, grey);
      for (const x of [-0.38, -0.19, 0, 0.19, 0.38]) {
        box(d, u + x * span, 8.1, -4.21, 0.28, 1.1, 0.84, bronze);
        box(d, u + x * span, 9.08, -3.76, 0.128, 1.31, 0.129, grey);
      }
      box(d, u, 10.35, -3.76, span, 0.132, 0.131, yellow);
    }

    // A landing, the drain apron and steps down through the tide.
    for (let i = 0; i < 11; i++) {
      const u = -5 + i * 4;
      for (let j = 0; j < 3; j++) {
        const z = -6.5 - j * 3;
        box(b, u, -8, z, 4, 8, 3, damp, grey);
      }
      box(d, u, 0.008, -13.27, 3.92, 0.017, 0.12, i % 2 ? yellow : salt);
      if (i % 3 === 1) for (const x of [-1, 1]) {
        const p = u + x * 0.43;
        box(d, p, -2.37, -14.1, 0.19, 3.02, 0.28, lead);
        box(d, p, 0.29, -14.1, 0.35, 0.17, 0.34, bronze);
      }
    }
    for (let j = 0; j < 19; j++) {
      const z = -14.22 - j * 0.491;
      box(b, 0, -6.2, z, 12, 6.2 - (j + 1) * 0.192, 0.51, damp, grey);
      for (const side of [-1, 1]) box(d, 5.94 * side, -6, z, 0.19, 6.143 - 0.177 * j, 0.51, bronze);
    }
    box(b, 19.5, -6, -4.375, 27, 6, 1.25, grey);
    box(b, 0, -6, -2.5, 12, 6, 5, grey);
    for (const s of [-1, 1]) {
      box(b, 5.55 * s, 0, -2.5, 0.97, 8.31, 5.2, grey, salt);
      for (const z of [-4.78, -2.62, -0.6]) {
        box(lit, s * 4.93, 2.55, z, 0.17, 0.69, 0.52, blue);
        pool.push({ pos: [s * 4.25, 2.71, z], color: blue, range: 6.2 });
      }
      box(d, s * 5.24, 0.36, -5.28, 0.22, 6.22, 0.41, yellow);
      box(d, s * 5.75, 4.6, -5.34, 1.01, 1.61, 0.17, lead);
      for (let i = 0; i < 4; i++) box(lit, 5.78 * s, 4.73 + i * 0.34, -5.49, 0.71, 0.13, 0.21, blue);
      glow(5.78 * s, 5.32, -5.91, blue, 2.08);
    }
    box(b, 0, 6.66, -2.48, 12.1, 2.59, 5.07, damp, grey);
    box(b, 0, 7.52, 4.8, 12.1, 1.73, 9.61, grey);
    for (let i = 0; i < 6; i++) box(d, 0, 6.65 + i * 0.24, -5.22, 10, 0.204, 0.27, lead, grey);
    for (const x of [19.9, 27.1, 36]) {
      // Mooring lamps.
      box(d, x, 0, -5.46, 0.16, 3.81, 0.16, bronze);
      box(d, x, 3.66, -5.46, 0.77, 0.14, 0.77, lead);
      box(lit, x, 3.32, -5.46, 0.32, 0.34, 0.32, honey);
      glow(x, 3.47, -5.51, honey, 1.08);
    }
    yield;
    this.gangway(b, d, lit, glow);
    this.reliefs(d, lit, glow);
    for (const [part, map] of [[b, this.tex.concrete], [d, this.tex.metal], [lit, this.tex.white]] as const) {
      if (part !== lit) part.bake(pool);
      const m = new Mesh(part.build(), psxMaterial(this.e.shared, {
        map, vertexColors: true, baked: part !== lit, lit: part !== lit, texFade: [52, 198],
      }));
      this.root.add(m);
      if (part === b) this.solid.add(m);
      this.reflect.push(m);
    }
  }

  private gangway(b: Builder, d: Builder, lit: Builder, glow: Lamp) {
    // Trestle on paired bearing piles. One rail drops away at the
    // seaward end so the same place can be reached from a launch.
    for (let i = 0; i < 13; i++) {
      const u = 37 + i * 4;
      box(b, u + 2, -0.37, -10.2, 4, 0.37, 4.12, grey);
      box(d, u, -0.7, -10.2, 0.43, 0.34, 4.26, lead);
      for (const s of [-1, 1]) {
        const z = -10.2 + s * 1.96;
        box(b, u, -5.5, z, 0.44, 5, 0.47, damp);
        if (s < 0 && i < 3) continue;
        box(d, u, 0, z, 0.09, 1.07, 0.09, bronze);
        box(d, u + 2, 1.05, z, 4, 0.09, 0.09, grey);
        box(d, u + 2, 0.39, z, 4, 0.06, 0.06, bronze);
      }
      if (i % 3 === 1) {
        box(lit, u, 1.07, -8.24, 0.26, 0.24, 0.26, honey);
        glow(u, 1.3, -8.26, honey, 0.88);
      }
    }
    // Stair from the unloading stage to the crown of the wall.
    const step = 9.25 / 46;
    for (let i = 0; i < 46; i++) {
      const u = 24.7 - 0.38 * i;
      box(b, u, 0, -6.92, 0.38, step * (i + 1), 2.45, damp, salt);
      if (i % 5 === 0) box(d, u, step * i, -8.087, 0.074, 1.21, 0.073, yellow);
    }
    line(d, [24.7, 1.19, -8.087], [7.6, 10.24, -8.087], 0.083, grey);
    box(b, 5.94, 8.74, -5.8, 3.03, 0.51, 4.7, grey);
    box(b, 7.83, 8.74, -4.69, 3.11, 0.51, 2.24, grey);
    for (let i = -10; i <= 5; i++) {
      const x = i * 6;
      box(d, x, 9.25, 9.52, 0.093, 1.11, 0.093, bronze);
      if (i === 5) continue;
      for (const h of [9.71, 10.31]) box(d, x + 3, h, 9.52, 6, 0.086, 0.08, grey);
    }
  }

  private reliefs(d: Builder, lit: Builder, glow: Lamp) {
    for (const { u, z } of this.jets) {
      // Circular grates at deck level. Each pair of pipes has a
      // compensating bend before the expansion joint.
      d.reset().translate(u, 9.24, z).prism(4.21, 4.26, 0.061, 24, { color: lead, capTop: true });
      for (let i = -12; i <= 12; i++) {
        const x = i * 0.32;
        const h = Math.sqrt(4.1 * 4.1 - x * x);
        box(d, u + x, 9.301, z, 0.143, 0.069, 2 * h, grey, salt);
      }
      for (let j = 0; j < 24; j++) {
        const yaw = j * TAU / 24;
        d.reset().translate(u, 9.27, z).rotateY(yaw).translate(4.18, 0, 0).box(0.29, 0.17, 1.16, j % 4 === 1 ? yellow : bronze);
        if (j % 4 !== 0) continue;
        lit.reset().translate(u, 9.36, z).rotateY(yaw).translate(4.19, 0, 0).box(0.31, 0.11, 0.17, green);
      }
      glow(u, 9.84, z, green, 1.19);
      for (const side of [-1, 1]) {
        const x = u + side * 3.7;
        for (const k of [0, 0.51]) {
          const y = 9.65 + k;
          box(d, x, y, 7.98, 7.4, 0.38, 0.38, lead);
          box(d, x + side * 3.7, 9.25, 7.98, 0.38, y - 8.88, 0.38, grey);
          box(d, x, y - 0.077, 7.98, 0.21, 0.55, 0.54, rust);
        }
      }
    }
    box(d, -6.65, 0, -5.36, 1.05, 2.08, 0.48, lead);
    box(d, -6.65, 0.16, -5.61, 0.89, 1.86, 0.08, grey);
    box(lit, -6.65, 1.8, -5.663, 0.38, 0.081, 0.063, green);
    const hand = new Builder().helm(0.42, yellow, 0.076);
    this.bleeder.position.set(-6.65, 1.16, -5.78);
    const wheel = new Mesh(hand.build(), psxMaterial(this.e.shared, { map: this.tex.metal, lit: false, vertexColors: true }));
    this.bleeder.add(wheel);
    this.root.add(this.bleeder);
  }

  private pressure(j: Vent) {
    // A passing wave compresses the air first in one well, then the
    // next. Venting both bypasses the turbine for several swells.
    return this.held > 0 ? 1.82 : 0.86 + 0.37 * Math.sin(this.e.time * 0.96 + j.phase);
  }

  air(x: number, y: number, z: number) {
    const [a, b] = this.jets;
    return Math.max(a.air.at(x, y, z) * this.pressure(a), b.air.at(x, y, z) * this.pressure(b));
  }

  update(dt: number) {
    const { camera, audio, time } = this.e;
    this.held = Math.max(0, this.held - dt);
    this.bleeder.rotation.z = Math.min(1, this.held, (18 - this.held) * 1.83) * 5.8;
    this.mist.points.visible = camera.position.distanceToSquared(this.pos) < 280 ** 2;
    if (!this.mist.points.visible) return;
    const r = this.r;
    for (const j of this.jets) {
      const k = this.pressure(j);
      const n = Math.floor(j.next += k * 23 * dt);
      j.next -= n;
      for (let i = 0; i < n; i++) {
        const a = TAU * r(), radius = 3.91 * Math.sqrt(r());
        const drop = i % 2 === 0 && r() > 0.47;
        this.mist.spawn({
          x: j.at.x + Math.cos(a) * radius, y: j.at.y + 0.32, z: j.at.z + Math.sin(a) * radius,
          vx: 4 * (r() - 0.46), vy: (10 + 7 * r()) * k, vz: 4 * (r() - 0.44),
          size: drop ? 0.11 : 1.37 + 2 * r(), grow: drop ? 0.8 : 3.1, alpha: drop ? 0.57 : 0.13,
          color: drop ? salt : [0.42, 0.64, 0.71], fade: [0.294, 0.42, 0.57],
          life: drop ? 0.9 : 1.4 + 0.67 * r(), gravity: drop ? 13 : 1.74, drag: drop ? 0 : 0.51, wander: 0.63,
        });
      }
      if (audio.running && (j.horn -= dt) <= 0) {
        j.horn = 0.269;
        const v = hearing(camera, j.at, 21);
        if (v.gain < 0.012) continue;
        audio.noise({ gain: v.gain * 0.133 * k, pan: v.pan, f: 431 + k * 526, q: 1.22, dur: 0.69, attack: 0.24, send: 0.46 });
        if (k > 1.031) {
          const note = j.u > 0 ? 73.41 : 98;
          audio.tone({ f: [note * 0.997, note], type: 'sawtooth', lp: 282, gain: v.gain * 0.049 * (k - 1), pan: v.pan,
            dur: 0.89, attack: 0.36, send: 0.69 });
        }
      }
    }
    this.mist.update(dt, time);
  }
}

type Lamp = (x: number, y: number, z: number, c: RGB, s: number) => void;
