// Who is about in a world, apart from the scenery: the site's owner, where the
// level says he is to be found, and the visitor's own character.
//
// Will sits (or lies) where each level puts him (Level.cast), looks up when
// somebody comes near, calls out, can be talked to (talk.ts plays what he says;
// ../talk holds the words), and passes remarks in a bubble over his head when
// the page behind which he sits changes.
//
// He is a person. When a world's tower answers somebody (towerAnswers) he
// switches to his alternate look in a flare of white for the rest of the visit,
// every world from then until the page is next loaded.
//
// The visitor looks out of their own eyes, so their character is hardly ever
// seen: a little of their own front when they look down, all of them at the
// wheel of something from the camera behind it, and in a mirror. While only the
// page is up they stand where the camera stands, for the mirror's sake.
import { type Object3D, Vector3 } from 'three';
import { chooseLook, chosenLook, usualLook } from '../cast/looks';
import { SCRIPTS } from '../talk';
import type { Engine, Interactable, Level, Spot } from './engine';
import { Figure, type Look, type Pose } from './figure';
import { G } from './font';
import { EDGE, type Hud, INK } from './hud';
import type { Plane } from './plane';
import type { Player } from './player';
import { clamp, rad, smooth } from './math';
import { type Script, blip, parseScript, pauseAfter, pickOne } from './talk';
import { WORLDS } from './worlds';

/** Turning into another look: seconds to burn out to white, to stay there, and to cool again. */
const RISE = 0.75;
const HOLD = 0.14;
const COOL = 1.0;

/** Will trodden on (see Host.tread). How fast whoever lands on him is thrown back up, m/s; how many
 *  times in a minute it takes before he does something about it; and how that goes, in seconds from
 *  the moment he has them: until they are held in front of him, until he winks, until he lets go. Then
 *  how fast they go, m/s: along the ground, and up. */
const SPRING = 11;
const ENOUGH = 4;
const DRAWN = 0.55;
const WINK = 1.7;
const FLUNG = 2.4;
const FLING: [number, number] = [110, 40];

/** The site's owner, somewhere in a world. */
class Host {
  readonly figure: Figure;
  readonly interactables: Interactable[] = [];
  /** the top of his head and the middle of his face, in the world (kept up to date) */
  readonly head = new Vector3();
  readonly face = new Vector3();
  /** the rest of him, for somebody pointing at him: half way up his back, and between his knees (kept up to date) */
  private body = new Vector3();
  private knees = new Vector3();
  /** The air over him, for somebody lying beside him: their head turns only so far, and their eye never
   *  comes lower than twenty degrees, which is above all of him. Turned his way, that will do for him. (Kept
   *  up to date while somebody lies there; no bigger than a pin, on his face, when nobody does.) */
  private over = { center: new Vector3(), radius: 0.01 };
  private bubble: { text: string; shown: number; clock: number; t: number; life: number } | null = null;
  private greeted = false;
  private talked = false;
  private eye = new Vector3();
  private at = { x: 0, y: 0 };
  private count = 0;
  private lie = new Vector3();
  private tmp = new Vector3();
  private lookDir = new Vector3();
  /** turning into another of his looks (see turnInto): the look, and how far through (negative: not begun) */
  private turning: { look: Look; t: number; changed: boolean } | null = null;
  /** seconds until he says something about having changed */
  private sayIn = -1;
  /** trodden on (see tread): when, each time in the last minute, by his own clock; and how long before it can happen again */
  private clock = 0;
  private trod: number[] = [];
  private sore = 0;
  /** holding whoever kept treading on him up in front of his face (see hoist): how far through, where
   *  they were when he took them, and whether he has winked yet */
  private caught: { t: number; x: number; y: number; z: number; winked: boolean } | null = null;

