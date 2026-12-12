// The old lift nets are still under tension. A foot, or a hull at speed,
// strikes one like a drum. Nothing has to be armed and nothing keeps count.
import { type BufferAttribute, Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { Detail } from '../../engine/detail';
import { clamp, rad, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { AMBER, BRASS, ICE, INK, IRON, MILK, Works, beam } from '../../engine/works';
import type { Ctx } from './explore';
import { CORK, LANYARD, OAK, PATINA, SHIP, TREAD, ascent, cordage, lightship, organ, stair } from './harbour';
import { SEA } from './terrain';

// x, z, mast side, height, note. The run out from the pier bends clear of
// the arch. The larger reaches beyond it are open water, not a slalom.
type Berth = [number, number, number, number, number];
const POUND: Berth[] = [
  [-16.5, -223.5, 1, 14, 0], [48, -258, -1, 17, 7], [35, -311, -1, 22, 10],
  [19, -369, 1, 14, 14], [20, -427, -1, 19, 12], [38, -482, 1, 13, 19],
];
const W = 7.7, D = 7.65, LINE = SEA + 0.56;

interface Rig {
  x: number;
  z: number;
  note: number;
  web: Mesh | null;
  bell: Mesh;
  glow: Works['glow'];
  light: number;
  age: number;
  power: number;
  crossed: boolean;
  touching: boolean;
}

/** One diamond patch in a lift net. Leave the knots at the edges fixed when the middle dips. */
function webbing() {
  const b = new Builder();
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const x = W * (i / 4 - 1), z = D * (j / 3 - 1);
    const c: V3 = i === 0 || i === 7 || j === 0 || j === 5 ? CORK : i === j || i + j === 7 ? MILK : [0.44, 0.82, 0.74];
    b.quad([x, 0, z], [x + W / 4, 0, z], [x + W / 4, 0, z + D / 3], [x, 0, z + D / 3], [0, 0, 1.5, 1.5], c);
  }
  return b.build();
}

function sag(web: Mesh, depth: number) {
  const p = web.geometry.attributes.position as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / W, z = p.getZ(i) / D;
    p.setY(i, -depth * (1 - x * x) * (1 - z * z));
  }
  p.needsUpdate = true;
}

export class Tidal {
  private root = new Group();
  private detail = new Detail();
  private eye = new Vector3();
  private twine = cordage();
  private yarn = psxMaterial(this.c.engine.shared, { map: this.twine, cut: true, twoSided: true, vertexColors: true });
  private rigs: Rig[] = [];
  private organ?: ReturnType<typeof organ>;
  private ship?: ReturnType<typeof lightship>;
  private lastKey = -1;
  private ballKey = -1;
  private turn = -1;
  private swell = this.c.boat.o.swell;
  private rise = 0;
  private speed = 0;
  private skim = 0;
  private spray = 0;
  private horn = 0;
  private breath = 7;

  constructor(private c: Ctx, boards: number[][], quay: { x: number; z: number }, private decks: Deck[]) {
    c.root.add(this.root);
    const place = (x: number, z: number, within: number, build: (w: Works) => void) => this.detail.add({
      at: [x, LINE, z], within,
      build: () => {
        const w = new Works(c.engine, this.root, c.solid, c.tex, 48);
        build(w);
        w.finish();
        return w.root;
      },
    });
    place(-34, -207, 222, (w) => { this.organ = organ(w, this.yarn, boards, c); });
    place(32, -376, 389, (w) => POUND.forEach((berth) => this.lift(w, berth)));
    place(63, -557, 209, (w) => {
      stair(w, boards);
      // Leave a full skip of clear water before the jetty. Its last bell has no net.
      this.lift(w, [62, -546, -1, 16, 5], false);
      this.lift(w, [157, -654, 1, 18, 7]);
    });
    place(SHIP.x, SHIP.z, 545, (w) => {
      this.ship = lightship(w, boards);
      this.lift(w, [SHIP.x + 25, SHIP.z + 14, -1, 12, 0]);
    });
    place(quay.x, quay.z, 443, (w) => {
      ascent(w, c, quay);
      this.lift(w, [quay.x + 13, quay.z + 51, 1, 17, 5]);
    });
  }

