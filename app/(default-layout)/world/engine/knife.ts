// The karambit. Whoever has hopped their way up to the most that hopping gives (player.ts), and keeps
// it up, takes out a knife with a hooked blade and a ring for a finger and turns it over and over in
// the hand, the way the knives in a certain shooter were turned over by players with time on their
// hands. Lose any of that speed, or let the feet stay down, and it is put away. It is a joke, drawn
// the way everything else here is: tubes and boxes lit at their corners, and a blade in the colours
// of a fade. It has a scene of its own, drawn over the world's with the depth cleared, so that no
// wall ever comes between a hand and the eye.
import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Group,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Scene,
  type ShaderMaterial,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { AudioEngine } from './audio';
import { type LoftOptions, Mesher, type V3 } from './figure';
import { type RGB, TAU, clamp, hex, mixRGB, rad, scaleRGB, smooth } from './math';
import { HOP_TOP, type Player } from './player';
import { psxMaterial, type Uniforms } from './shaders';
import { makeTexture } from './textures';

const SLEEVE = hex('#323a2b');
const TURNUP = hex('#4b5240');
const GLOVE = hex('#1f2024');
const PAD = hex('#53565e');
const STRAP = hex('#8c6b3f');
const GRIP = hex('#151518');
const STEEL = hex('#7a7d86');
/** the fade, from the heel of the blade to its point */
const FADE = ['#f7d65c', '#ff9a72', '#f45fb4', '#9a5cff'].map(hex);
/** light of their own, so that a hand is never only a shadow (and the blade catches a little more) */
const OWN: RGB = [0.08, 0.08, 0.09];
const SHINE: RGB = [0.24, 0.22, 0.26];

/* ---- the hand and the knife ------------------------------------------------------------------- */

// The hand's own space: x the way the fist punches, y up through the thumb and the first finger, z out
// of the back of the hand, with the middle of the fist at its origin. A right hand. The knife's own
// space is the hand's, moved to the middle of its ring.

/** the fingers that close round the handle: how far up the fist each is, and how thick */
const FINGERS: [number, number][] = [
  [0.036, 1],
  [0.0135, 1.02],
  [-0.0095, 0.97],
  [-0.031, 0.86],
];
/** where the ring sits on the first finger */
const RING: V3 = [0.047, 0.036, -0.006];
/** the line the other three fingers bend at, to let go of the handle */
const KNUCKLE: V3 = [0.024, 0, 0.011];

/** A tube through a row of points, each ring square to the way the tube runs there; `across` is the
 *  way each ring's first half-width lies, as near as it can while square to the tube. */
function tube(m: Mesher, pts: V3[], rx: number[], ry: number[], across: V3, o: LoftOptions = {}) {
  const n = pts.length;
  const P = pts.map((p) => new Vector3(...p));
  const A: Vector3[] = [];
  const B: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const t = P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const a = new Vector3(...across);
    a.addScaledVector(t, -a.dot(t)).normalize();
    A.push(a);
    B.push(new Vector3().crossVectors(t, a));
  }
  // (the loft tells which way round is outside from the line between its two ends, so a tube that
  // bends back on itself is handed a pair of axes square to that line)
  const w = P[n - 1].clone().sub(P[0]).normalize();
  const ax = new Vector3(...across);
  ax.addScaledVector(w, -ax.dot(w)).normalize();
  const ay = new Vector3().crossVectors(w, ax);
  const e = 2 / (o.sq ?? 2);
  const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  m.loft(
    pts.map((c, i) => ({ c, rx: rx[i], ry: ry[i] })),
    {
      ...o,
      ax: [ax.x, ax.y, ax.z],
      ay: [ay.x, ay.y, ay.z],
      warp: (i, _k, a) => {
        const x = pw(Math.cos(a)) * rx[i];
        const y = pw(Math.sin(a)) * ry[i];
        return [P[i].x + A[i].x * x + B[i].x * y, P[i].y + A[i].y * x + B[i].y * y, P[i].z + A[i].z * x + B[i].z * y];
      },
    },
  );
}