  constructor(private engine: Engine, readonly spot: Spot, private script: Script, look: Look) {
    const fig = (this.figure = new Figure(engine, look));
    (spot.parent ?? engine.scene).add(fig.object);
    fig.object.position.set(spot.at[0], spot.at[1], spot.at[2]);
    fig.object.rotation.y = -rad(spot.yaw);
    fig.pose = spot.pose;
    fig.seat = spot.seat ?? 0.45;
    fig.holding = spot.holding ?? null;
    fig.update(0, 0);
    this.place();
    this.interactables.push({
      id: 'will',
      label: () => (engine.exploring ? 'Talk to Will' : 'Say hello'),
      center: this.face,
      radius: 0.5,
      // He is more than a face: pointing at any of him will do. And where he sits in something that
      // can be used itself (the back of the truck), pointing at him is not pointing at that.
      more: [
        { center: this.body, radius: 0.38 },
        { center: this.knees, radius: 0.38 },
        this.over,
      ],
      nested: true,
      anchor: this.head,
      reach: 4.2,
      marker: false,
      hidden: () => engine.talk.open,
      onClick: () => (engine.exploring ? this.converse() : this.hello()),
    });
    if (spot.pose === 'starfish' && spot.beside) {
      const b = spot.beside;
      this.lie.set(b[0], b[1] + 0.35, b[2]);
      this.interactables.push({
        id: 'lie-down',
        label: 'Lie down beside him',
        center: this.lie,
        radius: 0.75,
        reach: 4,
        walkOnly: true,
        marker: false,
        hidden: () => engine.resting || engine.talk.open,
        onClick: () => this.lieBeside(),
      });
    }
  }

  /** The visitor lies down beside him, where there is room to (a level says where: Spot.beside). Lying
   *  there, E (or a tap) is talking to him, whatever they are looking at. `already` puts them there at
   *  once, flat out and looking up: somebody who has woken there, not somebody lying down. False if he
   *  is not lying anywhere himself. */
  lieBeside(already = false): boolean {
    const b = this.spot.beside;
    if (this.spot.pose !== 'starfish' || !b) return false;
    this.engine.rest(b, this.spot.yaw, () => this.converse(), already);
    return true;
  }

  private place() {
    const fig = this.figure;
    fig.headPos(this.head);
    fig.eyePos(this.face);
    this.head.y += 0.22;
    if (fig.jointPos('chest', this.body) && fig.jointPos('head', this.tmp)) this.body.lerp(this.tmp, 0.4);
    else this.body.copy(this.face);
    if (fig.jointPos('shinL', this.knees) && fig.jointPos('shinR', this.tmp)) this.knees.lerp(this.tmp, 0.5);
    else this.knees.copy(this.body);
    // (for somebody lying by him: a ball of air over his face, set where an eye turned his way at its
    // lowest looks through the middle of it, and wide enough to be found without hunting)
    const e = this.engine;
    const eye = e.camera.position;
    const d = Math.hypot(this.face.x - eye.x, this.face.z - eye.z);
    const by = e.resting && d < 3;
    this.over.radius = by ? 0.62 : 0.01;
    if (by) this.over.center.set(this.face.x, eye.y + d * Math.tan(rad(30)), this.face.z);
    else this.over.center.copy(this.face);
  }

  /** Whoever is looking is looking his way: he is somewhere in the middle of the view. */
  private watched() {
    const cam = this.engine.camera;
    const to = this.tmp.copy(this.face).sub(cam.position);
    return cam.getWorldDirection(this.lookDir).dot(to) > 0.64 * to.length();
  }

  /** Start a conversation: from the top the first time, more briefly after; lying beside him, about the sky. */
  converse() {
    const e = this.engine;
    if (e.talk.open) return;
    const has = (name: string) => this.script.has(name);
    // (somewhere else for a while, he has that to talk about: see `stay`)
    const away = this.topic && has(this.topic) ? this.topic : null;
    const start = away ?? (e.resting && has('stars') ? 'stars' : this.talked && has('again') ? 'again' : has('start') ? 'start' : null);
    if (!start) return void this.hello();
    this.talked = true;
    this.bubble = null;
    e.talk.begin({ name: 'Will', figure: this.figure }, this.script, start);
  }

  /** The beat a conversation with him starts from while he is somewhere else (see `stay`), if his script has it. */
  private topic: string | null = null;

  /** Have him somewhere else for a while, doing something a Spot has no word for: sat in the bath with
   *  whoever drove him to it. `at` and `yaw` are a Spot's, in the world; `pose` is any of the figure's;
   *  `topic` is the beat of his script that talking to him there starts from. Null puts him back where
   *  the level has him, as he was. Either way he is simply there: it is for whoever calls this to see
   *  that nobody is watching (a moment's dark). */
  stay(where: { at: [number, number, number]; yaw: number; pose: Pose; ledge?: number; bare?: boolean; topic?: string } | null) {
    const fig = this.figure;
    const spot = this.spot;
    const s = where ?? spot;
    (where ? this.engine.scene : spot.parent ?? this.engine.scene).add(fig.object);
    fig.object.position.set(s.at[0], s.at[1], s.at[2]);
    fig.object.rotation.y = -rad(s.yaw);
    fig.pose = s.pose;
    fig.holding = where ? null : spot.holding ?? null;
    fig.bare = !!where?.bare;
    if (where?.ledge !== undefined) fig.ledge = where.ledge;
    this.topic = where?.topic ?? null;
    this.bubble = null;
    fig.settle();
    this.place();
  }