  private lift(w: Works, [x, z, side, h, note]: Berth, fishing = true) {
    const { timber, trim, glass } = w;
    const mast = x + side * (W + 1.5);
    const top = SEA + h;
    const tip = mast - side * 5.52;
    // A timber sheer on three feet. The heavy end of the yard holds the counterweight.
    for (const s of [-1, 1]) {
      const foot: V3 = [mast + side * 1.7, SEA - 2, z + s * 3.67];
      beam(timber, foot, [mast, top, z], 0.43, OAK);
      if (fishing) beam(trim, [mast, top - 4.7, z], [x + side * W, LINE, z + D * s], 0.062, BRASS);
      else beam(trim, [mast, top - 3.2, z], [x - 1.17, LINE + 0.54, z + s * 5.6], 0.08, IRON);
      timber.reset().translate(foot[0], SEA - 8, foot[2]).prism(0.34, 0.33, 9.1, 6, { color: IRON, colorTop: OAK, capTop: true });
    }
    timber.reset().translate(mast, SEA - 10, z).prism(0.48, 0.32, h + 11, 7, { color: IRON, colorTop: OAK, vRepeat: 8, capTop: true });
    timber.reset().translate(mast - side * 1.29, top - 0.35, z).box(9.83, 0.52, 0.64, IRON, OAK);
    beam(timber, [mast, top - 4.1, z], [mast - side * 3.35, top - 0.25, z], 0.29, OAK);
    trim.reset().translate(mast + side * 2.8, top - 2.29, z).box(0.075, 2.1, 0.075, INK);
    trim.reset().translate(mast + side * 2.8, top - 3.65, z).box(0.84, 1.53, 0.74, IRON, PATINA);
    // Distinct banding on the fog side, just below the solid perch.
    for (let j = 0; j < 3; j++) trim.reset().translate(mast, top - 2.72 + j * 0.72, z)
      .prism(0.404, 0.398, 0.73, 7, { color: j % 2 ? MILK : CORK });
    timber.reset().translate(tip, top + 0.14, z).box(2.38, 0.27, 2.02, OAK, MILK);
    trim.reset().translate(tip, top - 0.35, z).box(0.28, 0.57, 0.82, CORK);
    trim.reset().translate(mast, top + 0.8, z).prism(0.54, 0.46, 0.25, 7, { color: PATINA });
    glass.reset().translate(mast, top + 1.04, z).prism(0.33, 0.33, 0.72, 7, { color: AMBER });
    trim.reset().translate(mast, top + 1.76, z).prism(0.67, 0.075, 0.46, 7, { color: PATINA, capBottom: true });
    w.lamp([mast, top + 1.4, z], 2.37, AMBER, 7);
    const bell = new Builder();
    const cup = (y: number, a: number, b: number, l: number) => bell.reset().translate(0, y, 0)
      .prism(a, b, l, 9, { color: BRASS, colorTop: PATINA, capTop: true, capBottom: true });
    cup(-0.6, 0.58, 0.18, 0.62);
    cup(-1.6, 0.84, 0.58, 1);
    cup(-1.86, 1.13, 0.84, 0.26);
    bell.reset().translate(0, -1.91, 0).prism(0.95, 0.95, 0.048, 9, { color: INK, capBottom: true });
    bell.reset().translate(0, -2.03, 0).blob(0.29, { detail: 0, jitter: 0, color: CORK, colorTop: BRASS });
    const bellMesh = w.batch(bell, w.tex.ground);
    bellMesh.position.set(tip, top - 0.34, z);
    this.decks.push(new Deck(bellMesh, bellMesh.geometry, 'metal'));
    const light = w.lamp([tip, top - 2.47, z], 3.4, [0, 0, 0]);
    const web = fishing ? this.frame(w, x, z) : null;
    this.rigs.push({ x, z, note, web, bell: bellMesh, glow: w.glow, light, age: 8, power: 0, crossed: false, touching: false });
  }

