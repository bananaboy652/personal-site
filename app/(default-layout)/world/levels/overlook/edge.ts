// THE OVERLOOK: THE EDGE
// Two ways of dealing with the cliff, for somebody walking about.
//
// By the telescope, a few boards run out over the drop from the west flank of
// the spur: somewhere to jump from, and nothing else. Whoever steps onto them
// is told there is no fall damage. Once they are in the air they are told the
// rest.
//
// In the notch, a stake in the grass at the lip and a rope from it down the
// face to the foot of the cliff: the way back up. From the foot of it the
// visitor goes up hand over hand, seeing their own hands on the rope (the
// colours of whatever they are wearing), a good deal quicker than anybody
// could. It does not go the other way: from the top, the rope has the same to
// say as the boards.
//
// None of it is there in the camp's own framed view (see explore.ts): it is
// shown when somebody steps in, and hidden again when they step back.
import { Group, Mesh, Quaternion, type ShaderMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { type Hud, type RGBA, INK } from '../../engine/hud';
import { type RGB, clamp, hex, lerp, smooth } from '../../engine/math';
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
/** Going up it: metres a second (nobody climbs like this; nobody wants to watch somebody who does not),
 *  how far each hand hauls, and how far above the chest a hand takes hold. */
const CLIMB = { speed: 4.2, haul: 1.12, reach: 1.0 };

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
  /** said by hand (somebody tried to climb down a rope): seconds it has left */
  private aside = 0;
  /** things to use: the foot of the rope, and the stake at the top of it */
  readonly interactables: Interactable[] = [];
  /** The rope's line, from its foot to the stake: points on the rock (or the turf) under it, how far
   *  along it each is, and which way is off the rock there. */
  private line: { at: Vector3; off: Vector3; s: number; steep: number }[] = [];
  /** how far along it the lip is, and where whoever comes up it is left standing */
  private lip = 0;
  private landing = new Vector3();
  /** the climber's two arms (left, right): hung from the hand, which is where each is put */
  private arms: Group[] = [];
  private sleeve!: ShaderMaterial;
  private paw!: ShaderMaterial;
  /** going up: how far along the rope the chest is, the stage of it, and time in that stage */
  private climb: { s: number; stage: 'take' | 'haul' | 'over'; t: number; from: Vector3; hand: number; grabbed: number } | null = null;
  private foot!: Interactable;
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
    this.mesh.visible = false;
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
    // the lip: where the turf stops and the face begins
    this.lip = this.line.find((p) => p.at.z >= b + 0.1)?.s ?? s;
    this.landing.set(x + 0.55, ground(b + 1.5), b + 1.5);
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

    const e = this.c.engine;
    // the foot of it: wherever on its lowest stretch the visitor is nearest (see tick)
    this.foot = {
      id: 'rope', label: 'Climb the rope', center: this.line[4].at.clone().add(new Vector3(0, 0.9, 0)), radius: 0.6, reach: 3.4, walkOnly: true, marker: false,
      hidden: () => e.carried || e.player.y > this.line[0].at.y + 9,
      onClick: () => this.take(),
    };
    // the stake: it does not go down
    this.interactables.push(this.foot, {
      id: 'stake', label: 'Climb down the rope', center: new Vector3(x, sg + 0.35, sz - 0.15), radius: 0.5, reach: 3, walkOnly: true, marker: false,
      hidden: () => e.carried,
      onClick: () => this.say(),
    });
  }

  /** The climber's arms: a sleeve and what comes out of the end of it. Each hangs from its hand. */
  private buildArms() {
    const c = this.c;
    this.sleeve = psxMaterial(c.engine.shared, { map: c.tex.canvas, vertexColors: true });
    this.paw = psxMaterial(c.engine.shared, { map: c.tex.canvas, vertexColors: true });
    for (let i = 0; i < 2; i++) {
      const hand = new Builder();
      hand.reset().translate(0, -0.07, 0).box(0.1, 0.13, 0.115, [0.8, 0.8, 0.8], [1, 1, 1], 1);
      // (a thumb, on the inside)
      hand.reset().translate(i ? 0.06 : -0.06, -0.05, 0.02).box(0.04, 0.08, 0.05, [0.8, 0.8, 0.8], [1, 1, 1], 1);
      const sleeve = new Builder();
      sleeve.reset().translate(0, -0.52, 0).box(0.125, 0.45, 0.125, [0.7, 0.7, 0.7], [1, 1, 1], 1.5);
      sleeve.reset().translate(0, -0.1, 0).box(0.14, 0.04, 0.14, [0.85, 0.85, 0.85], [1, 1, 1], 1.5);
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

  /** Take hold of the rope and start up it. */
  private take() {
    const e = this.c.engine;
    const p = e.player;
    if (this.climb) return;
    // start from the part of it they are standing by
    let s = 0;
    let best = 1e9;
    for (const q of this.line) {
      const d = Math.hypot(q.at.x - p.x, q.at.y - p.y, q.at.z - p.z);
      if (d < best) {
        best = d;
        s = q.s;
      }
    }
    s = Math.min(s, this.lip - 3);
    const from = new Vector3(p.x, p.y + p.eye, p.z);
    if (!e.hold((dt, pl) => this.haul(dt, pl))) return;
    this.climb = { s, stage: 'take', t: 0, from, hand: 0, grabbed: -1 };
    // the arms are in whatever the visitor is wearing
    const palette = new Map(e.people.you.look.palette ?? []);
    const cloth = hex(palette.get('hoodie') ?? '#d9772b');
    const skin = hex(palette.get('fur') ?? palette.get('skin') ?? '#c9a27a');
    // (a little brighter than they would be: they are what the eye is on, and it is often night)
    (this.sleeve.uniforms.uTint.value as Vector3).set(cloth[0], cloth[1], cloth[2]).multiplyScalar(1.4);
    (this.paw.uniforms.uTint.value as Vector3).set(skin[0], skin[1], skin[2]).multiplyScalar(1.4);
    e.audio.noise({ dur: 0.09, gain: 0.08, type: 'bandpass', f: [1300, 700], q: 1 });
    e.audio.tone({ f: [130, 96], dur: 0.2, type: 'sawtooth', gain: 0.045, lp: 600, vib: [9, 14] });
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

  /** Every frame while the rope has hold of somebody. False when they are up, and it lets go. */
  private haul(dt: number, p: Player): boolean {
    const c = this.climb;
    const e = this.c.engine;
    const a = e.audio;
    if (!c) return false;
    c.t += dt;
    const eye = this.tmp;
    const turn = (to: number, by: number) => {
      let d = (to - p.yaw) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      p.yaw += d * Math.min(1, by);
    };
    p.bob = 0;
    Object.assign(p, { vx: 0, vy: 0, vz: 0, onGround: false });

    if (c.stage === 'take') {
      // up to the rope, turning to face the rock and to look up the way it goes
      const k = smooth(0, 1, c.t / 0.42);
      const steep = this.eyeAt(c.s, eye);
      eye.lerpVectors(c.from, eye, k);
      turn(180, dt * 9);
      this.facing = clamp(this.upAt(c.s, this.up) - lerp(6, 30, steep), 6, 62);
      p.pitch += (this.facing - p.pitch) * Math.min(1, dt * 7);
      if (c.t >= 0.42) {
        c.stage = 'haul';
        c.t = 0;
      }
    } else if (c.stage === 'haul') {
      // hand over hand: the chest goes up in surges, one to each hand
      const beat = CLIMB.haul / CLIMB.speed;
      const n = Math.floor(c.t / beat);
      const f = c.t / beat - n;
      // (each surge is quickest in the middle of the pull and slowest as the hands change)
      const s = c.s + CLIMB.haul * (n + f - (0.5 * Math.sin(f * Math.PI * 2)) / (Math.PI * 2));
      const steep = this.eyeAt(s, eye);
      // They look up the rope, a little into the rock, where their hands are: the view is brought back
      // to that gently, so that it can be turned away from, and comes round again.
      this.facing = clamp(this.upAt(s, this.up) - lerp(6, 30, steep), 6, 62);
      p.pitch += (this.facing - p.pitch) * Math.min(1, dt * 2.6);
      turn(180, dt * 2);
      // the head goes over toward the hand that is pulling, and nods at the top of each pull
      const side = (n + c.hand) % 2 ? 1 : -1;
      p.lean += (side * 2.4 * steep - p.lean) * Math.min(1, dt * 9);
      eye.y -= 0.035 * steep * Math.sin(f * Math.PI) + (1 - steep) * 0.03 * Math.sin(f * Math.PI * 2);
      this.hands(s, n + c.hand, f, steep, eye);
      if (n !== c.grabbed) {
        c.grabbed = n;
        if (steep > 0.4) {
          // a hand taking hold; and every so often the rope taking the weight
          a.noise({ dur: 0.05, gain: 0.07, type: 'bandpass', f: 800 + Math.random() * 500, q: 1.1, pan: side * 0.3 });
          a.tone({ f: [150, 110], dur: 0.05, gain: 0.03, pan: side * 0.3 });
          if (n % 3 === 1) a.tone({ f: [118, 92], dur: 0.22, type: 'sawtooth', gain: 0.035, lp: 520, vib: [11, 12] });
        } else footfall(a, 'rock', 0.8, side * 0.16);
      }
      if (s >= this.lip - 0.7) {
        c.stage = 'over';
        c.t = 0;
        c.from.copy(eye);
        footfall(a, 'grass', 1, -0.15);
      }
    } else {
      // over the lip: both hands on the turf, a heave, and onto the feet
      const k = c.t / 0.85;
      const up = smooth(0, 0.7, k);
      const on = smooth(0.35, 1, k);
      const L = this.landing;
      eye.set(lerp(c.from.x, L.x, on), lerp(c.from.y, L.y + p.eye, up), lerp(c.from.z, L.z, on));
      p.lean += (0 - p.lean) * Math.min(1, dt * 8);
      p.pitch += (-6 - p.pitch) * Math.min(1, dt * 4);
      this.facing += (-6 - this.facing) * Math.min(1, dt * 4);
      const lip = this.tmp2;
      this.along(this.lip + 0.25, lip);
      for (let i = 0; i < 2; i++) {
        const arm = this.arms[i];
        // (they are let go of as the knees come up onto the turf)
        arm.visible = k < 0.38;
        arm.position.set(lip.x + (i ? -0.26 : 0.26), lip.y + 0.07, lip.z);
        this.hang(arm, eye, i ? 1 : -1);
      }
      if (k >= 0.5 && k - dt / 0.85 < 0.5) footfall(a, 'grass', 1, 0.15);
      if (k >= 1) {
        for (const arm of this.arms) arm.visible = false;
        Object.assign(p, { x: L.x, y: L.y, z: L.z, lean: 0, onGround: true });
        this.climb = null;
        return false;
      }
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

  /** Say it by hand: the warning, and the rest after a pause, for a few seconds. */
  say() {
    if (this.told !== 'no') return;
    this.aside = 3.6;
    this.blip();
  }

  /** While somebody is walking about. */
  tick(dt: number, p: Player) {
    const audio = this.c.engine.audio;
    // the rope can be taken hold of anywhere along its lowest stretch: the prompt is wherever on it they are nearest
    if (!this.climb) {
      let best = 1e9;
      for (const q of this.line) {
        if (q.s > 9) break;
        const d = Math.hypot(q.at.x - p.x, q.at.y + 0.9 - (p.y + 1.2), q.at.z - p.z);
        if (d < best) {
          best = d;
          (this.foot.center as Vector3).set(q.at.x, q.at.y + 0.9, q.at.z);
        }
      }
    }
    const [lx, s] = this.where(p);
    const over = Math.abs(lx) < BOARD.wide / 2 + 0.1 && s > -BOARD.back - 0.1 && s < BOARD.out + 0.1;
    const onBoards = over && p.onGround && Math.abs(p.y - this.at.y) < 0.3;
    if (this.aside > 0) {
      const before = this.aside;
      this.aside -= dt;
      if (before > 2.7 && this.aside <= 2.7) this.thud();
    }
    if (this.told === 'no') {
      if (onBoards) {
        this.told = 'warned';
        this.aside = 0;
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
    void audio;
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
    const byHand = this.told === 'no' && this.aside > 0;
    if (this.told === 'no' && !byHand) return;
    const rest = byHand ? (this.aside <= 2.7 ? 2.7 - this.aside : -1) : this.told === 'falling' ? this.t - BEAT : -1;
    const u = hud.unit;
    // (two sizes up from everything else the frame says, where the frame is wide enough to take it)
    const big = hud.measure(SAID, 2) + 28 * u < hud.w ? 2 : 1;
    // the rest of it lands a size bigger still, and settles
    const size = big + 1 + (rest >= 0 && rest < 0.07 ? 1 : 0);
    const wa = hud.measure(SAID, big);
    const wb = rest >= 0 ? hud.measure(REST, size) : 0;
    const pad = 8 * u;
    const bw = Math.max(wa, wb) + pad * 2;
    const ha = 7 * big * u;
    const gap = 7 * u;
    const hb = rest >= 0 ? 7 * (big + 1) * u + gap : 0;
    const bh = ha + hb + pad * 2;
    const cx = Math.round(hud.w / 2);
    const x = Math.round(cx - bw / 2);
    const y = Math.round(hud.h * 0.3 - bh / 2);
    const edge: RGBA = [INK[0], INK[1], INK[2], 1];
    hud.rect(x - u, y - u, bw + 2 * u, bh + 2 * u, edge);
    hud.rect(x, y, bw, bh, [0, 0, 0, 0.92]);
    hud.text(SAID, Math.round(cx - wa / 2), y + pad, INK, big, false);
    if (rest >= 0) hud.text(REST, Math.round(cx - wb / 2), y + pad + ha + gap - (size - big - 1) * 3 * u, RED, size, false);
  }

  /** Somebody stepped in, or back out. */
  explore(on: boolean) {
    this.mesh.visible = on;
    this.told = 'no';
    this.aside = 0;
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
