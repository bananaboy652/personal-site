// The other side of the tor. A listening bowl, and the little maintenance
// cradle on the wire that disappears into the cloud.
import { Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import type { Engine, Interactable } from '../../engine/engine';
import { type RGB, TAU, clamp, lerp, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { AMBER, BRASS, ICE, INK, IRON, MILK, Works, beam } from '../../engine/works';
import type { Land } from './land';

const X = 14, TOP = 24, BOTTOM = 359;
const RED: RGB = [1.5, 0.31, 0.19];
const GREY: RGB = [0.74, 0.83, 0.89];
const LIME: RGB = [0.81, 0.97, 0.65];
const RUN = 17;
const CABLE = [[TOP, 0.2], [62, -5], [145, -32], [221, -58], [302, -89], [BOTTOM, -120.75]];

function rideY(z: number) {
  let i = 0;
  while (i + 2 < CABLE.length && z > CABLE[i + 1][0]) i++;
  const [a, h] = CABLE[i], [b, k] = CABLE[i + 1];
  const t = clamp((z - a) / (b - a));
  return lerp(h, k, t) - 0.071 * (b - a) * t * (1 - t);
}

function boardwalk(w: Works, from: V3, to: V3, width: number, posts = true) {
  const [x, y, z] = from;
  const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z;
  const yaw = Math.atan2(dx, dz), d = Math.hypot(dx, dz);
  const n = Math.ceil(d / 0.36);
  const pt = (side: number, t: number, h: number): V3 => [x + t * dx + side * dz / d, y + t * dy + h, z + t * dz - side * dx / d];
  // The planks are visible. One smooth steel bed carries the feet.
  w.steel.reset().translate(x + dx / 2, y + dy / 2 - 0.15, z + dz / 2).rotateY(yaw).rotateX(-Math.atan2(dy, d)).box(width, 0.14, Math.hypot(d, dy), INK);
  for (let i = 0; i < n; i++) {
    const p = pt(0, (i + 0.5) / n, -0.08);
    w.trim.reset().translate(...p).rotateY(yaw).rotateX(-Math.atan2(dy, d)).box(width + 0.1, 0.079, Math.hypot(d, dy) / n - 0.011, i % 5 ? GREY : MILK);
  }
  if (!posts) return;
  for (const s of [-1, 1]) {
    const side = s * (width / 2 - 0.04);
    const bays = Math.ceil(d / 2.65);
    for (let i = 0; i <= bays; i++) {
      const p = pt(side, i / bays, 0);
      w.steel.reset().translate(p[0], p[1] - 0.32, p[2]).box(0.07, 1.36, 0.07, IRON);
      if (i === 0 || i === bays) {
        w.glass.reset().translate(p[0], p[1] + 1.04, p[2]).box(0.1, 0.08, 0.1, AMBER);
        w.lamp([p[0], p[1] + 1.08, p[2]], 0.61, [0.6, 0.38, 0.2], 4);
      }
    }
    beam(w.steel, pt(side, 0, 1), pt(side, 1, 1), 0.063, BRASS);
    beam(w.trim, pt(side, 0, 0.45), pt(side, 1, 0.45), 0.04, IRON);
  }
}

function gantry(w: Works, land: Land, z: number, y: number, terminal: boolean) {
  const { steel, trim, glass } = w;
  const h = y + 5.15;
  for (const s of [-1, 1]) {
    const x = X + s * 2.55, low = land.ground(x, z);
    steel.reset().translate(x, low - 0.6, z).box(1.25, 1.24, 1.25, IRON, MILK);
    steel.reset().translate(x, low + 0.64, z).box(0.38, h - low - 0.64, 0.48, GREY);
    trim.reset().translate(x, h - 2.18, z).box(0.41, 1.65, 0.51, RED);
    for (let i = 0; i < 3; i++) trim.reset().translate(x, h - 2 + i * 0.54, z).box(0.42, 0.15, 0.52, MILK);
    beam(trim, [x, h - 1.25, z], [X + 1.4 * s, h, z], 0.14, GREY);
    for (const j of [-1, 1]) {
      const g = land.ground(x, z + j * 2.35);
      beam(steel, [x, g - 0.3, z + j * 2.35], [x, h - 1.5, z], 0.18, IRON);
    }
    if (!terminal) {
      for (let i = 0; i + 2.5 < y - low; i += 2.5) {
        beam(trim, [x, low + i, z], [X - s * 2.55, low + i + 2.5, z], 0.085, IRON);
      }
    }
    for (let j = -1; j <= 1; j++) {
      trim.reset().translate(X + 0.87 * s - 0.1, h - 0.61, z + j * 0.51).rotateZ(-Math.PI / 2)
        .prism(0.23, 0.23, 0.2, 8, { color: INK, colorTop: BRASS, capTop: true, capBottom: true });
    }
    const p: V3 = [x, h + 0.35, z];
    glass.reset().translate(...p).prism(0.12, 0.09, 0.26, 6, { color: RED, capTop: true });
    w.lamp(p, 1.3, [1, 0.15, 0.06], 4.5);
  }
  steel.reset().translate(X, h, z).box(6.45, 0.36, 0.59, GREY, MILK);
  trim.reset().translate(X, h - 0.45, z).box(2.35, 0.48, 1.28, IRON, BRASS);
  if (!terminal) return;
  const sign = z === TOP ? -1 : 1;
  steel.reset().translate(X, h - 1.5, z + sign * 2.84).box(5.5, 0.17, 2.48, INK, RED);
  for (const s of [-1, 1]) {
    const x = X + 2.26 * s;
    steel.reset().translate(x, y - 0.55, z + sign * 3.47).box(0.14, 4.35, 0.14, GREY);
    glass.reset().translate(x, y + 3.42, z + sign * 2.9).box(0.26, 0.07, 1.65, AMBER);
    w.lamp([x, y + 3.25, z + sign * 2.9], 1.95, [0.88, 0.48, 0.26], 7.6);
  }
}

const BX = -12, BY = 4.9, BZ = 27;

function bowl(w: Works, land: Land) {
  const { steel: b, trim, glass } = w;
  const ground = land.ground(BX, BZ);
  const deck = -0.2;
  // One service platform, braced right down into the peat.
  b.reset().translate(BX, deck - 0.42, BZ).box(12, 0.42, 11, IRON, GREY);
  for (const side of [-1, 1]) {
    for (const t of [-1, 1]) {
      const x = BX + side * 5, z = BZ + t * 4.4;
      const g = land.ground(x, z);
      b.reset().translate(x, g - 0.34, z).box(0.45, deck - g + 0.2, 0.54, IRON);
      beam(trim, [x, deck - 0.4, z], [x - side * 10, land.ground(x - side * 10, z), z], 0.17, IRON);
      beam(b, [x, deck, z], [BX, BY, BZ], 0.28, GREY);
    }
  }
  b.reset().translate(BX, ground - 0.4, BZ).prism(2.4, 1.9, BY - ground + 0.4, 10, { color: IRON, vRepeat: 4 });
  for (const h of [1.04, 1.4, 3.5]) trim.reset().translate(BX, h, BZ).prism(2.15, 2.15, 0.21, 12, { color: BRASS });
  const tilt = 0.72, cs = Math.cos(tilt), sn = Math.sin(tilt);
  const dish = (r: number, a: number, lift = 0): V3 => {
    const z = r * Math.cos(a), y = r * r * 0.04 + lift;
    return [BX + r * Math.sin(a), BY + cs * y + sn * z, BZ - sn * y + cs * z];
  };
  // The ribs are solid too, so a line can catch between the open petals.
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = i * TAU / n, t = (i + 1) * TAU / n;
    const steel = i % 4 ? [1.24, 1.29, 1.32] as RGB : GREY;
    for (let j = 0; j < 4; j++) {
      const r = j * 2 + 0.29, q = r + 2;
      b.reset().quad(dish(r, a), dish(r, t), dish(q, t), dish(q, a), [0, 0, 2, 2], steel, steel, j === 3 && i % 3 === 0 ? RED : steel);
      beam(trim, dish(r, a, 0.05), dish(q, a, 0.05), 0.087, IRON);
    }
    beam(b, dish(8.31, a), dish(8.31, t), 0.18, i % 3 === 0 ? RED : MILK);
    if (i % 4 === 0) {
      const p = dish(8.32, a, 0.11);
      glass.reset().translate(...p).box(0.17, 0.2, 0.17, ICE);
      w.lamp(p, 1.17, [0.27, 0.57, 0.7], 5);
    }
    if (i % 8 === 0) beam(b, dish(7.8, a), dish(0, 0, 7), 0.14, MILK);
  }
  const feed = dish(0, 0, 7);
  b.reset().translate(...feed).rotateX(-tilt).prism(0.7, 0.44, 1.43, 10, { color: RED, colorTop: MILK, capTop: true, capBottom: true });
  const lamp = dish(0, 0, 6.92);
  glass.reset().translate(...lamp).rotateX(-tilt).prism(0.54, 0.54, 0.11, 10, { color: ICE, capBottom: true });
  w.lamp(lamp, 2.8, ICE, 12);
  b.reset().translate(BX, BY - 0.45, BZ).prism(1.56, 1.38, 0.56, 10, { color: BRASS, capTop: true });
  glass.reset().translate(BX, BY + 0.12, BZ).prism(1, 1.02, 0.09, 12, { color: ICE, capTop: true });
  const eye = w.lamp([BX, BY + 0.41, BZ], 2, ICE, 9);
  const head: V3 = [-5.9, land.ground(-5.9, 7.3) - 0.035, 7.3];
  boardwalk(w, head, [BX, deck + 0.08, 21.6], 2.1);
  // A stair along the bracket to the low rim.
  boardwalk(w, [-16.3, deck + 0.08, 25], [-15, 1.86, 19.6], 1.3, false);
  return eye;
}

export class Drop {
  readonly deck: Deck;
  private w: Works;
  private cage = new Group();
  private direction = 0;
  private progress = 0;
  private dwell = 0;
  private oldBay = -1;
  private spring = 0;
  private moving = 0;
  private eye: number;
  private taps = 0;

  constructor(e: Engine, root: Group, solid: Solid, tex: Textures, land: Land, things: Interactable[], private answer: () => void) {
    const w = this.w = new Works(e, root, solid, tex, 48);
    this.eye = bowl(w, land);
    const a: V3 = [5.1, land.ground(5.1, 5) - 0.045, 5];
    boardwalk(w, a, [X, 0.28, 14], 2.46);
    boardwalk(w, [X, 0.28, 14], [X, 0.28, TOP - 1.56], 3.7);
    boardwalk(w, [X, -120.67, BOTTOM + 1.56], [X, land.ground(X, 369) + 0.06, 369], 3.7);
    for (let i = 0; i < CABLE.length; i++) {
      const [z, y] = CABLE[i];
      const terminal = i === 0 || i === CABLE.length - 1;
      gantry(w, land, z, y, terminal);
      if (terminal) {
        const sign = i === 0 ? -1 : 1;
        const x = X + 1.35, z1 = z + sign * 3.2;
        w.steel.reset().translate(x, y - 0.2, z1).box(0.31, 1.15, 0.26, IRON);
        w.trim.reset().translate(x, y + 0.96, z1).box(0.39, 0.34, 0.31, BRASS);
        w.glass.reset().translate(x, y + 1.3, z1).box(0.23, 0.07, 0.19, LIME);
        things.push({
          id: 'call-' + i, label: 'Ring', center: new Vector3(x, y + 1.12, z1), radius: 0.43, reach: 2.8,
          marker: false, walkOnly: true, onClick: () => {
            e.audio.chime(12, { gain: 0.12, decay: 2 });
            if (this.direction === 0 && this.progress !== (i === 0 ? 0 : 1)) this.startTrip();
          },
        });
      }
      if (i === 0) continue;
      for (const side of [-1, 1]) {
        const x = X + side * 0.87;
        for (let k = 0; k < 12; k++) {
          const point = (j: number): V3 => {
            const s = lerp(CABLE[i - 1][0], z, j / 12);
            return [x, rideY(s) + 4.32, s];
          };
          beam(w.trim, point(k), point(k + 1), 0.065, INK);
        }
      }
    }
    const cage = new Builder();
    const gold = new Builder();
    cage.box(3.36, 0.22, 3.08, IRON, GREY);
    const shape = new DeckShape().box(-1.68, 1.68, -1.54, 1.54, 0, 0.22);
    for (const s of [-1, 1]) {
      const x = s * 1.59;
      cage.reset().translate(x, 0.22, 0).box(0.1, 0.68, 3.06, RED, BRASS);
      shape.box(x - 0.05, x + 0.05, -1.53, 1.53, 0.19, 0.9);
      cage.reset().translate(x, 1.07, 0).box(0.08, 0.077, 3.09, BRASS);
      for (const t of [-1, 1]) {
        cage.reset().translate(x, 0.2, 1.41 * t).box(0.11, 2.51, 0.11, GREY);
        beam(cage, [x, 2.65, 1.41 * t], [0.86 * s, 4.29, 0.72 * t], 0.11, IRON);
        gold.reset().translate(x, 1.16, 1.42 * t).box(0.14, 0.19, 0.13, AMBER);
        gold.reset().translate(x, 2.44, 1.42 * t).box(0.14, 0.19, 0.13, ICE);
      }
      for (let i = 0; i < 7; i++) cage.reset().translate(x, 0.21, i * 0.41 - 1.23).box(0.18, 0.57, 0.048, IRON);
      cage.reset().translate(0, 0.23, s * 1.46).box(3.1, 0.023, 0.13, BRASS);
    }
    cage.reset().translate(0, 2.68, 0).box(3.38, 0.15, 3.14, IRON, RED);
    shape.floor(-1.69, 1.69, -1.57, 1.57, 2.83);
    gold.reset().translate(0, 2.63, 0).box(0.23, 0.053, 1.48, LIME);
    const coat = psxMaterial(e.shared, { map: tex.ground, vertexColors: true, baked: true });
    cage.bake([{ pos: [0, 1.74, 0], range: 4, color: [1.8, 1.44, 0.92] }]);
    this.cage.add(new Mesh(cage.build(), coat), new Mesh(gold.build(), psxMaterial(e.shared, { map: tex.white, vertexColors: true, lit: false })));
    this.cage.position.set(X, rideY(TOP) - 0.22, TOP);
    this.deck = new Deck(this.cage, shape.build(), 'metal');
    w.root.add(this.cage);
    this.moving = w.lamp([X, 2, TOP], 2.5, [0.6, 0.46, 0.2]);
    w.finish();
  }

  private startTrip() {
    this.direction = this.progress > 0.5 ? -1 : 1;
    this.w.e.audio.motion('catch', 0.82);
    this.dwell = 0;
  }

  reset() {
    this.w.root.visible = false;
    this.direction = this.progress = this.dwell = this.spring = this.taps = 0;
    this.oldBay = -1;
    this.cage.position.set(X, rideY(TOP) - 0.22, TOP);
  }

  before(dt: number) {
    const { e, glow, root } = this.w;
    const p = e.player;
    root.visible = p.z > -205 && p.z < 590 && Math.abs(p.x) < 258;
    if (this.direction) {
      this.progress = clamp(this.progress + this.direction * dt / RUN);
      const z = lerp(TOP, BOTTOM, smooth(0, 1, this.progress));
      this.cage.position.set(X, rideY(z) - 0.22, z);
      const bay = CABLE.findIndex(([s]) => z <= s);
      const near = smooth(62, 6, Math.hypot(p.x - X, p.z - z));
      if (near > 0 && bay !== this.oldBay) {
        e.audio.noise({ type: 'bandpass', f: [530, 170], dur: 0.33, q: 1.3, gain: 0.15 * near });
        e.audio.tone({ f: 122, type: 'triangle', dur: 0.35, gain: 0.054 * near, send: 0.44 });
      }
      this.oldBay = bay;
      if (this.progress === 1 || this.progress === 0) {
        this.direction = 0;
        this.dwell = -5;
        if (near > 0) e.audio.chime(7, { gain: 0.11 * near, decay: 2.2 });
      }
    } else {
      const on = Math.abs(p.x - X) < 1.48 && Math.abs(p.z - this.cage.position.z) < 1.24 && Math.abs(p.y - this.cage.position.y - 0.22) < 0.19;
      this.dwell = on && p.onGround && !e.explore.vehicle ? this.dwell + dt : Math.min(0, this.dwell + dt);
      if (this.dwell > 0.7) this.startTrip();
    }
    glow.setPos(this.moving, X, this.cage.position.y + 2.22, this.cage.position.z);
  }

  update(dt: number, time: number) {
    const { e, glow } = this.w;
    if (!e.exploring) return;
    const p = e.player;
    this.spring = Math.max(0, this.spring - dt);
    const d = Math.hypot(p.x - BX, p.z - BZ);
    const k = 0.72 + Math.sin(time * 3) * 0.1 + this.spring * 1.6;
    glow.setColor(this.eye, k * 0.28, k * 0.86, k);
    glow.commit();
    if (this.spring || e.down || e.carried || e.explore.vehicle || p.flying || d > 2.3 || Math.abs(p.y - BY) > 1.3 || p.vy > 1) return;
    p.vy = 34;
    p.vz = -29;
    p.vx += 3;
    p.onGround = false;
    this.spring = 1.4;
    e.audio.motion('spring', 1);
    e.audio.chime(7, { gain: 0.1, decay: 3.5 });
    if (this.taps++ === 0) this.answer();
  }
}