  private frame(w: Works, x: number, z: number) {
    const { trim, glass } = w;

    // A cork line at the head and foot of each net. The opposite edge has no piles:
    // a hull can come in broadside and still be thrown clear.
    for (const s of [-1, 1]) {
      trim.reset().translate(x, LINE, z + D * s).box(W * 2, 0.096, 0.1, BRASS);
      trim.reset().translate(x + W * s, LINE - 0.09, z).box(0.22, 0.19, D * 2, OAK);
      // The short barrels keep the two spreaders up. The outer feet are pegged to the bed.
      for (const end of [-1, 1]) {
        const px = x + W * s;
        trim.reset().translate(px, LINE - 0.35, z + end * 4.2 - 0.9).rotateX(Math.PI / 2)
          .prism(0.34, 0.34, 1.8, 7, { color: PATINA, colorTop: IRON, capTop: true, capBottom: true });
        beam(trim, [px, LINE, z + end * D], [px + s * 2, SEA - 3.6, z + end * (D + 1.7)], 0.055, IRON);
      }
      for (let i = -4; i <= 4; i++) {
        const px = x + W * i / 4;
        trim.reset().translate(px - 0.32, LINE, z + D * s).rotateZ(-Math.PI / 2)
          .prism(0.22, 0.22, 0.64, 6, { color: i % 2 ? MILK : CORK, capTop: true, capBottom: true });
        if (Math.abs(i) === 4) {
          glass.reset().translate(px, LINE + 0.16, z + D * s).box(0.29, 0.14, 0.29, ICE);
          w.lamp([px, LINE + 0.34, z + D * s], 0.78, ICE);
        }
      }
    }
    const web = new Mesh(webbing(), this.yarn);
    web.position.set(x, LINE, z);
    sag(web, 0.14);
    w.root.add(web);
    // Not ground for a propeller: a Deck carries feet and catches a cast but lets a boat pass.
    const deck = new DeckShape().floor(-W, W, -D, D, 0).build();
    this.decks.push(new Deck(web, deck));
    deck.dispose();
    return web;
  }

  /** The same lift, heard from whichever side one is travelling on. */
  private strike(r: Rig, power: number, p: Player) {
    const a = this.c.engine.audio;
    const dx = r.bell.position.x - p.x, dz = r.z - p.z;
    const yr = rad(p.yaw);
    const pan = clamp((dx * Math.cos(yr) + dz * Math.sin(yr)) / 24, -0.8, 0.8);
    const f = a.hz(r.note - 5);
    r.age = 0;
    r.power = power;
    power *= 1 - smooth(55, 115, Math.hypot(dx, dz, p.y - LINE));
    if (power <= 0) return;
    a.tone({ f, type: 'sine', gain: 0.11 * power, dur: 1.8, pan, send: 0.85 });
    a.tone({ f: f * 2.013, type: 'sine', gain: 0.06 * power, dur: 1.24, pan, send: 0.6 });
    a.tone({ f: f * 3.77, type: 'sine', gain: 0.043 * power, dur: 0.44, pan, send: 0.7 });
    a.noise({ dur: 0.12, gain: 0.09 * power, f: [1280, 580], q: 2.2, pan });
    this.c.ripple(r.x, r.z, power * 1.5);
  }

  private splash(x: number, z: number, force: number) {
    const c = this.c;
    if (Math.hypot(this.eye.x - x, this.eye.z - z, this.eye.y - SEA) > 90) return;
    c.ripple(x, z, 2 * force);
    c.engine.audio.noise({ f: [2400, 320], gain: 0.21 * force, attack: 0.04, dur: 0.78, send: 0.36 });
    for (let i = 0; i < 27; i++) {
      const a = i * 2.4;
      const dx = Math.cos(a), dz = Math.sin(a);
      c.spray.spawn({ x: x + dx * 1.85, z: z + dz * 1.85, y: SEA + 0.42, vx: dx * 4.5, vz: dz * 4.5,
        vy: (3 + c.rand() * 5) * force, life: 0.85, size: 0.43, color: ICE, fade: IRON, gravity: 14 });
    }
  }

