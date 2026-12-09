// THE SWITCHBACK: THE LAST RUN
// Three parcels for the town below was always the job. This puts a clock on
// it, so that the road is something to get good at and not only a way there.
//
// The clock starts when the truck leaves the lay-by by the bridge (or any
// other way down: nobody is made to use the bridge, or the road), and stops
// at the third door. What is on the road (wayside.ts) comes off it: all the
// time the truck spends in the air off the plough's heaps, half a second for
// each of the children's snowmen, more for the whole set of skittles in one
// go. The best time is kept in the browser. Back at the depot afterwards the
// plough tows the truck to the top with the same three parcels on it, and it
// can be done again.
//
// What it has to say, it shouts in the middle of the frame (Hud.shout), there
// at once and gone at once. The time itself is small, under the delivery
// sheet in the corner.
import type { Engine } from '../../engine/engine';
import { EMBER, type Hud, INK, MUTED, type RGBA } from '../../engine/hud';
import { clamp } from '../../engine/math';
import type { Vehicle } from '../../engine/player';
import { store } from '../../engine/store';
import { type P3, nearest } from './road';
import { nOf, tOf } from './terrain';
import type { Happenings, Wayside } from './wayside';

const RED: RGBA = [0.96, 0.2, 0.15, 1];
/** What comes off the clock, seconds: for a snowman, for one taken from the air (on top of what it
 *  is worth), for the whole set of skittles in one go. */
const TAKE = { man: 0.5, above: 0.5, strike: 3 };
/** The shortest time off the ground that counts as having flown (a kerb, a ridge of snow do not). */
const FLOWN = 0.5;
/** How long after one snowman the next still counts as part of the same go. */
const TOGETHER = 0.9;

/** A time as the clock shows it: minutes, seconds and tenths. */
export function clockText(seconds: number) {
  const tenths = Math.round(Math.max(0, seconds) * 10);
  const m = Math.floor(tenths / 600);
  const s = tenths - m * 600;
  return `${m}:${s < 100 ? '0' : ''}${Math.floor(s / 10)}.${s % 10}`;
}

/** Something to shout: a line, perhaps a bigger one under it in a colour of its own, for so many
 *  seconds. Nothing of less account (`rank`) takes the place of one that is still up. */
interface Shout {
  words: string;
  more?: { words: string; color: RGBA };
  life: number;
  rank: number;
  t: number;
}

export interface RunCtx {
  engine: Engine;
  /** the delivery truck */
  truck: Vehicle;
  /** the loop bridge down from the lay-by: crossing its head starts the clock */
  loop: P3[];
  /** where a truck that is to go again is set down, and which way it points (degrees) */
  start: { x: number; y: number; z: number; heading: number };
  wayside: () => Wayside;
}

export class Run {
  /** at the top with three parcels aboard; on the clock; or the third door has been reached */
  state: 'ready' | 'on' | 'done' = 'ready';
  /** what the road tells it (hand this to the Wayside) */
  readonly on: Happenings = { down: (flying) => this.downed(flying), strike: () => this.strike() };

  /** seconds on the clock, with everything that has come off it */
  private clock = 0;
  /** how long it has been done */
  private since = 0;
  private best: number | null = null;
  private beaten = false;
  private flown = 0;
  private air = 0;
  private drops = 0;
  /** what is being shouted, and what is to be shouted after it */
  private said: Shout | null = null;
  private next: Shout[] = [];
  /** what has just come off the clock, shown beside it for a moment */
  private took = { text: '', t: 0 };
  /** snowmen going down one after another: how many, how much they came to, how long since the last */
  private go = { n: 0, off: 0, t: 9 };
  private told = false;
  /** the air going past the truck while it is off the ground: marks in the frame (out from its middle, and down it, 0..1) */
  private streaks: { x: number; y: number; len: number; v: number }[] = [];

  constructor(private c: RunCtx) {
    const kept = store.notes('switchback').find((s) => s.startsWith('best:'));
    const best = kept ? Number(kept.slice(5)) : NaN;
    if (Number.isFinite(best) && best > 0) this.best = best;
  }

  /* ---- saying things ---- */

  private say(words: string, more: Shout['more'], seconds: number, rank = 0) {
    if (this.said && this.said.rank > rank) return;
    this.said = { words, more, life: seconds, rank, t: 0 };
    this.next.length = 0;
  }

  /** ...and after whatever is being said now, this. */
  private then(words: string, more: Shout['more'], seconds: number, rank = 0) {
    this.next.push({ words, more, life: seconds, rank, t: 0 });
  }

  private blip() {
    const a = this.c.engine.audio;
    a.tone({ f: 660, dur: 0.05, type: 'square', gain: 0.05, lp: 2400 });
    a.tone({ f: 990, dur: 0.07, type: 'square', gain: 0.05, lp: 2400, at: 0.055 });
  }