/** One finger, curled round the handle from its knuckle to its tip. */
function finger(m: Mesher, y: number, k: number) {
  const pts: V3[] = [
    [0.02, y, 0.012],
    [0.038, y, 0.01],
    [0.05, y, -0.002],
    [0.051, y, -0.018],
    [0.041, y, -0.031],
    [0.025, y, -0.036],
    [0.012, y, -0.031],
  ];
  const rx = [0.0094, 0.0096, 0.0094, 0.009, 0.0086, 0.008, 0.0062].map((v) => v * k);
  const ry = [0.0088, 0.009, 0.0088, 0.0085, 0.008, 0.0075, 0.0058].map((v) => v * k);
  tube(m, pts, rx, ry, [0, 1, 0], { sides: 6, col: GLOVE, glow: OWN, end: 'flat' });
}

/** The forearm in its sleeve, the gloved hand closed in a fist, and the first finger and the thumb.
 *  (The other three fingers are drawn apart, to open: see Knife.) */
function hand(m: Mesher) {
  const along = (xs: number[], z = -0.002): V3[] => xs.map((x) => [x, 0, z]);
  // the sleeve, turned up at the cuff, and the glove's own cuff with a strap round the wrist
  tube(m, along([-0.42, -0.32, -0.2, -0.125]), [0.05, 0.048, 0.042, 0.037], [0.043, 0.041, 0.036, 0.031], [0, 1, 0], { sides: 8, col: SLEEVE, glow: OWN, end: 'flat' });
  tube(m, along([-0.132, -0.104]), [0.043, 0.043], [0.037, 0.037], [0, 1, 0], { sides: 8, col: TURNUP, glow: OWN, start: 'flat', end: 'flat' });
  tube(m, along([-0.112, -0.056]), [0.036, 0.032], [0.029, 0.025], [0, 1, 0], { sides: 8, col: GLOVE, glow: OWN, end: 'flat' });
  tube(m, along([-0.078, -0.062]), [0.0355, 0.0345], [0.0285, 0.0275], [0, 1, 0], { sides: 8, col: STRAP, glow: OWN, start: 'flat', end: 'flat' });
  // the back of the hand and the palm
  tube(m, along([-0.064, -0.035, 0, 0.026, 0.037]), [0.031, 0.042, 0.047, 0.046, 0.04], [0.021, 0.023, 0.024, 0.021, 0.016], [0, 1, 0], {
    sides: 8,
    sq: 2.6,
    col: GLOVE,
    glow: OWN,
    end: 'flat',
  });
  // the glove's pads, over the knuckles and over the back of the hand
  for (const [y] of FINGERS) m.push().translate(0.026, y - 0.0075, 0.0195).box(0.016, 0.015, 0.008, PAD, PAD, undefined, OWN).pop();
  m.push().translate(-0.016, -0.034, 0.0225).box(0.034, 0.068, 0.006, PAD, PAD, undefined, OWN).pop();
  // the thumb, laid over the first two fingers
  const thumb: V3[] = [
    [-0.022, 0.041, -0.014],
    [0.002, 0.052, -0.024],
    [0.024, 0.05, -0.033],
    [0.037, 0.043, -0.037],
  ];
  tube(m, thumb, [0.0105, 0.0105, 0.0095, 0.0075], [0.0095, 0.0095, 0.0088, 0.007], [0, 0, 1], { sides: 6, col: GLOVE, glow: OWN, end: 'flat' });
  // the first finger, through the ring
  finger(m, FINGERS[0][0], FINGERS[0][1]);
}

/** The ring the finger goes through: round the z axis, R to the middle of its tube, r the tube's own. */
function ring(m: Mesher, R: number, r: number, col: RGB) {
  const N = 12;
  const S = 6;
  const at = (i: number, k: number): V3 => {
    const a = (i / N) * TAU;
    const b = (k / S) * TAU;
    const d = R + r * Math.cos(b);
    return [d * Math.cos(a), d * Math.sin(a), r * Math.sin(b)];
  };
  for (let i = 0; i < N; i++) for (let k = 0; k < S; k++) m.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), col, col, col, col, undefined, OWN);
}

/** The blade, flat in the knife's x and y: hooked forward from its heel at the end of the handle to
 *  its point, with its back on the outside of the curve and the edge on the inside, ground in two
 *  facets a side. Its colour runs through the fade from the heel to the point. */
