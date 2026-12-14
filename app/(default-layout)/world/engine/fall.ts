// The long drop. Somebody on foot who has been falling for more than a moment
// hears the air go past them and sees it go past: long thin streaks of it
// that stand in the world, all round them and ahead of them, so that they
// rush up past the falling eye the way snow does, whichever way it is
// looking. The lens opens a little too (player.ts), and they meet the ground
// with a noise that says how far they came (steps.ts). A hop, a jump, or
// stepping off a kerb gets none of it.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments } from 'three';
import type { AudioEngine } from './audio';
import { clamp, smooth } from './math';
import type { Rig } from './flight';
import type { Player } from './player';
import type { Footing } from './solid';

/** Metres a second of falling before any of it begins (a jump comes down at about eight), and by which it is all there. */
const FROM = 10.5;
const FULL = 29;

/** How hard the air is going past somebody falling this fast: 0..1. */
export const rushOf = (vy: number) => clamp((-vy - FROM) / (FULL - FROM));

/** How many streaks; how near the line of the fall they stand and how far from it; and how far ahead
 *  of the eye (below it, falling) and behind it they are kept. Metres. */
const COUNT = 170;
const NEAR = 0.8;
const FAR = 13;
const AHEAD = 40;
const BEHIND = 18;
/** the colour of them at their brightest: cold, a little blue */
const TINT = [0.62, 0.7, 0.8];

interface Nodes {
  ctx: BaseAudioContext;
  stop: (AudioBufferSourceNode | OscillatorNode)[];
  ends: AudioNode[];
  body: BiquadFilterNode;
  howl: BiquadFilterNode;
  bodyG: GainNode;
  howlG: GainNode;
  lowG: GainNode;
  gust: GainNode;
  sing: GainNode;
}

export class Fall {
  /** how hard the air is going past, 0..1 */
  rush = 0;
  /** the streaks: lines that stand in the world (the engine puts this in the scene) */
  readonly object: LineSegments;
  private pos = new Float32Array(COUNT * 6);
  private col = new Float32Array(COUNT * 6);
  /** the upper end of each, where it stands */
  private at = new Float32Array(COUNT * 3);
  private long = new Float32Array(COUNT);
  private lit = new Float32Array(COUNT);
  private live = false;
  private nodes: Nodes | null = null;
  private quiet = 0;
  private rig: Rig | null = null;
  private flutter = 0;
  private clear = 0;
  private probe = { x: 0, z: 0 };
  private shoulder = [1.32];

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.object = new LineSegments(g, new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 24;
    this.object.visible = false;
  }

