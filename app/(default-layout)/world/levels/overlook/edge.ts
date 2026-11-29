// THE OVERLOOK: THE EDGE
// Two ways of dealing with the cliff, for somebody walking about.
//
// By the telescope, a few boards run out over the drop from the west flank of
// the spur: somewhere to jump from, and nothing else. Whoever steps onto them
// is told there is no fall damage. Once they are in the air they are told the
// rest.
//
// Neither is there in the camp's own framed view (see explore.ts): they are
// shown when somebody steps in, and hidden again when they step back.
import { type Group, Mesh } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { type Hud, type RGBA, INK } from '../../engine/hud';
import type { RGB } from '../../engine/math';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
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

/** The boards: how far along the flank they are (z), how wide, how far back onto the grass they come
 *  and how far out over the drop they go. */
const BOARD = { z: -13.9, wide: 1.0, back: 0.95, out: 1.75 };
/** What whoever steps onto them is told, and then the rest of it. */
const SAID = "There's no fall damage...";
const REST = 'probably.';
/** how long after they have left the boards the rest of it arrives: a beat, and they are still falling */
const BEAT = 0.2;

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

  constructor(private c: EdgeCtx) {
    const wood = new Builder();
    const walk = new Builder();
    this.buildBoard(wood, walk);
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
    const y = Math.round(hud.h * 0.6);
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
  }

  dispose() {
    this.mesh.geometry.dispose();
  }
}
