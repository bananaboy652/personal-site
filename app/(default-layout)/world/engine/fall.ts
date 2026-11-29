// The long drop. Somebody on foot who has been falling for more than a moment
// hears the air go past them and sees it go past (a few thin streaks rising up
// the sides of the frame), and the lens opens a little (player.ts); and they
// meet the ground with a noise that says how far they came (steps.ts). A hop,
// a jump, or stepping off a kerb gets none of it.
import type { AudioEngine } from './audio';
import type { Hud } from './hud';
import { clamp } from './math';
import type { Player } from './player';

/** Metres a second of falling before any of it begins (a jump comes down at about nine), and by which it is all there. */
const FROM = 10.5;
const FULL = 29;

/** How hard the air is going past somebody falling this fast: 0..1. */
export const rushOf = (vy: number) => clamp((-vy - FROM) / (FULL - FROM));

interface Streak {
  /** across the frame and down it, 0..1 */
  x: number;
  y: number;
  /** its length and how fast it rises, in frame heights (a second) */
  len: number;
  v: number;
  /** how bright it is against the others */
  a: number;
}

interface Nodes {
  ctx: BaseAudioContext;
  srcs: AudioBufferSourceNode[];
  band: BiquadFilterNode;
  air: GainNode;
  low: GainNode;
  hiss: GainNode;
}

export class Fall {
  /** how hard the air is going past, 0..1 */
  rush = 0;
  private streaks: Streak[] = [];
  private nodes: Nodes | null = null;
  private quiet = 0;

  /** Every frame. `on`: somebody is on foot (not driving, not being carried). */
  update(dt: number, pl: Player, on: boolean, audio: AudioEngine) {
    const want = on && !pl.onGround && !pl.swimming && !pl.flying ? rushOf(pl.vy) : 0;
    // it gathers as the fall does, and stops dead at the ground
    this.rush = want > this.rush ? this.rush + (want - this.rush) * Math.min(1, dt * 10) : want;
    this.voice(dt, audio);

    const k = this.rush;
    if (k <= 0) {
      this.streaks.length = 0;
      return;
    }
    for (const s of this.streaks) s.y -= s.v * (0.55 + 0.45 * k) * dt;
    this.streaks = this.streaks.filter((s) => s.y + s.len > 0);
    const many = Math.round(4 + 14 * k);
    while (this.streaks.length < many) {
      // they keep to the sides of the frame, thickest at its edges: the middle is for looking where you are going to land
      const r = Math.random();
      const off = r * r * 0.36;
      this.streaks.push({
        x: Math.random() < 0.5 ? off : 1 - off,
        // (the first of them are there at once, all the way up the frame; after that they come in at the foot of it)
        y: this.streaks.length < 4 ? Math.random() : 1 + Math.random() * 0.25,
        len: 0.05 + Math.random() * 0.13,
        v: 2.6 + Math.random() * 2.4,
        a: 0.45 + Math.random() * 0.55,
      });
    }
  }

  /** The air going past, drawn into the frame under everything else that is drawn there. */
  draw(hud: Hud) {
    const k = this.rush;
    if (k <= 0) return;
    const u = hud.unit;
    for (const s of this.streaks) {
      const y0 = Math.max(0, s.y) * hud.h;
      const y1 = Math.min(1, s.y + s.len) * hud.h;
      if (y1 > y0) hud.rect(Math.round(s.x * (hud.w - u)), y0, u, y1 - y0, [0.86, 0.9, 1, 0.26 * k * s.a]);
    }
  }

  /** The sound of it: wind in the ears, rising in pitch and loudness with the speed, and a low buffeting under it. */
  private voice(dt: number, audio: AudioEngine) {
    const g = audio.graph();
    const k = this.rush;
    this.quiet = k > 0 ? 0 : this.quiet + dt;
    if (!g || this.quiet > 1.2) {
      this.hush();
      return;
    }
    if (!this.nodes) {
      if (k <= 0) return;
      const ctx = g.ctx;
      const source = (buffer: AudioBuffer) => {
        const s = ctx.createBufferSource();
        s.buffer = buffer;
        s.loop = true;
        s.start(ctx.currentTime, Math.random() * 2);
        return s;
      };
      const white = source(g.white);
      const pink = source(g.pink);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 0.75;
      band.frequency.value = 500;
      const air = ctx.createGain();
      air.gain.value = 0;
      white.connect(band).connect(air).connect(g.out);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;
      const low = ctx.createGain();
      low.gain.value = 0;
      pink.connect(lp).connect(low).connect(g.out);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3800;
      const hiss = ctx.createGain();
      hiss.gain.value = 0;
      white.connect(hp).connect(hiss).connect(g.out);
      this.nodes = { ctx, srcs: [white, pink], band, air, low, hiss };
    }
    const n = this.nodes;
    const t = n.ctx.currentTime;
    // (it comes up over a tenth of a second or so, and is cut off short when the ground arrives)
    const ease = k > 0 ? 0.07 : 0.012;
    n.band.frequency.setTargetAtTime(380 + 1500 * k, t, 0.08);
    n.air.gain.setTargetAtTime(0.32 * Math.pow(k, 1.4), t, ease);
    n.low.gain.setTargetAtTime(0.3 * k, t, ease);
    n.hiss.gain.setTargetAtTime(0.06 * k * k, t, ease);
  }

  private hush() {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null;
    for (const s of n.srcs) {
      try {
        s.stop();
      } catch {
        /* never started */
      }
      s.disconnect();
    }
    n.air.disconnect();
    n.low.disconnect();
    n.hiss.disconnect();
  }

  dispose() {
    this.hush();
    this.streaks.length = 0;
    this.rush = 0;
  }
}
