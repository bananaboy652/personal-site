// THE SWITCHBACK: THE PASS ROAD, BELOW THE BENCH
// The road down to the town was two kilometres of lamps and nothing else. This
// is what stands along it, whose it is, and what it is for. All of it is from
// the third corner down: above that the road belongs to the shrine and the bath.
//
// The road office's (it is in the town, at the depot; they come up in the plough):
//  - Short snow poles with a reflector, in pairs down both edges, so that the
//    plough's driver can find the road when everything is white. Run into, one
//    comes out of the ground and goes end over end; they are stood up again
//    behind whoever did it.
//  - A distance post every two hundred metres, counting down to the town.
//  - Outside every bend: two chevron boards with a blinking lamp on each, and a
//    mirror on a post for seeing what is coming up the other leg.
//  - At the middle bend, a grit bin and an emergency telephone that rings
//    through to the office.
//
// The plough's own doing: a plough that turns a corner all night leaves what it
// was pushing straight ahead of where it turned. So between the chevron boards
// at every bend there is a heap of packed snow, in line with the road that
// comes down to it and level with it where the two meet. Whoever does not turn
// goes up it and off the end.
//
// The town's children's: snowmen, small and lopsided, built in the road on the
// last stretch above the houses (as far as anybody small walks), where the
// plough will find them: a row across it, a set of skittles, a huddle. They
// come apart when they are driven into, and a part that is still going takes
// the next one with it. The plough knocks them down too; those are built again.
//
// None of it is there from the top of the hill: each stretch of poles, each
// bend and each set of snowmen is made the first time somebody comes within a
// couple of hundred metres (engine/detail.ts) and put away again behind them,
// and the lamps on the boards are only lit while their bend is being drawn.
import { Color, type Group, InstancedMesh, Matrix4, Mesh, type Object3D, Quaternion, type ShaderMaterial, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import { Detail } from '../../engine/detail';
import type { Engine, Interactable } from '../../engine/engine';
import type { GlowBatch, Particles } from '../../engine/fx';
import { type RGB, clamp, lerp, rad, rng, scaleRGB, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { EMBER } from './props';
import { type Ground, type P3, across, nearest } from './road';
import { DESCENT, at } from './terrain';
import type { LocalTextures } from './textures';

/** The corners of the descent (DESCENT's nodes) that have a heap outside them. */
const CORNERS = [3, 4, 5, 6, 7, 8, 9];
/** which of those has the grit bin and the telephone: the middle one */
const HALFWAY = 6;
/** how far before a corner the road leaves the straight (descentPath rounds its corners off from here) */
const RUN_IN = 16;
/** half the road's width */
const ROAD_HALF = 3.8;
/** A heap: half its width where it is driven onto and at its lip, how long the climb is, and how high it ends. */
const HEAP = { half: 2.6, lip: 2.2, length: 13, rise: 2.8 };
/** How hard a heap's lip kicks: the speed upward it gives, as a share of the speed along it. */
const KICK = 0.56;
/** Snow poles: metres between pairs, how far out from the road's edge they stand, how tall they are. */
const POLE = { every: 24, out: 0.45, tall: 1.5 };
/** How fast things that have been knocked into the air come down again (the truck falls at 24). */
const FALL = 20;
/** The most parts that can be in the air at once: the oldest go first. */
const BALLS = 40;
const HATS = 12;
const STICKS = 16;

const GRIT: RGB = [0.6, 0.65, 0.8];
const BANK: RGB = [0.8, 0.86, 1.0];
const SNOW: RGB = [1.02, 1.07, 1.18];
const STEEL: RGB = [0.5, 0.53, 0.62];
const WHITE: RGB = [0.86, 0.88, 0.96];
const YELLOW: RGB = [1.5, 1.1, 0.16];
const BLACK: RGB = [0.06, 0.06, 0.07];
const AMBER: RGB = [1.9, 1.2, 0.3];
const ORANGE: RGB = [1.25, 0.5, 0.14];
const SCARVES: RGB[] = [EMBER, [0.2, 0.62, 0.6], [0.85, 0.3, 0.25], [0.3, 0.4, 0.85], [0.95, 0.75, 0.2]];
/** numerals for the distance posts: three across and five down, a row at a time */
const NUMERALS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

/** The children's snowmen: the corner the leg starts from, how far down that leg (0..1), how they are
 *  set out, and how many. Each set is moved to the nearest lamp, so that it stands in light and can be
 *  seen coming. All of them are on the last two legs, above the town. */
const SETS: [number, number, 'row' | 'skittles' | 'huddle', number][] = [
  [8, 0.62, 'row', 4],
  [9, 0.3, 'skittles', 10],
  [9, 0.72, 'huddle', 6],
];

export interface Heap {
  /** the corner: where the two legs of the road would meet if it did not round the corner off */
  x: number;
  z: number;
  /** the way the road comes down to it */
  dx: number;
  dz: number;
  /** how far past the corner, along that way, a truck that does not turn leaves the road */
  exit: number;
  /** which way the road turns there: 1 to the right of the way it comes in, -1 to the left */
  turn: number;
  /** which of DESCENT's nodes it is */
  node: number;
}

/** Where the plough's heaps are: outside each corner, in line with the road that comes down to it. */
export function heapSites(road: P3[]): Heap[] {
  return CORNERS.map((node) => {
    const [ax, az] = at(DESCENT[node - 1][0], DESCENT[node - 1][1]);
    const [x, z] = at(DESCENT[node][0], DESCENT[node][1]);
    const [bx, bz] = at(DESCENT[node + 1][0], DESCENT[node + 1][1]);
    const len = Math.hypot(x - ax, z - az);
    const [dx, dz] = [(x - ax) / len, (z - az) / len];
    let exit = -RUN_IN;
    while (exit < 12 && nearest(road, x + dx * exit, z + dz * exit).d < ROAD_HALF) exit += 0.25;
    return { x, z, dx, dz, exit, turn: (bx - x) * -dz + (bz - z) * dx > 0 ? 1 : -1, node };
  });
}

/** How much of the ridge the plough leaves along the road's edge there is at a point on it: none
 *  where the way onto a heap crosses the edge (what would have lain there is in the heap). */
export function ridgeBy(heaps: Heap[], p: P3) {
  let k = 1;
  for (const h of heaps) {
    const u = clamp((p.x - h.x) * h.dx + (p.z - h.z) * h.dz, -RUN_IN, h.exit + 4);
    k = Math.min(k, smooth(6, 10, Math.hypot(p.x - h.x - h.dx * u, p.z - h.z - h.dz * u)));
  }
  return k;
}

/** Stand the lamp outside the lane and clear of a plough running
 *  straight into the bank. The snow poles leave it a gap too. */
export function standard(road: P3[], heaps: Heap[], x: number, z: number, i: number) {
  const n = nearest(road, x, z);
  const [ax, az] = across(road, n.i);
  const a = road[n.i], b = road[n.i + 1];
  const side = (d: number): P3 => ({
    x: lerp(a.x, b.x, n.k) + ax * 4.5 * d,
    y: n.y,
    z: lerp(a.z, b.z, n.k) + az * 4.5 * d,
  });
  const sign = i % 2 ? 1 : -1;
  const first = side(sign);
  if (nearest(road, first.x, first.z).d >= 4.1 && ridgeBy(heaps, first) > 0) return first;
  const other = side(-sign);
  return nearest(road, other.x, other.z).d >= 4.1 ? other : first;
}

/** What the road tells whoever is keeping count. */
export interface Happenings {
  /** A snowman went down to whatever is being driven, or to a part of another that it sent flying.
   *  `flying`: whatever hit it was off the ground at the time. */
  down(flying: boolean): void;
  /** every one of the skittles went down in one go */
  strike(): void;
}

export interface WaysideCtx {
  engine: Engine;
  /** hung in the world, but only shown while somebody is out in it */
  root: Group;
  local: LocalTextures;
  glows: GlowBatch;
  ground: Ground;
  puffs: Particles;
  /** the old road, as it is driven */
  road: P3[];
  heaps: Heap[];
  /** the lamps down the old road, as light to bake into what stands under them */
  lamps: BakedLight[];
  on: Happenings;
}

/** Something that goes flying when it is driven into: a snowman, or a snow pole. */
interface Item {
  pole: boolean;
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
  /** a snowman: its scarf, how many lumps of snow it is, whether it has a bucket on, and what sets it apart from the next */
  scarf: RGB;
  lumps: number;
  hat: boolean;
  seed: number;
  /** which of the mesh's triangles are its */
  from: number;
  to: number;
  /** standing; and if not, who knocked it down: 1 somebody driving, 2 the plough */
  up: boolean;
  by: number;
}

/** Things that are drawn together and come into sight together: a set of snowmen, a stretch of poles. */
interface Bunch {
  /** the middle of it, and how far from that its furthest member stands */
  at: [number, number, number];
  span: number;
  items: Item[];
  /** distance posts that stand along the same stretch: where (and how high the road is there), which
   *  way they face, and what they say (hundreds of metres) */
  posts: { x: number; y: number; z: number; yaw: number; says: number }[];
  mesh: Mesh | null;
  /** its triangles as they were built, to put a knocked-down one back from */
  home: Float32Array | null;
  shown: boolean;
  /** skittles: when the first of them went down, and whether the strike has been called */
  skittles: boolean;
  first: number;
  struck: boolean;
}

interface Bend extends Heap {
  shown: boolean;
  /** the lamps on its two chevron boards */
  lamps: number[];
  /** the heap's lip, once it is built: how far past the corner it is and how high; and whether whatever
   *  is on the heap now has had its kick from it */
  lipU: number;
  lipY: number;
  kicked: boolean;
}

/** A part of something in the air, or rolling to a stop. */
interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  /** how far above the ground its middle comes to rest */
  low: number;
  /** spinning about an axis: the axis, how far round, how fast */
  ax: number;
  ay: number;
  az: number;
  turn: number;
  spin: number;
  /** seconds since it was knocked loose, and seconds it has lain still */
  t: number;
  rest: number;
  bounced: boolean;
  /** who sent it flying (see Item.by) */
  by: number;
  /** how much brighter than the night it is drawn: it keeps the light of the lamp it was standing under */
  lit: RGB;
}

export class Wayside {
  /** how many snowmen there are in all, and how many have gone down to somebody driving */
  readonly total: number;
  down = 0;
  /** things along the road that can be used (the telephone) */
  readonly interactables: Interactable[] = [];

  private detail = new Detail();
  private bunches: Bunch[] = [];
  private bends: Bend[] = [];
  /** what stands still and is lit by the lamps it stands under (snow, and painted things), and what flies */
  private snow: ShaderMaterial;
  private paint: ShaderMaterial;
  private loose: ShaderMaterial;
  private balls: InstancedMesh;
  private hats: InstancedMesh;
  private sticks: InstancedMesh;
  private flying: Bit[] = [];
  private caps: Bit[] = [];
  private poles: Bit[] = [];
  private was = false;
  private clock = 0;
  private thump = 0;
  private calls = 0;
  private m4 = new Matrix4();
  private q = new Quaternion();
  private v = new Vector3();
  private s = new Vector3();
  private axis = new Vector3();
  private tint = new Color();

  constructor(private c: WaysideCtx) {
    const shared = c.engine.shared;
    this.snow = psxMaterial(shared, { map: c.local.snow, vertexColors: true, baked: true, texFade: [60, 240] });
    this.paint = psxMaterial(shared, { map: c.local.panel, vertexColors: true, baked: true });
    this.loose = psxMaterial(shared, { map: c.local.snow, vertexColors: true });

    // the parts that fly: a lump of snow, a bucket and a pole, each drawn as many times as there are of them in the air
    const ball = new Builder().blob(1, { seed: 21, jitter: 0.1, detail: 1, color: [1.0, 1.05, 1.15], colorTop: [1.12, 1.16, 1.26], uvScale: 1.5 });
    const hat = new Builder();
    hat.translate(0, -0.1, 0).prism(0.17, 0.13, 0.2, 7, { color: [0.38, 0.42, 0.5], colorTop: [0.6, 0.64, 0.72], capTop: true });
    const stick = new Builder();
    pole(stick, 0, -(POLE.tall + 0.35) / 2, 0, 0);
    const pool = (b: Builder, n: number) => {
      const m = new InstancedMesh(b.build(), this.loose, n);
      // (each copy has a colour of its own from the start, so that the first one knocked loose costs nothing to set up)
      m.setColorAt(0, this.tint.setRGB(1, 1, 1));
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      c.root.add(m);
      return m;
    };
    this.balls = pool(ball, BALLS);
    this.hats = pool(hat, HATS);
    this.sticks = pool(stick, STICKS);

    this.layOut();
    this.total = this.bunches.reduce((n, g) => n + g.items.filter((m) => !m.pole).length, 0);
    for (const g of this.bunches) {
      this.detail.add({ at: g.at, within: 170 + g.span, build: () => this.raise(g), onShow: (shown) => this.showed(g, shown) });
    }
    for (const h of c.heaps) {
      const bend: Bend = { ...h, shown: false, lamps: [c.glows.add(0, -1e4, 0, 0.55, [0, 0, 0]), c.glows.add(0, -1e4, 0, 0.55, [0, 0, 0])], lipU: 1e9, lipY: 0, kicked: false };
      this.bends.push(bend);
      const mid = h.exit + 3.5 + HEAP.length / 2;
      this.detail.add({ at: [h.x + h.dx * mid, nearest(c.road, h.x, h.z).y, h.z + h.dz * mid], within: 230, build: () => this.bend(bend), onShow: (shown) => (bend.shown = shown) });
      if (h.node === HALFWAY) {
        const [x, y, z] = this.telephoneAt(h);
        this.interactables.push({ id: 'road-telephone', label: 'Pick up the telephone', center: new Vector3(x, y + 1.3, z), radius: 0.35, reach: 4, walkOnly: true, marker: false, onClick: () => this.ring() });
      }
    }
  }

  /* ---- where everything stands ---- */

  private layOut() {
    const c = this.c;
    const road = c.road;
    // dice of its own: nothing here may move anything else that is scattered about the valley
    const r = rng(2468);
    const lens: number[] = [0];
    for (let i = 1; i < road.length; i++) lens.push(lens[i - 1] + Math.hypot(road[i].x - road[i - 1].x, road[i].z - road[i - 1].z));
    const sOf = (x: number, z: number) => {
      const n = nearest(road, x, z);
      return lerp(lens[n.i], lens[n.i + 1], n.k);
    };
    /** the road `s` metres down it: where, how high, which way it runs and what is to the right of that */
    const along = (s: number) => {
      let i = 1;
      while (i < road.length - 1 && lens[i] < s) i++;
      const [a, b] = [road[i - 1], road[i]];
      const k = clamp((s - lens[i - 1]) / Math.max(lens[i] - lens[i - 1], 1e-3));
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [tx, tz] = [(b.x - a.x) / len, (b.z - a.z) / len];
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), tx, tz, rx: -tz, rz: tx };
    };
    const corners = DESCENT.map(([t, n]) => sOf(...at(t, n)));
    const lamps = c.lamps.map((l) => sOf(l.pos[0], l.pos[2])).sort((a, b) => a - b);
    const lampNear = (s: number) => lamps.reduce((best, l, i) => (Math.abs(l - s) < Math.abs(lamps[best] - s) ? i : best), 0);
    const item = (pole0: boolean, x: number, y: number, z: number, size: number, yaw: number): Item => ({ pole: pole0, x, y, z, size, yaw, scarf: SCARVES[Math.floor(r() * SCARVES.length)], lumps: r() < 0.6 ? 3 : 2, hat: r() < 0.55, seed: Math.floor(r() * 1e5), from: 0, to: 0, up: true, by: 0 });
    // (a child's snowman comes up to a grown-up's belt; they look up the road, at whoever is coming down it)
    const man = (p: ReturnType<typeof along>, du: number, dw: number) => item(false, p.x + p.tx * du + p.rx * dw, p.y, p.z + p.tz * du + p.rz * dw, 0.56 + r() * 0.26, Math.atan2(-p.tx, -p.tz) + (r() - 0.5) * 1.1);
    const bunch = (items: Item[], skittles = false): Bunch => {
      const mid: [number, number, number] = [0, 0, 0];
      for (const m of items) {
        mid[0] += m.x / items.length;
        mid[1] += m.y / items.length;
        mid[2] += m.z / items.length;
      }
      const g: Bunch = { at: mid, span: Math.max(...items.map((m) => Math.hypot(m.x - mid[0], m.z - mid[2]))), items, posts: [], mesh: null, home: null, shown: false, skittles, first: -9, struck: false };
      this.bunches.push(g);
      return g;
    };

    for (const [leg, f, kind, n] of SETS) {
      const p = along(lamps[lampNear(lerp(corners[leg], corners[leg + 1], f))]);
      const men: Item[] = [];
      if (kind === 'row') for (let i = 0; i < n; i++) men.push(man(p, (r() - 0.5) * 0.7, (i - (n - 1) / 2) * 1.45 + (r() - 0.5) * 0.3));
      else if (kind === 'skittles') {
        // one, two, three, four, the one in front toward whoever is coming (set out by eye: no row of it is straight)
        for (let row = 0; row < 4; row++) for (let j = 0; j <= row; j++) men.push(man(p, row * 1.05 - 1.6 + (r() - 0.5) * 0.2, (j - row / 2) * 1.05 + (r() - 0.5) * 0.2));
      } else {
        // a huddle: wherever there was room
        for (let tries = 0; men.length < n && tries < 80; tries++) {
          const m = man(p, (r() - 0.5) * 7, (r() - 0.5) * 5.2);
          if (!men.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < 1.2)) men.push(m);
        }
      }
      bunch(men, kind === 'skittles');
    }

    // Snow poles, in pairs. None is stood where something already stands: a lamp's standard, one of the
    // tall poles that were always there (road.ts sets those out every 58 m on alternate sides, from 29 m
    // in), or a bend with its boards.
    const taken: [number, number][] = [];
    c.lamps.forEach((l, i) => {
      const { x, z } = standard(road, c.heaps, l.pos[0], l.pos[2], i);
      taken.push([x, z]);
    });
    for (let i = 1, gone = 29, side = 1; i < road.length; i++) {
      gone += lens[i] - lens[i - 1];
      if (gone < 58) continue;
      gone = 0;
      side = -side;
      const [ax, az] = across(road, i);
      taken.push([road[i].x + ax * 4.3 * side, road[i].z + az * 4.3 * side]);
    }
    const [top, foot] = [corners[CORNERS[0]] + 34, corners[DESCENT.length - 1] - 6];
    let stretch: Item[] = [];
    let since = 0;
    const close = () => {
      if (stretch.length) bunch(stretch);
      stretch = [];
      since = 0;
    };
    for (let s = top; s < foot; s += POLE.every) {
      if (!CORNERS.some((k) => Math.abs(s - corners[k]) < 34)) {
        const p = along(s);
        for (const side of [-1, 1]) {
          const [x, z] = [p.x + p.rx * (ROAD_HALF + POLE.out) * side, p.z + p.rz * (ROAD_HALF + POLE.out) * side];
          if (!taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 2.4)) stretch.push(item(true, x, p.y, z, 1, Math.atan2(p.tx, p.tz)));
        }
      }
      if (++since >= 6) close();
    }
    close();
    // and a distance post every 200 m up from the town, on the left going down, a pace behind the poles
    // (one that would stand at a bend, where a truck that does not turn leaves the road, is set a little way up from it)
    for (let k = 1; foot - k * 200 > top; k++) {
      let s = foot - k * 200;
      const bend = CORNERS.find((n) => Math.abs(s - corners[n]) < 40);
      if (bend !== undefined) s = corners[bend] - 44;
      const p = along(s);
      const [x, z] = [p.x - p.rx * (ROAD_HALF + 1.3), p.z - p.rz * (ROAD_HALF + 1.3)];
      const home = this.bunches.filter((g) => g.items[0].pole).reduce((best, g) => (Math.hypot(g.at[0] - x, g.at[2] - z) < Math.hypot(best.at[0] - x, best.at[2] - z) ? g : best));
      home.posts.push({ x, y: p.y, z, yaw: Math.atan2(-p.tx, -p.tz), says: Math.round((foot - s) / 100) });
    }
  }

  /** The lamps near enough to a spot to light what is built there. */
  private lit(x: number, z: number, within: number) {
    return this.c.lamps.filter((l) => Math.hypot(l.pos[0] - x, l.pos[2] - z) < within + l.range);
  }

  /** How much brighter than the night a spot is for the lamps round it: what a thing that stood there in
   *  their light is drawn with once it is in the air (where nothing is worked out for it but the night). */
  private glow(x: number, y: number, z: number): RGB {
    const u = this.c.engine.shared;
    const [amb, hemi] = [u.uAmbient.value as Vector3, u.uHemi.value as Vector3];
    const out: RGB = [1, 1, 1];
    for (const l of this.c.lamps) {
      const d = Math.hypot(l.pos[0] - x, l.pos[1] - y, l.pos[2] - z);
      if (d >= l.range) continue;
      const k = (1 - d / l.range) ** 2 * 0.7;
      out[0] += (l.color[0] * k) / (amb.x + hemi.x * 0.75 + 0.06);
      out[1] += (l.color[1] * k) / (amb.y + hemi.y * 0.75 + 0.06);
      out[2] += (l.color[2] * k) / (amb.z + hemi.z * 0.75 + 0.06);
    }
    return out;
  }

  /** Whatever lies at a spot, below a given height: the land, the road, the road's banks. */
  private floor(x: number, z: number, below: number) {
    const y = this.c.ground.floor(x, z, below);
    return y > -1e8 ? y : below - 1.5;
  }

  private hang(b: Builder, mat: ShaderMaterial, x: number, z: number, within: number) {
    b.reset();
    b.bake(this.lit(x, z, within));
    const mesh = new Mesh(b.build(), mat);
    mesh.frustumCulled = false;
    this.c.root.add(mesh);
    return mesh;
  }

  /* ---- snowmen, and poles ---- */

  /** Build a set of snowmen or a stretch of poles (the first time somebody comes near). */
  private raise(g: Bunch): Mesh {
    const c = this.c;
    const b = new Builder();
    for (const m of g.items) {
      m.y = this.floor(m.x, m.z, m.y + 1.5);
      m.from = b.triangles;
      if (m.pole) pole(b, m.x, m.y - 0.35, m.z, m.yaw);
      else snowman(b, m);
      m.to = b.triangles;
    }
    for (const p of g.posts) {
      const y = this.floor(p.x, p.z, p.y + 1.5);
      distancePost(b, p.x, y, p.z, p.yaw, p.says);
      c.ground.circle(p.x, p.z, 0.12, y - 1, y + 1);
    }
    const mesh = this.hang(b, g.items[0].pole ? this.paint : this.snow, g.at[0], g.at[2], g.span + 6);
    g.mesh = mesh;
    g.home = (mesh.geometry.attributes.position.array as Float32Array).slice();
    return mesh;
  }

  /** It has come into sight, or gone out of it. Out of sight, whoever looks after it puts things right:
   *  the children build their snowmen again, and the road office stands its poles back up. (Going
   *  back for the same snowmen costs more time than they are worth, so nothing is lost by it.) */
  private showed(g: Bunch, shown: boolean) {
    g.shown = shown;
    if (shown) return;
    for (const m of g.items) if (!m.up) this.stand(g, m);
  }

  /** Take one out of the mesh it is drawn in, or put it back. */
  private draw(g: Bunch, m: Item, on: boolean) {
    if (!g.mesh || !g.home) return;
    const pos = g.mesh.geometry.attributes.position;
    const arr = pos.array as Float32Array;
    // (taken out: all its corners in one place, so there is nothing of it to draw)
    if (on) arr.set(g.home.subarray(m.from * 9, m.to * 9), m.from * 9);
    else arr.fill(0, m.from * 9, m.to * 9);
    pos.needsUpdate = true;
  }

  private stand(g: Bunch, m: Item) {
    m.up = true;
    m.by = 0;
    this.draw(g, m, true);
  }

  /** Knock one down: it comes apart, and the parts go the way of whatever hit it (vx, vy, vz), and further. */
  private fell(g: Bunch, m: Item, vx: number, vy: number, vz: number, by: number) {
    const c = this.c;
    m.up = false;
    m.by = by;
    this.draw(g, m, false);
    const speed = Math.hypot(vx, vz);
    const [px, pz] = speed > 0.1 ? [-vz / speed, vx / speed] : [1, 0];
    const k = m.size;
    const lit = this.glow(m.x, m.y + 1, m.z);
    const toss = (list: Bit[], most: number, h: number, rr: number, low: number, j: number) => {
      if (list.length >= most) list.shift();
      const side = (Math.random() - 0.5) * (2.5 + speed * 0.3);
      const far = 0.75 + Math.random() * 0.55 + j * 0.08;
      const a = Math.random() * Math.PI * 2;
      list.push({
        x: m.x,
        y: m.y + h,
        z: m.z,
        vx: vx * far + px * side,
        // (the higher up it was, the higher it goes: a snowman's head goes furthest of all)
        vy: 2.5 + speed * (0.16 + 0.1 * j) + Math.random() * 2.5 + Math.max(vy, 0) * 0.5,
        vz: vz * far + pz * side,
        r: rr,
        low,
        ax: Math.cos(a),
        ay: (Math.random() - 0.5) * 0.6,
        az: Math.sin(a),
        turn: 0,
        spin: (3 + Math.random() * 9) * (Math.random() < 0.5 ? -1 : 1),
        t: 0,
        rest: 0,
        bounced: false,
        by,
        lit,
      });
    };
    const cam = c.engine.camera.position;
    const near = clamp(1 - Math.hypot(cam.x - m.x, cam.z - m.z) / 90) ** 2;
    const a = c.engine.audio;
    if (m.pole) {
      // out of the ground and end over end; it sounds like what it is, a length of plastic pipe
      toss(this.poles, STICKS, POLE.tall / 2 - 0.17, 1, 0.06, 1);
      if (near > 0.01) {
        a.tone({ f: [520, 300], dur: 0.05, type: 'square', gain: 0.07 * near, lp: 1800 });
        a.noise({ dur: 0.04, gain: 0.1 * near, f: 1400, q: 2 });
      }
      return;
    }
    const lumps = m.lumps === 3 ? [[0.42, 0.5], [1.02, 0.36], [1.5, 0.26]] : [[0.42, 0.5], [1.0, 0.33]];
    lumps.forEach(([h, rr], j) => toss(this.flying, BALLS, h * k, rr * k, rr * k * 0.8, j));
    if (m.hat) toss(this.caps, HATS, (m.lumps === 3 ? 1.8 : 1.36) * k, k, 0.08, 3);
    for (let i = 0; i < 3; i++) {
      c.puffs.spawn({ x: m.x + (Math.random() - 0.5) * k, y: m.y + (0.3 + Math.random() * 1.2) * k, z: m.z + (Math.random() - 0.5) * k, vx: vx * 0.3 + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2.5, vz: vz * 0.3 + (Math.random() - 0.5) * 3, life: 0.5 + Math.random() * 0.5, size: 0.3 * k, grow: 3.5, color: [0.9, 0.94, 1], fade: [0.62, 0.68, 0.84], alpha: 0.55, drag: 1.8, wander: 0.3 });
    }
    // a soft thump and the snow going everywhere, if anybody is near enough to hear it
    if (near > 0.01 && this.thump <= 0) {
      this.thump = 0.045;
      a.noise({ dur: 0.16, gain: 0.2 * near, type: 'lowpass', f: [700, 160] });
      a.tone({ f: [200, 85], dur: 0.13, type: 'sine', gain: 0.12 * near });
      a.noise({ dur: 0.07, gain: 0.05 * near, f: 2600, q: 0.8, at: 0.02 });
    }
  }

  /* ---- a bend ---- */

  /** Where the telephone stands at a bend: on the outside of it, a little before the corner. */
  private telephoneAt(h: Heap): V3 {
    const [u, w] = [h.exit - 9, -h.turn * (ROAD_HALF + 2.0)];
    const [x, z] = [h.x + h.dx * u - h.dz * w, h.z + h.dz * u + h.dx * w];
    return [x, nearest(this.c.road, x, z).y - 1, z];
  }

  /** Build what stands outside a corner (the first time somebody comes near): the heap, level with the
   *  road where a truck that does not turn leaves it and then up; the road office's two chevron boards
   *  either side of it, and its mirror; and at the middle bend the grit bin and the telephone. The
   *  heap is solid; so is everything on a post. */
  private bend(h: Bend): Object3D[] {
    const c = this.c;
    const b = new Builder();
    const [rx, rz] = [-h.dz, h.dx];
    const P = (u: number, w: number, y: number): V3 => [h.x + h.dx * u + rx * w, y, h.z + h.dz * u + rz * w];
    // the road beside a spot: level with it out past its edge, and well under it where it is still road
    const level = (u: number, w: number) => {
      const n = nearest(c.road, h.x + h.dx * u + rx * w, h.z + h.dz * u + rz * w);
      return n.y - (n.d < ROAD_HALF + 0.1 ? 0.15 : 0.03);
    };
    const under = (u: number, w: number, below: number) => this.floor(h.x + h.dx * u + rx * w, h.z + h.dz * u + rz * w, below);
    const start = h.exit + 3.5;
    const rows: { u: number; half: number; y: [number, number, number] }[] = [];
    for (let i = 0; i <= 3; i++) {
      const u = lerp(h.exit - 6, start, i / 3);
      rows.push({ u, half: HEAP.half, y: [level(u, -HEAP.half), level(u, 0), level(u, HEAP.half)] });
    }
    // (it goes on down at the road's own fall, and rises from that: gently where it is driven onto, steeper to the lip)
    const y0 = rows[3].y[1];
    const fall = (nearest(c.road, h.x + h.dx * h.exit, h.z + h.dz * h.exit).y - nearest(c.road, h.x + h.dx * (h.exit - 14), h.z + h.dz * (h.exit - 14)).y) / 14;
    // None of the pushes are quite the same length. The exposed side
    // breaks away in lumps and wind rounds over the far shoulder.
    const r = rng(98190 + h.node * 373);
    const length = HEAP.length * (0.81 + 0.41 * r());
    const rise = HEAP.rise * (0.78 + 0.41 * r());
    const wind = 2 * r() - 1;
    for (let i = 1; i <= 8; i++) {
      const k = i / 8;
      const y = y0 + fall * k * length + rise * (0.4 * k + 0.6 * k * k);
      const half = lerp(HEAP.half, HEAP.lip, k) + (r() - 0.24) * 0.45;
      rows.push({ u: start + k * length, half, y: [y - 0.03 * k, y, y - 0.03 * k] });
    }
    const top = rows[rows.length - 1];
    h.lipU = top.u;
    h.lipY = top.y[1];
    const drop = clamp(top.y[1] - under(top.u + 3, 0, top.y[1]), 1, 7);
    const beyond = (s: number): V3 => {
      const [u, w] = [top.u + drop * 0.95, s * (top.half + 0.6)];
      return P(u, w, under(u, w, top.y[1]) - 0.25);
    };
    // The long dark prints across the grey ice wash out to white at
    // the lip. The centre and both wheel tracks keep the same slope.
    const sections = rows.map(({ u, half, y }) => {
      const k = clamp((u - start) / length);
      const packed: RGB = [lerp(GRIT[0], SNOW[0], k), lerp(GRIT[1], SNOW[1], k), lerp(GRIT[2], SNOW[2], k)];
      const v = u / 3;
      const spot = (w: number, alt: number, shade: RGB) => ({ p: P(u, w, alt), shade, w });
      const side = (s: number) => {
        const edge = y[s + 1], lee = 1 + s * wind * 0.38;
        const reach = clamp((edge - under(u, s * (half + 1.3), edge + 0.2)) * 1.25, 0.5, 6);
        const out = s * (half + reach * (0.93 + 0.31 * r()) * lee);
        const foot = Math.min(edge - 0.2, under(u, out, edge + 0.2) - 0.25);
        const mound = (0.17 + 0.65 * r()) * lee * smooth(0, 0.25, k);
        const rut = (w: number, tone: number) => spot(s * w, lerp(y[1], edge, w / half), scaleRGB(packed, lerp(tone, 1, k)));
        return [
          rut(0.48, 1.04), rut(0.6, 0.63), rut(0.92, 0.71), rut(1.09, 1),
          spot(s * half, edge, packed),
          spot(lerp(s * half, out, 0.24), edge + mound - 0.09, scaleRGB(SNOW, 0.88 + r() * 0.23)),
          spot(lerp(s * half, out, 0.48 + r() * 0.26), lerp(edge, foot, 0.5) + mound * 0.57, BANK),
          spot(out, foot, GRIT),
        ];
      };
      return { v, points: [...side(-1).reverse(), spot(0, y[1], packed), ...side(1)] };
    });
    for (let i = 1; i < sections.length; i++) {
      const a = sections[i - 1], q = sections[i];
      for (let j = 1; j < a.points.length; j++) {
        const left = a.points[j - 1], right = a.points[j];
        const end = q.points[j], back = q.points[j - 1];
        b.quad(left.p, right.p, end.p, back.p, [left.w / 3, a.v, right.w / 3, q.v],
          left.shade, right.shade, end.shade, back.shade);
      }
    }
    // The broken back of the heap, steep enough to get a clean launch.
    const crest = sections[sections.length - 1].points;
    const mid = (crest.length - 1) / 2;
    for (let j = 1; j < crest.length; j++) {
      const a = crest[j - 1], d = crest[j];
      b.tri(a.p, d.p, beyond(j <= mid ? -1 : 1), [a.w / 3, 0], [d.w / 3, 0], [0, 1], a.shade, d.shade, BANK);
    }
    b.tri(crest[mid].p, beyond(1), beyond(-1), [0, 0], [1, 1], [-1, 1], SNOW, BANK, BANK);
    const heap = this.hang(b, this.snow, h.x + h.dx * (start + 6), h.z + h.dz * (start + 6), 16);
    const p = heap.geometry.attributes.position.array as ArrayLike<number>;
    for (let i = 0; i < p.length; i += 9) c.ground.triangle(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], p[i + 6], p[i + 7], p[i + 8], true, false);

    // The road office's things. Whoever comes down the road has them facing him.
    const f = new Builder();
    const facing = Math.atan2(-h.dx, -h.dz);
    const stood = (u: number, w: number): V3 => {
      const [x, , z] = P(u, w, 0);
      return [x, this.floor(x, z, y0 + 2), z];
    };
    const post = (x: number, y: number, z: number, r: number, tall: number) => c.ground.circle(x, z, r, y - 1, y + tall);
    // two chevron boards: one beyond the heap on the far side from the road, one between the heap and the road as it leaves
    [stood(start + 1, -h.turn * (HEAP.half + 1.88)), stood(start + 3.85, h.turn * (HEAP.half + 2.04))].forEach(([x, y, z], i) => {
      chevrons(f, x, y, z, facing, h.turn);
      for (const s of [-0.6, 0.6]) post(x + rx * s, y, z + rz * s, 0.08, 2.1);
      c.glows.setPos(h.lamps[i], x, y + 2.36, z);
    });
    // the mirror, on the outside of the bend before the corner, turned to show each leg to the other
    {
      const [x, y, z] = stood(h.exit - 2.5, -h.turn * (ROAD_HALF + 1.1));
      mirror(f, x, y, z, facing - h.turn * 0.7);
      post(x, y, z, 0.09, 2.9);
    }
    // (the grit bin is the last thing built, so that its triangles can be found again to make it solid)
    let bin = -1;
    if (h.node === HALFWAY) {
      const [tx, , tz] = this.telephoneAt(h);
      const ty = this.floor(tx, tz, y0 + 2);
      telephone(f, tx, ty, tz, facing - h.turn * 1.2);
      post(tx, ty, tz, 0.16, 1.7);
      const [gx, gy, gz] = stood(h.exit - 11.2, -h.turn * (ROAD_HALF + 2.1));
      bin = f.triangles;
      gritBin(f, gx, gy, gz, facing - h.turn * 1.2);
    }
    const things = this.hang(f, this.paint, h.x, h.z, 24);
    if (bin >= 0) {
      const made = things.geometry.attributes.position.array as ArrayLike<number>;
      for (let i = bin * 9; i < made.length; i += 9) c.ground.triangle(made[i], made[i + 1], made[i + 2], made[i + 3], made[i + 4], made[i + 5], made[i + 6], made[i + 7], made[i + 8]);
    }
    return [heap, things];
  }

  /** Somebody has picked up the telephone at the middle bend: the road office answers. */
  private ring() {
    const e = this.c.engine;
    const a = e.audio;
    a.noise({ dur: 0.03, gain: 0.08, f: 2200, q: 2 });
    for (const at0 of [0.25, 0.75]) for (const f of [440, 480]) a.tone({ f, dur: 0.36, type: 'sine', gain: 0.03, at: at0 });
    a.noise({ dur: 0.04, gain: 0.06, f: 1500, q: 2, at: 1.3 });
    const said = [
      ['"Road office."', '"The pass is open. Mind the heaps on the bends."'],
      ['"Road office. Still open."', '"Give the plough room: he will not see you."'],
      ['"If it is about the snowmen, we know."', '"They build them faster than we can clear them."'],
    ][this.calls++ % 3];
    for (const line of said) e.hud.toast(line, 6);
  }

  /* ---- every frame ---- */

  /** While somebody is walking or driving about: `v` is whatever they are driving. The plough is in
   *  it too: where it is, which way it is going, and whether it is near enough to be drawn. */
  tick(dt: number, pl: Player, v: Vehicle | null, plough: { x: number; y: number; z: number; fx: number; fz: number; mesh: { visible: boolean } }) {
    this.clock += dt;
    this.thump -= dt;
    const [x, y, z] = v ? [v.x, v.y, v.z] : [pl.x, pl.y, pl.z];
    let fx = 0, fz = 0, hw = 0, hl = 0, speed = 0;
    if (v) {
      const hr = rad(v.heading);
      [fx, fz] = [Math.sin(hr), -Math.cos(hr)];
      [hw, hl] = v.o.half;
      speed = Math.hypot(v.vx, v.vz);
    }
    // A heap is packed hard at its lip, and gives whatever goes off the end of it at any speed a kick
    // upward on the way: more air than the slope alone would give. (Once for each time up it.)
    for (const h of this.bends) {
      if (!v || h.lipU > 1e8) continue;
      const [u, w] = [(x - h.x) * h.dx + (z - h.z) * h.dz, (x - h.x) * -h.dz + (z - h.z) * h.dx];
      if (u < h.lipU - 7 || u > h.lipU + 9 || Math.abs(w) > 9) h.kicked = false;
      const pace = v.vx * h.dx + v.vz * h.dz;
      if (h.kicked || u < h.lipU - 1.6 || u > h.lipU + 0.6 || Math.abs(w) > HEAP.lip + 0.4 || pace < 7 || Math.abs(y - h.lipY) > 1.3) continue;
      h.kicked = true;
      v.vy = Math.max(v.vy, pace * KICK);
    }
    for (const g of this.bunches) {
      if (!g.shown) continue;
      const near = Math.hypot(x - g.at[0], z - g.at[2]) < g.span + 14;
      const away = Math.hypot(plough.x - g.at[0], plough.z - g.at[2]);
      const swept = !g.items[0].pole && plough.mesh.visible && away < g.span + 8;
      // (what the plough took is built again as soon as it has gone on its way, if nobody is near enough to watch)
      if (!g.items[0].pole && away > g.span + 45 && Math.hypot(x - g.at[0], z - g.at[2]) > g.span + 95) for (const m of g.items) if (!m.up && m.by === 2) this.stand(g, m);
      if (!near && !swept) continue;
      for (const m of g.items) {
        if (!m.up) continue;
        const r = m.pole ? 0.07 : 0.45 * m.size;
        // the plough goes through whatever is in its way, and thinks nothing of it
        if (swept && Math.hypot(plough.x - m.x, plough.z - m.z) < 1.9 + r && Math.abs(plough.y - m.y) < 3) {
          this.fell(g, m, plough.fx * 9, 0, plough.fz * 9, 2);
          continue;
        }
        if (!near) continue;
        const [dx, dz] = [m.x - x, m.z - z];
        if (!v) {
          // on foot it is simply in the way
          const d = Math.hypot(dx, dz);
          if (d < r + 0.3 && d > 1e-3 && Math.abs(y - m.y) < 1.6) {
            pl.x -= (dx / d) * (r + 0.3 - d);
            pl.z -= (dz / d) * (r + 0.3 - d);
          }
          continue;
        }
        if (Math.abs(dx * fx + dz * fz) > hl + r || Math.abs(dx * fz - dz * fx) > hw + r || y > m.y + (m.pole ? POLE.tall : 2 * m.size) || y < m.y - 1.6 || speed < 0.6) continue;
        this.fell(g, m, v.vx, v.vy, v.vz, 1);
        if (!m.pole) {
          this.count(g, v.airborne);
          // (there is something to a snowman: it costs a little speed)
          v.slow(0.985);
        }
      }
    }
    this.fly(dt);
  }

  /** A snowman has gone down to somebody driving: say so, and if that was the last of the skittles, say that too. */
  private count(g: Bunch, flying: boolean) {
    this.down++;
    this.c.on.down(flying);
    if (!g.skittles || g.struck) return;
    if (g.first < 0) g.first = this.clock;
    if (g.items.every((o) => !o.up && o.by === 1) && this.clock - g.first < 3) {
      g.struck = true;
      this.c.on.strike();
    }
  }

  /** The parts in the air: they fall, bounce, roll to a stop and sink into the snow; and a lump of
   *  snow that is still going at a pace takes whoever it meets with it. */
  private fly(dt: number) {
    const c = this.c;
    for (const list of [this.flying, this.caps, this.poles]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        b.t += dt;
        if (b.rest > 0 || b.t > 9) {
          b.rest += dt;
          if (b.rest > 3.2 || b.t > 10) list.splice(i, 1);
          continue;
        }
        b.vy -= FALL * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.turn += b.spin * dt;
        if (b.vy > 0) continue;
        const g = c.ground.floor(b.x, b.z, b.y + 1.5);
        if (g < -1e8 || b.y - b.low > g) continue;
        b.y = g + b.low;
        if (b.vy < -2.4) {
          // down, and up again: less each time
          if (!b.bounced && list === this.flying) c.puffs.spawn({ x: b.x, y: g + 0.1, z: b.z, vx: b.vx * 0.2, vy: 1.2, vz: b.vz * 0.2, life: 0.5, size: 0.25 + b.r * 0.4, grow: 3, color: [0.9, 0.94, 1], fade: [0.62, 0.68, 0.84], alpha: 0.45, drag: 1.6, wander: 0.2 });
          b.bounced = true;
          b.vy *= -0.38;
          b.vx *= 0.7;
          b.vz *= 0.7;
          b.spin *= 0.6;
        } else {
          b.vy = 0;
          const drag = Math.max(0, 1 - 3.5 * dt);
          b.vx *= drag;
          b.vz *= drag;
          b.spin *= drag;
          if (Math.hypot(b.vx, b.vz) < 0.6) {
            b.rest = 1e-3;
            // (a pole comes to rest lying down, whichever way it was turning)
            if (list === this.poles) [b.ax, b.ay, b.az, b.turn] = [Math.cos(b.turn), 0, Math.sin(b.turn), Math.PI / 2];
          }
        }
      }
    }
    for (const b of this.flying) {
      if (b.rest > 0 || b.r < 0.15) continue;
      if (Math.hypot(b.vx, b.vz) < 4) continue;
      for (const g of this.bunches) {
        if (!g.shown || g.items[0].pole || Math.hypot(b.x - g.at[0], b.z - g.at[2]) > g.span + 2) continue;
        for (const m of g.items) {
          if (!m.up || Math.hypot(b.x - m.x, b.z - m.z) > b.r + 0.4 * m.size || b.y > m.y + 2 * m.size + b.r || b.y < m.y - 0.5) continue;
          this.fell(g, m, b.vx * 0.75, 0, b.vz * 0.75, b.by);
          if (b.by === 1) this.count(g, false);
          b.vx *= 0.6;
          b.vz *= 0.6;
        }
      }
    }
    this.place(this.balls, this.flying);
    this.place(this.hats, this.caps);
    this.place(this.sticks, this.poles);
  }

  /** Put the drawn copies where the parts are. Once one has come to rest it sinks into the snow and is gone. */
  private place(mesh: InstancedMesh, list: Bit[]) {
    mesh.count = list.length;
    mesh.visible = list.length > 0;
    if (!list.length) return;
    list.forEach((b, i) => {
      const k = b.rest > 2.2 ? clamp(1 - (b.rest - 2.2)) : 1;
      this.axis.set(b.ax, b.ay, b.az).normalize();
      this.q.setFromAxisAngle(this.axis, b.turn);
      this.v.set(b.x, b.y - (1 - k) * (b.low + 0.1), b.z);
      this.s.setScalar(b.r * Math.max(k, 0.001));
      mesh.setMatrixAt(i, this.m4.compose(this.v, this.q, this.s));
      mesh.setColorAt(i, this.tint.setRGB(b.lit[0], b.lit[1], b.lit[2]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Every frame, whether anybody is out there or not. `shown` is whether what is out there is being drawn. */
  update(time: number, shown: boolean) {
    const c = this.c;
    if (shown) this.detail.update(c.engine.camera.position);
    else if (this.was) this.detail.reset();
    this.was = shown;
    // the lamps on the chevron boards: one, then the other; out unless their bend is being drawn
    const beat = Math.floor(time / 0.55) % 2;
    for (const h of this.bends) {
      h.lamps.forEach((id, i) => {
        const k = h.shown && shown ? (beat === i ? 1 : 0.06) : 0;
        c.glows.setColor(id, 1.5 * k, 0.7 * k, 0.14 * k);
      });
    }
  }

  /** Everything as it was found: every snowman and every pole standing, nothing in the air. */
  reset() {
    for (const g of this.bunches) {
      g.first = -9;
      g.struck = false;
      for (const m of g.items) if (!m.up) this.stand(g, m);
    }
    this.down = 0;
    this.flying.length = this.caps.length = this.poles.length = 0;
    for (const m of [this.balls, this.hats, this.sticks]) {
      m.count = 0;
      m.visible = false;
    }
  }
}

/* ---- what the things are made of ---- */

/** A snow pole: white, a band in the road's own orange, and a reflector that looks both ways along the road. */
function pole(b: Builder, x: number, y: number, z: number, yaw: number) {
  const at0 = () => b.reset().translate(x, y, z).rotateY(yaw);
  at0().prism(0.036, 0.03, POLE.tall + 0.35, 5, { color: WHITE, colorTop: WHITE, capTop: true });
  at0().translate(0, POLE.tall - 0.24, 0).prism(0.042, 0.042, 0.26, 5, { color: EMBER, colorTop: EMBER });
  at0().translate(0, POLE.tall + 0.04, 0).box(0.11, 0.11, 0.035, AMBER);
  b.reset();
}

/** A snowman as children make one: two or three lumps that do not quite sit on top of one another,
 *  twigs for arms, a carrot, two bits of coal, a scarf, and for the lucky ones a bucket. */
function snowman(b: Builder, m: Item) {
  const r = rng(m.seed);
  const lean = (r() - 0.5) * 0.24;
  const base = () => b.reset().translate(m.x, m.y - 0.06 * m.size, m.z).rotateY(m.yaw).rotateZ(lean).scale(m.size);
  const s: RGB = [1.0, 1.05, 1.15];
  const sTop: RGB = [1.12, 1.16, 1.26];
  const three = m.lumps === 3;
  // (each lump a little off the one under it, and none of them round)
  const off = () => (r() - 0.5) * 0.12;
  const [ox, oz] = [off(), off()];
  base().translate(0, 0.42, 0).blob(0.5, { seed: m.seed, jitter: 0.13, detail: 1, squash: [1, 0.86, 1], color: s, colorTop: sTop, uvScale: 1.5 });
  base().translate(ox, three ? 1.02 : 1.0, oz).blob(three ? 0.36 : 0.33, { seed: m.seed + 1, jitter: 0.13, detail: 1, squash: [1, 0.9, 1], color: s, colorTop: sTop, uvScale: 1.5 });
  const [hx, hy, hz, hr] = three ? [ox + off(), 1.5, oz + off(), 0.26] : [ox, 1.0, oz, 0.33];
  if (three) base().translate(hx, hy, hz).blob(hr, { seed: m.seed + 2, jitter: 0.12, detail: 1, color: s, colorTop: sTop, uvScale: 1.5 });
  const head = () => base().translate(hx, hy, hz);
  const coal: RGB = [0.05, 0.05, 0.06];
  for (const sx of [-0.09, 0.1]) head().translate(sx, hr * 0.28 + r() * 0.03, hr * 0.86).box(0.05, 0.05, 0.04, coal);
  head().translate(0, hr * 0.02, hr * 0.9).rotateX(Math.PI / 2 - 0.1).prism(0.04, 0, 0.2, 5, { color: EMBER });
  // the scarf, round whatever passes for a neck, and its end hanging
  const neck = three ? 1.28 : 0.74;
  base().translate(ox, neck, oz).prism(three ? 0.25 : 0.34, three ? 0.22 : 0.3, 0.09, 7, { color: m.scarf, colorTop: m.scarf });
  base().translate(ox + 0.16, neck - 0.26, oz + (three ? 0.2 : 0.28)).rotateZ(-0.2).box(0.09, 0.3, 0.035, m.scarf);
  // twigs: never two at the same angle
  const twig: RGB = [0.3, 0.22, 0.18];
  for (const sx of [-1, 1]) base().translate(ox + sx * (three ? 0.3 : 0.28), three ? 1.06 : 1.02, oz).rotateZ(-sx * (0.75 + r() * 0.7)).prism(0.02, 0.007, 0.5 + r() * 0.16, 4, { color: twig });
  if (m.hat) head().translate(0, hr * 0.78, 0).rotateZ((r() - 0.5) * 0.5).prism(0.17, 0.13, 0.2, 7, { color: [0.38, 0.42, 0.5], colorTop: [0.6, 0.64, 0.72], capTop: true });
  b.reset();
}

/** A distance post: a plate on a short post, with how far it is to the town on both faces of it (in
 *  kilometres and tenths: `says` is the tenths). */
function distancePost(b: Builder, x: number, y: number, z: number, yaw: number, says: number) {
  const at0 = (turn: number) => b.reset().translate(x, y, z).rotateY(yaw + turn);
  at0(0).translate(0, -0.3, 0).prism(0.04, 0.04, 1.0, 6, { color: STEEL });
  at0(0).translate(0, 0.66, 0).box(0.44, 0.3, 0.04, WHITE);
  at0(0).translate(0, 0.96, 0).box(0.46, 0.05, 0.08, SNOW);
  const px = 0.036;
  for (const turn of [0, Math.PI]) {
    // (one numeral, a point, another: 3 + 1 + 1 + 1 + 3 across)
    const cells: [number, number][] = [];
    [Math.floor(says / 10) % 10, says % 10].forEach((d, k) => {
      for (let i = 0; i < 15; i++) if (NUMERALS[d][i] === '1') cells.push([(i % 3) + k * 6, Math.floor(i / 3)]);
    });
    cells.push([4, 4]);
    for (const [cx, cy] of cells) {
      at0(turn).translate((cx - 4) * px, 0.9 - (cy + 1) * px - 0.03, 0.022);
      b.quad([-px / 2, 0, 0], [px / 2, 0, 0], [px / 2, px, 0], [-px / 2, px, 0], [0, 0, 0.1, 0.1], BLACK);
    }
  }
  b.reset();
}

/** A chevron board on two posts, facing `yaw`, its arrows pointing the way the road goes (`turn`: 1 to
 *  the right of somebody coming down to it), with a lamp on top that can be seen to be one. */
function chevrons(b: Builder, x: number, y: number, z: number, yaw: number, turn: number) {
  // (seen from in front, the board's own +x is to the right of whoever is looking at it)
  const at0 = () => b.reset().translate(x, y, z).rotateY(yaw);
  for (const s of [-0.6, 0.6]) at0().translate(s, -0.4, -0.05).prism(0.045, 0.045, 2.5, 6, { color: STEEL });
  at0().translate(0, 1.42, -0.01).box(1.62, 0.7, 0.03, BLACK);
  at0().translate(0, 1.46, 0.01).box(1.54, 0.62, 0.03, YELLOW);
  // two arrowheads, each of two strokes that meet at its point
  const phi = Math.atan2(0.24, 0.3);
  for (const cx of [-0.34, 0.34]) {
    for (const up of [-1, 1]) at0().translate(cx, 1.77 + up * 0.12, 0.03).rotateZ(-up * turn * phi).translate(0, -0.055, 0).box(0.4, 0.11, 0.02, BLACK);
  }
  at0().translate(0, 2.12, 0).box(1.56, 0.07, 0.12, SNOW);
  at0().translate(0, 2.14, 0).prism(0.025, 0.025, 0.14, 5, { color: STEEL });
  at0().translate(0, 2.28, 0).prism(0.09, 0.07, 0.15, 7, { color: [1.7, 0.85, 0.2], colorTop: [1.9, 1.1, 0.35], capTop: true });
  b.reset();
}

/** A road mirror: a round glass in an orange rim under a little hood, on an orange post, tipped down at the road. */
function mirror(b: Builder, x: number, y: number, z: number, yaw: number) {
  const at0 = () => b.reset().translate(x, y, z).rotateY(yaw);
  at0().translate(0, -0.4, 0).prism(0.055, 0.05, 3.1, 7, { color: ORANGE, colorTop: ORANGE, capTop: true });
  const face = () => at0().translate(0, 2.3, 0.1).rotateX(Math.PI / 2 + 0.16);
  face().prism(0.46, 0.46, 0.07, 12, { color: ORANGE, colorTop: ORANGE, capBottom: true });
  face().translate(0, 0.01, 0).prism(0.4, 0.38, 0.075, 12, { color: [0.4, 0.5, 0.7], colorTop: [0.8, 0.92, 1.15], capTop: true });
  at0().translate(0, 2.74, 0.1).rotateX(0.2).box(0.74, 0.04, 0.3, ORANGE);
  at0().translate(0, 2.78, 0.1).rotateX(0.2).box(0.7, 0.05, 0.28, SNOW);
  b.reset();
}

/** The emergency telephone: a yellow box with a hood, a blue plate with a handset on it, on a post. */
function telephone(b: Builder, x: number, y: number, z: number, yaw: number) {
  const at0 = () => b.reset().translate(x, y, z).rotateY(yaw);
  at0().translate(0, -0.4, 0).prism(0.06, 0.06, 1.5, 7, { color: STEEL });
  at0().translate(0, 1.05, 0).box(0.36, 0.5, 0.24, [1.25, 0.85, 0.14], YELLOW);
  at0().translate(0, 1.56, 0.03).rotateX(0.25).box(0.46, 0.04, 0.36, [0.9, 0.6, 0.1]);
  at0().translate(0, 1.6, 0.03).rotateX(0.25).box(0.42, 0.05, 0.32, SNOW);
  at0().translate(0, 1.2, 0.125).box(0.24, 0.24, 0.02, [0.2, 0.36, 0.85]);
  at0().translate(0, 1.29, 0.14).box(0.16, 0.05, 0.02, [1.1, 1.1, 1.15]);
  for (const s of [-0.06, 0.06]) at0().translate(s, 1.23, 0.14).box(0.045, 0.07, 0.02, [1.1, 1.1, 1.15]);
  b.reset();
}

/** The grit bin: a green box with a lid that slopes to the front, a label, and snow on it. */
function gritBin(b: Builder, x: number, y: number, z: number, yaw: number) {
  const at0 = () => b.reset().translate(x, y, z).rotateY(yaw);
  const green: RGB = [0.16, 0.42, 0.3];
  at0().translate(0, -0.3, 0).box(1.2, 0.98, 0.74, [0.12, 0.3, 0.22], green, 0.8);
  at0().translate(0, 0.66, 0.02).rotateX(0.16).box(1.28, 0.07, 0.86, [0.22, 0.52, 0.36]);
  at0().translate(0, 0.73, 0).rotateX(0.16).box(1.2, 0.08, 0.76, SNOW);
  at0().translate(0, 0.22, 0.375).box(0.5, 0.2, 0.02, WHITE);
  b.reset();
}