function blade(m: Mesher) {
  const P = [
    [-0.01, -0.108],
    [-0.014, -0.168],
    [0.066, -0.192],
    [0.104, -0.128],
  ];
  const at = (t: number, j: number) => {
    const u = 1 - t;
    return u * u * u * P[0][j] + 3 * u * u * t * P[1][j] + 3 * u * t * t * P[2][j] + t * t * t * P[3][j];
  };
  const slope = (t: number, j: number) => {
    const u = 1 - t;
    return 3 * u * u * (P[1][j] - P[0][j]) + 6 * u * t * (P[2][j] - P[1][j]) + 3 * t * t * (P[3][j] - P[2][j]);
  };
  const fade = (t: number): RGB => {
    const x = clamp(t) * (FADE.length - 1);
    const i = Math.min(FADE.length - 2, Math.floor(x));
    return mixRGB(FADE[i], FADE[i + 1], x - i);
  };
  const N = 16;
  const st = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const sx = at(t, 0);
    const sy = at(t, 1);
    const dl = Math.hypot(slope(t, 0), slope(t, 1));
    // (towards the inside of the curve)
    const nx = -slope(t, 1) / dl;
    const ny = slope(t, 0) / dl;
    const w = 0.024 * Math.pow(1 - t, 0.85);
    const th = 0.0019 * Math.sqrt(1 - t) + 0.0002;
    const c = fade(t);
    st.push({
      bp: [sx, sy, th] as V3,
      bm: [sx, sy, -th] as V3,
      mp: [sx + nx * w * 0.45, sy + ny * w * 0.45, th * 0.8] as V3,
      mm: [sx + nx * w * 0.45, sy + ny * w * 0.45, -th * 0.8] as V3,
      e: [sx + nx * w, sy + ny * w, 0] as V3,
      flat: c,
      edge: mixRGB(c, [1, 1, 1], 0.35),
      back: scaleRGB(c, 0.78),
    });
  }
  for (let i = 0; i < N; i++) {
    const a = st[i];
    const b = st[i + 1];
    m.quad(a.bp, b.bp, b.mp, a.mp, a.flat, b.flat, b.flat, a.flat, undefined, SHINE);
    m.quad(a.mp, b.mp, b.e, a.e, a.edge, b.edge, b.edge, a.edge, undefined, SHINE);
    m.quad(a.bm, a.mm, b.mm, b.bm, a.flat, a.flat, b.flat, b.flat, undefined, SHINE);
    m.quad(a.mm, a.e, b.e, b.mm, a.edge, a.edge, b.edge, b.edge, undefined, SHINE);
    m.quad(a.bm, b.bm, b.bp, a.bp, a.back, b.back, b.back, a.back, undefined, SHINE);
  }
  const h = st[0];
  m.quad(h.bp, h.mp, h.mm, h.bm, h.back, h.back, h.back, h.back, undefined, SHINE);
  m.tri(h.mp, h.e, h.mm, h.back, h.back, h.back, undefined, undefined, SHINE);
}

/** The karambit: the ring, the handle down from it, the bolster, and the blade. */
function karambit(m: Mesher) {
  ring(m, 0.0145, 0.0042, GRIP);
  const handle: V3[] = [
    [0, -0.012, 0],
    [0.004, -0.058, 0],
    [-0.006, -0.103, 0],
  ];
  tube(m, handle, [0.0088, 0.0115, 0.0112], [0.0068, 0.0068, 0.0068], [1, 0, 0], { sides: 8, sq: 2.8, col: GRIP, glow: OWN, start: 'flat', end: 'flat' });
  const bolster: V3[] = [
    [-0.006, -0.099, 0],
    [-0.008, -0.113, 0],
  ];
  tube(m, bolster, [0.0132, 0.0128], [0.0076, 0.0074], [1, 0, 0], { sides: 8, sq: 2.8, col: STEEL, glow: SHINE, start: 'flat', end: 'flat' });
  blade(m);
}

/** What a Mesher drew, as something to draw. */
function geometryOf(m: Mesher) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(m.uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(m.col), 3));
  g.setAttribute('light', new BufferAttribute(new Float32Array(m.lit), 3));
  return g;
}

