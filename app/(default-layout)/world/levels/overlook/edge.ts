// THE OVERLOOK: THE EDGE
// Two ways of dealing with the cliff, for somebody walking about.
//
// By the telescope, a few boards run out over the drop from the west flank of
// the spur: somewhere to jump from, and nothing else. Whoever steps onto them
// is told there is no fall damage. Once they are in the air they are told the
// rest.
//
// In the notch, a stake in the grass at the lip and a rope from it down the
// face to the foot of the cliff: a way up, and a way down. Nothing is pressed
// to use it. Whoever walks into it where the rock is too steep to walk has
// hold of it, and sees their own hands on it (the colours of whatever they
// are wearing). Forward goes up it, hand over hand, a good deal quicker than
// anybody could; back goes down; with neither they hang where they are; and
// a jump lets go. At either end of the climb they are on their feet again.
//
// All of it is there in the camp's own framed view too.
import { Group, Mesh, Quaternion, type ShaderMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import type { Hud, RGBA } from '../../engine/hud';
import { type RGB, clamp, hex, lerp, rad, smooth } from '../../engine/math';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import { step as footfall } from '../../engine/steps';
import type { Textures } from '../../engine/textures';
import { brinkZ, heightAt } from './terrain';

export interface EdgeCtx {
  engine: Engine;
  root: Group;
  tex: Textures;
  solid: Solid;
  /** things made of boards (see Explore.boards): whoever stands in one is standing on wood */
  boards: number[][];
}

const WOOD_A: RGB = [0.62, 0.56, 0.5];
const WOOD_B: RGB = [0.92, 0.85, 0.77];
const DARK: RGB = [0.42, 0.38, 0.36];
const RED: RGBA = [0.96, 0.2, 0.15, 1];
const HEMP: RGB = [1.05, 0.9, 0.62];
const HEMP_DARK: RGB = [0.74, 0.62, 0.43];

/** The rope: where along the notch it hangs (x), how far back from the lip its stake is driven, and
 *  how far out from the lip (measured level) its end lies, at the foot of the cliff. */
const ROPE = { x: -1.5, back: 0.8, foot: 14.7 };
/** On it: metres a second up and down (nobody climbs like this; nobody wants to watch somebody who does
 *  not), how far each hand hauls, how far above the chest a hand takes hold, and how near the rope a
 *  body has to come for it to be taken hold of. */
const CLIMB = { up: 4.2, down: 5.6, haul: 1.12, reach: 1.0, near: 0.6 };
/** how steep the land has to be (see Edge.line) for the rope to be a climb there, and to be worth taking hold of */
const STEEP = { climb: 0.25, hold: 0.6 };

/** The boards: how far along the flank they are (z), how wide, how far back onto the grass they come
 *  and how far out over the drop they go. */
const BOARD = { z: -13.9, wide: 1.0, back: 0.95, out: 1.75 };
/** What whoever steps onto them is told, and then the rest of it. */
const SAID = "There's no fall damage...";
const REST = 'probably.';
/** how long after they have left the boards the rest of it arrives: a beat, and they are still falling */
const BEAT = 0.2;

const DOWN = new Vector3(0, -1, 0);

/** A strut from one point to another. */
function beam(b: Builder, p: V3, q: V3, w: number, d: number, c: RGB, c2: RGB = c) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
  const len = Math.hypot(dx, dy, dz);
  b.push().translate(p[0], p[1], p[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).box(w, len, d, c, c2, 1);
  b.pop();
}

export class Edge {
  private mesh: Mesh;
  /** the boards, in the world: where they cross the edge, which way is out (a turn about Y), and the height of their top */
  private at = { x: 0, z: 0, turn: 0, y: 0 };
  /** what is on the screen: nothing; the warning; or the warning and, after a beat, the rest (`t` counts from when they left) */
  private told: 'no' | 'warned' | 'falling' = 'no';
  private t = 0;
  private off = 0;
  /** things to use: there are none (the rope is taken hold of by walking into it) */
  readonly interactables: Interactable[] = [];
  /** The rope's line, from its foot to the stake: points on the rock (or the turf) under it, how far
   *  along it each is, and which way is off the rock there. */
  private line: { at: Vector3; off: Vector3; s: number; steep: number }[] = [];
  /** The stretch of it that is a climb, in metres along it: from where the slope at its foot stops being
   *  one to walk up, to where the land at the top can be walked again. */
  private low = 0;
  private high = 0;
  /** the climber's two arms (left, right): hung from the hand, which is where each is put */
  private arms: Group[] = [];
  private sleeve!: ShaderMaterial;
  private paw!: ShaderMaterial;
  /** On it: how far along the rope the hands have brought them (the chest goes by this in surges), how
   *  long they have had hold, where their eye was when they took it, which pull was last heard, and,
   *  once they have let go, how long they have been falling (-1 until then). */
  private climb: { u: number; t: number; from: Vector3; grabbed: number; drop: number } | null = null;
  /** Somebody who has come off it is not taken hold of again at once: not until they have come away from
   *  it, or have let go of the forward key ('held' until then) and, on their feet, asked to go up afresh. */
  private shy: '' | 'held' | 'ready' = '';
  private tmp = new Vector3();
  private tmp2 = new Vector3();
  private tmp3 = new Vector3();
  private up = new Vector3(0, 1, 0);
  /** degrees above level the climber's body is facing (the view is kept near it) */
  private facing = 0;
  private quat = new Quaternion();

  constructor(private c: EdgeCtx) {
    const wood = new Builder();
    const walk = new Builder();
    this.buildBoard(wood, walk);
    this.buildRope(wood);
    this.buildArms();
    this.mesh = new Mesh(wood.build(), psxMaterial(c.engine.shared, { map: c.tex.wood, vertexColors: true }));
    this.mesh.frustumCulled = false;
    c.root.add(this.mesh);
    // what can be stood on is collided with but never drawn
    const ghost = new Mesh(walk.build());
    c.solid.add(ghost);
    ghost.geometry.dispose();
  }

  /** A few boards on two joists, run out over the drop and propped from the rock below. */
  private buildBoard(wood: Builder, walk: Builder) {
    const { z, wide, back, out } = BOARD;
    // where the edge is on this line across the flank (the land falls away to the west of it)
    let lo = 0.3;
    let hi = 5;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (brinkZ(mid) > z) lo = mid;
      else hi = mid;
    }
    const x = (lo + hi) / 2;
    // which way is out: straight down the fall of the land just past the edge
    const d = 0.3;
    const gx = heightAt(x - 0.6 + d, z) - heightAt(x - 0.6 - d, z);
    const gz = heightAt(x - 0.6, z + d) - heightAt(x - 0.6, z - d);
    const gl = Math.hypot(gx, gz) || 1;
    const ox = -gx / gl;
    const oz = -gz / gl;
    // (in the boards' own frame, out is -Z and X runs across them)
    const turn = Math.atan2(-ox, -oz);
    const world = (lx: number, s: number): [number, number] => [x + lx * Math.cos(turn) - s * Math.sin(turn), z - lx * Math.sin(turn) - s * Math.cos(turn)];
    // the top of them: a short step up from the highest of the grass they lie on
    let top = -1e9;
    for (let s = -back; s <= 0; s += 0.19) for (const lx of [-wide / 2, 0, wide / 2]) top = Math.max(top, heightAt(...world(lx, s)));
    top += 0.11;
    this.at = { x, z, turn, y: top };
    const frame = () => wood.reset().translate(x, top, z).rotateY(turn);

    // the boards, laid across: no two quite alike
    const n = 8;
    const run = (back + out) / n;
    for (let i = 0; i < n; i++) {
      const s = -back + (i + 0.5) * run;
      const k = 0.86 + 0.14 * ((i * 7) % 5) / 4;
      const skew = ((i * 3) % 4 - 1.5) * 0.012;
      frame().translate(skew * 2, -0.05, -s).rotateY(skew).box(wide + ((i * 5) % 3) * 0.03, 0.05, run - 0.03, [WOOD_A[0] * k, WOOD_A[1] * k, WOOD_A[2] * k], [WOOD_B[0] * k, WOOD_B[1] * k, WOOD_B[2] * k], 1.4);
    }
    // two joists under them
    for (const lx of [-wide / 2 + 0.14, wide / 2 - 0.14]) frame().translate(lx, -0.19, -(out - back) / 2).box(0.1, 0.14, back + out - 0.06, DARK, WOOD_A, 0.8);
    // stakes at the landward end, driven into the turf beside the joists
    for (const lx of [-wide / 2 - 0.02, wide / 2 + 0.02]) {
      const [wx, wz] = world(lx, -back + 0.22);
      const g = heightAt(wx, wz);
      wood.reset().translate(wx, g - 0.25, wz).rotateY(turn).box(0.09, top - g + 0.36, 0.09, DARK, WOOD_A, 0.8);
    }
    // and a prop under each joist, from the rock a little way down the face
    for (const lx of [-wide / 2 + 0.14, wide / 2 - 0.14]) {
      const [fx, fz] = world(lx, 0.75);
      const [tx, tz] = world(lx, out - 0.25);
      beam(wood.reset(), [fx, heightAt(fx, fz) - 0.15, fz], [tx, top - 0.19, tz], 0.09, 0.09, DARK, WOOD_A);
    }
    wood.reset();

    // what is stood on: the whole of the top, in one piece
    walk.reset().translate(x, top - 0.08, z).rotateY(turn).translate(0, 0, -(out - back) / 2).box(wide, 0.08, back + out);
    const [mx, mz] = world(0, (out - back) / 2);
    this.c.boards.push([mx, mz, turn, wide / 2 + 0.05, (back + out) / 2 + 0.05, top - 0.4, top + 0.5]);
  }

  /** The stake and the rope. The rope lies on the land the whole way: across the turf to the lip,
   *  over it, and down the rock to where the valley floor begins. */
  private buildRope(wood: Builder) {
    const { x, back, foot } = ROPE;
    const b = brinkZ(x);
    // (the land as it is drawn and walked on, which between its corners is not quite the land as it is worked out)
    const ground = (z: number) => this.c.solid.surface(x, z, heightAt(x, z) + 1.5);
    const zs: number[] = [];
    for (let z = b - foot; z < b + back - 0.25; z += 0.2) zs.push(z);
    const raw = zs.map((z) => new Vector3(x, ground(z), z));
    // the stake: driven in leaning away from the pull, the rope twice round it
    const sz = b + back;
    const sg = ground(sz);
    wood.reset().translate(x, sg - 0.25, sz).rotateX(0.3).box(0.13, 0.9, 0.13, DARK, WOOD_B, 0.8);
    wood.reset().translate(x, sg - 0.25, sz).rotateX(0.3).translate(0, 0.9, 0).rotateY(0.6).box(0.15, 0.035, 0.15, WOOD_A, WOOD_B, 0.8);
    for (const up of [0.46, 0.53, 0.6]) wood.reset().translate(x, sg - 0.25, sz).rotateX(0.3).translate(0, up, 0).rotateY(up * 9).box(0.2, 0.06, 0.2, HEMP_DARK, HEMP, 1);
    raw.push(new Vector3(x, sg + 0.26, sz + 0.06));
    // which way is off the rock at each point: square to the way the rope runs, up and out over the valley
    let s = 0;
    this.line = raw.map((at, i) => {
      const a = raw[Math.max(0, i - 1)];
      const c = raw[Math.min(raw.length - 1, i + 1)];
      const tz = c.z - a.z;
      const ty = c.y - a.y;
      const tl = Math.hypot(tz, ty) || 1;
      if (i > 0) s += at.distanceTo(raw[i - 1]);
      return { at, off: new Vector3(0, tz / tl, -ty / tl), s, steep: smooth(0.75, 1.5, Math.abs(ty) / Math.max(1e-3, Math.abs(tz))) };
    });
    // the climb: all of it between the first and the last place where the land is too steep to walk
    // (below the lip: the last of it, where it goes up to the head of the stake, is nobody's climb)
    const first = this.line.findIndex((p) => p.steep >= STEEP.climb);
    let last = this.line.length - 1;
    while (last > 0 && (this.line[last].at.z > b || this.line[last].steep < STEEP.climb)) last--;
    this.low = this.line[Math.max(0, first)].s;
    this.high = this.line[last].s;
    // the rope itself, a hand's breadth clear of what it lies on, with a knot every so often and one at its end
    const pts = this.line.map((p) => p.at.clone().addScaledVector(p.off, 0.05));
    for (let i = 0; i < pts.length - 1; i++) {
      const dark = i % 2 === 0;
      beam(wood.reset(), [pts[i].x, pts[i].y, pts[i].z], [pts[i + 1].x, pts[i + 1].y, pts[i + 1].z], 0.06, 0.06, dark ? HEMP_DARK : HEMP, dark ? HEMP : HEMP_DARK);
    }
    let next = 0.25;
    for (let i = 0; i < pts.length - 2; i++) {
      if (this.line[i].s < next) continue;
      next += 2.3;
      wood.reset().translate(pts[i].x, pts[i].y - 0.06, pts[i].z).rotateY(0.7).rotateX(0.5).box(0.13, 0.13, 0.13, HEMP_DARK, HEMP, 1);
    }
    wood.reset();

  }

  /** The climber's arms: a sleeve and what comes out of the end of it. Each hangs from its hand. */
  private buildArms() {
    const c = this.c;
    this.sleeve = psxMaterial(c.engine.shared, { map: c.tex.canvas, vertexColors: true });
    this.paw = psxMaterial(c.engine.shared, { map: c.tex.canvas, vertexColors: true });
    for (let i = 0; i < 2; i++) {
      const hand = new Builder();
      // (a fist, a wrist's width at the cuff and broader across the knuckles; a sleeve that is round: neither a box)
      hand.reset().translate(0, -0.135, 0).prism(0.05, 0.062, 0.13, 6, { color: [0.8, 0.8, 0.8], colorTop: [1, 1, 1], capTop: true, capBottom: true });
      // (a thumb, on the inside)
      hand.reset().translate(i ? 0.06 : -0.06, -0.09, 0.02).prism(0.024, 0.02, 0.08, 5, { color: [0.8, 0.8, 0.8], colorTop: [1, 1, 1], capTop: true, capBottom: true });
      const sleeve = new Builder();
      sleeve.reset().translate(0, -0.745, 0).prism(0.07, 0.066, 0.45, 6, { color: [0.7, 0.7, 0.7], colorTop: [1, 1, 1], capTop: true, capBottom: true });
      sleeve.reset().translate(0, -0.12, 0).prism(0.078, 0.078, 0.04, 6, { color: [0.85, 0.85, 0.85], colorTop: [1, 1, 1], capTop: true, capBottom: true });
      // (the hand first, then the sleeve: hang() draws the sleeve out as far as the shoulder)
      const arm = new Group();
      for (const [b, mat] of [[hand, this.paw], [sleeve, this.sleeve]] as const) {
        const m = new Mesh(b.build(), mat);
        m.frustumCulled = false;
        arm.add(m);
      }
      arm.visible = false;
      c.root.add(arm);
      this.arms.push(arm);
    }
  }

  /** A point on the rope's line, `s` metres along it from its foot: where it is, which way is off the
   *  rock there, and how steep it is (0 a slope to walk up, 1 a face to climb). */
  private along(s: number, at: Vector3, off?: Vector3): number {
    const L = this.line;
    const last = L.length - 1;
    s = clamp(s, 0, L[last].s);
    let i = 1;
    while (i < last && L[i].s < s) i++;
    const a = L[i - 1];
    const b = L[i];
    const k = (s - a.s) / Math.max(1e-6, b.s - a.s);
    at.lerpVectors(a.at, b.at, k);
    off?.lerpVectors(a.off, b.off, k).normalize();
    return lerp(a.steep, b.steep, k);
  }

  /** How far along the rope the nearest part of it is that somebody could take hold of, if any of it is
   *  within `near` of them (from the knee to the top of the head): -1 if none is. */
  private within(p: Player, near: number): number {
    let best = near;
    let at = -1;
    for (const q of this.line) {
      if (q.s < this.low || q.s > this.high || q.steep < STEEP.hold) continue;
      const dy = q.at.y - clamp(q.at.y, p.y + 0.2, p.y + 1.7);
      const d = Math.hypot(q.at.x - p.x, dy, q.at.z - p.z);
      if (d < best) {
        best = d;
        at = q.s;
      }
    }
    return at;
  }

  /** The rope taking a weight: a dry creak, two narrow bands of noise that slide a little. (Nothing with
   *  a pitch to it, and nothing low.) */
  private strain(gain = 1, pan = 0) {
    const a = this.c.engine.audio;
    const f = 760 + Math.random() * 260;
    a.noise({ dur: 0.16, gain: 0.05 * gain, type: 'bandpass', f: [f, f * 1.2], q: 14, attack: 0.03, pan });
    a.noise({ dur: 0.1, gain: 0.03 * gain, type: 'bandpass', f: [f * 2.3, f * 2.05], q: 10, attack: 0.02, pan, at: 0.05 });
  }

  /** Take hold of the rope: nobody asked to, they walked (or fell) into it. */
  private take() {
    const e = this.c.engine;
    const p = e.player;
    if (this.climb) return;
    // they are taken hold of with their eye as nearly where it is as the rope allows
    const from = new Vector3(p.x, p.y + p.eye, p.z);
    let u = this.low;
    let best = 1e9;
    for (const q of this.line) {
      if (q.s < this.low || q.s > this.high) continue;
      this.eyeAt(q.s, this.tmp);
      const d = this.tmp.distanceTo(from);
      if (d < best) {
        best = d;
        u = q.s;
      }
    }
    // (The engine forgets the keys of whoever it takes hold of. Somebody walking up into the rope with
    // forward held means to go on up it, and somebody backing over the edge onto it means to go on down:
    // those are given back. Somebody who walked onto it from above, facing out over the valley, has
    // forward held too, and does not mean up: they hang until they ask.)
    const f = e.controls.f;
    const facing = -Math.cos(rad(p.yaw)) > 0.3;
    if (!e.hold((dt, pl) => this.haul(dt, pl))) return;
    if (f < 0 || (f > 0 && facing)) e.controls.f = f;
    this.climb = { u, t: 0, from, grabbed: Math.floor(u / CLIMB.haul), drop: -1 };
    // the arms are in whatever the visitor is wearing
    const palette = new Map(e.people.you.look.palette ?? []);
    const cloth = hex(palette.get('hoodie') ?? '#d9772b');
    const skin = hex(palette.get('fur') ?? palette.get('skin') ?? '#c9a27a');
    // (a little brighter than they would be: they are what the eye is on, and it is often night)
    (this.sleeve.uniforms.uTint.value as Vector3).set(cloth[0], cloth[1], cloth[2]).multiplyScalar(1.4);
    (this.paw.uniforms.uTint.value as Vector3).set(skin[0], skin[1], skin[2]).multiplyScalar(1.4);
    e.audio.noise({ dur: 0.09, gain: 0.08, type: 'bandpass', f: [1300, 700], q: 1 });
    this.strain(1.2);
  }

  /** Where the climber's eye is with their chest `s` metres along the rope: off the rock on the face,
   *  and standing over it where the land is only a slope. */
  private eyeAt(s: number, out: Vector3) {
    const off = this.tmp3;
    const steep = this.along(s + 0.3, out, off);
    out.addScaledVector(off, 0.55).y += 0.95 * (1 - steep);
    return steep;
  }

  /** Which way the rope runs just above somebody whose chest is `s` metres along it (toward the top),
   *  and how many degrees above level that is. */
  private upAt(s: number, out: Vector3): number {
    this.along(s + 1.6, out);
    this.along(s + 0.4, this.tmp3);
    out.sub(this.tmp3).normalize();
    return (Math.atan2(out.y, out.z) * 180) / Math.PI;
  }

  /** Let go of whoever is on it, and leave them be for a moment (see `shy`). */
  private release() {
    for (const arm of this.arms) arm.visible = false;
    this.climb = null;
    this.shy = 'held';
  }

  /** Every frame while the rope has hold of somebody: forward takes them up it, back down it, and with
   *  neither they hang where they are. False when it lets go of them: at either end of the climb, where
   *  they are on their feet again, or because they jumped. */
  private haul(dt: number, p: Player): boolean {
    const c = this.climb;
    const e = this.c.engine;
    const a = e.audio;
    const keys = e.controls;
    if (!c) return false;
    const eye = this.tmp;
    p.bob = 0;
    if (c.drop >= 0) {
      // Let go of: they fall, a little out from the rock. They are still ours for as long as the key is
      // down (and no longer than a quarter of a second), so that letting go is not also taken for a jump.
      c.drop += dt;
      p.vy -= 29 * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.lean += (0 - p.lean) * Math.min(1, dt * 8);
      if (keys.jump && c.drop < 0.25) return true;
      this.release();
      return false;
    }
    c.t += dt;
    Object.assign(p, { vx: 0, vy: 0, vz: 0, onGround: false });
    if (keys.jump) {
      c.drop = 0;
      p.vz = -1.3;
      for (const arm of this.arms) arm.visible = false;
      a.noise({ dur: 0.07, gain: 0.07, type: 'bandpass', f: [900, 1500], q: 1 });
      return true;
    }
    const turn = (to: number, by: number) => {
      let d = (to - p.yaw) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      p.yaw += d * Math.min(1, by);
    };
    // (not before they have hold of it)
    const f = c.t > 0.2 ? clamp(keys.f, -1, 1) : 0;
    c.u += f * (f > 0 ? CLIMB.up : CLIMB.down) * dt;
    // Past either end of the climb the land can be walked: they are stood on it, and it lets go.
    if ((c.u <= this.low && f < 0) || (c.u >= this.high && f > 0)) {
      this.eyeAt(clamp(c.u, this.low, this.high), eye);
      const g = this.c.solid.floor(eye.x, eye.z, eye.y);
      Object.assign(p, { x: eye.x, y: g > eye.y - 2.4 ? g : eye.y - p.eye, z: eye.z, lean: 0, onGround: g > eye.y - 2.4 });
      footfall(a, f > 0 ? 'grass' : 'rock', 1, 0.1);
      this.release();
      return false;
    }
    c.u = clamp(c.u, this.low, this.high);
    // hand over hand: the chest goes up (or down) in surges, one to each hand, quickest in the middle of
    // the pull and slowest as the hands change
    const n = Math.floor(c.u / CLIMB.haul);
    const k = c.u / CLIMB.haul - n;
    const s = CLIMB.haul * (n + k - (0.5 * Math.sin(k * Math.PI * 2)) / (Math.PI * 2));
    const steep = this.eyeAt(s, eye);
    this.facing = clamp(this.upAt(s, this.up) - lerp(6, 30, steep), 6, 62);
    if (c.t < 0.32) {
      // up to the rope, turning to face the rock and to look up the way it goes
      eye.lerpVectors(c.from, eye, smooth(0, 1, c.t / 0.32));
      turn(180, dt * 9);
      p.pitch += (this.facing - p.pitch) * Math.min(1, dt * 7);
    } else if (f) {
      // Going up they look up the rope, a little into the rock, where their hands are; going either way
      // they are turned back toward it. Gently: it can be turned away from, and comes round again. (Hung
      // still, the view is their own.)
      if (f > 0) p.pitch += (this.facing - p.pitch) * Math.min(1, dt * 2.6);
      turn(180, dt * 2);
    }
    // the head goes over toward the hand that is pulling, and nods at the top of each pull
    const side = n % 2 ? 1 : -1;
    p.lean += (side * 2.4 * steep - p.lean) * Math.min(1, dt * 9);
    eye.y -= 0.035 * steep * Math.sin(k * Math.PI) + (1 - steep) * 0.03 * Math.sin(k * Math.PI * 2);
    this.hands(s, n, k, steep, eye);
    if (n !== c.grabbed) {
      c.grabbed = n;
      if (steep > 0.4) {
        // a hand taking hold; and every so often the rope taking the weight
        a.noise({ dur: 0.05, gain: 0.07, type: 'bandpass', f: 800 + Math.random() * 500, q: 1.1, pan: side * 0.3 });
        a.tone({ f: [150, 110], dur: 0.05, gain: 0.03, pan: side * 0.3 });
        if (n % 3 === 1) this.strain(1, side * 0.2);
      } else footfall(a, 'rock', 0.8, side * 0.16);
    }
    Object.assign(p, { x: eye.x, y: eye.y - p.eye, z: eye.z });
    return true;
  }

  /** Put the two hands on the rope. `n` counts the pulls and `f` is how far through this one they are:
   *  the hand whose pull it is holds the rope where it took it, while the chest comes up past it; the
   *  other lets go below and reaches up for the next hold. */
  private hands(s: number, n: number, f: number, steep: number, eye: Vector3) {
    const at = this.tmp2;
    const off = this.tmp3;
    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i];
      // (where the slope can be walked, the rope is at their feet and their hands are their own business)
      arm.visible = steep > 0.45;
      if (!arm.visible) continue;
      const pulling = n % 2 === i;
      // how far above the chest the hand is: the puller starts at full reach and ends by the hip; the other goes back up
      const rel = pulling ? CLIMB.reach - CLIMB.haul * (f - (0.5 * Math.sin(f * Math.PI * 2)) / (Math.PI * 2)) : lerp(CLIMB.reach - CLIMB.haul, CLIMB.reach, smooth(0.08, 0.92, f));
      this.along(s + rel, at, off);
      // (the reaching hand comes away from the rope on its way up)
      at.addScaledVector(off, 0.06 + (pulling ? 0 : 0.1 * Math.sin(f * Math.PI)));
      at.x += (i ? -0.045 : 0.045) + (pulling ? 0 : (i ? -0.05 : 0.05) * Math.sin(f * Math.PI));
      arm.position.copy(at);
      this.hang(arm, eye, i ? 1 : -1);
    }
  }

  /** Turn an arm so that it runs from its hand back toward the elbow it belongs to, and draw its
   *  sleeve out that far. The elbows are where they are in any first-person view of somebody's own
   *  arms: low and wide, just out of the foot of the picture, so that each forearm comes up into it
   *  from a corner and is seen along its length. (They go by where the climber's body is facing, not
   *  by where the visitor has turned to look: the arms do not swing about when the head does.) */
  private hang(arm: Group, eye: Vector3, side: number) {
    const pr = (this.facing * Math.PI) / 180;
    const cp = Math.cos(pr);
    const sp = Math.sin(pr);
    // (the climber faces the rock, down +Z: their right is the world's -X, and ahead of them tips up by `facing`)
    const elbow = this.tmp3.set(eye.x - side * 0.36, eye.y - 0.46 * cp + 0.42 * sp, eye.z + 0.46 * sp + 0.42 * cp);
    elbow.sub(arm.position);
    const far = elbow.length();
    arm.quaternion.copy(this.quat.setFromUnitVectors(DOWN, elbow.divideScalar(far || 1)));
    arm.children[1].scale.y = Math.max(0.7, (far + 0.25) / 0.5);
  }

  /** Where somebody is on the boards: how far across them and how far out. */
  private where(p: Player): [number, number] {
    const a = this.at;
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    return [dx * Math.cos(a.turn) - dz * Math.sin(a.turn), -(dx * Math.sin(a.turn) + dz * Math.cos(a.turn))];
  }

  /** While somebody is walking about. */
  tick(dt: number, p: Player) {
    const e = this.c.engine;
    // The rope: whoever comes within reach of it, where it is a climb, has hold of it. (On foot, or in
    // the air: it can be caught on the way down.)
    if (!this.climb && !e.carried) {
      if (this.shy) {
        if (this.within(p, 0.95) < 0) this.shy = '';
        else if (this.shy === 'held' && e.controls.f <= 0) this.shy = 'ready';
        else if (this.shy === 'ready' && e.controls.f > 0 && p.onGround) this.shy = '';
      }
      if (!this.shy && !p.swimming && !p.flying && this.within(p, CLIMB.near) >= 0) this.take();
    }
    const [lx, s] = this.where(p);
    const over = Math.abs(lx) < BOARD.wide / 2 + 0.1 && s > -BOARD.back - 0.1 && s < BOARD.out + 0.1;
    const onBoards = over && p.onGround && Math.abs(p.y - this.at.y) < 0.3;
    if (this.told === 'no') {
      if (onBoards) {
        this.told = 'warned';
        this.off = 0;
        this.blip();
      }
    } else if (this.told === 'warned') {
      if (onBoards || (over && !p.onGround)) this.off = 0;
      else if (p.onGround || p.swimming) {
        // back on the grass: nothing more to be said
        this.off += dt;
        if (this.off > 0.12) this.told = 'no';
      } else if (this.c.solid.floor(p.x, p.z, p.y + 0.3) < p.y - 3) {
        // off the boards with a long way to go
        this.told = 'falling';
        this.t = 0;
      }
    } else {
      const was = this.t;
      this.t += dt;
      if (was < BEAT && this.t >= BEAT) this.thud();
      // the ground: it is gone at once
      if (p.onGround || p.swimming) this.told = 'no';
    }
  }

  private blip() {
    const a = this.c.engine.audio;
    a.tone({ f: 660, dur: 0.05, type: 'square', gain: 0.05, lp: 2400 });
    a.tone({ f: 990, dur: 0.07, type: 'square', gain: 0.05, lp: 2400, at: 0.055 });
  }

  private thud() {
    const a = this.c.engine.audio;
    a.tone({ f: [150, 62], dur: 0.26, type: 'sawtooth', gain: 0.16, lp: 700 });
    a.noise({ dur: 0.05, gain: 0.12, type: 'bandpass', f: 1800, q: 1.2 });
  }

  /** The words, set square in the middle of the frame: plain, loud, and gone the moment they are done with. */
  hud(hud: Hud) {
    const e = this.c.engine;
    if (!e.exploring || e.inScope) return;
    if (this.told === 'no') return;
    const rest = this.told === 'falling' ? this.t - BEAT : -1;
    // (the frame's loud type: see Hud.shout. The rest of it lands a size bigger still, and settles.)
    hud.shout(SAID, rest >= 0 ? { words: REST, color: RED, kick: rest < 0.07 } : undefined);
  }

  /** Somebody stepped in, or back out. (The boards and the rope are there either way: the page's view has them too.) */
  explore(_on: boolean) {
    this.told = 'no';
    this.shy = '';
    this.climb = null;
    for (const arm of this.arms) arm.visible = false;
  }

  dispose() {
    this.mesh.geometry.dispose();
    for (const arm of this.arms) for (const m of arm.children) (m as Mesh).geometry.dispose();
    this.sleeve.dispose();
    this.paw.dispose();
  }
}