  private net(r: Rig, dt: number, p: Player, vehicle: Vehicle | null) {
    const { boat, engine: e } = this.c;
    const d = Math.hypot(p.x - r.x, p.y - LINE, p.z - r.z);
    if (r.web) r.web.visible = d < 148;
    r.bell.visible = d < 198;
    const crossed = !!r.web && Math.abs(boat.x - r.x) < W && Math.abs(boat.z - r.z) < D;
    if (crossed && !r.crossed && this.rise <= 0 && boat.speed > 5.5) {
      // Let her keep her own steering, drag, seat and deck throughout the flight.
      this.speed = 5.5 + Math.min(9, boat.speed * 0.65);
      this.skim = 1;
      boat.speed = Math.min(32, boat.speed * 2.25);
      this.strike(r, 1, p);
      this.splash(boat.x, boat.z, 1.15);
    }
    r.crossed = crossed;
    const touching = r.bell.position.distanceToSquared(this.eye) < (r.touching ? 16 : 8);
    if (touching && !r.touching && !vehicle && r.age > 1.2) this.strike(r, 0.69, p);
    r.touching = touching;
    if (r.web && !vehicle && !e.carried && !e.down && p.landed > 4 && Math.abs(p.y - LINE) < 0.82 && Math.abs(p.x - r.x) < W && Math.abs(p.z - r.z) < D) {
      // Letting the legs go soft settles it again; jumping in time pumps it higher.
      const pumped = e.controls.jump;
      const give = clamp(1.2 - d * 0.055, 0.65, 1);
      const kick = Math.min(29, pumped ? 12 + p.landed * 0.85 : p.landed * 0.78) * give;
      if (kick > 4.2) {
        p.vy = kick;
        p.onGround = false;
        if (pumped && e.controls.f > 0) {
          const yaw = rad(p.yaw);
          const push = Math.max(0, Math.min(10, 32 - Math.hypot(p.vx, p.vz)));
          p.vx += Math.sin(yaw) * push;
          p.vz -= Math.cos(yaw) * push;
        }
        e.audio.motion('spring', kick / 26);
      }
      this.strike(r, clamp(p.landed / 20, 0.33, 1), p);
    } else if (r.age > 2.15 && vehicle && e.controls.horn && d < 68) this.strike(r, 1 - d / 96, p);

    if (r.age >= 6) return;
    const t = r.age += dt;
    const k = r.power * Math.exp(-t);
    r.bell.rotation.z = Math.sin(t * 5.8) * 0.48 * k;
    r.glow.setColor(r.light, k * 1.75, k * 0.8, k * 0.33);
    r.glow.commit();
    if (r.web && t < 2) sag(r.web, 0.14 + 1.35 * r.power * Math.sin(t * 17) * Math.exp(-t * 4));
  }

  /** The boat already samples the water fore and aft. Add the rise and tangent of the
   *  throw to those soundings so the rider, lantern and decks all follow the same arc. */
  private wave = (x: number, z: number) => {
    const b = this.c.boat;
    const h = rad(b.heading);
    const along = (x - b.x) * Math.sin(h) - (z - b.z) * Math.cos(h);
    return (this.swell?.(x, z) ?? SEA) + this.rise + along * clamp(this.speed * 0.036, -0.38, 0.46);
  };

