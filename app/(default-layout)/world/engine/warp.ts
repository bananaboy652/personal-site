// THE STONES THAT CALL ON THE GATE
// A place can have three standing stones, one for each of the three places
// the gate goes round. They are a way of calling on the gate from where they
// stand, without going all the way out to it.
//
// On the Overlook's beach a stone does all of it. Use the stone of another
// place: the stone gathers itself, sparks climbing off its sign; out in the
// bay the gate answers, far brighter than it ever stands; and whoever asked is
// taken, off the beach and out across the water into it, all at once, as its
// light comes out to meet them. Use the place's own stone and it is the tower
// that is called on, and answers.
//
// At the Switchback's shrine a stone only chooses (`door`). It gathers itself
// in the same way and then burns on, and the gate keeps a light on for whoever
// asked. The place has a door of its own that it fills with that light, and it
// is walking through the door that does the taking (`through`): from there on
// it is the same, all at once, out across the valley and into the gate.
import { Vector3 } from 'three';
import type { Engine } from './engine';
import type { GlowBatch, Particles } from './fx';
import type { Hud } from './hud';
import type { Gate } from './kit';
import { type RGB, clamp, lerp, smooth } from './math';
import type { Player } from './player';
import type { WorldDef } from './worlds';

export interface WarpCtx {
  engine: Engine;
  glows: GlowBatch;
  /** a pool of small bright points */
  spray: Particles;
  gate: Gate;
  /** where the gate stands, the height of what it stands on, and how far above that the middle of it is (6.5 unless said) */
  arch: { x: number; z: number; base: number; mid?: number };
  /** this place's own stone was used: the tower is hailed, and answers */
  hail(): void;
  rand(): number;
  /** the stones here only choose: the taking is done by a door of the place's own (see `through`) */
  door?: boolean;
}

interface Stone {
  world: WorldDef;
  /** the middle of its sign, and which way that faces */
  sign: Vector3;
  out: Vector3;
  glow: number;
  /** what its sign burns with, if not the colour of embers */
  color?: RGB;
}

/** Seconds from the stone being used: how long it gathers itself, when the gate begins to answer, when
 *  whoever asked is taken, and when they reach the gate. */
const CHARGE = 1.45;
const ANSWER = 0.95;
const TAKEN = 1.6;
const THERE = 2.55;
/** the colour of the gate's light */
const LIGHT = [0.62, 0.95, 1.0];
const EMBERS: RGB = [1.3, 0.75, 0.36];

export class Warp {
  /** how much brighter than usual the carved signs burn (the Overlook adds it to what nearness gives them) */
  burn = 0;
  private stones: Stone[] = [];
  private going: { stone: Stone; t: number; from: Vector3; done: boolean; held: boolean; boomed: boolean } | null = null;
  /** where the stones only choose: the one that has been, and for how long */
  private chosen: { stone: Stone; t: number } | null = null;
  private aura: number;
  private sparks = 0;

  constructor(private c: WarpCtx) {
    this.aura = c.glows.add(c.arch.x, c.arch.base + 9, c.arch.z, 1, [0, 0, 0]);
  }

  /** A stone, for a place: where the middle of its sign is, which way it faces, and (if not the colour
   *  of embers) what it burns with. Returns what using it does. */
  add(world: WorldDef, sign: Vector3, out: Vector3, color?: RGB): () => void {
    const stone: Stone = { world, sign, out, color, glow: this.c.glows.add(sign.x + out.x * 0.25, sign.y, sign.z + out.z * 0.25, 0.6, [0, 0, 0]) };
    this.stones.push(stone);
    return () => this.use(stone);
  }

  /** What a stone offers: its own place's stone calls on the tower, the others on the gate. Where the
   *  stones only choose, another place's opens the way there, and a way that is open can be shut again
   *  at the stone that opened it or at the place's own. */
  label(world: WorldDef) {
    const home = world.id === this.c.engine.level?.id;
    if (this.c.door) {
      if (this.chosen && (home || this.chosen.stone.world === world)) return 'Close the way';
      if (!home) return `Open the way to ${world.title}`;
    }
    return home ? 'Hail the tower' : `Go to ${world.title}`;
  }

  /** Where the stones only choose: the place the open way leads to, if one is open. */
  get bound(): WorldDef | null {
    return this.chosen?.stone.world ?? null;
  }

  /** Where the stones only choose: how far the way has opened, 0..1. The place fills its door with this. */
  get open() {
    return this.chosen ? smooth(CHARGE * 0.5, CHARGE, this.chosen.t) : 0;
  }

  /** Somebody is on their way to the gate. */
  get taking() {
    return !!this.going?.held;
  }

  private use(stone: Stone) {
    const e = this.c.engine;
    if (this.going || e.carried) return;
    const home = stone.world.id === e.level?.id;
    if (this.c.door) {
      const had = this.chosen;
      if (had && (home || had.stone === stone)) {
        this.shut();
        return;
      }
      if (!home) {
        // (another stone was lit: it goes out as this one takes over)
        if (had) this.c.glows.setColor(had.stone.glow, 0, 0, 0);
        this.chosen = { stone, t: 0 };
        this.gather(stone);
        return;
      }
    }
    const p = e.player;
    this.going = { stone, t: 0, from: new Vector3(p.x, p.y, p.z), done: false, held: false, boomed: false };
    this.gather(stone);
  }