/* ---- what it does ------------------------------------------------------------------------------- */

/** Where everything is for one frame, as it moves from where it is held: the hand moved and turned in
 *  the eye's own space, then rolled about the forearm (the wrist turned over) in its own; how far the
 *  three fingers have let go; and the knife slid along the finger, spun about it, turned over, and
 *  thrown up out of the hand. */
interface Pose {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  roll: number;
  open: number;
  slide: number;
  spin: number;
  flip: number;
  toss: number;
}

/** up between a and b, and back down between c and d */
const bump = (a: number, b: number, c: number, d: number, u: number) => smooth(a, b, u) * (1 - smooth(c, d, u));

/** What is done with it, each over its own time; `u` runs 0..1 through it. */
const TRICKS: { dur: number; pose: (u: number, p: Pose) => void }[] = [
  // spun on the finger, three times round, and caught
  {
    dur: 1.25,
    pose: (u, p) => {
      const out = bump(0, 0.12, 0.84, 0.98, u);
      p.open = out;
      p.slide = -0.02 * out;
      p.spin = -3 * TAU * smooth(0.08, 0.86, u);
      p.y += 0.012 * out;
      p.rz += 0.08 * Math.sin(u * Math.PI);
    },
  },
  // thrown up, turning over, and caught
  {
    dur: 1.2,
    pose: (u, p) => {
      const k = clamp((u - 0.08) / 0.72);
      p.open = smooth(0.04, 0.1, u) * (1 - smooth(0.78, 0.86, u));
      p.toss = 0.1 * Math.sin(Math.PI * k);
      p.flip = TAU * smooth(0, 1, k);
      p.spin = 0.4 * Math.sin(Math.PI * k);
      // (the hand gives a little as it throws, and as it catches)
      p.y -= 0.014 * (bump(0, 0.05, 0.05, 0.12, u) + bump(0.78, 0.82, 0.82, 0.92, u));
    },
  },
  // held up and looked at, one side and then the other
  {
    dur: 2.1,
    pose: (u, p) => {
      const up = bump(0, 0.22, 0.8, 1, u);
      p.x -= 0.045 * up;
      p.y += 0.04 * up;
      p.z += 0.05 * up;
      p.rx += 0.15 * up;
      p.roll = -0.55 * up + Math.PI * bump(0.32, 0.5, 0.62, 0.8, u);
    },
  },
  // spun the other way, fast, with a flourish
  {
    dur: 1,
    pose: (u, p) => {
      const out = bump(0, 0.1, 0.8, 0.95, u);
      p.open = out;
      p.slide = -0.02 * out;
      p.spin = 2 * TAU * (1 - Math.pow(1 - clamp((u - 0.06) / 0.7), 2.2));
      p.rz -= 0.22 * Math.sin(Math.PI * clamp(u / 0.9));
      p.ry += 0.15 * Math.sin(Math.PI * clamp(u / 0.9));
    },
  },
];
const TOSS = 1;
/** how long it takes to get out, and to put away */
const DRAW = 0.6;
const STOW = 0.28;
/** at the most that hopping gives, give or take what rounding costs a turn in the air */
const SLACK = 0.01;
/** The lens the hand is seen through, whatever the world's is doing: degrees from the top of the frame
 *  to the bottom, widened for a frame narrower than LENS_SHAPE so that the hand is never out of it. And
 *  where in the frame it is held: across from the middle and down, as shares of the half-frame, and
 *  metres in front of the eye. */
const LENS = 54;
const LENS_SHAPE = 1.5;
const HOLD = { x: 0.45, y: -0.52, d: 0.4 };