  /** Every frame. `on`: somebody is on foot (not driving, not being carried). */
  update(dt: number, pl: Player, on: boolean, audio: AudioEngine, ground?: Footing | null) {
    const falling = pl.onGround ? 0 : rushOf(pl.vy);
    // A little of the same air in a swing or dash. Landings on
    // foot, and jumping from a standstill, still get their silence.
    const rig = on ? pl.flight.mode : null;
    const wind = Math.hypot(pl.vx, Math.max(0, pl.vy), pl.vz);
    const across = rig === 'wing' ? (0.72 + pl.flight.skim * 0.24) * smooth(10, 52, wind)
      : rig === 'chute' ? 0.31 * smooth(5, 37, wind) : 0.52 * smooth(15, 43, wind);
    const want = on && !pl.swimming && !pl.flying ? Math.max(falling, across) : 0;
    if (on && dt > 0) this.fabric(dt, pl, rig, audio);
    if (rig === 'wing' && ground && audio.running && dt > 0 && wind > 20) this.pass(dt, pl, wind, ground, audio);
    else if (!rig) this.clear = 0;
    this.rig = rig;
    // it gathers as the fall does, and stops dead at the ground
    this.rush = want > this.rush ? this.rush + (want - this.rush) * Math.min(1, dt * 10) : want;
    this.voice(dt, audio);

    const k = this.rush;
    if (k <= 0) {
      if (this.live) {
        this.live = false;
        this.object.visible = false;
      }
      return;
    }
    // The way they are going (down, and whatever else): the streaks lie along it. Two more directions
    // square to it, to scatter them round it.
    const sp = Math.hypot(pl.vx, pl.vy, pl.vz) || 1;
    const dx = pl.vx / sp, dy = pl.vy / sp, dz = pl.vz / sp;
    const flat = Math.hypot(dx, dz);
    let ax = 1, ay = 0, az = 0;
    if (flat > 1e-3) {
      ax = dz / flat;
      az = -dx / flat;
    }
    const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
    const ex = pl.x, ey = pl.y + pl.eye, ez = pl.z;
    const fresh = !this.live;
    this.live = true;
    this.object.visible = true;
    // (the faster the fall, the longer they are drawn: at full tilt a good fourteen metres)
    const reach = 3 + 12 * k;
    const intensity = Math.pow(k, 1.15);
    const { at, pos, col } = this;
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3;
      let rx = at[o] - ex, ry = at[o + 1] - ey, rz = at[o + 2] - ez;
      let s = rx * dx + ry * dy + rz * dz;
      const off = Math.hypot(rx - dx * s, ry - dy * s, rz - dz * s);
      if (fresh || s < -BEHIND || s > AHEAD + 8 || off > FAR + 4) {
        // gone by (or left behind by a change of course): stood again ahead. The first time they are
        // stood all the way along, so that the air is full of them at once. More of them close in than
        // far out: it is the near ones that say what is happening.
        const turn = Math.random() * Math.PI * 2;
        const r = NEAR + (FAR - NEAR) * Math.pow(Math.random(), 1.7);
        s = fresh ? -BEHIND + Math.random() * (AHEAD + BEHIND) : AHEAD * (0.6 + 0.4 * Math.random());
        const cu = Math.cos(turn) * r, cv = Math.sin(turn) * r;
        rx = dx * s + ax * cu + bx * cv;
        ry = dy * s + ay * cu + by * cv;
        rz = dz * s + az * cu + bz * cv;
        at[o] = ex + rx;
        at[o + 1] = ey + ry;
        at[o + 2] = ez + rz;
        this.long[i] = 0.45 + 0.55 * Math.random();
        this.lit[i] = 0.3 + 0.7 * Math.random();
      }
      const len = reach * this.long[i];
      const p = i * 6;
      pos[p] = at[o];
      pos[p + 1] = at[o + 1];
      pos[p + 2] = at[o + 2];
      pos[p + 3] = at[o] + dx * len;
      pos[p + 4] = at[o + 1] + dy * len;
      pos[p + 5] = at[o + 2] + dz * len;
      // bright at the end that leads (the upper one, as it goes up past the eye), dying away down its length;
      // and brought up out of nothing as it is first come upon, far ahead
      // In sustained flight leave a clear line towards the next
      // hook. Let the closest air flick by the edges of the lens.
      const light = rig ? 1 - 0.88 * smooth(0.35, 1.5, s / Math.max(0.1, off)) : 1;
      const b = light * intensity * this.lit[i] * smooth(AHEAD + 8, AHEAD - 12, s) * smooth(-BEHIND, -BEHIND + 6, s);
      col[p] = TINT[0] * b;
      col[p + 1] = TINT[1] * b;
      col[p + 2] = TINT[2] * b;
      col[p + 3] = col[p + 4] = col[p + 5] = 0;
    }
    const g = this.object.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  /** A brief return of the wind from a soffit or a wall. Probe a
   * fraction ahead so the loudest part reaches the ear as we pass.
   * Another pulse needs a stretch of open air after the first. */
  private pass(dt: number, pl: Player, speed: number, ground: Footing, a: AudioEngine) {
    const x = pl.x + pl.vx * 0.051, y = pl.y + pl.vy * 0.051, z = pl.z + pl.vz * 0.051;
    const roof = ground.floor(x, z, y + 12) - y;
    const overhead = roof > pl.eye;
    const q = this.probe;
    q.x = x;
    q.z = z;
    if (!overhead && !ground.push(q, y, 3.2, this.shoulder)) {
      this.clear += dt;
      return;
    }
    const open = this.clear;
    this.clear = 0;
    if (open < 0.35) return;
    const dx = x - q.x, dz = z - q.z;
    const pan = overhead ? 0 : clamp((dz * pl.vx - dx * pl.vz) / (Math.max(0.1, Math.hypot(dx, dz)) * speed), -0.84, 0.84);
    const v = smooth(20, 57, speed);
    const k = (0.32 + v * 0.68) * (overhead ? 1 - roof / 24 : 0.45 + 0.55 * clamp(Math.hypot(dx, dz) / 3.2));
    a.noise({ f: [680 + 770 * v, 173], dur: 0.29, q: 0.77, gain: 0.192 * k, pan, attack: 0.048, send: 0.18 });
    a.noise({ f: [290, 64], dur: 0.41, q: 1.17, gain: 0.235 * k, pan: pan * 0.57, attack: 0.075, send: 0.33 });
  }