  /** The stone gathering itself: a note that climbs, and the air drawing in. */
  private gather(stone: Stone) {
    const a = this.c.engine.audio;
    a.tone({ f: [a.hz(-12), a.hz(12)], dur: CHARGE * 1.1, type: 'sawtooth', gain: 0.07, lp: 1200, attack: 0.35, send: 0.6 });
    a.noise({ dur: CHARGE * 1.15, gain: 0.11, type: 'bandpass', f: [280, 3400], q: 1.5, attack: CHARGE * 0.85, send: 0.5 });
    a.chime([0, 7, 14][this.stones.indexOf(stone) % 3], { gain: 0.14, decay: 3 });
  }

  /** The way that was open is shut again: the stone goes out, and the gate stands as it did. */
  private shut() {
    const a = this.c.engine.audio;
    this.chosen = null;
    a.tone({ f: [a.hz(0), a.hz(-12)], dur: 0.6, type: 'triangle', gain: 0.06, lp: 900, send: 0.6 });
  }

  /** Where the stones only choose: whoever chose has walked through the door, and is taken at once,
   *  as from the beach. False if no way is open yet, or they are in no state to be taken. */
  through(): boolean {
    const e = this.c.engine;
    const ch = this.chosen;
    if (!ch || this.going || e.carried || this.open < 1) return false;
    const p = e.player;
    // (the stone has gathered itself and the gate has heard already: this is the moment of being taken)
    this.going = { stone: ch.stone, t: TAKEN, from: new Vector3(p.x, p.y, p.z), done: false, held: false, boomed: false };
    return true;
  }

  /** While somebody is walking about. */
  tick(dt: number) {
    const c = this.c;
    const e = c.engine;
    const g = this.going;
    if (!g) {
      if (this.chosen) this.wait(dt);
      else this.settle();
      return;
    }
    g.t += dt;
    const t = g.t;
    const s = g.stone;
    const a = e.audio;
    const home = s.world.id === e.level?.id;

    // -- the stone: its sign burns up, and sparks climb off it faster and faster
    const k = clamp(t / CHARGE);
    const hot = k * k * (home && g.done ? Math.max(0, 1 - (t - CHARGE) / 1.2) : 1);
    this.kindle(s, hot, (10 + 110 * hot) * (t < TAKEN ? 1 : 0), dt);

    if (home) {
      // -- this place's own: it is the tower that hears
      if (t >= CHARGE && !g.done) {
        g.done = true;
        c.hail();
      }
      if (t > CHARGE + 1.3) this.going = null;
      return;
    }

    // -- another place's: the gate answers from far off, and its light comes out to meet whoever asked
    const answer = smooth(ANSWER, TAKEN + 0.25, t);
    c.gate.surge = answer * 3.4;
    const reach = smooth(ANSWER + 0.2, THERE, t);
    c.glows.setSize(this.aura, 1 + 240 * reach * reach);
    c.glows.setColor(this.aura, LIGHT[0] * 0.5 * answer, LIGHT[1] * 0.5 * answer, LIGHT[2] * 0.5 * answer);
    if (t >= ANSWER && !g.boomed) {
      g.boomed = true;
      a.tone({ f: [70, 34], dur: 1.2, type: 'sine', gain: 0.3, send: 0.9 });
      a.tone({ f: a.hz(0, 1), dur: 1.6, type: 'triangle', gain: 0.08, attack: 0.2, send: 1 });
      a.tone({ f: a.hz(7, 1), dur: 1.6, type: 'triangle', gain: 0.06, attack: 0.3, send: 1 });
    }
    if (t >= TAKEN && !g.held) {
      g.held = e.hold((_dt, p) => this.take(p));
      // (if something else has hold of them, or they are in something, the stone lets it go)
      if (!g.held) {
        this.going = null;
        return;
      }
      a.noise({ dur: THERE - TAKEN + 0.5, gain: 0.34, type: 'bandpass', f: [240, 5200], q: 0.8, attack: THERE - TAKEN - 0.15, send: 0.4 });
      a.tone({ f: [90, 520], dur: THERE - TAKEN + 0.2, type: 'sawtooth', gain: 0.1, lp: 1800, attack: 0.3 });
    }
    if (t >= THERE - 0.3 && !g.done) {
      g.done = true;
      e.onTravel?.(s.world.id);
    }
    // (nothing came of it: nowhere to go from here. Put them down where they are.)
    if (t > THERE + 4) {
      this.going = null;
      this.chosen = null;
    }
  }

