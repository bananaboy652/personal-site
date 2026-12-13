// THE SWITCHBACK: THE LOWER SHRINE
// Where the road down from the bench sweeps round toward the town there is a knoll, and at the foot
// of the knoll, older than the road, the gate: two great weathered posts and a lintel with a light
// standing between them, on a low terrace of stone, backed by a horseshoe of crag and the cedars
// that grow over it. The other two worlds' gates are framed the same way, in grey stone. Somebody
// keeps the place: a way of flagstones is trodden through the snow from the road's side to the
// terrace's steps, between stone lanterns that are lit every evening, under one red torii; there
// is a stone basin by the steps, frozen over.
//
// The road's people use the ground in front of it. On the outside of the road's sweep the snow is
// packed into a yard, on the line the old road took before the loop bridge was built: it is where
// the plough from the depot turns round at the top of its beat (the way it goes is `loop`), and
// there is a grit bin by the road. Whoever comes to the shrine leaves the truck there and walks:
// the lantern way begins at the yard's southern corner.
//
// All of it is always there, for the page's own view as well as for somebody on foot: from the
// lay-by it is a line of warm lights going in under dark trees to one cool one.
import type { BakedLight, Builder, V3 } from '../../engine/builder';
import { type RGB, clamp, hash2, lerp, smooth } from '../../engine/math';
import type { Hull, P3 } from './road';
import { DESCENT, ROAD_HEAD, type Tree, at, heightAt, roadLift } from './terrain';

export interface ShrineKit {
  /** dressed stone, living rock, timber, lying snow, and what burns (drawn as bright as it is at any hour) */
  stone: Builder;
  rock: Builder;
  wood: Builder;
  snow: Builder;
  flames: Builder;
  hull: Hull;
  /** the land as it is drawn */
  land(x: number, z: number): number;
}

export interface Shrine {
  /** the middle of the gate's threshold, the way it faces (out, down the lantern way), and the light's size */
  gate: { x: number; y: number; z: number; yaw: number; fx: number; fz: number; width: number; height: number };
  /** where each lantern's flame is */
  flames: V3[];
  lights: BakedLight[];
  /** the plough's way round the yard: off the road, round, and back onto it where it left */
  loop: P3[];
  /** what the feet find that is not drawn so: the steps are a ramp to them (and to a wheel) */
  floors: V3[][];
}

/** where the lantern way begins, in road coordinates, and the way it runs (a unit vector, t and n) */
export const FOOT: [number, number] = [-5.4, 104.5];
const WAY: [number, number] = [-0.5, 0.866];
/** the way: how long it is from its foot to the steps, and half its width */
const LEN = 12.4;
const HALF = 3.2;
/** the terrace: half its width, how deep it is, and how far back from its front edge the gate stands */
const TERRACE = { half: 6.3, deep: 7, gate: 3.74 };
/** the light between the posts */
const LIGHT = { width: 6.6, height: 6.7 };
/** The yard, as two pieces that share an edge: the plough's turning place beside the road, and the
 *  corner south of it that the lantern way opens off (t, n; each is seen whole from its own middle). */
const YARD: { rim: [number, number][]; mid: [number, number]; skirt: boolean[] }[] = [
  {
    rim: [[47.15, 157.3], [47.4, 170], [48.4, 183.5], [49.5, 187], [46.5, 191], [40.5, 186], [34, 181], [29.3, 176], [27, 169.5], [27.8, 163.5], [31.6, 157.3]],
    mid: [38.5, 168],
    skirt: [false, false, false, true, true, true, true, true, true, true, false],
  },
  {
    rim: [[47.15, 157.3], [31.6, 157.3], [32.5, 153.1], [26.96, 149.9], [29.2, 149.2], [38, 149.3], [47, 149.4]],
    mid: [38, 153.2],
    skirt: [false, true, false, true, true, true, false],
  },
];
/** the plough's turning circle, and the gentler curves that lead it in and out */
const TURN = { radius: 6.5, lead: 15.7 };