  private sail(dt: number) {
    const b = this.c.boat;
    if (this.rise > 0 || this.speed > 0) {
      this.rise += dt * (this.speed - 7.5 * dt);
      this.speed -= dt * 15;
      if (this.rise <= 0) {
        this.rise = 0;
        this.splash(b.x, b.z, this.skim ? 1.3 : 0.65);
        this.speed = this.skim && b.speed > 10 ? 4.5 : 0;
        this.skim = 0;
      }
      b.o.swell = this.speed === 0 && !this.rise ? this.swell : this.wave;
    }
    this.spray -= dt;
    if (b.speed > 5 && this.rise <= 0 && this.spray < 0 && this.eye.distanceToSquared(b.o.object.position) < 65 * 65) {
      this.spray = 0.085;
      const dx = Math.sin(rad(b.heading)), dz = -Math.cos(rad(b.heading));
      for (const side of [-1, 1]) this.c.spray.spawn({
        x: b.x - dx * 2 + side * dz, z: b.z - dz * 2 - side * dx, y: SEA + 0.28,
        vx: side * dz * 2.7, vz: -side * dx * 2.7, vy: b.speed * 0.13, life: 0.76, size: 0.42, color: ICE, fade: IRON, gravity: 5.6,
      });
    }
  }

  /** A short breath on the valve wheel, or one note at a time underfoot. */
  blow() {
    if (this.turn < 0) this.turn = 0;
  }

  private play(i: number, k: number) {
    const v = this.organ?.valves[i];
    if (!v) return;
    const c = this.c;
    const a = c.engine.audio;
    const f = a.hz(v.note);
    const yaw = rad(c.engine.player.yaw);
    const pan = clamp(((v.x - this.eye.x) * Math.cos(yaw) + (TREAD.z - this.eye.z) * Math.sin(yaw)) / 14, -0.67, 0.67);
    v.hot = k;
    a.noise({ f: [600, 1760], q: 2.7, dur: 0.41, gain: 0.046 * k, pan });
    a.tone({ f: [f * 0.94, f], type: 'triangle', gain: 0.097 * k, dur: 1.13, lp: 990, attack: 0.11, vib: [3.5, 6], pan, send: 0.65 });
    a.tone({ f: f * 2.006, type: 'sine', gain: 0.049 * k, dur: 1.36, attack: 0.22, pan, send: 0.79 });
    c.ripple(v.x, TREAD.z - 4.8, 1.9 * k);
    for (let j = 0; j < 9; j++) c.spray.spawn({ x: v.x, y: SEA + 0.64, z: TREAD.z - 3.83, vx: (c.rand() - 0.5) * 1.8,
      vz: -1.9 - c.rand(), vy: 1.4 + c.rand() * k * 5, life: 1, size: 0.2, color: ICE, fade: IRON, gravity: 8 });
  }

  private pipes(dt: number, p: Player, vehicle: Vehicle | null) {
    const o = this.organ;
    if (!o || (this.eye.distanceToSquared(o.handle.position) > 68 * 68 && this.turn < 0 && !o.valves.some((v) => v.hot > 0))) return;
    const { width, x, z } = TREAD;
    const tread = !vehicle && p.onGround && Math.abs(p.y - TREAD.y) < 0.35 && Math.abs(p.z - z) < 1.92;
    const wash = vehicle === this.c.boat && Math.abs(vehicle.speed) > 2 && p.z < z - 4 && p.z > z - 15;
    const key = tread || wash ? Math.round((p.x - x) / width) : -1;
    if (key !== this.lastKey || (tread && p.landed > 4)) this.play(key, wash ? 0.75 : p.landed ? 1.1 : 0.86);
    this.lastKey = key;
    // A stray ball is enough to move a treadle, too.
    const ball = this.c.engine.ball.position;
    const other = ball && Math.abs(ball.z - z) < 1.9 && Math.abs(ball.y - TREAD.y - 0.25) < 0.14 ? Math.round((ball.x - x) / width) : -1;
    if (other !== this.ballKey && other !== key) this.play(other, 0.47);
    this.ballKey = other;
    if (vehicle && this.c.engine.controls.horn) this.blow();
    if (this.turn >= 0) {
      const t = this.turn;
      this.turn += dt;
      const i = Math.floor(this.turn / 0.21);
      if (!t || i !== Math.floor(t / 0.21)) this.play(i, 0.7);
      o.handle.rotation.z = -Math.PI * 2 * smooth(0, 1.5, this.turn);
      if (this.turn >= 1.5) this.turn = -1;
    } else if ((this.breath -= dt) <= 0 && this.swell) {
      // When a crest covers an inlet it pushes a little air up the pipe.
      this.breath = 0.32;
      for (let i = 0; i < o.valves.length; i++) {
        const v = o.valves[i];
        if (this.swell(v.x, z - 3.83) < SEA + 0.31) continue;
        this.play(i, 0.28);
        this.breath = 7;
        break;
      }
    }
    for (const v of o.valves) {
      if (v.hot <= 0) continue;
      const k = v.hot = Math.max(0, v.hot - dt * 0.93);
      o.press(v, k);
      o.glow.setColor(v.lamp, k * 0.66, k * 1.12, k * 1.18);
      o.glow.setColor(v.mouth, k * 1.9, k * 0.88, k * 0.34);
    }
    o.glow.commit();
  }