  private thud() {
    const a = this.c.engine.audio;
    a.tone({ f: [150, 62], dur: 0.26, type: 'sawtooth', gain: 0.14, lp: 700 });
    a.noise({ dur: 0.05, gain: 0.1, type: 'bandpass', f: 1800, q: 1.2 });
  }

  /** So much has come off the clock (if it is running): what to show for it. */
  private off(seconds: number): Shout['more'] {
    if (this.state !== 'on') return undefined;
    this.took = { text: `-${seconds.toFixed(1)}`, t: 1.1 };
    return { words: `-${seconds.toFixed(1)}`, color: RED };
  }

  /* ---- what the road reports ---- */

  private downed(flying: boolean) {
    const g = this.go;
    if (g.t > TOGETHER) g.n = g.off = 0;
    g.n++;
    g.t = 0;
    const worth = TAKE.man + (flying ? TAKE.above : 0);
    g.off += worth;
    if (this.state === 'on') this.clock -= worth;
    // a note for each, climbing while they keep coming
    this.c.engine.audio.chime([0, 2, 7, 9, 14, 19, 21, 26][Math.min(g.n - 1, 7)], { gain: 0.07, decay: 1.2 });
    this.say(flying ? 'From above' : g.n > 1 ? `Snowman x${g.n}` : 'Snowman', this.off(g.off), 0.9);
  }

  private strike() {
    const a = this.c.engine.audio;
    [0, 7, 12, 19].forEach((s, k) => a.chime(s, { at: 0.05 + k * 0.07, gain: 0.09, decay: 2 }));
    this.thud();
    if (this.state === 'on') this.clock -= TAKE.strike;
    this.say('Strike', this.off(this.go.off + TAKE.strike), 1.8, 1);
  }

  /** It has come down after being off the ground for a while. */
  private landed(seconds: number) {
    this.flown += seconds;
    this.c.engine.audio.tone({ f: [520, 780], dur: 0.1, type: 'square', gain: 0.04, lp: 2400 });
    if (this.state === 'on') this.clock -= seconds;
    this.say(`Air ${seconds.toFixed(1)}`, this.off(seconds), 1.2);
  }

  /* ---- the run ---- */

  /** Has the truck left the lay-by: onto the bridge, or off the edge of anything into the valley? */
  private away(t: Vehicle) {
    const n = nearest(this.c.loop, t.x, t.z);
    if (n.i >= 1 && n.d < 3.5 && Math.abs(t.y - n.y) < 2.5) return true;
    return t.y < -8 && nOf(t.x, t.z) > 24 && tOf(t.x, t.z) > -70;
  }

  /** Is it back up in the lay-by? */
  private home(t: Vehicle) {
    return Math.hypot(t.x, t.z) < 21 && t.y > -1.5;
  }

  /** While somebody is walking or driving about: `v` is whatever they are driving. */
  tick(dt: number, v: Vehicle | null) {
    const t = this.c.truck;
    const driving = v === t;
    if (this.said && (this.said.t += dt) >= this.said.life) this.said = this.next.shift() ?? null;
    this.took.t -= dt;
    this.go.t += dt;
    if (this.state === 'on') this.clock += dt;
    if (this.state === 'done') this.since += dt;

    if (driving && !this.told && Math.hypot(t.vx, t.vz) > 1.2) {
      // the first time it is driven off: what the job is now
      this.told = true;
      this.say('The clock starts on the bridge', this.best !== null ? { words: `Best ${clockText(this.best)}`, color: INK } : undefined, 4.5, 1);
      this.blip();
    }
    if (this.state === 'ready' && driving && this.away(t)) {
      this.state = 'on';
      this.clock = 0;
      this.flown = 0;
      this.say('On the clock', { words: 'Go', color: RED }, 1, 2);
      const a = this.c.engine.audio;
      a.tone({ f: 880, dur: 0.08, type: 'square', gain: 0.05, lp: 2600 });
      a.tone({ f: 1320, dur: 0.16, type: 'square', gain: 0.05, lp: 2600, at: 0.09 });
    } else if (this.state === 'on' && this.drops === 0 && driving && this.home(t) && this.clock > 4) {
      // back at the top with nothing delivered: the clock is wound back, and the road put as it was
      this.rewind();
      this.say('The clock is wound back', undefined, 2, 1);
    }

    // time off the ground: the clock does not count it (a truck that has gone over is not flying, whatever it is doing)
    if (driving && t.airborne && !t.over) this.air = t.air;
    else {
      if (driving && this.air >= FLOWN) this.landed(this.air);
      this.air = 0;
    }
    this.wind(dt, driving && t.airborne ? clamp((t.air - 0.2) / 0.4) * clamp(Math.hypot(t.vx, t.vz) / 16) : 0);
  }