  /** Call something out: one line of a beat, in a bubble over his head. */
  remark(beat: string, fallback?: string): boolean {
    const b = this.script.get(beat) ?? (fallback ? this.script.get(fallback) : undefined);
    const saying = b ? pickOne(pickOne(b.lines)?.says ?? []) : undefined;
    if (!saying) return false;
    if (saying.face) this.figure.express(saying.face, 4);
    else this.figure.express('happy', 3);
    if (saying.emote) this.figure.emote(saying.emote);
    if (saying.text) this.say(saying.text.replace(/\*/g, ''));
    return true;
  }

  hello() {
    this.remark('hello');
  }

  /** Be dressed in another of his looks, at once (the debug menu). */
  dress(look: Look) {
    this.turning = null;
    this.sayIn = -1;
    this.figure.flare = 0;
    this.figure.setLook(look);
  }

  /** Turn into another of his looks in front of whoever is watching: after `wait` seconds he burns out
   *  to white, changes under it, and cools into what he now is. Then he has something to say about it. */
  turnInto(look: Look, wait: number) {
    if (this.turning?.look === look || (!this.turning && this.figure.look === look)) return;
    this.turning = { look, t: -wait, changed: false };
  }

  /** How loud something he does is from where the visitor is: never quite nothing. */
  private near() {
    return clamp(1.15 - this.engine.camera.position.distanceTo(this.face) / 60, 0.22, 1);
  }

  private turn(dt: number) {
    const tn = this.turning;
    const fig = this.figure;
    const a = this.engine.audio;
    if (tn) {
      const before = tn.t;
      tn.t += dt;
      if (before < 0 && tn.t >= 0) {
        // something rising, as he goes
        const g = this.near();
        a.tone({ f: [a.hz(-12), a.hz(12)], dur: RISE + 0.5, type: 'sine', gain: 0.07 * g, attack: RISE * 0.9, send: 0.8 });
        a.noise({ dur: RISE + 0.3, gain: 0.03 * g, type: 'bandpass', f: [600, 5200], q: 1.4, attack: RISE * 0.9, send: 0.6 });
        fig.express('surprised', RISE + HOLD + COOL);
      }
      if (tn.t < RISE) fig.flare = smooth(0, 1, tn.t / RISE);
      else {
        if (!tn.changed) {
          tn.changed = true;
          fig.setLook(tn.look);
          fig.express('surprised', HOLD + COOL * 0.8);
          const g = this.near();
          [12, 19, 24].forEach((n, i) => a.chime(n, { at: i * 0.11, gain: 0.11 * g, decay: 3.2 }));
        }
        const c = (tn.t - RISE - HOLD) / COOL;
        fig.flare = 1 - smooth(0, 1, c);
        if (c >= 1) {
          fig.flare = 0;
          this.turning = null;
          this.sayIn = 0.5;
        }
      }
    }
    if (this.sayIn >= 0 && (this.sayIn -= dt) < 0) {
      fig.express('happy', 3);
      if (!this.engine.talk.open) this.remark('answered');
    }
  }

  private lastHonk = -10;
  private honks = 0;

  honk() {
    const { explore, audio } = this.engine;
    const v = explore.vehicle;
    if (!v || Math.hypot(this.face.x - v.x, this.face.z - v.z, this.face.y - v.y) > 16) return;
    if (this.clock - this.lastHonk > 4) this.honks = 0;
    this.honks++;
    this.lastHonk = this.clock;
    if (this.honks === 2) {
      this.figure.emote('shake');
      this.say('Wrong button.');
      for (const at of [0.25, 0.47]) audio.tone({ f: [359, 341], type: 'sawtooth', gain: 0.074, dur: 0.13, lp: 900, at });
    }
    if (this.honks < 3) return;
    this.honks = 0;
    this.figure.emote('laugh');
    this.figure.express('wink', 1.5);
    this.say('That one.');
    audio.motion('spring', 1);
    v.bounce(13, v.vx > 0 ? -1.4 : 1.4);
  }

  private lastTug = -10;
  private flyingSince = 0;
  private noticed = -10;