export class Knife {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(LENS, 1, 0.01, 4);
  /** where the hand is held, in the eye's own space (x right, y up, z back towards the eye), and how it is turned */
  readonly hold = new Vector3();
  readonly turn = new Euler(0, rad(-40), rad(145), 'YXZ');
  private rig = new Group();
  private arm = new Group();
  private curl = new Group();
  private held = new Group();
  private geometries: BufferGeometry[] = [];
  private material: ShaderMaterial;
  private white: Texture;
  /** 0 put away, 1 out; on its way between the two while it is being drawn or put away */
  private out = 0;
  private wanted = false;
  /** the trick being done (-1 none), how far into it, and how long until the next */
  private trick = -1;
  private trickT = 0;
  private wait = 0;
  private next = 0;
  private time = 0;
  private halves = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private sway = { x: 0, y: 0, dip: 0, dipV: 0 };
  private p: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, roll: 0, open: 0, slide: 0, spin: 0, flip: 0, toss: 0 };
  private e = new Euler();
  private q = new Quaternion();

  constructor(
    shared: Uniforms,
    private audio: AudioEngine,
  ) {
    this.white = makeTexture(2, 2, () => [1, 1, 1]);
    this.material = psxMaterial(shared, { map: this.white, vertexColors: true, baked: true });
    const mesh = (draw: (m: Mesher) => void) => {
      const m = new Mesher();
      draw(m);
      const g = geometryOf(m);
      this.geometries.push(g);
      const it = new Mesh(g, this.material);
      it.frustumCulled = false;
      return it;
    };
    this.arm.add(mesh(hand));
    this.curl.position.set(...KNUCKLE);
    this.curl.add(
      mesh((m) => {
        m.translate(-KNUCKLE[0], -KNUCKLE[1], -KNUCKLE[2]);
        for (const [y, k] of FINGERS.slice(1)) finger(m, y, k);
      }),
    );
    this.arm.add(this.curl);
    this.held.add(mesh(karambit));
    this.arm.add(this.held);
    this.rig.add(this.arm);
    this.scene.add(this.rig);
    this.fit(1);
  }

  /** The lens and the hold for a frame of this shape (width over height). */
  private fit(aspect: number) {
    const c = this.camera;
    c.aspect = aspect;
    c.fov = (2 * Math.atan(Math.tan(rad(LENS / 2)) * Math.max(1, LENS_SHAPE / aspect)) * 180) / Math.PI;
    c.updateProjectionMatrix();
    const half = Math.tan(rad(c.fov / 2)) * HOLD.d;
    this.hold.set(HOLD.x * half * aspect, HOLD.y * half, -HOLD.d);
  }

  /** One frame. `eye`: the view is from the eye of somebody on their feet (if not, there is no knife). */
  update(dt: number, pl: Player, eye: boolean, cam: PerspectiveCamera) {
    // at the most that hopping gives (strafing can carry them a little past it), and still hopping
    const want = eye && pl.hopping && Math.hypot(pl.vx, pl.vz) >= HOP_TOP - SLACK;
    if (!eye) {
      this.out = 0;
      this.wanted = false;
      this.trick = -1;
      return;
    }
    const was = this.out;
    if (want && !this.wanted && was <= 0) this.shing();
    if (!want && this.wanted && was >= 1) this.sheathe();
    this.wanted = want;
    this.out = clamp(was + (want ? dt / DRAW : -dt / STOW));
    if (this.out <= 0) {
      this.trick = -1;
      this.wait = 0.45;
      this.lastYaw = pl.yaw;
      this.lastPitch = pl.pitch;
      return;
    }
    this.time += dt;

    // the next trick, once it is all the way out and the last is done
    const t = this.trick >= 0 ? TRICKS[this.trick] : null;
    if (t) {
      const before = this.trickT / t.dur;
      this.trickT += dt;
      if (this.trick === TOSS && before < 0.8 && this.trickT / t.dur >= 0.8) this.click();
      if (this.trickT >= t.dur) {
        this.trick = -1;
        this.wait = 0.25 + Math.random() * 0.4;
      }
    } else if (this.out >= 1 && (this.wait -= dt) <= 0) {
      this.trick = [0, TOSS, 2, 3][this.next++ % 4];
      this.trickT = 0;
    }

    const p = this.p;
    Object.assign(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, roll: 0, open: 0, slide: 0, spin: 0, flip: 0, toss: 0 });
    // (a little life in it while nothing else is going on)
    p.y += Math.sin(this.time * 2.3) * 0.0025;
    p.rz += Math.sin(this.time * 1.4) * 0.012;
    if (this.trick >= 0) TRICKS[this.trick].pose(clamp(this.trickT / TRICKS[this.trick].dur), p);
    // got out from below the frame with a turn of the wrist, and put back the same way
    const gone = Math.pow(1 - this.out, 3);
    p.y -= 0.32 * gone;
    p.x += 0.05 * gone;
    p.rz += 0.8 * gone;
    p.rx -= 0.5 * gone;
    p.spin -= TAU * gone;
    // the hand lags a turn of the head, sinks as a hop rises and rises as it comes down, and gives on landing
    const s = this.sway;
    const k = 1 - Math.exp(-dt * 10);
    const yawRate = (pl.yaw - this.lastYaw) / Math.max(dt, 1e-3);
    const pitchRate = (pl.pitch - this.lastPitch) / Math.max(dt, 1e-3);
    this.lastYaw = pl.yaw;
    this.lastPitch = pl.pitch;
    s.x += (clamp(-yawRate * 0.00012, -0.03, 0.03) - s.x) * k;
    s.y += (clamp(-pitchRate * 0.00012, -0.03, 0.03) - s.y) * k;
    if (pl.landed > 0) s.dipV -= Math.min(0.4, pl.landed * 0.02);
    s.dipV += (-s.dip * 180 - s.dipV * 20) * dt;
    s.dip += s.dipV * dt;
    p.x += s.x;
    p.y += s.y + s.dip + clamp(-pl.vy * 0.0012, -0.01, 0.01);
    p.ry += s.x * 2;
    // the sound of it going round
    const halves = Math.floor(Math.abs(p.spin + p.flip) / Math.PI);
    if (halves !== this.halves && this.out >= 1) this.whoosh();
    this.halves = halves;

    // put it where the eye is, and the hand where it is held in front of it
    this.rig.position.copy(cam.position);
    this.rig.quaternion.copy(cam.quaternion);
    this.camera.position.copy(cam.position);
    this.camera.quaternion.copy(cam.quaternion);
    if (this.camera.aspect !== cam.aspect) this.fit(cam.aspect);
    this.arm.position.set(this.hold.x + p.x, this.hold.y + p.y, this.hold.z + p.z);
    this.arm.quaternion.setFromEuler(this.e.set(p.rx, p.ry, p.rz, 'YXZ'));
    this.arm.quaternion.multiply(this.q.setFromEuler(this.turn));
    this.arm.quaternion.multiply(this.q.setFromEuler(this.e.set(p.roll, 0, 0, 'XYZ')));
    this.curl.rotation.y = -1.05 * p.open;
    this.held.position.set(RING[0], RING[1] - p.toss, RING[2] + p.slide);
    this.held.rotation.set(0, p.flip, p.spin, 'ZYX');
  }

  /** Drawn over the world's frame, nearer than anything in it. (The renderer is not clearing as it goes.) */
  draw(r: WebGLRenderer) {
    if (this.out <= 0) return;
    r.clearDepth();
    r.render(this.scene, this.camera);
  }

  private shing() {
    const a = this.audio;
    a.noise({ dur: 0.34, gain: 0.07, type: 'bandpass', f: [2400, 7800], q: 3, attack: 0.01, pan: 0.3, send: 0.2 });
    a.tone({ f: 3150, dur: 0.5, type: 'sine', gain: 0.028, attack: 0.02, pan: 0.3, send: 0.35, vib: [9, 12] });
    a.tone({ f: 4710, dur: 0.38, type: 'sine', gain: 0.02, attack: 0.02, pan: 0.3, send: 0.35 });
  }

  private whoosh() {
    this.audio.noise({ dur: 0.1, gain: 0.03, type: 'bandpass', f: [900, 2200], q: 1.4, attack: 0.02, pan: 0.3 });
  }

  private click() {
    this.audio.noise({ dur: 0.03, gain: 0.05, type: 'highpass', f: 3500, pan: 0.3 });
    this.audio.tone({ f: [1300, 900], dur: 0.05, gain: 0.03, pan: 0.3 });
  }

  private sheathe() {
    this.audio.noise({ dur: 0.18, gain: 0.04, type: 'bandpass', f: [5200, 1600], q: 2, pan: 0.3 });
  }

  dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.material.dispose();
    this.white.dispose();
  }
}