  /** A parcel has been left: `name` is whose, `left` how many are still on the truck. */
  drop(name: string, left: number) {
    this.drops++;
    if (this.state !== 'on') return;
    if (left > 0) {
      this.say(name, { words: clockText(this.clock), color: INK }, 2.6, 2);
      this.blip();
      return;
    }
    // the last door: that is the time
    this.state = 'done';
    this.since = 0;
    const time = Math.max(0, this.clock);
    this.clock = time;
    const before = this.best;
    this.beaten = before === null || time < before;
    if (this.beaten) {
      this.best = time;
      store.swap('switchback', 'best:', time.toFixed(1));
    }
    const w = this.c.wayside();
    this.say('The round is done', { words: clockText(time), color: this.beaten ? RED : INK }, 4.5, 3);
    this.then(`Snowmen ${Math.min(w.down, w.total)}/${w.total}   Air ${this.flown.toFixed(1)}`, this.beaten ? { words: before === null ? 'A time to beat' : 'Best yet', color: RED } : { words: `Best ${clockText(before ?? time)}`, color: INK }, 4.5, 3);
    this.thud();
    this.c.engine.hud.toast('Again? Pull up at the depot', 9);
  }

  /** Long enough after the last door that the truck pulling up at the depot means "again". */
  get over() {
    return this.state === 'done' && this.since > 5;
  }

  /** The clock at nothing, three parcels to deliver, and the road as it was found. */
  private rewind() {
    this.state = 'ready';
    this.clock = 0;
    this.drops = 0;
    this.flown = 0;
    this.air = 0;
    this.took.t = 0;
    this.c.wayside().reset();
  }

  /** Go again: the plough tows the truck to the top (the screen goes dark for the time that takes)
   *  and sets it down a few lengths short of the bridge. */
  again() {
    const e = this.c.engine;
    const s = this.c.start;
    e.setFade(1);
    void e.fadeTo(0, 1.1);
    this.c.truck.place(s.x, s.y + 0.3, s.z, s.heading);
    this.rewind();
    this.said = null;
    this.say('Same three as ever', undefined, 2.5, 1);
    this.then('The clock starts on the bridge', this.best !== null ? { words: `Best ${clockText(this.best)}`, color: INK } : undefined, 3.5, 1);
    this.blip();
  }

  /** Somebody stepped in, or back out: either way it starts over. */
  explore() {
    this.rewind();
    this.said = null;
    this.next.length = 0;
    this.told = false;
    this.streaks.length = 0;
  }

  /* ---- in the frame ---- */

  /** The air going past: thin marks that run out to the sides of the frame, there while the truck is
   *  off the ground and going at any pace. */
  private wind(dt: number, k: number) {
    if (k <= 0) {
      this.streaks.length = 0;
      return;
    }
    for (const s of this.streaks) s.x += s.v * dt;
    this.streaks = this.streaks.filter((s) => s.x < 0.5);
    while (this.streaks.length < Math.round(5 + 9 * k)) {
      this.streaks.push({ x: 0.2 + Math.random() * 0.2, y: 0.12 + Math.random() * 0.7, len: 0.03 + Math.random() * 0.06, v: 0.5 + Math.random() * 0.7 });
    }
  }

  /** What is being shouted; and the air, at the sides of the frame. */
  hud(hud: Hud) {
    const u = hud.unit;
    // (each mark is drawn twice, once either side of the middle, running outward)
    for (const s of this.streaks) {
      const a: RGBA = [0.86, 0.9, 1, 0.2];
      const w = s.len * hud.w;
      hud.rect((0.5 + s.x) * hud.w, s.y * hud.h, w, u, a);
      hud.rect((0.5 - s.x) * hud.w - w, s.y * hud.h, w, u, a);
    }
    const p = this.said;
    if (p) hud.shout(p.words, p.more ? { ...p.more, kick: p.t < 0.07 } : undefined);
  }

  /** The clock, under the delivery sheet: draws at x, y and returns where the next line would go. */
  sheet(hud: Hud, x: number, y: number) {
    const u = hud.unit;
    const done = this.state === 'done';
    const w = hud.text(clockText(this.clock), x, y, done ? EMBER : this.state === 'on' ? INK : MUTED);
    if (this.took.t > 0 && this.state === 'on') hud.text(this.took.text, x + w + 5 * u, y, RED);
    y += 10 * u;
    if (this.best !== null) {
      hud.text(done && this.beaten ? 'Best yet' : `Best ${clockText(this.best)}`, x, y, MUTED);
      y += 10 * u;
    }
    return y;
  }
}