  /** The two risers take the load a fraction apart. Quieter, closer
   * to the ears in the suit, with a slap on the outside of a hard turn. */
  private fabric(dt: number, pl: Player, mode: Rig | null, a: AudioEngine) {
    const { bank, skim } = pl.flight;
    if (mode !== this.rig) {
      this.flutter = 0.29;
      if (mode === 'chute') {
        a.noise({ dur: 0.18, gain: 0.14, f: [540, 3680], q: 0.84, attack: 0.034, pan: -0.19 });
        for (const pan of [-0.51, 0.51]) {
          const at = pan < 0 ? 0.093 : 0.124;
          a.noise({ at, dur: 0.078, gain: 0.136, f: [2430, 356], q: 0.38, pan });
          a.tone({ at, dur: 0.067, gain: 0.06, f: [214, 79], type: 'triangle', pan });
          a.noise({ at: at + 0.078, dur: 0.26, gain: 0.105, f: [1270, 238], q: 1.65, pan });
        }
        a.tone({ at: 0.132, f: [115, 38], dur: 0.29, attack: 0.009, gain: 0.158, send: 0.19 });
        a.noise({ at: 0.114, dur: 0.39, gain: 0.23, f: [424, 92], q: 0.61, send: 0.18 });
      } else if (mode === 'wing') {
        for (const pan of [-0.62, 0.62]) {
          const at = pan < 0 ? 0.032 : 0;
          a.noise({ at, dur: 0.164, gain: 0.084, f: [710, 3960], q: 1.2, pan });
          a.noise({ at: at + 0.116, dur: 0.257, attack: 0.016, gain: 0.126, f: [1540, 226], q: 0.76, pan });
        }
        a.tone({ at: 0.078, dur: 0.126, gain: 0.084, f: [181, 67], type: 'triangle', send: 0.09 });
      } else if (!pl.swimming) {
        a.noise({ dur: 0.233, gain: 0.071, f: [2954, 430], q: 0.96, pan: 0.29 });
      }
    }
    if (!mode) return;
    this.flutter -= dt;
    if (this.flutter > 0) return;
    const bend = Math.max(skim, Math.abs(bank));
    const pan = Math.abs(bank) > 0.25 ? -bank * 0.72 : Math.random() - 0.5;
    this.flutter = (0.51 + Math.random() * 0.61) * (1 - 0.81 * bend);
    const gain = (mode === 'wing' ? 0.012 : 0.018) + 0.035 * bend;
    const f = 810 + Math.random() * 670 + skim * 980;
    a.noise({ dur: 0.14, gain, f: [f, f * 0.28], q: 0.91, pan, attack: 0.026 });
    a.noise({ at: 0.053, dur: 0.082, gain: gain * 0.57, f: [f * 1.2, 242], q: 1.13, pan });
  }

  /** The sound of it: not a hiss. A body of air going past, low and wide, that opens and rises as the
   *  fall quickens; a hollow note in it, as wind has in the ears, that climbs with it and wavers; and
   *  under both a buffeting. It comes and goes in gusts, slowly, the way wind does. */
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
      const noise = () => {
        const s = ctx.createBufferSource();
        s.buffer = g.pink;
        s.loop = true;
        s.start(ctx.currentTime, Math.random() * 2);
        return s;
      };
      const filter = (type: BiquadFilterType, f: number, q: number) => {
        const n = ctx.createBiquadFilter();
        n.type = type;
        n.frequency.value = f;
        n.Q.value = q;
        return n;
      };
      const gain = (v = 0) => {
        const n = ctx.createGain();
        n.gain.value = v;
        return n;
      };
      const [n1, n2] = [noise(), noise()];
      // the body: everything above a cutoff that opens with the speed is taken off, twice over
      const body = filter('lowpass', 200, 0.5);
      const bodyG = gain();
      n1.connect(body).connect(filter('lowpass', 1500, 0.5)).connect(bodyG).connect(g.out);
      // the note in it
      const howl = filter('bandpass', 260, 5);
      const howlG = gain();
      n2.connect(howl).connect(howlG).connect(g.out);
      // the buffeting
      const lowG = gain();
      n2.connect(filter('lowpass', 85, 0.7)).connect(lowG).connect(g.out);
      // gusts: two slow swells out of step, on the loudness of the body and on the pitch of the note
      const gust = gain();
      const sing = gain();
      const swells = [0.31, 0.83].map((hz, i) => {
        const o = ctx.createOscillator();
        o.frequency.value = hz;
        const share = gain(i ? 0.4 : 0.6);
        o.connect(share);
        share.connect(gust);
        share.connect(sing);
        o.start();
        return o;
      });
      gust.connect(bodyG.gain);
      sing.connect(howl.frequency);
      this.nodes = { ctx, stop: [n1, n2, ...swells], ends: [bodyG, howlG, lowG, gust, sing], body, howl, bodyG, howlG, lowG, gust, sing };
    }
    const n = this.nodes;
    const t = n.ctx.currentTime;
    // (it comes up over a tenth of a second or so, and is cut off short when the ground arrives)
    const ease = k > 0 ? 0.08 : 0.014;
    n.body.frequency.setTargetAtTime(170 + 900 * k, t, 0.1);
    n.howl.frequency.setTargetAtTime(230 + 400 * k, t, 0.12);
    n.bodyG.gain.setTargetAtTime(0.25 * Math.pow(k, 1.25), t, ease);
    n.howlG.gain.setTargetAtTime(0.13 * Math.pow(k, 1.5), t, ease);
    n.lowG.gain.setTargetAtTime(0.11 * k, t, ease);
    n.gust.gain.setTargetAtTime(0.06 * k, t, ease);
    n.sing.gain.setTargetAtTime(45 * k, t, 0.1);
  }

  private hush() {
    const n = this.nodes;
    if (!n) return;
    this.nodes = null;
    for (const s of n.stop) {
      try {
        s.stop();
      } catch {
        /* never started */
      }
      s.disconnect();
    }
    for (const e of n.ends) e.disconnect();
  }

  dispose() {
    this.hush();
    this.live = false;
    this.object.visible = false;
    this.rush = 0;
    this.object.geometry.dispose();
    (this.object.material as LineBasicMaterial).dispose();
  }
}
