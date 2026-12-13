// THE LOW COUNTRY
// What is under the cloud, past the lay-by and the end of the service road:
// the old country the chain of relays was built to talk across. It is a plain
// of moor that goes on. Everything on it was put there by somebody, for a
// reason; all of it is still switched on; and nobody is there.
//
// WHO BUILT WHAT
//   The relay company   the chain itself: the masts on the hilltops, the
//                       station on this one (No. 7), and under the cloud the
//                       things a company leaves about: a clerk's desk and day
//                       book, and the staff (staff.ts), who keep it all lit.
//   The telephone       a kiosk wherever its cable comes up: a box with its
//   company             light on, the exchange's cabinet beside it, a marker
//                       for the cable. Every one of them is on the station's
//                       line, which is why any of them will fetch you home.
//   The road authority  street lamps, of the one pattern (the lay-by has the
//                       first). Out here it got as far as lighting a road and
//                       pegging it out, and never laid it: the row.
//   The railway         level crossings, each with its barriers, its lamps and
//                       its bell, on as much road and as much line as the gear
//                       needs to work and not a sleeper more.
//   Nobody will say     a mast like the station's that is on no chart; and a
//                       front door in its frame, with a light under it.
//
// THE PLACES (lowplaces.ts). The first is the lay-by on the service road
// (below.ts), where it has always been: its kiosk is on the same line as all
// the others. The rest are one to a square of a grid that has no end, each in
// the same spot every time, built when somebody comes within a couple of
// hundred metres and put away behind them. Each is seen first as a glow in the
// grey, has a lamp with a real fitting, and is solid.
//   The kiosk   It rings when somebody is near and not looking at it, and stops
//               when they turn to it. Lift the receiver and the line has, in
//               turn: the station's horn; your own footsteps, a little late;
//               five figures and a gap; wind. After the second time the
//               operator can be asked to fetch you: the lamp on the hut roof
//               comes down through the cloud as a column of light on the box,
//               and whoever stands by it is taken up it and set down by the tor.
//   The row     Six lamps in a line over open ground, the pegs of the
//               carriageway still in. A lamp is lit only while nobody is in its
//               light: you can stand by it, never under it.
//   The desk    A steel desk on the moor in the light of its own lamp, the
//               chair pushed back, a mug still steaming, the set on low, the
//               day book open (it says what the staff are told to do, and how to
//               get home).
//   The door    It opens. There is brick behind it, and then no light under it.
//   The         Barriers down, two red lamps turn and turn about, the bell. When
//   crossing    somebody has stood by it a while a train goes through: all the
//               sound of one, the ground shaking, the air dragged across the
//               lamps, and no train. Then the barriers lift, for a time.
//   The mast    Four legs going up into the grey, a cabinet with its number
//               painted out, a ladder. Thirty metres up is a gallery from which
//               nothing can be seen but red lamps at that height, in rows,
//               going away in every direction: a great many masts. From the
//               ground there are none. They answer the horn, nearest first.
//
// THE HEART. Tread on Will often enough and he throws you (people.ts): a long
// way north, down through the cloud, onto the plain at the foot of the hill,
// where the grid puts nothing (it is too near the hill). So what is there was
// put there for whoever comes that way. They come down on the road that was
// never laid, between its pegs, and slide the length of its lamps, which go out
// over them one after another and strike again behind. Where they stop a kiosk
// is ringing, a few strides off. A door stands one way at the edge of the grey,
// a desk another, a mast a third, and on up the line of the road a crossing
// winks. The air stands open for them a minute before it closes to its usual
// breath, and the staff, who were told somebody was coming, are there in
// seconds and not a minute.
//
// THE GROUND goes on. The hill's own mesh stops three and a half kilometres
// out; past that its lines are carried on at the level of the plain (lowkit.ts),
// drawn and made solid a few squares at a time round whoever is out there.
// The grid of places has no edge either: a square's place is worked out from
// its own two numbers. (Checked on foot and by count: on the open plain nobody
// is ever four hundred metres from one, and seldom two hundred.)
//
// THE AIR is the same closing grey everywhere under the cloud, and it
// breathes: thirty metres of sight to seventy and back, over a minute or so.
// Now and then it closes for a breath altogether (when one of the staff turns
// out to be a post, and after the horn). Nothing further off than the grey
// allows is to be seen through it: not the moon, not the hills.
//
// THE SOUND of it: the underside of the cloud moving; mains hum near anything
// lit; something metal settling a long way off; each place's own small noise;
// and every few minutes the station's horn from above, long and far, coming
// back off the hills. Nothing in it is sudden.
import { HALT } from './land';
import { buildHalt } from './halt';
import { BufferGeometry, Float32BufferAttribute, Mesh, type ShaderMaterial, type Vector2, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Hud } from '../../engine/hud';
import { TAU, clamp, hash2, lerp, noise2, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { customMaterial, psxMaterial } from '../../engine/shaders';
import { CLOUD, CRAG, type Ground, ISLANDS, MAST, islandHeight } from './land';
import { type DynLamp, Kit, type LowCtx, PLAIN, type Sense, type Site } from './lowkit';
import { type Api, type Kind, type Spec, buildPlace } from './lowplaces';
import { Staff } from './staff';

/** the grid the places are scattered on: the side of a square, and where its lines start */
const CELL = 240;
const OX = -430;
/** how near somebody must come for a place to be made, and how far off they must be for it to be put away */
const MAKE = 230;
const KEEP = 300;
/** seconds for the lamp to come down on a kiosk, and for whoever is by it to be taken up */
const DOWN0 = 1;
/** What each kind of place needs of the ground: how far it reaches (nothing is built that near a hill), over what
 *  distance the ground must be one plane for it, and the corners of whatever of it is built level. */
const FOOT: Record<Kind, { reach: number; flat: number; pts: [number, number][] }> = {
  kiosk: { reach: 14, flat: 6, pts: [[1.8, 1.8], [-1.8, 1.8], [1.8, -1.8], [-1.8, -1.8]] },
  door: { reach: 14, flat: 6, pts: [[1, 1], [-1, 1], [1, -1], [-1, -1]] },
  desk: { reach: 14, flat: 6, pts: [] },
  row: { reach: 95, flat: 80, pts: [] },
  mast: { reach: 16, flat: 6, pts: [[4.2, 2.2], [-2.2, 2.2], [4.2, -2.2], [-2.2, -2.2]] },
  crossing: { reach: 20, flat: 14, pts: [[13.4, 1.8], [-13.4, 1.8], [13.4, -1.8], [-13.4, -1.8], [3.4, 14.2], [-3.4, 14.2], [3.4, -14.2], [-3.4, -14.2]] },
};
const DOWN1 = 4.2;
const LIFT = 4.4;
/** The heart (see the top of this file). Where somebody Will has thrown stops, and the way they are going
 *  when they get there: measured, not worked out (they come down some eighty-five metres short of it,
 *  at a hundred and ten metres a second, and slide). If the throw is ever changed, measure again. */
const HEART: [number, number] = [-21, -600];
const HEART_WAY: [number, number] = [-0.0375, -0.9993];
/** What stands there: each place's kind, how far on along that way it is and how far to the right of it
 *  (metres, from where they stop), whether it lies along the way (a road does) or faces where they stop,
 *  and its number. The row's lamps stand four metres left of the way: its carriageway is the way. Nothing
 *  solid is within fifteen metres of the line they come in on, short of the crossing at the end of it. */
const HEART_PLACES: [Kind, number, number, boolean, number][] = [
  ['row', -40, -4.1, true, 0],
  ['kiosk', 7, 16, false, 0],
  ['door', 30, 40, false, 0],
  // (its day book lies open at the page about a visitor)
  ['desk', 50, -26, false, 3],
  ['mast', 5, -64, false, 0],
  ['crossing', 100, 0, true, 0],
];
/** how fast somebody on foot must be going to have been thrown, m/s; and how long the air stands open for them, seconds */
const FLUNG = 45;
const OPEN = 70;

interface Fetch {
  at: V3;
  t: number;
  lit: number;
  landed: boolean;
  told: boolean;
  /** seconds since they were taken (or -1), since it gave up and went (or -1), and where they stood */
  taken: number;
  gone: number;
  from: V3 | null;
  lamp: DynLamp;
  glow: number;
}

export class Low implements Api {
  readonly kit: Kit;
  readonly sense: Sense;
  readonly staff: Staff;
  readonly sites = new Map<string, Site>();
  /** how many times a receiver has been lifted, anywhere */
  lifts = 0;
  /** how far the grey lets anything be seen just now */
  vis = 40;
  private time = 0;
  private under = 0;
  private last = { x: 0, z: 0 };
  private specs = new Map<string, Spec | null>();
  /** the places of the heart: always the same ones, in the same spots */
  private heart: Spec[];
  /** somebody is arriving at a great speed (thrown); and how far the air is held open for them, 1..0 */
  private flung = false;
  private wide = 0;
  /** the other hills' feet, where they stand on the plain: nothing is built on them */
  private hills: { x: number; z: number; r: number }[];
  private bowl: Mesh;
  private bowlMat: ShaderMaterial;
  private floor: Mesh;
  /** the part of the hill's own mesh that is drawn: x0, z0, x1, z1 */
  private fine: [number, number, number, number];
  private moorAt = '';
  private floorAt = '';
  private floored = new Set<number>();
  private column: Mesh;
  private columnMat: ShaderMaterial;
  private fetch: Fetch | null = null;
  private white = 0;
  private steps: number[] = [];
  private nextSwell = 5;
  private nextSettle = 25;
  private nextHorn = 190;
  private humT = 0;
  private tmp = new Vector3();

  constructor(private c: LowCtx) {
    const e = c.engine;
    const cam = e.camera;
    const v = new Vector3();
    this.sense = {
      time: 0, eye: cam.position, fx: 0, fz: -1, who: { x: 0, y: 0, z: 0 }, still: 0, horn: -1e9, under: 0, vis: 40,
      seen: (x, y, z, r = 1) => {
        v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
        const depth = -v.z;
        if (depth < 0.2) return false;
        v.applyMatrix4(cam.projectionMatrix);
        const m = 0.05 + (r / depth) * 1.6;
        return Math.abs(v.x) < 1 + m && Math.abs(v.y) < 1 + m;
      },
    };
    this.kit = new Kit(c, this.sense);
    this.staff = new Staff(this.kit);

    // where each of the other hills comes down to the plain (as it is drawn: land.ts, index.ts buildFar)
    const rings = [0.62, 0.8, 1, 1.4, 2.1];
    this.hills = [...ISLANDS, CRAG].map((o) => {
      let foot = o.r * 0.62;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + o.seed;
        const h = rings.map((k) => islandHeight(o, o.x + Math.sin(a) * k * o.r, o.z + Math.cos(a) * k * o.r));
        for (let k = 0; k < rings.length - 1; k++) {
          if (h[k] <= PLAIN - 2) break;
          const t = h[k + 1] > PLAIN - 2 ? 1 : (h[k] - (PLAIN - 2)) / (h[k] - h[k + 1]);
          foot = Math.max(foot, (rings[k] + (rings[k + 1] - rings[k]) * t) * o.r);
        }
      }
      return { x: o.x, z: o.z, r: foot };
    });

    // the heart: where each of its places stands, and which way it faces
    const [hx, hz] = HEART, [wx, wz] = HEART_WAY;
    this.heart = HEART_PLACES.map(([kind, on, right, along, seed]) => {
      const x = hx + wx * on - wz * right, z = hz + wz * on + wx * right;
      const yaw = along ? Math.atan2(-wx, -wz) : Math.atan2(hx - x, hz - z);
      return { key: `heart:${kind}`, kind, x, y: this.level(kind, x, z, yaw), z, yaw, seed };
    });

    // The air. Fog hides what is drawn with it; the sky, the moon, and anything made to show through
    // haze from the hilltop are not. So under the cloud there is a bowl of the sky's own colour round
    // the eye, further off than the grey lets anything be seen: what is beyond it is not seen at all.
    const ball = new Builder();
    ball.blob(260, { detail: 2, jitter: 0 });
    this.bowlMat = customMaterial(e.shared, {
      uniforms: { uAlpha: { value: 0 } },
      vertex: /* glsl */ `
        varying vec3 vCol;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vCol = skyColor(normalize(wp.xyz - cameraPosition));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragment: /* glsl */ `
        uniform float uAlpha;
        varying vec3 vCol;
        void main() { gl_FragColor = vec4(vCol, uAlpha); }`,
      blend: 'alpha',
      twoSided: true,
      depthWrite: true,
    });
    this.bowl = new Mesh(ball.build(), this.bowlMat);
    this.bowl.frustumCulled = false;
    this.bowl.renderOrder = -50;
    this.bowl.visible = false;
    c.root.add(this.bowl);

    // The moor underfoot (see underfoot). Only the fine part of the hill's own mesh is drawn from now on:
    // the squares of it no bigger than a field. All of it stays solid, and none of what is left out can
    // be seen from above the cloud.
    const { xs, zs } = c.land;
    const ends = (list: number[]): [number, number] => {
      let a = 0, b = list.length - 1;
      while (list[a + 1] - list[a] > 74) a++;
      while (list[b] - list[b - 1] > 74) b--;
      return [a, b];
    };
    const [ia, ib] = ends(xs), [ja, jb] = ends(zs);
    this.fine = [xs[ia], zs[ja], xs[ib], zs[jb]];
    if (c.terrain) {
      const w = xs.length;
      const index: number[] = [];
      for (let j = ja; j < jb; j++) {
        for (let i = ia; i < ib; i++) {
          const a = j * w + i, b = a + 1, cc = a + w + 1, d = a + w;
          index.push(a, cc, b, a, d, cc);
        }
      }
      c.terrain.geometry.setIndex(index);
    }
    this.floor = new Mesh(new BufferGeometry(), psxMaterial(e.shared, { map: c.tex.ground, vertexColors: true, texFade: [60, 240] }));
    this.floor.frustumCulled = false;
    this.floor.visible = false;
    c.root.add(this.floor);

    // the column of light the station sends down for somebody
    const cone = new Builder();
    cone.prism(1.9, 3.4, 120, 12, { color: [1, 1, 1], colorTop: [0.25, 0.25, 0.25] });
    cone.prism(1.0, 2.0, 120, 10, { color: [1, 1, 1], colorTop: [0.25, 0.25, 0.25] });
    this.columnMat = psxMaterial(e.shared, { map: c.tex.white, lit: false, blend: 'add', twoSided: true, vertexColors: true, alpha: 0, tint: [0.72, 0.84, 1], fogScale: 0.3 });
    this.column = new Mesh(cone.build(), this.columnMat);
    this.column.frustumCulled = false;
    this.column.renderOrder = 15;
    this.column.visible = false;
    c.root.add(this.column);
  }

  /* ---- every frame ----------------------------------------------------------- */

  update(dt: number, time: number, under: number) {
    const e = this.c.engine;
    const s = this.sense;
    this.time = time;
    this.under = under;
    if (!e.exploring) return;
    const cam = e.camera.position;
    const pl = e.player;
    // (what is in the picture is asked of the camera as it stands this frame, not as it was last drawn)
    e.camera.updateMatrixWorld();
    s.time = time;
    s.under = under;
    const dir = e.camera.getWorldDirection(this.tmp);
    const fl = Math.hypot(dir.x, dir.z) || 1;
    s.fx = dir.x / fl;
    s.fz = dir.z / fl;
    s.who.x = pl.x;
    s.who.y = pl.y;
    s.who.z = pl.z;
    if (Math.hypot(pl.x - this.last.x, pl.z - this.last.z) > 1.2) {
      this.last.x = pl.x;
      this.last.z = pl.z;
      s.still = 0;
    } else s.still += dt;
    // Somebody coming in on foot faster than anybody runs has been thrown. What they are coming to is made
    // ready while they are still in the cloud, the air is opened for them, and when they have stopped the
    // staff are not long.
    const speed = e.explore.vehicle ? 0 : Math.hypot(pl.vx, pl.vz);
    if (speed > FLUNG) {
      this.flung = true;
      this.wide = 1;
    } else if (this.flung && (pl.onGround || under <= 0) && speed < 2) {
      this.flung = false;
      if (under > 0.85) this.staff.gather(2);
    }
    if (!this.flung) this.wide = Math.max(0, this.wide - dt / OPEN);

    this.air(dt, time, under, cam);
    this.ground(cam);
    this.underfoot(cam, under);
    this.places(cam);
    this.kit.shake = 0;
    this.sites.forEach((site) => {
      site.tick?.(dt, s);
      for (const g of site.glows) {
        // (a lamp comes up out of the grey as it is come toward: it is not suddenly there)
        const k = g.k * smooth(215, 150, Math.hypot(cam.x - g.p[0], cam.z - g.p[2]));
        for (const sp of g.s) this.kit.glows.color(sp.id, sp.col[0] * k, sp.col[1] * k, sp.col[2] * k);
      }
    });
    this.staff.update(dt, s, this.clear);
    this.sounds(dt);
    this.fetching(dt);
    this.kit.mist.update(dt, time);
    this.kit.glows.batch.commit();
  }

  /** The grey: how far it lets anything be seen, and the bowl that stands in for everything past that. */
  private air(dt: number, time: number, under: number, cam: Vector3) {
    const kit = this.kit;
    const u = this.c.engine.shared;
    // (for somebody thrown down into it, it stands open a while first: see the heart)
    const breath = lerp(30 + 40 * smooth(0.28, 0.72, noise2(time * 0.017, 0.5, 311)), 72, smooth(0, 0.35, this.wide));
    kit.closed += (kit.closing - kit.closed) * Math.min(1, dt * (kit.closing > kit.closed ? 7 : 1.4));
    kit.closing = 0;
    this.vis = this.sense.vis = lerp(breath, 5, kit.closed);
    if (under > 0) {
      const fog = u.uFog.value as Vector2;
      fog.x = lerp(fog.x, 1.2 / this.vis, smooth(0.5, 1, under));
    }
    if (this.c.hills) this.c.hills.uniforms.uFogK.value = lerp(0.8, 1, under);
    this.bowl.visible = under > 0.55;
    this.bowl.position.copy(cam);
    this.bowlMat.uniforms.uAlpha.value = smooth(0.55, 0.97, under);
  }

  /** The ground past the end of the hill's mesh: the few squares of it round the eye are made solid (once),
   *  as the same two triangles each that the hill's mesh would have made of them. */
  private ground(cam: Vector3) {
    const kit = this.kit;
    const { xs, zs } = this.c.land;
    const i0 = kit.cell(xs, cam.x), j0 = kit.cell(zs, cam.z);
    const key = `${i0},${j0}`;
    if (key === this.floorAt) return;
    this.floorAt = key;
    for (let i = i0 - 2; i <= i0 + 2; i++) {
      for (let j = j0 - 2; j <= j0 + 2; j++) {
        if (i >= 0 && i < xs.length - 1 && j >= 0 && j < zs.length - 1) continue;        // (the hill's mesh has this one)
        const id = (i + 4096) * 16384 + (j + 4096);
        if (this.floored.has(id)) continue;
        this.floored.add(id);
        const P = (di: number, dj: number): V3 => [kit.line(xs, i + di), kit.vh(i + di, j + dj), kit.line(zs, j + dj)];
        const a = P(0, 0), b = P(1, 0), cc = P(1, 1), d = P(0, 1);
        this.c.solid.triangle(a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
        this.c.solid.triangle(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2]);
      }
    }
  }

  /** The moor underfoot. Out here the hill's own mesh is a few triangles a kilometre across, and a thing
   *  that size cannot be drawn: its haze and its light are worked out at corners a long way off, and the
   *  coarse grid the picture is snapped to moves it about by the metre. So that part of the mesh is not
   *  drawn at all (the constructor sees to that), and this is drawn in its place: the same ground, as
   *  three squares of it one inside another round the eye, the nearest cut fine, each kept to lines that
   *  stand still in the world. */
  private underfoot(cam: Vector3, under: number) {
    this.floor.visible = under > 0.5;
    if (!this.floor.visible) return;
    const key = `${Math.round(cam.x / 12)},${Math.round(cam.z / 12)}`;
    if (key === this.moorAt) return;
    this.moorAt = key;
    const kit = this.kit;
    const [fx0, fz0, fx1, fz1] = this.fine;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
    const corner = (x: number, z: number) => {
      const c = kit.tint(x, z);
      pos.push(x, kit.ground(x, z), z);
      nor.push(0, 1, 0);
      uv.push(x / 4, z / 4);
      col.push(c[0], c[1], c[2]);
    };
    const emit = (x0: number, z0: number, x1: number, z1: number) => {
      corner(x0, z0), corner(x1, z1), corner(x1, z0);
      corner(x0, z0), corner(x0, z1), corner(x1, z1);
    };
    /** one square of it, less whatever of it the hill's own mesh draws */
    const square = (x0: number, z0: number, x1: number, z1: number) => {
      if (x1 <= fx0 || x0 >= fx1 || z1 <= fz0 || z0 >= fz1) return emit(x0, z0, x1, z1);
      if (x0 < fx0) emit(x0, z0, fx0, z1);
      if (x1 > fx1) emit(fx1, z0, x1, z1);
      const xa = Math.max(x0, fx0), xb = Math.min(x1, fx1);
      if (z0 < fz0) emit(xa, z0, xb, fz0);
      if (z1 > fz1) emit(xa, fz1, xb, z1);
    };
    let hole: [number, number, number, number] | null = null;
    for (let level = 0; level < 3; level++) {
      const cell = 4 * 3 ** level;
      const snap = cell * 3;
      const cx = Math.round(cam.x / snap) * snap, cz = Math.round(cam.z / snap) * snap;
      for (let i = -9; i < 9; i++) {
        for (let j = -9; j < 9; j++) {
          const x0 = cx + i * cell, z0 = cz + j * cell;
          if (hole && x0 >= hole[0] && x0 + cell <= hole[2] && z0 >= hole[1] && z0 + cell <= hole[3]) continue;
          square(x0, z0, x0 + cell, z0 + cell);
        }
      }
      hole = [cx - cell * 9, cz - cell * 9, cx + cell * 9, cz + cell * 9];
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    this.floor.geometry.dispose();
    this.floor.geometry = g;
  }

  /* ---- the places --------------------------------------------------------------- */

  /** Is a spot on the hill the station stands on (or within `reach` of it)? */
  private home(x: number, z: number, reach: number) {
    return Math.hypot(x, z - clamp(z, -285, 0)) < 440 + reach;
  }
  /** Is it on the foot of one of the other hills? */
  private island(x: number, z: number, reach: number) {
    for (const h of this.hills) if (Math.hypot(x - h.x, z - h.z) < h.r + 40 + reach) return true;
    return false;
  }
  /** Is a spot free of everything: the hills, and whatever has been built? (The staff ask, before they stand anywhere.) */
  private clear = (x: number, z: number) => {
    let free = true;
    this.sites.forEach((s) => {
      if (s.kind === 'halt') {
        const u = (x - s.x) * Math.cos(s.yaw) - (z - s.z) * Math.sin(s.yaw);
        const v = (x - s.x) * Math.sin(s.yaw) + (z - s.z) * Math.cos(s.yaw);
        if (u > -68 && u < 52 && v > -3 && v < 12) free = false;
      } else if (s.kind !== 'row' && Math.hypot(x - s.x, z - s.z) < s.r + 4) free = false;
    });
    return free && !this.island(x, z, 0) && this.kit.ground(x, z) < CLOUD - 12;
  };

  /** What is in square (i, j) of the grid, if anything: the same answer every time. */
  private spec(i: number, j: number): Spec | null {
    const key = `${i},${j}`;
    const hit = this.specs.get(key);
    if (hit !== undefined) return hit;
    const h = hash2(i, j, 4141);
    const kind: Kind | null = h < 0.24 ? 'kiosk' : h < 0.38 ? 'row' : h < 0.53 ? 'desk' : h < 0.67 ? 'door' : h < 0.77 ? 'mast' : h < 0.87 ? 'crossing' : null;
    let out: Spec | null = null;
    for (let a = 0; kind && a < 3 && !out; a++) {
      const x = OX + (i + 0.5 + (hash2(i, j, 7 + a) - 0.5) * 0.5) * CELL;
      const z = (j + 0.5 + (hash2(i, j, 17 + a) - 0.5) * (kind === 'row' ? 0.1 : 0.5)) * CELL;
      out = this.fit(key, kind, x, z, hash2(i, j, 27));
    }
    if (this.specs.size > 4000) this.specs.clear();
    this.specs.set(key, out);
    return out;
  }

  /** A place of a kind at a spot, if the ground there will take it: clear of the hills, and near enough to one plane. */
  private fit(key: string, kind: Kind, x: number, z: number, h: number): Spec | null {
    const kit = this.kit;
    const { reach, flat: r } = FOOT[kind];
    if (this.home(x, z, reach) || this.island(x, z, reach)) return null;
    const g = kit.ground(x, z);
    const e = kit.ground(x + r, z), w = kit.ground(x - r, z), n = kit.ground(x, z - r), s = kit.ground(x, z + r);
    if (Math.hypot(e - w, s - n) / (2 * r) > 0.07) return null;
    if (kind !== 'row' && Math.max(Math.abs(e + w - 2 * g), Math.abs(n + s - 2 * g)) > 0.35) return null;
    const yaw = kind === 'row' ? (h - 0.5) * 0.24 : h * TAU;
    return { key, kind, x, y: this.level(kind, x, z, yaw), z, yaw, seed: Math.floor(h * 1e6) };
  }

  /** The level a place of a kind is built at, at a spot and turned a way: the highest the ground comes under any of it. */
  private level(kind: Kind, x: number, z: number, yaw: number) {
    const kit = this.kit;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    let y = kit.ground(x, z);
    for (const [lx, lz] of FOOT[kind].pts) y = Math.max(y, kit.ground(x + lx * cs + lz * sn, z - lx * sn + lz * cs));
    return y;
  }

  private places(cam: Vector3) {
    this.sites.forEach((site, key) => {
      if (Math.hypot(cam.x - site.x, cam.z - site.z) < KEEP + site.r) return;
      site.dispose();
      this.sites.delete(key);
    });
    // (nothing new is made for somebody above the cloud, unless they are on their way down through it at a
    // great speed; and one a frame is plenty)
    if (this.under < 0.3 && !this.flung) return;
    if (!this.sites.has('halt') && Math.hypot(cam.x - HALT.x, cam.z - HALT.z) < MAKE + 90) {
      this.sites.set('halt', buildHalt(this.kit));
      return;
    }
    for (const sp of this.heart) {
      if (this.sites.has(sp.key) || Math.hypot(cam.x - sp.x, cam.z - sp.z) > MAKE + (sp.kind === 'row' ? 80 : 0)) continue;
      this.sites.set(sp.key, buildPlace(this.kit, sp, this));
      return;
    }
    const i0 = Math.floor((cam.x - OX) / CELL), j0 = Math.floor(cam.z / CELL);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const sp = this.spec(i0 + di, j0 + dj);
        if (!sp || this.sites.has(sp.key)) continue;
        if (Math.hypot(cam.x - sp.x, cam.z - sp.z) > MAKE + (sp.kind === 'row' ? 80 : 0)) continue;
        this.sites.set(sp.key, buildPlace(this.kit, sp, this));
        return;
      }
    }
  }

  /** What feet sound like at a spot, where that is something of this country's making. */
  kind(x: number, z: number, y: number): Ground | null {
    let kind: Ground | null = null;
    this.sites.forEach((s) => {
      for (const f of s.floors) if (y > f.y0 && y < f.y1 && Math.hypot(x - f.x, z - f.z) < f.r) kind = f.kind;
    });
    return kind;
  }

  /* ---- the telephone -------------------------------------------------------------- */

  phone(base: V3, ear: V3) {
    let away = 0, wait = 0.6, burst = 0;
    return {
      tick: (dt: number, s: Sense) => {
        const d = Math.hypot(s.who.x - base[0], s.who.z - base[2]);
        // it rings when somebody is near and not looking at it, and stops when they turn to it
        if (s.under < 0.8 || d > 46 || d < 2.2 || this.fetch || s.seen(ear[0], ear[1], ear[2], 1.2)) {
          away = 0;
          wait = 0.6;
          burst = 0;
          return;
        }
        away += dt;
        if (away < 1.4 || dt <= 0) return;
        wait -= dt;
        if (wait > 0) return;
        // one burr of the bell; a short gap and another; then a long one
        wait = burst === 0 ? 0.62 : 2.1;
        burst = 1 - burst;
        const a = this.c.engine.audio;
        const near = smooth(52, 5, d);
        const pan = clamp(((base[0] - s.who.x) * -s.fz + (base[2] - s.who.z) * s.fx) / Math.max(d, 1), -1, 1) * 0.8;
        for (let i = 0; i < 12; i++) a.tone({ f: i % 2 ? 1480 : 1245, dur: 0.05, type: 'sine', gain: 0.085 * near, pan, send: 0.3, at: i * 0.033 });
      },
      lift: () => this.lift(base),
    };
  }

  private lift(base: V3) {
    const e = this.c.engine;
    if (this.fetch) return;
    e.audio.noise({ dur: 0.04, gain: 0.26, f: 2400, q: 3 });
    if (this.lifts < 2) {
      this.listen();
      return;
    }
    e.hud.open({
      title: 'The receiver',
      items: [
        { label: 'Listen', pick: () => this.listen() },
        { label: 'Ask to be fetched', pick: () => this.ask(base) },
      ],
      footer: 'Relay exchange',
    });
  }

  /** What is on the line: a different thing each time, in turn. */
  private listen() {
    const e = this.c.engine;
    const a = e.audio;
    const n = this.lifts++ % 4;
    a.noise({ dur: 7, gain: 0.02, type: 'bandpass', f: 1500, q: 0.7, attack: 0.3 });
    if (n === 0) {
      // the station's horn, from far overhead: down the wire, not through the air
      const f = a.hz(-12);
      a.tone({ f: [f * 0.985, f], dur: 2, type: 'sawtooth', gain: 0.05, attack: 0.3, lp: 1100, at: 0.7 });
      a.tone({ f: f * 1.498, dur: 2, type: 'sawtooth', gain: 0.028, attack: 0.35, lp: 1100, at: 0.7 });
      e.hud.toast('The station horn, a long way up. It is on the line, not in the air.', 6);
    } else if (n === 1) {
      // their own footsteps, as they came to the box: a little late, and stopping where theirs stopped
      const st = this.steps.slice(-8);
      let at = 0.8;
      st.forEach((t, i) => {
        if (i > 0) at += Math.min(1.4, t - st[i - 1]);
        a.noise({ dur: 0.05, gain: 0.1, type: 'bandpass', f: i % 2 ? 820 : 960, q: 2.2, at });
      });
      e.hud.toast('Footsteps on the line. They stop where yours stopped.', 6);
    } else if (n === 2) {
      // five figures and a gap, the way the set in the hut gives them
      for (let g = 0; g < 3; g++) for (let i = 0; i < 5; i++) a.tone({ f: a.hz([0, 2, 3, 7, 10][Math.floor(Math.random() * 5)], 1), dur: 0.2, type: 'square', gain: 0.045, lp: 1500, at: 0.7 + g * 3.2 + i * 0.46 });
      e.hud.toast('A voice reading figures. Five, and a gap. Five, and a gap.', 6);
    } else {
      a.noise({ dur: 5, gain: 0.06, type: 'bandpass', f: [300, 700], q: 0.8, attack: 2, at: 0.5 });
      e.hud.toast('Wind. Not this wind.', 5);
    }
    if (this.lifts === 2) e.hud.toast('Under it all, an operator, waiting to be asked.', 6);
  }

  /* ---- being fetched ---------------------------------------------------------------- */

  private ask(at: V3) {
    const e = this.c.engine;
    const a = e.audio;
    if (this.fetch || e.carried) return;
    const lamp: DynLamp = { p: [at[0], at[1] + 3.2, at[2]], range: 17, col: [0.84, 0.96, 1.2], on: () => this.fetch?.lit ?? 0 };
    this.c.lamps.push(lamp);
    this.fetch = { at, t: 0, lit: 0, landed: false, told: false, taken: -1, gone: -1, from: null, lamp, glow: this.kit.glows.take(at[0], at[1] + 3, at[2], 5) };
    e.hud.toast('Stay by the box. The line goes quiet.', 4.5);
    a.tone({ f: [a.hz(-12), a.hz(0)], dur: 3.4, type: 'sine', gain: 0.07, attack: 1.6, send: 0.9, at: DOWN0 });
    [0, 7, 12].forEach((semi, i) => a.chime(semi, { gain: 0.07, decay: 3, at: DOWN0 + 0.3 + i }));
  }

  private fetching(dt: number) {
    const f = this.fetch;
    if (!f) {
      this.white = Math.max(0, this.white - dt / 1.8);
      return;
    }
    const e = this.c.engine;
    const a = e.audio;
    const pl = e.player;
    f.t += dt;
    // the lamp on the hut roof, turned down through the cloud: the foot of its beam comes down onto the box
    const drop = 1 - smooth(DOWN0, DOWN1, f.t);
    f.lit = f.gone >= 0 ? 1 - smooth(0, 1.5, f.gone) : smooth(DOWN0, DOWN1 + 0.4, f.t);
    this.column.visible = f.lit > 0.001;
    this.column.position.set(f.at[0], f.at[1] + drop * 80, f.at[2]);
    this.columnMat.uniforms.uAlpha.value = 0.15 * f.lit * (0.96 + 0.04 * noise2(this.time * 11, 1.1, 41));
    this.kit.glows.color(f.glow, 0.5 * f.lit, 0.6 * f.lit, 0.78 * f.lit);
    if (!f.landed && f.t >= DOWN1) {
      f.landed = true;
      a.tone({ f: [70, 50], dur: 1.6, type: 'sine', gain: 0.14, attack: 0.25, send: 0.9 });
      // (the station says so, and whoever else is down here hears it)
      this.horn();
    }
    if (f.landed && f.taken < 0 && f.gone < 0) {
      const by = Math.hypot(pl.x - f.at[0], pl.z - f.at[2]) < 3.4 && Math.abs(pl.y - f.at[1]) < 3;
      if (by && f.t > DOWN1 + 0.7) {
        if (e.hold((d, p) => this.carry(d, p))) {
          f.taken = 0;
          f.from = [pl.x, pl.y, pl.z];
          a.noise({ dur: LIFT + 0.4, gain: 0.2, type: 'bandpass', f: [240, 3800], q: 0.8, attack: LIFT - 0.6, send: 0.4 });
          a.tone({ f: [90, 420], dur: LIFT, type: 'sawtooth', gain: 0.06, lp: 1500, attack: 0.6 });
        }
      } else if (!f.told && f.t > DOWN1 + 9) {
        f.told = true;
        e.hud.toast('It is standing on the box. It will not wait all night.', 5);
      }
      if (f.t > DOWN1 + 40) {
        f.gone = 0;
        e.hud.toast('It has gone back up.', 4);
      }
    }
    if (f.gone >= 0) {
      f.gone += dt;
      if (f.gone > 1.6) this.endFetch();
    }
  }

  /** Whoever stood by the box, going up the light: slowly, then all at once, and out through the top of the cloud. */
  private carry(dt: number, p: Player): boolean {
    const f = this.fetch;
    if (!f || !f.from) return false;
    f.taken += dt;
    const u = clamp(f.taken / LIFT);
    const h = 2.2 * u + 88 * u * u * u;
    const k = smooth(2.5, 14, h);
    p.x = lerp(f.from[0], f.at[0], k);
    p.z = lerp(f.from[2], f.at[2], k);
    p.y = f.from[1] + h;
    p.kick = 30 * smooth(0.25, 1, u);
    p.lean = 2.2 * Math.sin(f.taken * 23) * u * (1 - u);
    p.bob = 0;
    Object.assign(p, { vx: 0, vy: 0, vz: 0, onGround: false });
    this.white = smooth(0.6, 0.97, u);
    if (u < 1) return true;
    const [hx, hy, hz, yaw] = this.c.home;
    p.place(hx, hy, hz, yaw);
    p.pitch = 4;
    p.kick = p.lean = 0;
    this.white = 1;
    this.endFetch();
    this.c.arrived();
    this.c.engine.hud.toast('Set down where you started.', 4.5);
    return false;
  }

  private endFetch() {
    const f = this.fetch;
    if (!f) return;
    this.column.visible = false;
    this.columnMat.uniforms.uAlpha.value = 0;
    this.kit.glows.drop(f.glow);
    const i = this.c.lamps.indexOf(f.lamp);
    if (i >= 0) this.c.lamps.splice(i, 1);
    this.fetch = null;
  }

  /* ---- sound ------------------------------------------------------------------------- */

  private sounds(dt: number) {
    const a = this.c.engine.audio;
    if (dt <= 0 || !a.running || this.under < 0.9) return;
    const cam = this.sense.eye;
    // the underside of the cloud, moving
    this.nextSwell -= dt;
    if (this.nextSwell <= 0) {
      this.nextSwell = 6 + Math.random() * 7;
      a.noise({ dur: 7, gain: 0.045, type: 'lowpass', f: [80 + Math.random() * 40, 150], attack: 3, pan: Math.random() * 1.6 - 0.8, send: 0.6 });
    }
    // something metal settling, a long way off
    this.nextSettle -= dt;
    if (this.nextSettle <= 0) {
      this.nextSettle = 35 + Math.random() * 50;
      const f = 140 + Math.random() * 90;
      const pan = Math.random() * 1.8 - 0.9;
      a.tone({ f: [f * 1.03, f], dur: 2.2, type: 'triangle', gain: 0.035, attack: 0.03, lp: 600, pan, send: 0.95 });
      a.tone({ f: f * 2.76, dur: 1.4, type: 'sine', gain: 0.012, attack: 0.03, pan, send: 0.95 });
      a.noise({ dur: 0.25, gain: 0.03, type: 'bandpass', f: 400, q: 2, attack: 0.02, pan, send: 0.95 });
    }
    // mains hum, near anything lit
    this.humT -= dt;
    if (this.humT <= 0) {
      this.humT = 0.7;
      let best = 1e9;
      this.sites.forEach((s) => {
        for (const g of s.glows) if (g.k > 0.5) best = Math.min(best, Math.hypot(cam.x - g.p[0], cam.y - g.p[1], cam.z - g.p[2]));
      });
      const near = smooth(15, 2.5, best);
      if (near > 0.01) a.tone({ f: 100, dur: 0.75, type: 'sawtooth', gain: 0.04 * near, attack: 0.2, lp: 420, send: 0.05 });
    }
    // and every few minutes the station's horn, from above
    this.nextHorn -= dt;
    if (this.nextHorn <= 0) this.horn();
  }

  /** The station's horn, as it is heard from under the cloud: long and far, the top taken off it, and what
   *  comes back off the hills; then the chain's, further off still. Whoever is down here answers it. */
  horn() {
    const a = this.c.engine.audio;
    const s = this.sense;
    const dx = MAST[0] - s.who.x, dz = MAST[1] - s.who.z;
    const pan = clamp((dx * -s.fz + dz * s.fx) / Math.max(1, Math.hypot(dx, dz)), -1, 1) * 0.7;
    const f = a.hz(-12);
    for (const [at, g, lp, side] of [[0, 0.11, 420, 1], [3.1, 0.05, 300, -0.6], [6.4, 0.025, 220, 0.3]] as const) {
      a.tone({ f: [f * 0.985, f], dur: 2.6, type: 'sawtooth', gain: g, attack: 0.5, lp, at, pan: pan * side, send: 0.95 });
      a.tone({ f: f * 1.498, dur: 2.6, type: 'sawtooth', gain: g * 0.5, attack: 0.6, lp, at, pan: pan * side, send: 0.95 });
    }
    [3, -5, 7].forEach((semi, i) => a.tone({ f: a.hz(-12 + semi), dur: 2, type: 'sawtooth', gain: 0.02 - i * 0.005, attack: 0.6, lp: 240, at: 9 + i * 2.3, pan: (i - 1) * 0.7, send: 1 }));
    this.nextHorn = 270 + Math.random() * 180;
    s.horn = this.time;
    this.staff.horn(MAST[0], MAST[1]);
  }

  /* ---- on foot ------------------------------------------------------------------------ */

  walk(dt: number, pl: Player, v: Vehicle | null) {
    if (v) return;
    if (pl.footfall) {
      this.steps.push(this.time);
      if (this.steps.length > 12) this.steps.shift();
    }
    // walls that come and go: a door standing open, a barrier down
    this.sites.forEach((s) => {
      for (const g of s.segs) {
        if (!g.on || pl.y + 1.3 < g.y0 || pl.y > g.y1) continue;
        const dx = g.bx - g.ax, dz = g.bz - g.az;
        const t = clamp(((pl.x - g.ax) * dx + (pl.z - g.az) * dz) / (dx * dx + dz * dz));
        const ox = pl.x - (g.ax + dx * t), oz = pl.z - (g.az + dz * t);
        const d = Math.hypot(ox, oz);
        const min = pl.radius + 0.04;
        if (d >= min || d < 1e-5) continue;
        pl.x += (ox / d) * (min - d);
        pl.z += (oz / d) * (min - d);
      }
    });
    this.staff.walk(pl);
    // the ground shaking a little, where something heavy is going by
    const sh = this.kit.shake;
    if (sh > 0.001) {
      pl.lean += (noise2(this.time * 17, 0.3, 77) - 0.5) * 9 * sh * dt;
      pl.bob += (noise2(this.time * 23, 1.7, 79) - 0.5) * 0.025 * sh;
    }
  }

  hud(hud: Hud) {
    if (this.white > 0.003) hud.rect(0, 0, hud.w, hud.h, [0.86, 0.94, 1, this.white]);
  }

  /** Somebody stepped back out to the page: none of it is there. */
  reset() {
    this.sites.forEach((s) => s.dispose());
    this.sites.clear();
    this.staff.clear(true);
    this.endFetch();
    this.white = 0;
    this.flung = false;
    this.wide = 0;
    this.bowl.visible = false;
    this.floor.visible = false;
    this.kit.closing = this.kit.closed = 0;
    if (this.c.hills) this.c.hills.uniforms.uFogK.value = 0.8;
    this.nextHorn = 190;
  }

  dispose() {
    this.reset();
    this.staff.dispose();
    this.kit.dispose();
    for (const m of [this.bowl, this.floor, this.column]) {
      m.geometry.dispose();
      (m.material as ShaderMaterial).dispose();
    }
  }
}