  /** A stone's sign burning, and sparks climbing off it: `hot` is 0..1, `rate` how many sparks a second. */
  private kindle(s: Stone, hot: number, rate: number, dt: number) {
    const c = this.c;
    const [cr, cg, cb] = s.color ?? EMBERS;
    this.burn = 2.6 * hot;
    c.glows.setSize(s.glow, 0.6 + 2.6 * hot);
    c.glows.setColor(s.glow, cr * hot, cg * hot, cb * hot);
    this.sparks += dt * rate;
    while (this.sparks >= 1) {
      this.sparks -= 1;
      const r = c.rand;
      const side = (r() - 0.5) * 0.7;
      c.spray.spawn({
        x: s.sign.x + s.out.x * 0.12 - s.out.z * side, y: s.sign.y + (r() - 0.5) * 0.7, z: s.sign.z + s.out.z * 0.12 + s.out.x * side,
        vx: s.out.x * (0.3 + r()) + (r() - 0.5) * 0.8, vy: 1.2 + r() * (2 + 5 * hot), vz: s.out.z * (0.3 + r()) + (r() - 0.5) * 0.8,
        life: 0.5 + r() * 0.7, size: 0.1 + 0.08 * hot, color: s.color ?? [1.3, 0.8, 0.35], fade: s.color ? [s.color[0] * 0.3, s.color[1] * 0.3, s.color[2] * 0.3] : [0.5, 0.12, 0.02], gravity: -1.5, wander: 0.6,
      });
    }
  }

  /** Where the stones only choose, and one has been: it gathers itself as it would to take somebody,
   *  then burns on quietly with the odd spark, and the gate keeps a light on for whoever asked. */
  private wait(dt: number) {
    const ch = this.chosen;
    if (!ch) return;
    ch.t += dt;
    const k = clamp(ch.t / CHARGE);
    const hot = ch.t < CHARGE ? k * k : 0.3 + 0.7 * Math.exp(-(ch.t - CHARGE) * 2.5);
    this.kindle(ch.stone, hot, ch.t < CHARGE ? 10 + 110 * hot : 7, dt);
    this.c.gate.surge = 0.9 * smooth(ANSWER, CHARGE + 0.6, ch.t);
  }

  /** Whoever asked, being taken: slowly for an instant, then all at once, off the ground and out
   *  to the gate, the lens opening as they go. */
  private take(p: Player): boolean {
    const g = this.going;
    if (!g) return false;
    const { arch } = this.c;
    const u = clamp((g.t - TAKEN) / (THERE - TAKEN));
    const w = u * u * u;
    const [tx, ty, tz] = [arch.x, arch.base + (arch.mid ?? 6.5) - p.eye, arch.z];
    p.x = lerp(g.from.x, tx, w);
    p.z = lerp(g.from.z, tz, w);
    // (up off the ground at once, and across in a low arc)
    p.y = lerp(g.from.y, ty, w) + 14 * Math.sin(Math.PI * Math.min(1, w * 1.4)) * (1 - w) + 0.6 * smooth(0, 0.2, u);
    let d = ((Math.atan2(tx - p.x, -(tz - p.z)) * 180) / Math.PI - p.yaw) % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    p.yaw += d * Math.min(1, 0.12 + u);
    p.pitch += (3 - p.pitch) * 0.2;
    p.kick = 44 * smooth(0, 0.75, u);
    p.lean = 5 * Math.sin(g.t * 31) * u * (1 - u);
    p.bob = 0;
    Object.assign(p, { vx: 0, vy: 0, vz: 0, onGround: false });
    return true;
  }

  /** The gate's light, come all the way out: it fills the frame as they reach it, and goes dark as the place is left. */
  hud(hud: Hud) {
    const g = this.going;
    if (!g || !g.held) return;
    const a = smooth(TAKEN + 0.3, THERE - 0.1, g.t);
    const dark = 1 - smooth(THERE - 0.2, THERE + 0.55, g.t);
    hud.rect(0, 0, hud.w, hud.h, [LIGHT[0] * dark, LIGHT[1] * dark, LIGHT[2] * dark, a]);
    // and everything else going past: short bright dashes flying out from the middle of the frame
    const u = hud.unit;
    const rush = smooth(TAKEN, TAKEN + 0.5, g.t) * dark;
    for (let i = 0; i < 34; i++) {
      const turn = i * 2.399;
      const far = (g.t * (2.6 + (i % 5) * 0.5) + i * 0.173) % 1;
      const reach = (0.12 + far * 0.95) * Math.hypot(hud.w, hud.h) * 0.5;
      for (let k = 0; k < 4; k++) {
        const d = reach * (1 + k * 0.035);
        hud.rect(hud.w / 2 + Math.cos(turn) * d, hud.h / 2 + Math.sin(turn) * d * 0.8, (1 + far * 2) * u, (1 + far * 2) * u, [1, 1, 1, rush * far * (1 - k * 0.2)]);
      }
    }
  }

  private settle() {
    const c = this.c;
    if (this.burn === 0 && c.gate.surge === 0) return;
    this.burn = 0;
    c.gate.surge = 0;
    c.glows.setColor(this.aura, 0, 0, 0);
    for (const s of this.stones) c.glows.setColor(s.glow, 0, 0, 0);
  }

  /** Somebody stepped in, or back out. */
  explore(_on: boolean) {
    this.going = null;
    this.chosen = null;
    this.burn = 1e-6;
    this.settle();
  }
}