  /** He catches the end of the line. Try again while he's still looking. */
  tug() {
    const e = this.engine;
    if (this.clock - this.lastTug < 0.4 || this.caught) return;
    const twice = this.clock - this.lastTug < 7;
    this.lastTug = this.clock;
    this.figure.emote(twice ? 'laugh' : 'shake');
    this.figure.express(twice ? 'wink' : 'surprised', 1.4);
    this.say(twice ? 'My turn.' : 'Not a tree.');
    const p = e.player;
    const dir = this.tmp.set(p.x - this.face.x, 0, p.z - this.face.z).normalize();
    const force = twice ? 36 : 8;
    p.onGround = p.swimming = false;
    p.vx += dir.x * force;
    p.vz += dir.z * force;
    p.vy = Math.max(p.vy, twice ? 23 : 6);
    e.audio.motion('spring', twice ? 1 : 0.5);
  }

  private watchStunts(dt: number, distance: number) {
    const { explore, player, talk } = this.engine;
    const v = explore.vehicle;
    const riding = !!v && v.o.object === this.spot.parent;
    const air = v ? v.airborne : !player.onGround && !player.swimming;
    const previous = this.flyingSince;
    this.flyingSince = air && explore.on ? previous + dt : 0;
    if ((v && !riding) || !explore.on || talk.open || this.caught || this.bubble || this.clock - this.noticed < 12 || distance > 14) return;
    const landed = !air && previous > 0.8;
    if (!landed && !(riding && v.over) && !(this.engine.tow.latched && Math.hypot(player.vx, player.vz) > 13)) return;
    this.noticed = this.clock;
    this.figure.emote('laugh');
    this.figure.express('happy', 2);
    if (riding) this.say(v.over ? 'Still got the high score.' : 'Do that again.');
    else if (distance < 9) this.say(landed ? 'Stuck it.' : 'Oh, that looks fun.');
  }

