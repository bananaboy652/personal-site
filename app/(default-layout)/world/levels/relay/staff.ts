// THE STAFF
// Whoever it is that keeps the low country switched on. Tall, thin and still, in
// long coats and peaked caps, each with a small steady red lamp where a face
// would be: the red of the lamps on the masts. They are seen only at the edge
// of the grey. These are the rules, and there are no others:
//
//   They never come nearer than about twelve metres, and never move while
//   anybody is looking at them. When nobody is, they move to stay at the edge
//   of sight. They always face whoever is there.
//
//   There is one after about a minute under the cloud, and slowly more, up to
//   seven: look round and there is a loose ring of them.
//
//   Walk at one and it stands until about twelve metres. Then its lamp goes
//   out, the grey closes for a breath, and it is a marker post with a
//   reflector, of the pattern that stands all down the hill road.
//
//   Stand still for a while and each time they are looked away from they are a
//   pace nearer, down to their twelve metres, where they dip their lamps and
//   wait.
//
//   When the station's horn sounds overhead every one of them turns toward it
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
const MOST = 7;
/** seconds under the cloud before there is one, and from each one to the next */
const FIRST = 60;
const EVERY = 45;
/** where the neck is, and where on the head the lamp is (up from the neck, and out in front) */
const NECK = 2.13;
const LAMP: [number, number] = [0.12, 0.118];

interface Figure {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** its place in the ring: a bearing from whoever is there, and how much further or nearer than the rest */
  slot: number;
  far: number;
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
  /** seconds since its lamp began to go out for good (or -1), and whether a post is left where it stood */
  ending: number;
  post: boolean;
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
    b.push().translate(0, 0.1, 0).scale(1, 1, 0.68).prism(0.31, 0.2, 1.25, 8, { color: lo, colorTop: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.35, 0).scale(1, 1, 0.62).prism(0.2, 0.26, 0.62, 8, { color: c, twist: 0.5 }).pop();
    b.push().translate(0, 1.97, 0).scale(1, 1, 0.62).prism(0.26, 0.1, 0.1, 8, { color: c, capTop: true, twist: 0.5 }).pop();
    b.push().translate(0, 2.03, 0).prism(0.1, 0.115, 0.12, 8, { color: c, twist: 0.5 }).pop();
    // sleeves hanging straight, a little clear of it; boots
    for (const sx of [-1, 1]) b.push().translate(sx * 0.3, 1.02, 0).rotateZ(sx * 0.04).prism(0.062, 0.085, 0.95, 6, { color: lo, colorTop: c }).pop();
    for (const sx of [-1, 1]) b.push().translate(sx * 0.09, 0, 0.05).box(0.11, 0.12, 0.26, dark).pop();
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
    const edge = clamp(1.65 * s.vis, 34, 92);
    if (this.leaving && !this.figs.length) {
      this.leaving = false;
      this.t = 0;
    }
    // one after a minute, and slowly more
    const want = this.leaving || this.t < FIRST ? 0 : Math.min(MOST, 1 + Math.floor((this.t - FIRST) / EVERY));
    this.pause -= dt;
    if (deep && this.figs.length < want && this.pause <= 0) this.arrive(s, edge, clear);

    for (let i = this.figs.length - 1; i >= 0; i--) {
      const f = this.figs[i];
      const dx = who.x - f.x, dz = who.z - f.z;
      const d = Math.hypot(dx, dz);
      // (far enough into the grey, not even its lamp shows: that is as good as nobody looking)
      const hidden = !s.seen(f.x, f.y + 1.3, f.z, 1.4) || d > 3.3 * s.vis;
      f.away = hidden ? f.away + dt : 0;
      if (!hidden) f.stepped = false;

      if (f.ending >= 0) {
        // its lamp goes out, the grey closes for a breath, and when it opens there is a post. Or nothing.
        f.ending += dt;
        f.want = 0;
        if (f.ending < 0.8) kit.closing = Math.max(kit.closing, 1);
        if (f.ending > 0.55 && (kit.closed > 0.86 || hidden || f.ending > 1.3)) {
          if (f.post) this.plant(f);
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
          // (gone as soon as nobody can see it go, and the grey comes in to see to that)
          kit.closing = Math.max(kit.closing, 0.55);
          if (hidden || d > 2.6 * s.vis) {
            this.drop(i);
            continue;
          }
          if (t > 13) {
            f.heard = -1;
            f.ending = 0;
            f.post = false;
          }
        }
      } else {
        f.yaw = Math.atan2(dx, dz);
        if (d < NEAR + 0.4 && !hidden) {
          // walked at: it has stood until about twelve metres
          f.ending = 0;
          f.post = true;
        } else if (f.away > 0.3 || (hidden && d < NEAR + 1.5)) this.shift(f, s, edge, d, clear);
        f.want = f.dipped ? 0.32 : 1;
      }

      f.lamp += (f.want - f.lamp) * Math.min(1, dt * 10);
      const bow = f.dipped ? 0.38 : 0;
      f.mat.uniforms.uBaked.value = f.lamp;
      f.root.position.set(f.x, f.y, f.z);
      f.root.rotation.y = f.yaw;
      f.head.rotation.x = bow;
      f.lens.visible = f.lamp > 0.05;
      const up = NECK + LAMP[0] * Math.cos(bow) - LAMP[1] * Math.sin(bow);
      const fwd = LAMP[0] * Math.sin(bow) + LAMP[1] * Math.cos(bow) + 0.07;
      const lx = f.x + Math.sin(f.yaw) * fwd, lz = f.z + Math.cos(f.yaw) * fwd;
      const k = f.lamp * smooth(3.3 * s.vis, 2.4 * s.vis, d);
      kit.glows.pos(f.glow, lx, f.y + up, lz);
      kit.glows.pos(f.halo, lx, f.y + up, lz);
      kit.glows.color(f.glow, RED_LAMP[0] * k, RED_LAMP[1] * k, RED_LAMP[2] * k);
      kit.glows.color(f.halo, RED_LAMP[0] * 0.2 * k, RED_LAMP[1] * 0.2 * k, RED_LAMP[2] * 0.2 * k);
    }
  }