  hail() {
    if (this.horn > 0) return;
    this.horn = 6;
    const a = this.c.engine.audio;
    for (const at of [0, 1.48]) {
      a.noise({ f: [1200, 290], q: 2, dur: 0.9, gain: 0.09, attack: 0.14, at });
      for (const note of [-12, -5]) a.tone({ f: a.hz(note), type: 'sawtooth', lp: 460, gain: 0.105, attack: 0.2, dur: 1.12, vib: [5, 8], send: 0.8, at });
    }
    if (!this.c.surfaced()) this.c.surface(SHIP.x + 14, SHIP.z - 52, 1.63);
  }

  floor(x: number, z: number) {
    return this.rigs.some((r) => r.web?.visible && Math.abs(x - r.x) <= W && Math.abs(z - r.z) <= D) ? LINE : -Infinity;
  }

  tick(dt: number, p: Player, vehicle: Vehicle | null) {
    this.eye.set(p.x, p.y + 1.4, p.z);
    this.detail.update(this.eye);
    if (dt <= 0) return;
    const e = this.c.engine;
    this.horn = Math.max(0, this.horn - dt);
    if (this.ship && this.eye.distanceToSquared(LANYARD) < 545 * 545) {
      const t = e.time % 4.5;
      const k = this.horn > 3 ? 1.7 : 0.13 + Math.max(0, 1 - 3 * Math.min(Math.abs(t - 0.6), Math.abs(t - 1.46)));
      for (const lamp of this.ship.lamps) this.ship.glow.setColor(lamp, k, k * 0.66, k * 0.31);
      this.ship.pull.position.y = LANYARD.y - 0.32 * smooth(6, 5.86, this.horn) * smooth(5.3, 5.8, this.horn);
      this.ship.glow.commit();
      if (vehicle && e.controls.horn && this.eye.distanceToSquared(LANYARD) < 60 * 60) this.hail();
    }
    this.pipes(dt, p, vehicle);
    for (const r of this.rigs) this.net(r, dt, p, vehicle);
    this.sail(dt);
  }

  reset() {
    this.detail.reset();
    this.c.boat.o.swell = this.swell;
    this.speed = this.rise = this.skim = this.spray = this.horn = 0;
    this.ballKey = this.lastKey = this.turn = -1;
    this.breath = 7;
    for (const r of this.rigs) {
      r.age = 8;
      r.touching = r.crossed = false;
      r.bell.rotation.z = 0;
      if (r.web) sag(r.web, 0.14);
      r.glow.setColor(r.light, 0, 0, 0);
      r.glow.commit();
    }
    if (this.organ) {
      this.organ.handle.rotation.z = 0;
      for (const v of this.organ.valves) {
        v.hot = 0;
        this.organ.press(v, 0);
        this.organ.glow.setColor(v.mouth, 0, 0, 0);
        this.organ.glow.setColor(v.lamp, 0, 0, 0);
      }
      this.organ.glow.commit();
    }
  }

  dispose() {
    this.c.boat.o.swell = this.swell;
    this.twine.dispose();
    this.yarn.dispose();
  }
}