  /** He can be trodden on, wherever he is down on the ground: whoever comes down on him on foot, or
   *  walks onto him, is thrown back up as off a mattress, and he says so. Kept up, he does something
   *  about it (see hoist). */
  private tread(dt: number) {
    const e = this.engine;
    const pl = e.player;
    this.clock += dt;
    this.sore -= dt;
    const pose = this.spot.pose;
    if (this.caught || this.sore > 0 || !e.exploring || e.explore.vehicle || e.down || e.carried || e.talk.open || pl.flying) return;
    if (pose !== 'starfish' && pose !== 'lounge') return;
    // the length of him, seen from above: from his head to his knees and a little past them; and how
    // high he stands off the ground along it
    const a = this.face;
    const b = this.knees;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const k = clamp(((pl.x - a.x) * dx + (pl.z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), -0.15, 1.35);
    const top = a.y + (b.y - a.y) * clamp(k) + 0.1;
    if (Math.hypot(pl.x - a.x - dx * k, pl.z - a.z - dz * k) > 0.4 || pl.y > top || pl.y < top - 1 || pl.vy > 0.5) return;
    this.sore = 0.3;
    this.trod = this.trod.filter((t) => this.clock - t < 60);
    this.trod.push(this.clock);
    if (this.trod.length >= ENOUGH && this.hoist()) return;
    // thrown back up, harder for having come down hard
    const hard = clamp(-pl.vy / 12);
    pl.y = Math.max(pl.y, top - 0.25);
    pl.vy = SPRING + 3 * hard;
    pl.onGround = false;
    const au = e.audio;
    au.noise({ dur: 0.16, gain: 0.2 + 0.2 * hard, type: 'lowpass', f: [420, 90] });
    au.tone({ f: [130, 62], dur: 0.2, type: 'sine', gain: 0.2 });
    au.tone({ f: [215, 150], dur: 0.11, type: 'triangle', gain: 0.1, lp: 900, at: 0.03 });
    this.figure.express('surprised', 0.8);
    if (!this.bubble) this.remark('trodden');
  }

  /** Enough. He puts a hand out, and whoever it was is lifted off him and held in the air in front of
   *  his face while something winds itself up (see hang). False if they cannot be taken hold of. */
  private hoist(): boolean {
    const e = this.engine;
    const pl = e.player;
    const held = { t: 0, x: pl.x, y: pl.y, z: pl.z, winked: false };
    if (!e.hold((dt, p) => this.hang(dt, p))) return false;
    this.caught = held;
    this.trod.length = 0;
    this.bubble = null;
    this.figure.speaking = false;
    this.figure.emote('reach');
    this.figure.express('focus', WINK);
    const au = e.audio;
    au.tone({ f: [au.hz(-17), au.hz(14)], dur: FLUNG + 0.1, type: 'sawtooth', gain: 0.07, lp: 1500, attack: FLUNG * 0.9, send: 0.5 });
    au.noise({ dur: FLUNG, gain: 0.05, type: 'bandpass', f: [300, 4200], q: 1.2, attack: FLUNG * 0.9, send: 0.4 });
    return true;
  }

  /** Whoever he has hold of, each frame (it is Engine.hold's to call): drawn up to where their eye is a
   *  metre and a half from his face and turned to look at him; a beat; he winks; a shorter one; and then
   *  they are let go of at a great speed, away from him and up. He does not catch them again. */
  private hang(dt: number, p: Player): boolean {
    const c = this.caught;
    if (!c) return false;
    c.t += dt;
    // Out along the length of him and up (the way his feet point, if he is lying: then his face is the
    // right way up to them), 1.5 m from his face in all.
    const lying = this.spot.pose === 'starfish';
    const ob = this.figure.object;
    ob.updateWorldMatrix(true, false);
    const out = this.tmp.set(0, 0, -1).transformDirection(ob.matrixWorld).multiplyScalar(lying ? 0.8 : 1.42);
    const ex = this.face.x + out.x;
    const ey = this.face.y + (lying ? 1.27 : 0.5);
    const ez = this.face.z + out.z;
    const k = smooth(0, DRAWN, c.t);
    p.x = c.x + (ex - c.x) * k;
    p.y = c.y + (ey - p.eye - c.y) * k;
    p.z = c.z + (ez - c.z) * k;
    p.vx = p.vy = p.vz = 0;
    p.onGround = false;
    const dx = this.face.x - p.x;
    const dy = this.face.y - (p.y + p.eye);
    const dz = this.face.z - p.z;
    const turn = Math.min(1, dt * 7);
    const yaw = (Math.atan2(dx, -dz) * 180) / Math.PI;
    p.yaw += ((((yaw - p.yaw) % 360) + 540) % 360 - 180) * turn;
    p.pitch += ((Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI - p.pitch) * turn;
    const au = this.engine.audio;
    if (!c.winked && c.t >= WINK) {
      c.winked = true;
      this.figure.express('wink', FLUNG - WINK + 0.6);
      au.chime(19, { gain: 0.1, decay: 0.7, octave: 1 });
    }
    if (c.t < FLUNG) return true;
    // away from the middle of him along the ground (the way he was holding them out, if they are straight over it)
    let ax = p.x - this.body.x;
    let az = p.z - this.body.z;
    if (Math.hypot(ax, az) < 0.05) {
      ax = out.x;
      az = out.z;
    }
    const l = Math.hypot(ax, az) || 1;
    p.vx = (ax / l) * FLING[0];
    p.vz = (az / l) * FLING[0];
    p.vy = FLING[1];
    au.noise({ dur: 0.3, gain: 0.5, f: [5200, 600], q: 0.7 });
    au.tone({ f: [240, 38], dur: 0.6, type: 'sine', gain: 0.4, send: 0.6 });
    this.figure.express('happy', 3);
    this.caught = null;
    this.sore = 2;
    return false;
  }

  say(text: string) {
    if (this.engine.talk.open) return;
    this.bubble = { text, shown: 0, clock: 0.1, t: 0, life: Math.max(3.4, 2.2 + text.length * 0.075) };
  }

  update(dt: number, time: number) {
    const e = this.engine;
    const fig = this.figure;
    this.place();
    this.turn(dt);
    this.tread(dt);
    const ex = e.explore;
    // Where the visitor's eyes are. On foot, and looking out from the seat of something, the camera is
    // their eyes. Following what they drive from behind, it is nobody's, and he does not look into it:
    // their eyes are then in their own head, at the wheel.
    const followed = !!ex.vehicle && !ex.seat;
    if (followed) e.people.you.eyePos(this.eye);
    else this.eye.copy(e.camera.position);
    const dist = this.eye.distanceTo(this.face);
    this.watchStunts(dt, dist);
    const walking = e.exploring;
    const hovered = e.hovered === this.interactables[0];
    const talking = e.talk.open;
    // Driven about in the back of something he minds his own business: whoever is at the wheel is a
    // metre from him all the way, and to be stared at for the length of the road was unnerving. He looks
    // up when they turn round in their seat to look at him.
    const aboard = !!ex.vehicle && ex.vehicle.o.object === this.spot.parent;
    const near = aboard ? !followed && this.watched() : walking && dist < 7;
    // He looks at whoever is near, or pointing at him, or being spoken to; a starfish goes on looking at the sky.
    const attend = !!this.caught || (this.spot.pose !== 'starfish' && (hovered || talking || !!this.bubble || near));
    fig.gaze = attend ? this.eye : null;
    // somebody has walked up: he says hello, once each time they step in
    if (!walking) this.greeted = false;
    else if (!this.greeted && dist < 6 && !talking && !e.resting && !ex.vehicle) {
      this.greeted = true;
      this.hello();
    }
    const b = this.bubble;
    if (b) {
      b.t += dt;
      const writing = b.shown < b.text.length;
      if (!talking) fig.speaking = writing;
      if (writing) {
        b.clock -= dt;
        while (b.clock <= 0 && b.shown < b.text.length) {
          const ch = b.text[b.shown++];
          b.clock += 1 / 30 + pauseAfter(ch, b.text[b.shown] ?? '');
          // (quieter from the page than for somebody standing in front of him)
          if (ch !== ' ' && this.count++ % 2 === 0) blip(e, ch, 0, walking ? 0.04 : 0.028);
        }
      }
      if (b.t > b.life || talking) {
        this.bubble = null;
        if (!talking) fig.speaking = false;
      }
    }
    fig.update(dt, time);
  }

  /** The bubble over his head: kept inside the part of the frame the page leaves clear. */
  hud(hud: Hud) {
    const b = this.bubble;
    if (!b || !hud.place(this.head, this.at) || (this.engine.exploring && this.near() < 0.5)) return;
    const u = hud.unit;
    const s = hud.safe;
    const max = Math.min(150 * u, (s.x1 - s.x0) * hud.w - 12 * u);
    const rows: string[] = [];
    let row = '';
    for (const word of b.text.split(' ')) {
      const trial = row ? `${row} ${word}` : word;
      if (row && hud.measure(trial) > max) {
        rows.push(row);
        row = word;
      } else row = trial;
    }
    if (row) rows.push(row);
    const tw = Math.max(...rows.map((r) => hud.measure(r)));
    const bw = tw + 14 * u;
    const bh = (rows.length * 10 + 6) * u;
    const fade = Math.ceil(Math.min(1, b.t / 0.1, (b.life - b.t) / 0.5) * 4) / 4;
    const x0 = s.x0 * hud.w + 3 * u;
    const x1 = s.x1 * hud.w - bw - 3 * u;
    const y0 = s.y0 * hud.h + 3 * u;
    // (on an upright screen the place's name is written across the foot of the clear part: keep above it)
    const y1 = s.y1 * hud.h - bh - (hud.centred && hud.titled ? 40 : 8) * u;
    const wantX = Math.round(this.at.x - bw / 2);
    const wantY = Math.round(this.at.y - bh - 7 * u);
    const x = Math.round(Math.max(x0, Math.min(x1, wantX)));
    const thumbs = this.engine.touch && this.engine.exploring ? hud.css(188) : 0;
    const y = Math.round(Math.max(y0, Math.min(y1 - thumbs, wantY)));
    hud.panel(x, y, bw, bh, fade);
    let at = 0;
    rows.forEach((r, i) => {
      const part = r.slice(0, Math.max(0, b.shown - at));
      if (part) hud.text(part, x + 7 * u, y + (4 + i * 10) * u, [INK[0], INK[1], INK[2], fade], 1, false);
      at += r.length + 1;
    });
    // the bubble's tail, when it is where it wants to be (over his head) and not pushed aside
    if (Math.abs(x - wantX) < bw / 2 - 6 * u && y === wantY) {
      const tx = Math.max(x + 4 * u, Math.min(x + bw - 9 * u, Math.round(this.at.x) - 2 * u));
      hud.text(G.tick, tx, y + bh - 2 * u, [EDGE[0], EDGE[1], EDGE[2], EDGE[3] * fade], 1, false);
    }
  }

  dispose() {
    this.figure.dispose();
  }
}

export class People {
  /** the site's owner, if this world has a place for him */
  will: Host | null = null;
  /** the visitor's own character */
  readonly you: Figure;
  /** All three towers have answered on this visit (see towerAnswers): alternate look is active. */
  answered = false;
  /** Which places' towers have answered somebody who was out in them, since the page was loaded.
   *  None of it is kept anywhere: a page loaded again starts from none. */
  private towers = new Set<string>();
  /** The visitor is sat in a bath (a level says so, and where: a Spot's `at` and `yaw`, and the height of
   *  the edge they lean on above the bottom). Their figure sits there stripped to the waist, arms along
   *  the edge, and is seen only in a mirror: out of their own eyes the level draws them their arms. */
  bath: { at: [number, number, number]; yaw: number; ledge: number } | null = null;
  /** a look of Will's tried on from the debug menu: it lasts until the tower answers, or the page is left */
  private tried: Look | null = null;
  private level: Level | null = null;
  private scripts = new Map<string, Script>();
  private path = '';
  private pending: { beat: string; t: number } | null = null;
  private home: Object3D;
  /** where the page's camera was last found to be standing, and the ground under it there */
  private stood = { level: null as Level | null, x: 1e9, z: 1e9, cy: 1e9, y: -1e9 };
  /** where what the visitor is driving has its wheel, for their figure (see Figure's motion.helm) */
  private helm = { x: 0, y: 0, z: 0, radius: 0, lean: 0 };

  constructor(private engine: Engine) {
    this.you = new Figure(engine, chosenLook());
    // (lying down, their hands are folded on their stomach: Will is the one who lies like a star)
    this.you.folded = true;
    this.home = engine.scene;
    this.home.add(this.you.object);
    this.you.object.visible = false;
  }

  /** A world has come up: stand whoever it says is about. */
  setLevel(level: Level) {
    this.will?.dispose();
    this.will = null;
    this.level = level;
    const spot = level.cast?.will;
    if (spot) {
      let script = this.scripts.get(level.id);
      if (!script) {
        script = parseScript(SCRIPTS[level.id] ?? '');
        this.scripts.set(level.id, script);
      }
      this.will = new Host(this.engine, spot, script, this.willsLook);
    }
    // opened on a project's page: he remarks on it once the opening has had its say
    if (this.path) this.route(this.path, 7);
  }

  /** Active host look: default, alternate once unlocked, or debug override. */
  private get willsLook(): Look {
    return this.tried ?? usualLook('will', this.answered);
  }

  /** A world's tower has answered somebody: the level calls this at the moment it does. That by itself
   *  changes nothing about Will. He is a person, and stays one, unless the towers of all three places
   *  are got to answer in one stretch of play: each by somebody who is out in its world (not from the
   *  page's own view), and without stepping back out to the page in between (see steppedOut): only
   *  somebody who has played the whole thing through, in one go, finds out.
   *  When the last of the three answers he switches to the alternate look for the rest of the visit.
   *  Nothing of this is saved.
   *  (With the world's motion off he simply is.) */
  towerAnswers() {
    if (this.answered) return;
    if (this.level && this.engine.exploring) this.towers.add(this.level.id);
    if (this.towers.size < WORLDS.length) return;
    this.answered = true;
    this.tried = null;
    const look = this.willsLook;
    if (this.engine.settings.motion) this.will?.turnInto(look, 1.15);
    else this.will?.dress(look);
  }

  /** The visitor has stepped back out of the world to the page (Escape, or the Back button). What the
   *  towers have answered counts only within the one stretch of play: all three have to be got to answer
   *  without stepping out between them, going from world to world by the gates, the stones or the train.
   *  Stepping out throws away whatever had been counted. (Once he has turned, he stays turned until the
   *  page is next loaded.) */
  steppedOut() {
    if (!this.answered) this.towers.clear();
  }

  /** Dress a character in another of their looks (the debug menu). Will's lasts for the visit, or until
   *  a tower answers; the visitor's own is remembered in this browser. */
  wear(look: Look) {
    if (look.role === 'will') {
      this.tried = look;
      this.will?.dress(look);
    } else {
      chooseLook(look.id);
      this.you.setLook(look);
    }
  }

  /** What a character is wearing now. */
  wearing(role: Look['role']): string {
    return role === 'will' ? this.will?.figure.look.id ?? this.willsLook.id : this.you.look.id;
  }

  /** Everything here that can be pointed at or used, on top of the level's own. */
  get interactables(): Interactable[] {
    return this.will?.interactables ?? NONE;
  }

  /** The page changed. On a project's page, Will has something to say about it. */
  route(path: string, wait = 0.9) {
    this.path = path;
    const m = /^\/projects\/([^/?#]+)/.exec(path);
    this.pending = m ? { beat: `project:${m[1]}`, t: wait } : null;
  }

  update(dt: number, time: number) {
    const e = this.engine;
    const p = this.pending;
    // (what he has to say about a project waits for the place's name to have been and gone: on a
    // small screen the two are written in the same patch of the frame)
    if (p && this.will && !e.hud.titled && (p.t -= dt) <= 0) {
      this.pending = null;
      if (!e.exploring) this.will.remark(p.beat, 'project');
    }
    this.will?.update(dt, time);
    this.updateYou(dt, time);
  }

  /** Where the visitor's character is, what it is doing, and who gets to see it. */
  private updateYou(dt: number, time: number) {
    const e = this.engine;
    const ex = e.explore;
    const fig = this.you;
    const ob = fig.object;
    const pl = e.player;
    const walk = this.level?.walk;
    const adopt = (parent: Object3D) => {
      if (ob.parent !== parent) parent.add(ob);
    };
    if (!ex.on) {
      // Only the page is up. He stands where the camera stands, for any mirror that might see him;
      // with no mirror in the world there is nobody to see him at all.
      const c = e.camera.position;
      // (the ground under the camera is asked for when the camera has moved, not every frame)
      const st = this.stood;
      if (!walk || !e.mirrors.size) st.y = -1e9;
      else if (st.level !== this.level || Math.abs(c.x - st.x) + Math.abs(c.z - st.z) + Math.abs(c.y - st.cy) > 0.6) {
        Object.assign(st, { level: this.level, x: c.x, z: c.z, cy: c.y, y: walk.solid.floor(c.x, c.z, c.y + 0.5) });
      }
      const g = st.y;
      ob.visible = g > -1e8 && c.y - g < 4;
      if (!ob.visible) return;
      adopt(this.home);
      ob.position.set(c.x, g, c.z);
      ob.rotation.set(0, e.camera.rotation.y, 0);
      fig.pose = 'stand';
      fig.shown = 'mirror';
      fig.motion.speed = 0;
      fig.gaze = null;
      fig.update(dt, time);
      return;
    }
    ob.visible = true;
    const v = ex.vehicle;
    if (v) {
      // at the wheel: seen by the camera behind, and by nobody when the view is from the seat
      adopt(v.o.object);
      const s = v.o.rider;
      ob.position.set(s[0], s[1], s[2]);
      ob.rotation.set(0, -v.o.forward, 0);
      fig.pose = 'ride';
      fig.shown = ex.seat ? 'self' : 'all';
      // (a plane's stick goes over with its ailerons; a wheel or a tiller with the steering)
      const plane = v.o.kind === 'plane' ? (v as Plane) : null;
      fig.motion.steer = plane ? plane.aileron : v.steer;
      fig.motion.grip = plane ? 'yoke' : v.o.kind === 'boat' ? 'tiller' : 'wheel';
      // where the wheel, the stick or the tiller really is, in the figure's own space: its hands go there
      const at = plane ? plane.grip() : v.o.helm?.at;
      if (at) {
        const h = this.helm;
        const cf = Math.cos(v.o.forward);
        const sf = Math.sin(v.o.forward);
        h.x = (at[0] - s[0]) * cf + (at[2] - s[2]) * sf;
        h.y = at[1] - s[1];
        h.z = -(at[0] - s[0]) * sf + (at[2] - s[2]) * cf;
        h.radius = (!plane && v.o.helm?.radius) || 0;
        h.lean = (!plane && v.o.helm?.lean) || 0;
        fig.motion.helm = h;
      } else fig.motion.helm = null;
      fig.motion.headroom = v.o.headroom;
      fig.motion.speed = Math.abs(v.speed);
    } else {
      adopt(this.home);
      // (in the bath they sit in the water with their arms along the rocks; down on the ground they are
      // where they lie or sit, not where they last stood: on their back, or sat with their knees up)
      const bath = this.bath;
      const lain = e.lain;
      if (bath) {
        ob.position.set(bath.at[0], bath.at[1], bath.at[2]);
        ob.rotation.set(0, -rad(bath.yaw), 0);
        fig.pose = 'soak';
        fig.ledge = bath.ledge;
      } else if (lain) {
        ob.position.set(lain.x, lain.y, lain.z);
        ob.rotation.set(0, -rad(lain.yaw), 0);
        fig.pose = e.resting ? 'starfish' : 'lounge';
      } else {
        ob.position.set(pl.x, pl.y, pl.z);
        ob.rotation.set(0, -rad(pl.yaw), 0);
        fig.pose = 'walk';
      }
      fig.shown = bath ? 'mirror' : 'self';
      fig.bare = !!bath;
      const m = fig.motion;
      m.speed = Math.hypot(pl.vx, pl.vz);
      m.grounded = pl.onGround;
      m.swimming = pl.swimming;
      m.vy = pl.vy;
      m.grip = null;
    }
    fig.gaze = null;
    fig.update(dt, time);
  }

  hud(hud: Hud) {
    this.will?.hud(hud);
  }

  dispose() {
    this.will?.dispose();
    this.will = null;
    this.you.dispose();
  }
}

const NONE: Interactable[] = [];