const SNOW: RGB = [1.02, 1.07, 1.18];
const PACKED: RGB = [0.47, 0.51, 0.66];
const BANK: RGB = [0.8, 0.86, 1.0];
const STONE_A: RGB = [0.5, 0.53, 0.62];
const STONE_B: RGB = [0.78, 0.82, 0.92];
/** the gate's own stone: the grey of the arch in the Overlook's bay */
const GATE_A: RGB = [0.62, 0.6, 0.68];
const GATE_B: RGB = [0.96, 0.94, 0.99];
const ROCK_A: RGB = [0.3, 0.31, 0.38];
const ROCK_B: RGB = [0.62, 0.64, 0.74];
const VERMILION: RGB = [1.0, 0.36, 0.2];
const DEEP: RGB = [0.7, 0.24, 0.14];
const FLAME: RGB = [0.94, 0.8, 0.54];
const ICE: RGB = [0.62, 0.82, 1.05];

const [FX, FZ] = at(FOOT[0], FOOT[1]);
const [WX, WZ] = (() => {
  const [x, z] = at(WAY[0], WAY[1]);
  const l = Math.hypot(x, z);
  return [x / l, z / l];
})();
const YAW = Math.atan2(WX, WZ);
/** A spot of the shrine, out in the world: x metres to the left of the lantern way, z along it from its foot. */
const out = (x: number, z: number): [number, number] => [FX + x * WZ + z * WX, FZ - x * WX + z * WZ];

/** The head of the road as a line in the world: the bench's end, the sweep, and a little way down the old line. */
function head(): [number, number][] {
  const a = at(ROAD_HEAD[0][0], ROAD_HEAD[0][1]);
  const b = at(ROAD_HEAD[1][0], ROAD_HEAD[1][1]);
  const c = at(DESCENT[2][0], DESCENT[2][1]);
  const l = Math.hypot(c[0] - b[0], c[1] - b[1]);
  return [a, b, [b[0] + ((c[0] - b[0]) / l) * 16, b[1] + ((c[1] - b[1]) / l) * 16]];
}

/** The plough's way round the yard, on the flat: [x, z] every couple of metres. It leaves the road
 *  where the sweep begins (coming up from the town it is heading straight for the yard there, down
 *  the line of the old road), swings out a little to the right, comes all the way round to the left,
 *  and runs back out onto the road the way it came. */
function turning(): [number, number][] {
  const [, j, down] = head();
  const u = [(down[0] - j[0]) / 16, (down[1] - j[1]) / 16];
  const pts: [number, number][] = [];
  let [x, z] = [j[0] + u[0] * 10.2, j[1] + u[1] * 10.2];
  // (a heading as a walker's yaw, in radians: 0 looks down -z, and it grows turning right)
  let yaw = Math.atan2(-u[0], u[1]);
  const straight = (len: number) => {
    const n = Math.round(len / 2.2);
    for (let i = 0; i < n; i++) {
      pts.push([x, z]);
      x += (Math.sin(yaw) * len) / n;
      z -= (Math.cos(yaw) * len) / n;
    }
  };
  const arc = (radius: number, turn: number) => {
    const n = Math.ceil((Math.abs(turn) * radius) / 2.1);
    const s = Math.sign(turn);
    for (let i = 0; i < n; i++) {
      pts.push([x, z]);
      const [cx, cz] = [x + s * radius * Math.cos(yaw), z + s * radius * Math.sin(yaw)];
      yaw += turn / n;
      [x, z] = [cx - s * radius * Math.cos(yaw), cz - s * radius * Math.sin(yaw)];
    }
  };
  straight(13.2);
  arc(TURN.lead, Math.PI / 4);
  arc(TURN.radius, -Math.PI * 1.5);
  arc(TURN.lead, Math.PI / 4);
  straight(13.2);
  pts.push([x, z]);
  return pts;
}