  /** Nobody is looking at it: it keeps to the edge of sight; or, if they have stood still a while, comes a pace nearer. */
  private shift(f: Figure, s: Sense, edge: number, d: number, clear: (x: number, z: number) => boolean) {
    const who = s.who;
    const kit = this.kit;
    const put = (x: number, z: number) => {
      f.x = x;
      f.z = z;
      f.y = kit.ground(x, z);
    };
    if (s.still > 6) {
      if (f.stepped) return;
      f.stepped = true;
      const to = Math.max(NEAR + 0.6, d - Math.max(1.6, (d - NEAR) * 0.22));
      if (to < d - 0.05) put(who.x + ((f.x - who.x) / d) * to, who.z + ((f.z - who.z) / d) * to);
      f.dipped = to <= NEAR + 0.65;
      return;
    }
    f.dipped = false;
    const r = edge * f.far;
    const at = (a: number): [number, number] => [who.x + Math.sin(a) * r, who.z + Math.cos(a) * r];
    const free = ([x, z]: [number, number]) => !s.seen(x, kit.ground(x, z) + 1.3, z, 1.4) && clear(x, z);
    let spot = at(f.slot);
    if (!free(spot)) {
      // its own place in the ring is in the picture. It stays where it is, unless that is too near or has been left behind
      if (d > NEAR + 3 && d < r * 1.6) return;
      let found = false;
      for (let k = 1; k <= 6 && !found; k++) {
        for (const sg of [1, -1]) {
          spot = at(f.slot + sg * k * 0.45);
          if (free(spot)) {
            found = true;
            break;
          }
        }
      }
      // (nowhere: straight back from whoever it is, which is at least no nearer)
      if (!found) {
        if (d >= NEAR + 3 || d < 0.01) return;
        spot = [who.x + ((f.x - who.x) / d) * r, who.z + ((f.z - who.z) / d) * r];
      }
    }
    put(spot[0], spot[1]);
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
      const mat = kit.own('paint');
      head.add(new Mesh(this.skull, mat), lens);
      root.add(new Mesh(this.body, mat), head);
      root.position.set(x, y, z);
      kit.c.root.add(root);
      this.figs.push({
        x, y, z, yaw: Math.atan2(who.x - x, who.z - z), slot: a, far, root, head, lens, mat,
        glow: kit.glows.take(x, y + NECK, z, 0.24), halo: kit.glows.take(x, y + NECK, z, 1.15),
        lamp: 1, want: 1, away: 0, stepped: true, dipped: false, heard: -1, from: 0, to: 0, order: 0, ending: -1, post: false,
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
    for (const g of [this.body, this.skull, this.lensG, this.postG]) g.dispose();
  }
}
