// THE STAFF
// Whoever it is that keeps the low country switched on. Tall, thin and still, in
// long coats and peaked caps, each with a small steady red lamp where a face
// would be: the red of the lamps on the masts. They are seen only at the edge
// of the grey. These are the rules, and there are no others:
//
//   They walk the verge, slow enough that at first it could just be the
//   cloud moving. Turn to face one and they stop. When your back is turned
//   and you stand still a while they can take one pace in your direction.
//   They are never put down in the picture, even if you outrun them.
//
//   Walk straight at one and the lamp slowly goes out. They are gone
//   before you can get near, however fast you were going. There might be a
//   post where one of them stood, next time you look.
//
////   When the station's horn sounds overhead every one of them turns toward it
//   and its lamp blinks once in answer, the nearest to the station first. Then
//   they are gone, and it starts again from none.
//
// They touch nobody, chase nobody, and make no sound of their own.
import { type BufferGeometry, Group, Mesh, type ShaderMaterial } from 'three';
import { type BakedLight, Builder } from '../../engine/builder';
import { type RGB, TAU, clamp, smooth } from '../../engine/math';
import type { Player } from '../../engine/player';
import { type Kit, RED_LAMP, type Sense } from './lowkit';

/** never nearer than this, metres */
const NEAR = 12;
const MOST = 4;
/** seconds under the cloud before there is one, and from each one to the next */
const FIRST = 31;
const EVERY = 78;
/** where the neck is, and where on the head the lamp is (up from the neck, and out in front) */
const NECK = 2.13;
const LAMP: [number, number] = [0.12, 0.118];

interface Figure {
  x: number;
  y: number;
  z: number;
  yaw: number;
  slot: number;
  boots: Mesh[];
  phase: number;
  gait: number;
  bearing: number;
  wait: number;
  pace: number;
  age: number;
  direction: number;
  root: Group;
  head: Group;
  lens: Mesh;
  /** the stuff of its coat: its own, so that it is lit by its own lamp and no other */
  mat: ShaderMaterial;
  glow: number;
  halo: number;
  /** its lamp now, and what it is coming to */
  lamp: number;
  want: number;
  /** seconds out of the picture; whether it has taken its pace since it was last looked at; in as far as it comes, head down */
  away: number;
  stepped: boolean;
  dipped: boolean;
  /** seconds since the horn (or -1): which way it stood, which way the horn is, and its turn to answer */
  heard: number;
  from: number;
  to: number;
  order: number;
  /** seconds since its lamp began to go out for good (or -1), including the coat fading */
  ending: number;
}

interface Post {
  x: number;
  y: number;
  z: number;
  g: Group;
}