/** Cedars: behind the crag on the knoll, and down the far side of the lantern way. They are the same
 *  snow-laden trees as the rest of the mountain's, taller than most; none stands between the bend and
 *  the gate or its lanterns. (x left of the way, z along it, height.) */
const CEDARS: [number, number, number][] = [[4.6, 31.8, 14.8], [11.6, 27, 13], [-10.4, 27.5, 11], [13.6, 16.5, 10.5], [18.5, 10.5, 12], [-9.4, 22.6, 8]];
export function shrineCedars(land: (x: number, z: number) => number): Tree[] {
  return CEDARS.map(([lx, lz, h], i) => {
    const [x, z] = out(lx, lz);
    const k = 0.74 + hash2(i, 3, 41) * 0.14;
    return { x, z, y: land(x, z) - 0.3, h, w: 0.8 + hash2(i, 5, 41) * 0.2, rot: hash2(i, 7, 41) * 6.28, tint: [k, k, k * 1.02] };
  });
}

export function buildShrine(kit: ShrineKit): Shrine {
  const { stone, rock, wood, snow, flames, hull, land } = kit;
  const put = (b: Builder) => b.reset().translate(FX, 0, FZ).rotateY(YAW);
  const p3 = (x: number, y: number, z: number): V3 => {
    const [wx, wz] = out(x, z);
    return [wx, y, wz];
  };
  const ground = (x: number, z: number) => land(...out(x, z));
  /** a triangle of lying snow or packed ground, wound whichever way faces it up, textured by where it lies */
  const up = (b: Builder, a: V3, bb: V3, c: V3, ca: RGB, cb: RGB = ca, cc: RGB = ca, even = false) => {
    const uv = (p: V3): [number, number] => [p[0] * 0.22, p[2] * 0.22];
    // (`even`: lit as one level floor and not face by face. The yard is a fan of big triangles, none
    // quite in the plane of the next: lit each by its own tilt, they showed as a wheel of light and
    // dark wedges.)
    const n: [V3, V3, V3] | undefined = even ? [[0, 1, 0], [0, 1, 0], [0, 1, 0]] : undefined;
    if ((c[2] - bb[2]) * (a[0] - bb[0]) - (c[0] - bb[0]) * (a[2] - bb[2]) >= 0) b.tri(a, bb, c, uv(a), uv(bb), uv(c), ca, cb, cc, n);
    else b.tri(a, c, bb, uv(a), uv(c), uv(bb), ca, cc, cb, n);
  };
  const mix = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const lights: BakedLight[] = [];
  const fires: V3[] = [];

  /* ---- the lie of it: the way's level, the terrace's, the yard's ---- */

  const w0 = ground(0, 0) + 0.22;
  const w1 = Math.max(w0 - 0.1, ground(0, LEN), ground(HALF, LEN), ground(-HALF, LEN)) + 0.16;
  /** the way's surface (never under the land it is trodden into) */
  const wayAt = (x: number, z: number) => Math.max(lerp(w0, w1, clamp(z / LEN)), ground(x, z) + 0.12);
  // the terrace stands clear of the knoll's toe at every corner, and is two or three broad steps up
  const { half: TH, deep: TD } = TERRACE;
  const going = 0.42;
  let level = w1 + 0.54;
  for (const [x, z] of [[TH, 0], [-TH, 0], [TH, TD], [-TH, TD], [0, TD], [0, TD / 2]]) level = Math.max(level, ground(x, LEN + 1.26 + z) + 0.08);
  const steps = clamp(Math.round((level - w1) / 0.18), 2, 5);
  const zT = LEN + steps * going;
  const zB = zT + TD;
  const zG = zT + TERRACE.gate;

  // the yard is the road's own height beside the road (a kerb's depth under it, so that the two
  // never lie in one plane) then eases down to the turning place
  const road = head();
  const turnout = land(...at(29.73, 151.5)) + 0.22;
  const yardAt = (x: number, z: number) => {
    let near = { d: Infinity, x: 0, z: 0, sx: 0, sz: 0 };
    for (let i = 0; i < road.length - 1; i++) {
      const [a, b] = [road[i], road[i + 1]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
      const [qx, qz] = [a[0] + dx * k, a[1] + dz * k];
      const d = Math.hypot(x - qx, z - qz);
      const l = Math.hypot(dx, dz);
      if (d < near.d) near = { d, x: qx, z: qz, sx: (-dz / l) * 3.8, sz: (dx / l) * 3.8 };
    }
    // (the road's height there, worked out as road.ts works it out: clear of the land under its middle and under both its edges)
    const lift = roadLift(Math.hypot(near.x - road[0][0], near.z - road[0][1]));
    const ry = Math.max(heightAt(near.x, near.z) + lift, land(near.x, near.z) + 0.3, land(near.x + near.sx, near.z + near.sz) + 0.3, land(near.x - near.sx, near.z - near.sz) + 0.3) - 0.12;
    return Math.max(land(x, z) + 0.12, lerp(ry, turnout, smooth(6, 16, near.d)));
  };

  /* ---- the yard: packed snow, with banks of it round the open sides ---- */

  for (const piece of YARD) {
    const rim: { x: number; z: number; skirt: boolean }[] = [];
    piece.rim.forEach(([t, n], i) => {
      const [t1, n1] = piece.rim[(i + 1) % piece.rim.length];
      const parts = Math.ceil(Math.hypot(t1 - t, n1 - n) / 2.4);
      for (let k = 0; k < parts; k++) {
        const [x, z] = at(lerp(t, t1, k / parts), lerp(n, n1, k / parts));
        rim.push({ x, z, skirt: piece.skirt[i] });
      }
    });
    const [cx, cz] = at(piece.mid[0], piece.mid[1]);
    const RINGS = 3;
    const v = (i: number, j: number): V3 => {
      const q = rim[i % rim.length];
      const [x, z] = [lerp(cx, q.x, j / RINGS), lerp(cz, q.z, j / RINGS)];
      return [x, yardAt(x, z), z];
    };
    // (packed snow all over, paling a little toward its edge)
    const shade = (j: number) => mix(PACKED, BANK, (j / RINGS) ** 2 * 0.4);
    hull.add(
      snow,
      () => {
        snow.reset();
        for (let i = 0; i < rim.length; i++) {
          up(snow, v(i, 0), v(i, 1), v(i + 1, 1), shade(0), shade(1), shade(1), true);
          for (let j = 1; j < RINGS; j++) {
            up(snow, v(i, j), v(i, j + 1), v(i + 1, j + 1), shade(j), shade(j + 1), shade(j + 1), true);
            up(snow, v(i, j), v(i + 1, j + 1), v(i + 1, j), shade(j), shade(j + 1), shade(j), true);
          }
          if (!rim[i].skirt) continue;
          // the bank: down to the land, a couple of paces out
          const [a, b] = [v(i, RINGS), v(i + 1, RINGS)];
          let [nx, nz] = [b[2] - a[2], a[0] - b[0]];
          const l = Math.hypot(nx, nz) || 1;
          if (nx * ((a[0] + b[0]) / 2 - cx) + nz * ((a[2] + b[2]) / 2 - cz) < 0) [nx, nz] = [-nx, -nz];
          const foot = (q: V3): V3 => [q[0] + (nx / l) * 2.3, land(q[0] + (nx / l) * 2.3, q[2] + (nz / l) * 2.3) - 0.25, q[2] + (nz / l) * 2.3];
          up(snow, a, b, foot(b), BANK);
          up(snow, a, foot(b), foot(a), BANK);
        }
      },
      true,
      false,
    );
  }
  // the grit bin: a yellow box with a lid, by the road at the top of the yard, where the plough's crew can reach it
  {
    const [x, z] = at(41.6, 185.2);
    const y = yardAt(x, z);
    const yaw = Math.atan2(road[2][0] - road[1][0], road[2][1] - road[1][1]);
    hull.add(wood, () => wood.reset().translate(x, y - 0.05, z).rotateY(yaw).box(1.5, 0.85, 0.9, [0.8, 0.55, 0.14], [1.1, 0.8, 0.22], 0.8), false);
    wood.reset().translate(x, y + 0.8, z).rotateY(yaw).rotateX(-0.1).box(1.6, 0.1, 1.0, [0.6, 0.4, 0.1], [0.8, 0.56, 0.16], 0.8);
    snow.reset().translate(x, y + 0.9, z).rotateY(yaw).rotateX(-0.1).box(1.46, 0.1, 0.86, SNOW);
  }

  /* ---- the lantern way: trodden snow, flagstones showing through it ---- */

  const ROWS = 6;
  const row = (k: number) => [HALF, 0, -HALF].map((x) => p3(x, wayAt(x, (LEN * k) / ROWS), (LEN * k) / ROWS));
  const TROD: RGB = [0.62, 0.67, 0.82];
  hull.add(
    snow,
    () => {
      snow.reset();
      for (let k = 0; k < ROWS; k++) {
        const [a, b] = [row(k), row(k + 1)];
        for (const s of [0, 1]) {
          const [ca, cb]: RGB[] = s ? [TROD, BANK] : [BANK, TROD];
          up(snow, a[s], a[s + 1], b[s + 1], ca, cb, cb);
          up(snow, a[s], b[s + 1], b[s], ca, cb, ca);
        }
        // its edges go down to the land
        for (const [s, side] of [[0, 1], [2, -1]]) {
          const foot = (q: V3, z: number): V3 => p3(side * (HALF + 1.9), ground(side * (HALF + 1.9), z) - 0.2, z);
          const [z0, z1] = [(LEN * k) / ROWS, (LEN * (k + 1)) / ROWS];
          up(snow, a[s], b[s], foot(b[s], z1), BANK);
          up(snow, a[s], foot(b[s], z1), foot(a[s], z0), BANK);
        }
      }
    },
    true,
    false,
  );
  /** how high the way lies at a spot on it */
  const lie = (x: number, z: number) => {
    const k = clamp((z / LEN) * ROWS, 0, ROWS - 1e-6);
    const [a, b] = [row(Math.floor(k)), row(Math.floor(k) + 1)];
    const f = k - Math.floor(k);
    const e = x >= 0 ? 0 : 2;
    return lerp(lerp(a[1][1], b[1][1], f), lerp(a[e][1], b[e][1], f), Math.min(1, Math.abs(x) / HALF));
  };
  for (let i = 0; i < 8; i++) {
    const z = 0.9 + i * 1.42;
    const x = (hash2(i, 2, 77) - 0.5) * 0.3;
    put(stone).translate(x, lie(x, z) - 0.05, z).rotateY((hash2(i, 4, 77) - 0.5) * 0.24).box(1.5 + hash2(i, 6, 77) * 0.3, 0.11, 0.94, STONE_A, STONE_B, 0.7);
  }

  /** A stone lantern standing on (x, y, z): a foot, a shaft, a table, the fire box between four small
   *  posts, a roof with eaves, and snow on it. The fire is the lamp. */
  const lantern = (x: number, y: number, z: number, k = 1) => {
    const o = (b: Builder) => put(b).translate(x, y, z).scale(k);
    hull.add(stone, () => o(stone).box(0.66, 0.22, 0.66, STONE_A, STONE_B, 0.9), false);
    o(stone).translate(0, 0.22, 0).prism(0.19, 0.13, 0.94, 6, { color: STONE_A, colorTop: STONE_B, vRepeat: 2 });
    o(stone).translate(0, 1.16, 0).prism(0.42, 0.42, 0.09, 4, { color: STONE_B, colorTop: STONE_B, twist: 0.5, capTop: true, capBottom: true });
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o(stone).translate(sx * 0.19, 1.25, sz * 0.19).box(0.07, 0.34, 0.07, STONE_A, STONE_B);
    o(flames).translate(0, 1.26, 0).box(0.3, 0.32, 0.3, FLAME);
    o(stone).translate(0, 1.59, 0).prism(0.6, 0.1, 0.36, 4, { color: STONE_A, colorTop: STONE_B, twist: 0.5, capBottom: true });
    o(snow).translate(0, 1.74, 0).blob(0.24, { seed: 9 + x * 3 + z, jitter: 0.1, detail: 0, squash: [1.5, 0.5, 1.5], color: [0.92, 0.97, 1.08], colorTop: SNOW, uvScale: 2 });
    const f = p3(x, y + 1.42 * k, z);
    fires.push(f);
    lights.push({ pos: [f[0], f[1] + 0.1, f[2]], color: [0.65, 0.53, 0.34], range: 5.3 });
  };
  for (const z of [1.3, 10.8]) for (const x of [-2.75, 2.75]) lantern(x, lie(x, z) - 0.05, z);

  // one torii across the way: two red posts on stone feet, a tie beam, a lintel with its ends lifted, snow along the top
  {
    const z = 3.0;
    const y = lie(2, z);
    for (const s of [-1, 1]) {
      hull.add(stone, () => put(stone).translate(s * 2.0, y - 0.25, z).prism(0.34, 0.28, 0.5, 8, { color: STONE_A, colorTop: STONE_B, capTop: true }), false);
      hull.add(wood, () => put(wood).translate(s * 2.0, y + 0.1, z).rotateZ(s * 0.025).prism(0.21, 0.17, 4.5, 8, { color: DEEP, colorTop: VERMILION, uRepeat: 1, vRepeat: 3 }), false);
    }
    put(wood).translate(0, y + 3.5, z).box(5.2, 0.26, 0.2, DEEP, VERMILION);
    put(wood).translate(0, y + 3.76, z).box(0.3, 0.52, 0.16, DEEP, VERMILION);
    put(wood).translate(0, y + 4.28, z).box(5.4, 0.28, 0.32, DEEP, VERMILION);
    const dark: RGB = [0.16, 0.14, 0.16];
    const darkTop: RGB = [0.3, 0.26, 0.28];
    put(wood).translate(0, y + 4.56, z).box(3.6, 0.22, 0.46, dark, darkTop);
    put(snow).translate(0, y + 4.78, z).box(3.5, 0.13, 0.4, SNOW);
    for (const s of [-1, 1]) {
      // (the ends turn up about their inner top corner, and stand a finger proud, so that no two faces lie in one plane)
      put(wood).translate(s * 1.8, y + 4.78, z).rotateZ(s * 0.13).translate(s * 0.8, -0.22, 0).box(1.6, 0.22, 0.5, dark, darkTop);
      put(snow).translate(s * 1.8, y + 4.78, z).rotateZ(s * 0.13).translate(s * 0.8, 0, 0).box(1.5, 0.13, 0.42, SNOW);
    }
  }

  // a stone basin by the steps, frozen over, with snow heaped against it
  {
    const [x, z] = [4.9, 9.9];
    const y = ground(x, z) - 0.1;
    hull.add(stone, () => put(stone).translate(x, y, z).prism(0.82, 0.74, 0.62, 8, { color: STONE_A, colorTop: STONE_B, capTop: true, uRepeat: 4 }), false);
    put(snow).translate(x, y + 0.62, z).prism(0.6, 0.6, 0.03, 8, { color: ICE, colorTop: ICE, capTop: true });
    put(snow).translate(x + 0.8, y + 0.05, z - 0.3).blob(0.6, { seed: 12, jitter: 0.12, detail: 0, squash: [1.2, 0.55, 1], color: [0.92, 0.97, 1.08], colorTop: SNOW, uvScale: 1.4 });
  }

  /* ---- the steps and the terrace ---- */

  const rise = (level - w1) / steps;
  for (let i = 0; i < steps; i++) {
    const top = w1 + (i + 1) * rise;
    put(stone).translate(0, w1 - 0.5, LEN + (i + 0.5) * going).box(7.6, top - w1 + 0.5, going, STONE_A, STONE_B, 0.5);
    // (trodden bare in the middle: snow lies at the ends of each)
    for (const s of [-1, 1]) put(snow).translate(s * 2.9, top, LEN + (i + 0.5) * going + 0.02).box(1.7, 0.05, going - 0.1, SNOW);
  }
  // (What the feet find: one even slope laid over the steps from the edge of each to the edge of the
  // next, beginning a tread's depth in front of the first, and the top one level with the terrace.
  // It used to run under them from foot to head, and feet went up through the stone.)
  const ramp: V3[] = [p3(3.8, w1, LEN - going), p3(-3.8, w1, LEN - going), p3(-3.8, level, zT - going), p3(3.8, level, zT - going)];
  const rampTop: V3[] = [p3(3.8, level, zT - going), p3(-3.8, level, zT - going), p3(-3.8, level, zT + 0.05), p3(3.8, level, zT + 0.05)];
  hull.add(stone, () => put(stone).translate(0, w1 - 0.7, (zT + zB) / 2).box(TH * 2, level - w1 + 0.7, TD, STONE_A, STONE_B, 0.45));
  // snow lies along its sides and its back; the middle is swept
  for (const s of [-1, 1]) put(snow).translate(s * (TH - 1.0), level, (zT + zB) / 2 - 0.1).box(1.9, 0.05, TD - 0.5, [0.94, 0.99, 1.1]);
  put(snow).translate(0, level, zB - 0.7).box(TH * 2 - 3.9, 0.05, 1.2, [0.94, 0.99, 1.1]);

  /* ---- the gate's frame: two great posts and a lintel, weathered, a little out of true ---- */

  for (const s of [-1, 1]) {
    hull.add(stone, () => put(stone).translate(s * 4.05, level - 0.3, zG).rotateZ(-s * 0.014).prism(0.96, 0.82, 7.6, 4, { color: GATE_A, colorTop: GATE_B, twist: 0.5, uRepeat: 2, vRepeat: 3 }), false);
  }
  put(stone).translate(0.12, level + 7.1, zG).rotateZ(0.018).box(11.2, 1.2, 1.65, GATE_A, GATE_B, 0.22);
  put(snow).translate(0.12, level + 7.1, zG).rotateZ(0.018).translate(0, 1.2, 0).box(10.9, 0.18, 1.45, SNOW);
  // (a stump of a third post, and a block that came down long ago)
  hull.add(stone, () => put(stone).translate(5.95, level - 0.2, zG + 0.5).rotateZ(-0.05).prism(0.66, 0.54, 1.9, 4, { color: GATE_A, colorTop: GATE_B, twist: 0.5, capTop: true, uRepeat: 2 }), false);
  put(snow).translate(5.9, level + 1.68, zG + 0.5).blob(0.42, { seed: 21, jitter: 0.1, detail: 0, squash: [1.2, 0.45, 1.2], color: [0.92, 0.97, 1.08], colorTop: SNOW, uvScale: 2 });
  hull.add(stone, () => put(stone).translate(-5.7, level - 0.2, zG - 1.0).rotateY(0.5).rotateZ(0.42).box(0.95, 0.95, 2.0, GATE_A, GATE_B, 0.5), false);
  lights.push({ pos: p3(0, level + 3.2, zG - 1.7), color: [0.21, 0.37, 0.56], range: 10 }, { pos: p3(0, level + 3.6, zG + 2.2), color: [0.18, 0.31, 0.55], range: 11 });

  /* ---- the crag behind: living rock in a horseshoe, snow on its ledges and its heads ---- */

  /** One buttress of it: six-sided, stepped in at a ledge half-way up, drawn in to a blunt head. */
  const crag = (x: number, z: number, r: number, h: number, seed: number) => {
    const y0 = Math.min(ground(x, z), level) - 1.2;
    const lean = [(hash2(seed, 1, 5) - 0.5) * 0.9, (hash2(seed, 2, 5) - 0.5) * 0.9];
    const ring = (y: number, k: number, f: number): V3[] =>
      [0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2 + seed;
        const rr = r * k * (0.86 + hash2(seed, i, 9) * 0.3);
        return [x + Math.sin(a) * rr + lean[0] * f, y, z + Math.cos(a) * rr + lean[1] * f];
      });
    const top = level + h;
    const ledge = lerp(y0, top, 0.5 + hash2(seed, 3, 5) * 0.14);
    const rings = [ring(y0, 1, 0), ring(ledge, 0.95, 0.4), ring(ledge + 0.06, 0.72, 0.5), ring(top, 0.4, 1)];
    const cols = [ROCK_A, mix(ROCK_A, ROCK_B, 0.45), mix(ROCK_A, ROCK_B, 0.5), ROCK_B];
    const face = (b: Builder, lo: number, hi: number, ca: RGB, cb: RGB) => {
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        const [a, bb, c, d] = [rings[lo][i], rings[lo][j], rings[hi][j], rings[hi][i]];
        const uv = (q: V3, u: number): [number, number] => [u * r * 0.5, q[1] * 0.3];
        b.tri(p3(a[0], a[1], a[2]), p3(bb[0], bb[1], bb[2]), p3(c[0], c[1], c[2]), uv(a, i), uv(bb, i + 1), uv(c, i + 1), ca, ca, cb);
        b.tri(p3(a[0], a[1], a[2]), p3(c[0], c[1], c[2]), p3(d[0], d[1], d[2]), uv(a, i), uv(c, i + 1), uv(d, i), ca, cb, cb);
      }
    };
    hull.add(rock, () => {
      rock.reset();
      face(rock, 0, 1, cols[0], cols[1]);
      face(rock, 2, 3, cols[2], cols[3]);
    });
    // snow on the ledge, and on its head
    snow.reset();
    face(snow, 1, 2, [0.92, 0.97, 1.08], SNOW);
    const head = rings[3];
    const peak = p3(x + lean[0], top + 0.35, z + lean[1]);
    for (let i = 0; i < 6; i++) {
      const [a, b] = [head[i], head[(i + 1) % 6]];
      up(snow, p3(a[0], a[1], a[2]), p3(b[0], b[1], b[2]), peak, [0.92, 0.97, 1.08], [0.92, 0.97, 1.08], SNOW);
    }
  };
  const CRAGS: [number, number, number, number][] = [
    [-7.5, 2.5, 2.9, 6.3], [-3.8, 3.1, 3.1, 8.5], [0.3, 3.4, 3.3, 9.4], [4.3, 3.0, 3.1, 7.9], [7.9, 2.3, 2.8, 6.0],
    [9.3, -0.9, 2.5, 4.7], [9.5, -4.1, 2.0, 3.1], [-9.4, -1.2, 2.5, 5.0], [-9.6, -4.4, 2.0, 2.9],
  ];
  CRAGS.forEach(([x, dz, r, h], i) => crag(x, zB + dz, r, h, i * 1.7 + 0.4));

  /* ---- the plough's way round the yard ---- */

  const loop: P3[] = turning().map(([x, z]) => ({ x, y: yardAt(x, z), z }));
  // (Its track was once drawn: a band of darker snow three paces wide laid a finger above the yard,
  // round the loop and out across the road and the road's banks. Nobody took it for a track. It was a
  // road-coloured teardrop lying on the yard for no reason anybody could see, and it fought the banks
  // where it crossed them. The yard is packed snow all over, and the plough turns on that.)

  const [gx, gz] = out(0, zG);
  return {
    gate: { x: gx, y: level, z: gz, yaw: YAW + Math.PI, fx: -WX, fz: -WZ, width: LIGHT.width, height: LIGHT.height },
    flames: fires,
    lights,
    loop,
    floors: [ramp, rampTop],
  };
}