const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class Staff {
  private figs: Figure[] = [];
  private posts: Post[] = [];
  private body: BufferGeometry;
  private skull: BufferGeometry;
  private boot: BufferGeometry;
  private lensG: BufferGeometry;
  private postG: BufferGeometry;
  /** their clock: seconds under the cloud since there were none */
  private t = 0;
  private out = 0;
  private pause = 0;
  private leaving = false;
  private base = Math.random() * TAU;

  constructor(private kit: Kit) {
    const c: RGB = [0.3, 0.31, 0.36], lo: RGB = [0.22, 0.23, 0.27], dark: RGB = [0.14, 0.14, 0.16];
    // (its own lamp is the only light there is on it: the collar, the shoulders and the breast of the coat catch it)
    const shine = (y: number): BakedLight[] => [{ pos: [0, y, 0.22], color: [3.0, 0.24, 0.16], range: 1.7 }];
    // the coat: its skirt, the chest, the slope of the shoulders, a collar turned up; narrower front to back than across
    const b = new Builder();
    b.push().translate(0, 0.29, 0).scale(1, 1, 0.68).prism(0.29, 0.2, 1.06, 8, { color: lo, colorTop: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.35, 0).scale(1, 1, 0.62).prism(0.2, 0.26, 0.62, 8, { color: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.97, 0).scale(1, 1, 0.62).prism(0.26, 0.1, 0.1, 8, { color: c, capTop: true, twist: 0.5 }).pop();
    b.push().translate(0, 2.03, 0).prism(0.1, 0.115, 0.12, 8, { color: c, twist: 0.5 }).pop();
    // sleeves hanging straight, a little clear of it; boots
    for (const sx of [-1, 1]) b.push().translate(sx * 0.3, 1.02, 0).rotateZ(sx * 0.04).prism(0.062, 0.085, 0.95, 6, { color: lo, colorTop: c }).pop();
    const foot = new Builder();
    foot.push().translate(0, 0, 0.056).box(0.118, 0.11, 0.29, dark).pop();
    foot.prism(0.059, 0.087, 0.42, 6, { color: dark, colorTop: lo });
    this.boot = foot.bake([]).build();
    this.body = b.bake(shine(NECK + LAMP[0])).build();
    // the head, with no face on it: a peaked cap, and the fitting a lamp sits in
    const h = new Builder();
    h.push().scale(1, 1, 0.95).prism(0.1, 0.105, 0.24, 8, { color: c, twist: 0.5 }).pop();
    h.push().translate(0, 0.22, 0).prism(0.125, 0.13, 0.075, 8, { color: dark, capTop: true, capBottom: true, twist: 0.5 }).pop();
    h.push().translate(0, 0.222, 0.15).box(0.2, 0.014, 0.12, dark).pop();
    h.push().translate(0, LAMP[0], 0.092).rotateX(Math.PI / 2).prism(0.075, 0.075, 0.018, 8, { color: dark, capTop: true }).pop();
    this.skull = h.bake(shine(LAMP[0])).build();
    const l = new Builder();
    l.translate(0, LAMP[0], 0.111).rotateX(Math.PI / 2).prism(0.055, 0.055, 0.006, 8, { color: [1, 0.1, 0.07], capTop: true });
    this.lensG = l.build();
    // a marker post: white, with a red reflector near its head
    const w = new Builder();
    w.push().translate(0, -0.3, 0).box(0.09, 1.15, 0.09, [1.3, 1.3, 1.25], [1.7, 1.7, 1.65], 1).pop();
    w.push().translate(0, 0.62, 0).box(0.1, 0.12, 0.1, [2.0, 0.3, 0.24]).pop();
    this.postG = w.bake([]).build();
  }

  /** how many are about, and (for anybody checking the rules) where each is, how far off, and how its lamp is */
  get count() {
    return this.figs.length;
  }
  where(s: Sense) {
    return this.figs.map((f) => ({
      x: +f.x.toFixed(2), z: +f.z.toFixed(2), d: +Math.hypot(f.x - s.who.x, f.z - s.who.z).toFixed(1), lamp: +f.lamp.toFixed(2),
      seen: s.seen(f.x, f.y + 1.3, f.z, 1.4), dipped: f.dipped, heard: f.heard >= 0, yaw: +f.yaw.toFixed(2),
    }));
  }
  get postCount() {
    return this.posts.length;
  }
  /** their clock, which anybody checking may put forward */
  get clock() {
    return this.t;
  }
  set clock(v: number) {
    this.t = v;
  }
  /** They were told somebody was coming (low.ts: the heart): their clock is put on so that `n` of them are
   *  due at once, and the rest follow as they always do. They still come one at a time, where nobody is looking. */
  gather(n: number) {
    this.t = Math.max(this.t, FIRST + (Math.min(n, MOST) - 1) * EVERY);
  }

  /** `clear` says whether a spot is free of whatever has been built in the country. */
  update(dt: number, s: Sense, clear: (x: number, z: number) => boolean) {
    const kit = this.kit;
    const deep = s.under > 0.85;
    if (deep) {
      this.out = 0;
      this.t += dt;
    } else {
      // above the cloud there are none; whoever comes down again starts from none
      this.out += dt;
      if (this.out > 4 && (this.figs.length || this.t > 0)) this.clear(false);
      if (!this.figs.length) return;
    }
    const who = s.who;
    const edge = clamp(1.07 * s.vis, 36, 63);
    if (this.leaving && !this.figs.length) {
      this.leaving = false;
      this.t = 0;
    }
    // one at first, and slowly more
    const want = this.leaving || this.t < FIRST ? 0 : Math.min(MOST, 1 + Math.floor((this.t - FIRST) / EVERY));
    this.pause -= dt;
    if (deep && this.figs.length < want && this.pause <= 0) this.arrive(s, edge, clear);

    for (let i = this.figs.length - 1; i >= 0; i--) {
      const f = this.figs[i];
      const dx = who.x - f.x, dz = who.z - f.z;
      const d = Math.hypot(dx, dz);
      const hidden = !s.seen(f.x, f.y + 1.3, f.z, 1.5);
      const facing = (-dx * s.fx - dz * s.fz) / Math.max(d, 0.01);
      f.age += dt;
      f.away = hidden ? f.away + dt : 0;
      if (!hidden) f.stepped = false;

      // A player can cover thirty metres in a fraction of a second.
      // Fade the figure itself with distance. Never blind the player
      // with a wall of fog, never plant a solid post in their path.
      if (d < NEAR || d > 3.2 * edge || (d > edge * 1.61 && f.away > 0.9)) {
        if (d < NEAR && hidden && d > 5) this.plant(f);
        this.drop(i);
        this.pause = Math.max(this.pause, 4);
        continue;
      }
      if (f.ending >= 0) {
        f.ending += dt;
        f.want = 0;
        if (f.ending > 3.2) {
          this.drop(i);
          continue;
        }
      } else if (f.heard >= 0) {
        // the horn: it turns to it, its lamp blinks once in answer, and then it is gone
        f.heard += dt;
        const t = f.heard;
        f.yaw = turn(f.from, f.to, smooth(0.3, 1.7, t));
        const at = 2.1 + f.order * 0.3;
        f.want = t < at ? 1 : t < at + 0.18 ? 0 : t < at + 0.55 ? 1.8 : t < 5 + f.order * 0.3 ? 1 : 0;
        if (t > 6.6 + f.order * 0.3) {
          f.ending = 0;
        }
      } else {
        f.yaw = Math.atan2(dx, dz);
        this.patrol(f, dt, s, d, facing, hidden, clear);
        f.want = f.dipped ? 0.28 : 0.82;
      }

      const show = smooth(NEAR, 21, d) * smooth(0, 1.6, f.age) * smooth(3.2 * edge, 1.65 * edge, d)
        * (f.ending < 0 ? 1 : smooth(3.2, 0, f.ending));
      f.mat.uniforms.uAlpha.value = show;
      f.lamp += (f.want - f.lamp) * Math.min(1, dt * 10);
      f.head.rotation.x += ((f.dipped ? 0.38 : 0) - f.head.rotation.x) * Math.min(1, 3 * dt);
      const bow = f.head.rotation.x;
      f.mat.uniforms.uBaked.value = f.lamp;
      const swing = Math.sin(f.phase) * f.gait;
      const rise = Math.abs(Math.cos(f.phase)) * 0.028 * f.gait;
      f.root.position.set(f.x, f.y + rise, f.z);
      const aim = turn(f.yaw, f.bearing, f.gait * 0.79);
      f.root.rotation.y = aim;
      f.root.rotation.z = swing * 0.013;
      for (let j = 0; j < 2; j++) {
        const side = j === 0 ? 1 : -1;
        const lift = Math.max(0, side * Math.cos(f.phase)) * f.gait;
        f.boots[j].position.set(side * 0.096, lift * 0.089 - rise, side * swing * 0.232);
        f.boots[j].rotation.x = 0.26 * lift;
      }
      f.head.rotation.y = f.yaw - aim;
      f.lens.visible = f.lamp * show > 0.36;
      const up = NECK + LAMP[0] * Math.cos(bow) - LAMP[1] * Math.sin(bow);
      const fwd = LAMP[0] * Math.sin(bow) + LAMP[1] * Math.cos(bow) + 0.07;
      const lx = f.x + Math.sin(f.yaw) * fwd, lz = f.z + Math.cos(f.yaw) * fwd;
      const k = f.lamp * show * smooth(3.3 * s.vis, 1.3 * s.vis, d);
      kit.glows.pos(f.glow, lx, f.y + up + rise, lz);
      kit.glows.pos(f.halo, lx, f.y + up + rise, lz);
      kit.glows.color(f.glow, RED_LAMP[0] * k, RED_LAMP[1] * k, RED_LAMP[2] * k);
      kit.glows.color(f.halo, RED_LAMP[0] * 0.2 * k, RED_LAMP[1] * 0.2 * k, RED_LAMP[2] * 0.2 * k);
    }
  }

  /** A few steps across the line of sight. No jumps between positions,
   * even behind you. While you look at them, only their head moves. */
  private patrol(f: Figure, dt: number, s: Sense, d: number, facing: number, hidden: boolean, clear: (x: number, z: number) => boolean) {
    f.wait -= dt;
    if (f.wait <= 0) {
      f.wait = 7 + 10 * Math.random();
      f.pace = 2.8 + Math.random() * 4;
      f.bearing = f.yaw + f.direction * 1.52;
    }
    const nearer = f.away > 0.65 && s.still > 5 && !f.stepped && d > 21;
    f.dipped = d < 23;
    if (nearer) {
      f.stepped = true;
      f.pace = 1.35;
      f.bearing = f.yaw;
    }
    const walking = f.pace > 0 && !f.dipped && (hidden || facing < 0.916);
    const stride = walking ? Math.min(f.pace, dt * 1.23) : 0;
    f.gait += ((walking ? 1 : 0) - f.gait) * Math.min(1, 6 * dt);
    if (!walking) return;
    if (Math.cos(f.bearing - f.yaw) > 0.8 && (!hidden || s.still < 5)) {
      f.pace = 0;
      return;
    }
    const tx = f.x + stride * Math.sin(f.bearing), tz = f.z + stride * Math.cos(f.bearing);
    const ty = this.kit.ground(tx, tz);
    if (Math.abs(ty - f.y) > stride * 0.45 + 0.01 || !clear(tx, tz)) {
      f.pace = 0;
      f.direction *= -1;
    } else {
      f.x = tx;
      f.z = tz;
      f.y = ty;
      f.phase += stride * TAU / 1.36;
      f.pace -= stride;
    }
    if (f.pace <= 0) f.bearing = f.yaw + f.direction * 1.52;
  }

  /** One more of them, somewhere nobody is looking. */
  private arrive(s: Sense, edge: number, clear: (x: number, z: number) => boolean) {
    const kit = this.kit;
    const who = s.who;
    const k0 = Math.floor(Math.random() * MOST);
    for (let n = 0; n < MOST; n++) {
      const k = (k0 + n) % MOST;
      const slot = this.base + (k / MOST) * TAU;
      if (this.figs.some((f) => Math.abs(Math.atan2(Math.sin(f.slot - slot), Math.cos(f.slot - slot))) < 0.3)) continue;
      const far = 0.9 + Math.random() * 0.22;
      const a = slot + (Math.random() - 0.5) * 0.4;
      const x = who.x + Math.sin(a) * edge * far, z = who.z + Math.cos(a) * edge * far;
      const y = kit.ground(x, z);
      if (s.seen(x, y + 1.3, z, 1.4) || !clear(x, z)) continue;
      const root = new Group();
      const head = new Group();
      head.position.y = NECK;
      const lens = new Mesh(this.lensG, kit.mats.glow);
      const mat = kit.own('paint', true);
      const boots = [new Mesh(this.boot, mat), new Mesh(this.boot, mat)];
      const yaw = Math.atan2(who.x - x, who.z - z);
      const direction = Math.random() < 0.5 ? 1 : -1;
      head.add(new Mesh(this.skull, mat), lens);
      root.add(new Mesh(this.body, mat), head, ...boots);
      root.position.set(x, y, z);
      kit.c.root.add(root);
      this.figs.push({
        x, y, z, yaw, slot: a, root, head, lens, mat, boots, direction,
        bearing: yaw + direction * 1.55, gait: 0, age: 0, phase: 0, wait: 4 + Math.random() * 7, pace: 4.6,
        glow: kit.glows.take(x, y + NECK, z, 0.24), halo: kit.glows.take(x, y + NECK, z, 1.15),
        lamp: 1, want: 1, away: 0, stepped: true, dipped: false, heard: -1, from: 0, to: 0, order: 0, ending: -1,
      });
      this.pause = 6;
      return;
    }
  }

  /** The station's horn has sounded, from over there. */
  horn(x: number, z: number) {
    const live = this.figs.filter((f) => f.ending < 0);
    live.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    live.forEach((f, i) => {
      f.heard = 0;
      f.from = f.yaw;
      f.to = Math.atan2(x - f.x, z - f.z);
      f.order = i;
      f.dipped = false;
    });
    this.leaving = true;
  }

  /** Where it stood, a post. (Was it always?) */
  private plant(f: Figure) {
    const kit = this.kit;
    const g = new Group();
    g.add(new Mesh(this.postG, kit.mats.paint));
    g.position.set(f.x, f.y, f.z);
    g.rotation.y = f.yaw;
    kit.c.root.add(g);
    this.posts.push({ x: f.x, y: f.y, z: f.z, g });
    this.pause = 22 + Math.random() * 16;
    // (there are only ever so many: the one left furthest behind is taken up)
    if (this.posts.length > 14) {
      const who = kit.sense.who;
      let far = 0;
      this.posts.forEach((p, i) => {
        if (Math.hypot(p.x - who.x, p.z - who.z) > Math.hypot(this.posts[far].x - who.x, this.posts[far].z - who.z)) far = i;
      });
      kit.c.root.remove(this.posts[far].g);
      this.posts.splice(far, 1);
    }
  }

  private drop(i: number) {
    const f = this.figs[i];
    this.kit.c.root.remove(f.root);
    f.mat.dispose();
    this.kit.glows.drop(f.glow);
    this.kit.glows.drop(f.halo);
    this.figs.splice(i, 1);
  }

  /** A post is thin, but it is there. */
  walk(pl: Player) {
    for (const p of this.posts) {
      const ox = pl.x - p.x, oz = pl.z - p.z;
      const d = Math.hypot(ox, oz);
      const min = pl.radius + 0.06;
      if (d >= min || d < 1e-5 || pl.y > p.y + 0.9 || pl.y < p.y - 1.6) continue;
      pl.x += (ox / d) * (min - d);
      pl.z += (oz / d) * (min - d);
    }
  }

  /** None of them, and their clock at nought. With `posts`, the posts are taken up too. */
  clear(posts: boolean) {
    for (let i = this.figs.length - 1; i >= 0; i--) this.drop(i);
    this.t = 0;
    this.pause = 0;
    this.leaving = false;
    if (!posts) return;
    for (const p of this.posts) this.kit.c.root.remove(p.g);
    this.posts.length = 0;
  }

  dispose() {
    this.clear(true);
    for (const g of [this.body, this.skull, this.lensG, this.postG, this.boot]) g.dispose();
  }
}
