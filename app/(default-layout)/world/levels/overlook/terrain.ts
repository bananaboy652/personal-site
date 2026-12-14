// The lie of the land. heightAt() is the single source of truth: the mesh is
// sampled from it, props are stood on it, and a walking player would be too.
//
// You stand in a notch at the top of a cliff. To the right a spur of rock
// carries the camp; to the left a wooded shoulder. Below, a valley floor runs
// down to the water; beyond that, open sea, islands, and far ranges.
import { finish } from '../../engine/approach';
import { BAY_LINE } from '../../engine/cable';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { type RGB, TAU, fbm, hash2, hex, lerp, mixRGB, noise2, ridged, rng, smooth } from '../../engine/math';

export const SEA = -50;
const CLIFF_RUN = 15;
const CLIFF_DROP = 27;

/** The lamp-lit trail on the valley floor, from the foot of the cliff to the pier. */
export const PATH: [number, number][] = [
  [-14, -36], [-21, -58], [-17, -86], [-7, -112], [3, -138], [9, -164], [12, -188], [13, -203],
];

/** The road down the valley as it is trodden (ways.ts lays it): from the foot of the stair, between the
 *  pines, onto the line of the trail, and down that to the pier. */
export const ROAD: [number, number][] = [[-15.3, -31], [-14.5, -33.8], [-15.3, -38.4], [-18.4, -44.8], [-20.7, -52], ...PATH.slice(1)];
/** A way along the foot of the cliff, from the foot of the stair to the rope that goes back up. It keeps
 *  out on the valley floor, a few strides clear of where the rock begins to climb, and turns in only at
 *  its end: it stops where the rope's end lies (the rope hangs at x = -1.5 and comes to the ground 14.7 m
 *  out from the lip: edge.ts). */
export const ROPE_WAY: [number, number][] = [[-14.2, -32.6], [-11.4, -30.9], [-8.4, -29.4], [-5.6, -27], [-3.4, -23.6], [-2.1, brinkZ(-1.5) - 17.7], [-1.5, brinkZ(-1.5) - 15.5]];
/** The same way as it was first trodden, half way up the foot of the cliff in its middle. What was
 *  scattered by rule with that line to keep clear of still keeps clear of it, so that redrawing the way
 *  has moved none of it. */
export const ROPE_WAY0: [number, number][] = [[-14.2, -32.6], [-11.2, -29.6], [-7.6, -26.2], [-4.4, -22.8], [-2.5, -20.2]];
/** A few yards of path at the head of the stair, toward the lantern, before it is only the field. */
export const TOP_WAY: [number, number][] = [[-13.15, -13.1], [-12.75, -11.9], [-12.0, -10.6], [-11.1, -9.3], [-10.3, -8.0], [-9.7, -6.4]];

/** z of the cliff edge for a given x. (The west flank of the spur was carried out
 *  the best part of a metre, to give the camp's fire some ledge to stand on.) */
export function brinkZ(x: number) {
  return brink(x, 0.3, 4.75);
}

/** The cliff edge as the land was first laid out. Everything that was scattered
 *  along the edge by rule (rocks, grass, pines) still goes by this line, so that
 *  moving the edge has moved none of it. */
export function brinkZ0(x: number) {
  return brink(x, 1.2, 5.5);
}

function brink(x: number, from: number, to: number) {
  const spur = smooth(from, to, x) * (1 - smooth(26, 44, x));
  const shoulder = smooth(-2.5, -8, x);
  return -3.4 - 14 * spur - 7.5 * shoulder + (noise2(x * 0.21, 3.7, 11) - 0.5) * 1.6;
}

/** Distance from the cliff edge to the waterline. */
export function shoreRun(x: number) {
  return 190 - 150 * smooth(14, 72, x) + 0.35 * Math.max(0, -x - 30);
}

function topHeight(x: number, z: number) {
  return (noise2(x * 0.3, z * 0.3, 2) - 0.5) * 0.25 + Math.max(0, z - 6) * 0.05 + smooth(-14, -60, x) * 5;
}

// A worn fork behind the fire. One arm joins the old truck track, the
// other climbs through the notch to the winding house.
export const UPPER_PATH: [number, number][] = [
  [1.5, -3], [-2, 1], [-6.5, 4.8], [-11, 11], [-16, 14], [-22, 16], [-25, 20],
  [-28, 26], [-34, 30], [-35, 34], [-33, 39], [-31.36, 44.64],
  [-32, 49.78], [-34.22, 50.53], [-36.94, 48.91],
];
export const MOTOR_PATH: [number, number][] = [
  [18, -3.2], [15, 0.8], [11, 3.2], [4, 4], [-1, 2.1], [-5.3, 4],
];

// East of the jetty, a low wooded arm shelters the mooring from
// the swell. Its last ribs continue out under the sea. The old shore
// behind it is still the reference for the piles and the approach.
function coast(x: number, z: number, y: number) {
  if (x < 49 || z > 63 || z < -590) return y;
  const lip = smooth(49, 79, x) * smooth(-43, -22, z) * (1 - smooth(-4, 21, z));
  if (lip > 0) {
    const b = noise2(x * 0.104, z * 0.051, 193);
    const k = noise2(x * 0.034, z * 0.081, 874);
    y += (b * 11 + k * 18 - 13.4) * lip;
  }
  if (x < 113 || x > 1800) return y;
  const tail = smooth(113, 158, x) * (1 - smooth(197, 246, x));
  const p = Math.min(1, Math.max(0, (-z - 28) / 143));
  const cut = Math.abs(x - 148 - p * (43 - 21 * p) - 5 * Math.sin(0.09 * z));
  const point = (1 - smooth(9 + (1 - p) * 14, 31 + (1 - p) * 22, cut)) * (1 - smooth(0.79, 1, p));
  const c = fbm(x / 37, z / 45, 31, 3);
  const rib = point * (1 - smooth(0.48, 1, p) * 0.46);
  const toe = (1 - smooth(9, 57, z)) * smooth(-176, -143, z);
  if (rib > 0) {
    const level = SEA - 7 + rib * (11 + 34 * c + 10 * tail) * smooth(113, 128, x);
    y = Math.max(y, level * toe + y * (1 - toe));
  }
  // Distant ravines meet the water at different depths. The land
  // still runs well past them, wherever one takes the plane.
  if (x > 217) {
    const n = ridged(x / 142, z / 164, 301, 4);
    const reach = smooth(217, 370, x) * smooth(-555, -398, z) * (1 - smooth(1360, 1800, x));
    const d = smooth(-321, 9, z + c * 124 + 66 * Math.sin(x * 0.03));
    y = Math.max(y, SEA - 15 + d * reach * (41 + n * 64) * (1 - smooth(17, 63, z)));
  }
  return y;
}

export function heightAt(x: number, z: number) {
  let y = coast(x, z, heightWith(x, z, brinkZ));
  // Let the mantle of rock run below the tide before the last ring.
  const r2 = x * x + z * z;
  if (r2 > 4640 * 4640) return lerp(y, SEA - 14, smooth(4640, 5110, Math.sqrt(r2)));
  if (z < 5) return y;
  // Ice rounded the back of the hill, leaving a pair of long rock ribs
  // and a shallow hanging valley between them. The line climbs the gap.
  const along = BAY_LINE.along(x, z);
  const across = BAY_LINE.across(x, z);
  const roll = fbm(x * 0.011, z * 0.011, 733, 3);
  const flank = Math.abs(across - 15 * Math.sin(along * 0.015));
  const rib = smooth(5, 81, flank) * (1 - smooth(160, 435, flank));
  const high = smooth(-12, 249, along) * 49 + smooth(191, 520, along) * 25;
  const gully = -15 * smooth(0, 99, along) * (1 - smooth(135, 250, along)) * (1 - rib);
  const cliff = ridged(x * 0.005, z * 0.006, 21, 3);
  const ridges = (high + gully + (roll - 0.41) * 33 + rib * (21 + 82 * cliff))
    * smooth(19, 147, z) * (1 - smooth(398, 990, z));
  y += ridges;
  if (z < 62 && x > -82 && x < 84) {
    // Close to camp a break in the stone leads the eye to the ropeway.
    const field = 1 - smooth(43, 62, z);
    const scar = (Math.sin(0.108 * x + 0.056 * z) + 1) * 1.51 + 1.55 * noise2(x * 0.051, z * 0.063, 110);
    const keep = smooth(2, 11, distTo(UPPER_PATH, x, z)) * smooth(8, 24, Math.abs(x - 43));
    const apron = smooth(7, 28, z) * field * (1 - smooth(58, 82, Math.abs(x)));
    y += apron * keep * scar;
  }
  // Feather the station cut into the unchanged ground around the fire.
  return lerp(y, BAY_LINE.grading(x, z, y), smooth(5, 14, z));
}

/** The land as it was first laid out (see brinkZ0). */
export function heightAt0(x: number, z: number) {
  return heightWith(x, z, brinkZ0);
}

function heightWith(x: number, z: number, edge: (x: number) => number) {
  const bz = edge(x);
  const e = bz - z;
  const detail = fbm(x * 0.045, z * 0.045, 5, 4) - 0.5;
  let y: number;
  if (e <= 0) {
    y = topHeight(x, z) + detail * 0.3;
  } else {
    const top = topHeight(x, bz);
    const run = shoreRun(x);
    if (e < CLIFF_RUN) {
      const t = e / CLIFF_RUN;
      y = top - (top + CLIFF_DROP) * t * t * (3 - 2 * t) + detail * lerp(0.3, 3, smooth(0, 4, e));
    } else if (e < run) {
      const t = (e - CLIFF_RUN) / (run - CLIFF_RUN);
      y = -CLIFF_DROP - (-SEA - CLIFF_DROP) * Math.pow(t, 0.9) + detail * lerp(3, 1.2, smooth(CLIFF_RUN, 70, e)) * (1 - smooth(0.8, 1, t));
    } else {
      y = Math.max(SEA - 9, SEA - (e - run) * 0.09);
    }
  }
  // Far land: only worth working out a long way from the camera.
  const r = Math.hypot(x, z);
  if (r > 380) {
    const az = (Math.atan2(x, -z) * 180) / Math.PI;
    const head = smooth(-8, -22, az) * (1 - smooth(-66, -80, az)) * smooth(400, 520, r) * (1 - smooth(780, 920, r));
    if (head > 0) y = Math.max(y, SEA - 6 + head * (24 + 44 * fbm(x * 0.006, z * 0.006, 31, 3)));
    const range = (1 - smooth(-17, -5, az)) * smooth(1500, 2300, r) * (1 - smooth(4400, 5200, r));
    if (range > 0) y = Math.max(y, SEA - 8 + range * (120 + 560 * ridged(x * 0.0012, z * 0.0012, 7, 4)));
    const cape = smooth(25, 35, az) * (1 - smooth(70, 80, az)) * smooth(1300, 1700, r) * (1 - smooth(2700, 3400, r));
    if (cape > 0) y = Math.max(y, SEA - 6 + cape * (26 + 160 * fbm(x * 0.002, z * 0.002, 41, 3)));
  }
  return y;
}

function distTo(line: [number, number][], x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** How far a spot is from the nearest of the ways down in the valley: the trail, the road, the way to the rope. */
function distToPath(x: number, z: number) {
  return Math.min(distTo(PATH, x, z), distTo(ROAD.slice(0, 6), x, z), distTo(ROPE_WAY, x, z));
}

/** What the land is made of at a spot, for whoever is walking or driving over it. (The same rules as
 *  the colours it is painted with, below.) `fire` is where the camp's fire is. */
export function groundAt(x: number, z: number, fire: [number, number]): 'sand' | 'rock' | 'dirt' | 'grass' | 'water' {
  const y = heightAt(x, z);
  if (y < SEA - 0.25) return 'water';
  if (y < SEA + 1.8) return 'sand';
  const d = 0.7;
  const sx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
  const sz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
  if (1 - 1 / Math.sqrt(1 + sx * sx + sz * sz) > 0.3) return 'rock';
  const r = Math.hypot(x, z);
  if (Math.hypot(x - fire[0], z - fire[1]) < 2.6) return 'dirt';
  if (r > 20 && r < 260 && distToPath(x, z) < 1.7) return 'dirt';
  if (z > -4 && z < 52 && Math.min(distTo(UPPER_PATH, x, z), distTo(MOTOR_PATH, x, z)) < 1.07) return 'dirt';
  if (distTo(TOP_WAY, x, z) < 0.8) return 'dirt';
  return 'grass';
}

const C = {
  grassA: hex('#566046'),
  grassB: hex('#3f5140'),
  grassDry: hex('#6f6b4b'),
  rock: hex('#6b6668'),
  rockDark: hex('#4c484b'),
  dirt: hex('#7a6753'),
  sand: hex('#8a7a66'),
  seabed: hex('#2a3140'),
  forest: hex('#34453a'),
  farRock: hex('#585468'),
  snow: hex('#d4cfe0'),
};

/** Ground colour for a point, before lighting. slope: 0 flat, 1 vertical. */
export function biome(x: number, z: number, y: number, slope: number, r: number, campFire: [number, number]): RGB {
  if (y < SEA - 0.4) return C.seabed;
  const n = fbm(x * 0.08, z * 0.08, 61, 3);
  if (r > 1500 && y > SEA + 30) {
    const snow = smooth(SEA + 330, SEA + 430, y + (n - 0.5) * 160) * (1 - smooth(0.5, 0.75, slope));
    return mixRGB(mixRGB(C.farRock, C.rockDark, n), C.snow, snow);
  }
  if (z > 44 && y > 24) {
    const snow = smooth(41, 73, y + (n - 0.5) * 18) * (1 - smooth(0.18, 0.51, slope));
    const turf = mixRGB(C.grassB, C.rockDark, smooth(0.08, 0.33, slope));
    return mixRGB(turf, C.snow, snow);
  }
  if (y < SEA + 1.8) return mixRGB(C.sand, C.rockDark, smooth(0.3, 0.6, slope));
  if (slope > 0.42) return mixRGB(C.rock, C.rockDark, n);
  if (r > 380) return mixRGB(C.forest, C.grassB, n);
  let c = mixRGB(mixRGB(C.grassA, C.grassB, smooth(0.35, 0.65, n)), C.grassDry, smooth(0.6, 0.8, fbm(x * 0.3, z * 0.3, 71, 2)) * 0.6);
  c = mixRGB(c, C.rock, smooth(0.26, 0.42, slope));
  const fire = Math.hypot(x - campFire[0], z - campFire[1]);
  c = mixRGB(c, C.dirt, (1 - smooth(1.2, 3.4, fire)) * 0.9);
  if (r > 20 && r < 260) c = mixRGB(c, C.dirt, (1 - smooth(0.8, 2.6, distToPath(x, z))) * 0.85);
  return c;
}

/** The land's sheet (buildTerrain, below): how many spokes it has, and how far out each of its rings is. */
const LAND_SPOKES = 192;
const LAND_RINGS: number[] = [];
for (let r = 1; r < 5800; r *= 1.085) LAND_RINGS.push(r);
/** the corners of the sheet that have been asked about: where each is, and the colour it is drawn with */
const landCorners = new Map<number, [number, number, number, number, number]>();

/** One corner of the land's sheet, as buildTerrain makes it: [x, z, r, g, b]. */
function landCorner(i: number, a: number, campFire: [number, number]) {
  const key = i * LAND_SPOKES + a;
  let c = landCorners.get(key);
  if (!c) {
    const ang = ((a + (hash2(i, a, 3) - 0.5) * 0.6) / LAND_SPOKES) * TAU;
    const r = LAND_RINGS[i] * (1 + (hash2(i, a, 4) - 0.5) * 0.05);
    const x = Math.sin(ang) * r;
    const z = -Math.cos(ang) * r;
    const d = Math.max(0.4, LAND_RINGS[i] * 0.04);
    const sx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
    const sz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    const col = biome(x, z, heightAt(x, z), 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz), LAND_RINGS[i], campFire);
    const j = 1.22 * (0.88 + 0.24 * hash2(i, a, 5));
    c = [x, z, col[0] * j, col[1] * j, col[2] * j];
    landCorners.set(key, c);
  }
  return c;
}

/** The colour of the land as it is drawn at a spot (before its texture): what the three corners of
 *  whichever triangle of the sheet the spot is on were given, shared out between them. Out on the
 *  beaches those corners are metres apart, some of them under water, and this is nothing like the
 *  colour biome() works out for the spot itself. Whatever is laid on the land and has to fade into it
 *  at its edges goes by this, and so has no edge. */
export function landColour(x: number, z: number, campFire: [number, number]): RGB {
  const r = Math.hypot(x, z);
  let ang = Math.atan2(x, -z);
  if (ang < 0) ang += TAU;
  const i0 = Math.floor(Math.log(Math.max(r, 1)) / Math.log(1.085));
  const a0 = Math.floor((ang / TAU) * LAND_SPOKES);
  // (the corners are not quite on their rings and spokes: the spot may be in a piece next to the one it would be in if they were)
  for (const di of [0, -1, 1]) {
    const i = i0 + di;
    if (i < 0 || i > LAND_RINGS.length - 2) continue;
    for (const da of [0, -1, 1]) {
      const a = (a0 + da + LAND_SPOKES) % LAND_SPOKES;
      const b = (a + 1) % LAND_SPOKES;
      const [v00, v01, v10, v11] = [landCorner(i, a, campFire), landCorner(i, b, campFire), landCorner(i + 1, a, campFire), landCorner(i + 1, b, campFire)];
      for (const [p, q, s] of (i + a) & 1 ? [[v00, v01, v11], [v00, v11, v10]] : [[v00, v01, v10], [v01, v11, v10]]) {
        const d = (q[1] - s[1]) * (p[0] - s[0]) + (s[0] - q[0]) * (p[1] - s[1]);
        if (d === 0) continue;
        const u = ((q[1] - s[1]) * (x - s[0]) + (s[0] - q[0]) * (z - s[1])) / d;
        const v = ((s[1] - p[1]) * (x - s[0]) + (p[0] - s[0]) * (z - s[1])) / d;
        const w = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
        return [u * p[2] + v * q[2] + w * s[2], u * p[3] + v * q[3] + w * s[3], u * p[4] + v * q[4] + w * s[4]];
      }
    }
  }
  // (at the very middle of the sheet, where it is a fan: the colour of the spot itself)
  const d = Math.max(0.4, r * 0.04);
  const sx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
  const sz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
  const c = biome(x, z, heightAt(x, z), 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz), r, campFire);
  return [c[0] * 1.22, c[1] * 1.22, c[2] * 1.22];
}

/** The terrain mesh: rings of vertices spreading from the viewpoint, so there
 *  is detail underfoot and big simple shapes on the horizon. */
export function buildTerrain(campFire: [number, number]): BufferGeometry {
  return finish(terrainStrips(campFire));
}

export function* terrainStrips(campFire: [number, number]): Generator<void, BufferGeometry> {
  const NA = 192;
  const radii: number[] = [];
  for (let r = 1; r < 5800; r *= 1.085) radii.push(r);
  const NR = radii.length;
  const px = new Float32Array(NR * NA);
  const py = new Float32Array(NR * NA);
  const pz = new Float32Array(NR * NA);
  const col: RGB[] = new Array(NR * NA);
  for (let i = 0; i < NR; i++) {
    if (i % 5 === 0) yield;
    for (let a = 0; a < NA; a++) {
      const ang = ((a + (hash2(i, a, 3) - 0.5) * 0.6) / NA) * TAU;
      const r = radii[i] * (1 + (hash2(i, a, 4) - 0.5) * 0.05);
      const k = i * NA + a;
      px[k] = Math.sin(ang) * r;
      pz[k] = -Math.cos(ang) * r;
      py[k] = heightAt(px[k], pz[k]);
    }
  }
  for (let i = 0; i < NR; i++) {
    if (i % 5 === 0) yield;
    for (let a = 0; a < NA; a++) {
      const k = i * NA + a;
      const x = px[k];
      const z = pz[k];
      const d = Math.max(0.4, radii[i] * 0.04);
      const sx = (heightAt(x + d, z) - heightAt(x - d, z)) / (2 * d);
      const sz = (heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
      const slope = 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz);
      const c = biome(x, z, py[k], slope, radii[i], campFire);
      const j = 1.22 * (0.88 + 0.24 * hash2(i, a, 5));       // the ground texture averages about 0.8
      col[k] = [c[0] * j, c[1] * j, c[2] * j];
    }
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const cols: number[] = [];
  const US = 0.22;
  let steep = false;
  const put = (k: number) => {
    pos.push(px[k], py[k], pz[k]);
    if (steep) uv.push((px[k] + pz[k]) * US, py[k] * US);
    else uv.push(px[k] * US, pz[k] * US);
    cols.push(col[k][0], col[k][1], col[k][2]);
  };
  // A cliff face mapped from above would smear each texel down its whole
  // height, so steep triangles are mapped from the side instead.
  const tri = (a: number, b: number, c: number) => {
    const ux = px[b] - px[a], uy = py[b] - py[a], uz = pz[b] - pz[a];
    const vx = px[c] - px[a], vy = py[c] - py[a], vz = pz[c] - pz[a];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    steep = Math.abs(ny) < 0.62 * Math.hypot(nx, ny, nz);
    put(a); put(b); put(c);
  };
  const y0 = heightAt(0, 0);
  const c0 = biome(0, 0, y0, 0, 0, campFire);
  for (let a = 0; a < NA; a++) {
    pos.push(0, y0, 0);
    uv.push(0, 0);
    cols.push(c0[0], c0[1], c0[2]);
    put((a + 1) % NA);
    put(a);
  }
  for (let i = 0; i < NR - 1; i++) {
    if (i % 5 === 0) yield;
    for (let a = 0; a < NA; a++) {
      const b = (a + 1) % NA;
      const v00 = i * NA + a;
      const v01 = i * NA + b;
      const v10 = (i + 1) * NA + a;
      const v11 = (i + 1) * NA + b;
      if ((i + a) & 1) {
        tri(v00, v01, v11);
        tri(v00, v11, v10);
      } else {
        tri(v00, v01, v10);
        tri(v01, v11, v10);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();          // not indexed, so every triangle gets its own flat normal
  g.computeBoundingSphere();
  return g;
}

/** The sea's sheet: how many spokes it has, and how far out each of its rings is. */
const SEA_SPOKES = 96;
const SEA_RINGS: number[] = [0];
for (let r = 24; r < 34000; r *= 1.13) SEA_RINGS.push(r);

/** The sea: a flat fan of rings; the waves are made in the shader. */
export function buildSea(): BufferGeometry {
  const NA = SEA_SPOKES;
  const radii = SEA_RINGS;
  const pos: number[] = [];
  const at = (i: number, a: number) => {
    const ang = (a / NA) * TAU;
    pos.push(Math.sin(ang) * radii[i], SEA, -Math.cos(ang) * radii[i]);
  };
  for (let i = 0; i < radii.length - 1; i++) {
    for (let a = 0; a < NA; a++) {
      at(i, a); at(i, a + 1); at(i + 1, a + 1);
      at(i, a); at(i + 1, a + 1); at(i + 1, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

/** Which triangle of the sea's sheet a place is over, and how much of each of its corners the place is:
 *  nine numbers written to `out`, the x, the z and the share of each corner. The swell is worked out at
 *  the corners and the sheet is drawn flat between them, and out in the bay they are tens of metres
 *  apart: anything that is to sit in the water as it is drawn has to do the same sum (see Overlook.seaAt). */
export function seaCorners(x: number, z: number, out: number[]): number[] {
  const R = SEA_RINGS;
  const step = TAU / SEA_SPOKES;
  let ang = Math.atan2(x, -z);
  if (ang < 0) ang += TAU;
  const a = Math.min(SEA_SPOKES - 1, Math.floor(ang / step));
  // (each ring is drawn as straight pieces from spoke to spoke: this is how far out the place is, measured along those)
  const r = (Math.hypot(x, z) * Math.cos(ang - (a + 0.5) * step)) / Math.cos(step / 2);
  let i = 0;
  while (i < R.length - 2 && R[i + 1] <= r) i++;
  const [s0, c0, s1, c1] = [Math.sin(a * step), -Math.cos(a * step), Math.sin((a + 1) * step), -Math.cos((a + 1) * step)];
  // The four corners of the piece between those two spokes and those two rings, as buildSea makes them.
  // It is drawn as two triangles that share its inner corner on the first spoke (a): one with both
  // outer corners (c, d), one with the other inner corner and the outer corner beyond it (b, c).
  const ax = s0 * R[i], az = c0 * R[i];
  const bx = s1 * R[i], bz = c1 * R[i];
  const cx = s1 * R[i + 1], cz = c1 * R[i + 1];
  const dx = s0 * R[i + 1], dz = c0 * R[i + 1];
  /** the triangle a, p, q and the place's share of each of its corners, written to `to`; answers with
   *  the least of those shares (below nothing, the place is outside that triangle) */
  const shares = (px: number, pz: number, qx: number, qz: number, to: number[]) => {
    const d = (pz - qz) * (ax - qx) + (qx - px) * (az - qz);
    if (Math.abs(d) < 1e-9) return -Infinity;
    const wa = ((pz - qz) * (x - qx) + (qx - px) * (z - qz)) / d;
    const wp = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d;
    const wq = 1 - wa - wp;
    to[0] = ax; to[1] = az; to[2] = wa;
    to[3] = px; to[4] = pz; to[5] = wp;
    to[6] = qx; to[7] = qz; to[8] = wq;
    return Math.min(wa, wp, wq);
  };
  // (whichever of the two it is in; or, on the line between them, whichever it is less far out of)
  if (shares(cx, cz, dx, dz, out) < shares(bx, bz, cx, cz, OTHER)) for (let k = 0; k < 9; k++) out[k] = OTHER[k];
  return out;
}
const OTHER: number[] = [];

const heightNow = heightAt;

export interface Tree {
  x: number;
  y: number;
  z: number;
  h: number;
  w: number;
  rot: number;
  tint: RGB;
}

/** Where the pines stand: a few placed by hand to frame the view, the rest
 *  scattered by rule. */
export function plantPines(): Tree[] {
  const r = rng(2024);
  const out: Tree[] = [];
  // (where they stand is decided on the land as it was first laid out, so the forest is the one it always was)
  const heightAt = heightAt0;
  const brinkZ = brinkZ0;
  const add = (x: number, z: number, h: number) => {
    const k = 0.78 + r() * 0.3;
    out.push({ x, z, y: heightNow(x, z) - 0.25, h, w: 0.85 + r() * 0.35, rot: r() * TAU, tint: [k * (0.95 + r() * 0.1), k, k * (0.95 + r() * 0.12)] });
  };
  // the left shoulder and the back of the spur: the frame around the view
  const framing: [number, number, number][] = [
    [-9.5, -9.8, 16], [-13, -6.5, 21], [-12.4, -13.6, 0], [-17.5, -10, 18], [-16, -2, 23], [-22, -6, 17],
    [-26, -12, 15], [-30, -3, 21], [-21, -15, 0],
    [13.6, -13.2, 16], [19, -9.5, 19], [22, -14, 13], [16, -16.2, 10], [26, -8, 17], [31, -12, 13],
  ];
  // (Two of them, no height given, are no longer there: they stood out on the face of the cliff by the
  // stair, one across the head of it and one with its boughs in the way of whoever was climbing. Their
  // share of the dice is still thrown, so that every other tree is the one it was.)
  for (const [x, z, h] of framing) {
    if (h) add(x, z, h);
    else for (let i = 0; i < 5; i++) r();
  }
  const tryAdd = (x: number, z: number, h: number, minY: number) => {
    const y = heightAt(x, z);
    if (y < minY) return;
    const d = 1.5;
    const slope = Math.hypot(heightAt(x + d, z) - heightAt(x - d, z), heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    if (slope > 0.7) return;
    add(x, z, h);
  };
  // the valley floor
  for (let i = 0; i < 900; i++) {
    const x = -230 + r() * 300;
    const z = -30 - r() * 190;
    const e = brinkZ(x) - z;
    if (e < 17 || e > shoreRun(x) - 9) continue;
    if (fbm(x * 0.02, z * 0.02, 13, 2) < 0.4 + r() * 0.12) continue;
    let near = false;
    for (const [px, pz] of PATH) if (Math.hypot(x - px, z - pz) < 7) near = true;
    if (near) continue;
    tryAdd(x, z, 9 + r() * 9, SEA + 2);
  }
  // the top, off to the left and behind
  for (let i = 0; i < 260; i++) {
    const x = -24 - r() * 240;
    const z = 30 - r() * 110;
    if (z > brinkZ(x) + 2) tryAdd(x, z, 12 + r() * 12, -5);
  }
  for (let i = 0; i < 70; i++) {
    const x = 30 + r() * 200;
    const z = 40 - r() * 46;
    if (z > brinkZ(x) + 2) tryAdd(x, z, 12 + r() * 10, -5);
  }
  // the far headland: little saw-teeth along its skyline
  for (let i = 0; i < 420; i++) {
    const az = (-(9 + r() * 60) * Math.PI) / 180;
    const d = 420 + r() * 460;
    const x = Math.sin(az) * d;
    const z = -Math.cos(az) * d;
    tryAdd(x, z, 13 + r() * 9, SEA + 6);
  }
  // Spruce in the lee of the scarp. Less and less of it as the
  // cable climbs. Never give the landing view a new foreground tree.
  const p = rng(741);
  for (let i = 0; i < 1130; i++) {
    const x = i < 260 ? p() * 126 - 85 : p() * 452 - 320;
    const z = i < 260 ? p() * 69 + 9 : p() * 353 + 39;
    if (BAY_LINE.clear(x, z) || z < 42 && x > 17) continue;
    if (z < 57 && (distTo(UPPER_PATH, x, z) < 3.7 || distTo(MOTOR_PATH, x, z) < 4.2)) continue;
    if (z < 21 && x > -11 || z < 30 && Math.abs(x + z) < 6) continue;
    const y = heightNow(x, z);
    if (y > 81 || noise2(x * 0.03, z * 0.03, 541) < 0.12 + 0.41 * p()) continue;
    if (z < 71 && out.some((t) => Math.abs(t.x - x) < 3 && Math.abs(t.z - z) < 3)) continue;
    add(x, z, (7 + 13 * p()) * (1 - smooth(31, 92, y) * 0.58));
  }

  // Stunted spruce clinging to the ridge above the floatplane cove.
  const east = rng(376);
  for (let i = 0; i < 567; i++) {
    const x = i < 248 ? 66 + east() * 160 : 165 + east() * 780;
    const z = i < 248 ? 2 - east() * 157 : 29 - east() * 296;
    const y = heightNow(x, z);
    if (y < SEA + 5.6 || (x < 115 && z < -32)) continue;
    const rise = Math.hypot(heightNow(x + 2, z) - heightNow(x - 2, z), heightNow(x, z + 2) - heightNow(x, z - 2));
    if (rise > 4.86 || noise2(x * 0.049, z * 0.051, 561) < 0.32) continue;
    add(x, z, 5.1 + 6.76 * east());
  }

  // No pine stands in the road, or in the way to the rope. (They were all planted first and these taken
  // out afterwards, so that every other tree is the one it was. None of them is one of the first few,
  // placed by hand, which the camp's view is framed by.)
  const byHand = framing.filter((f) => f[2]).length;
  return out.filter((t, i) => i < byHand || !BAY_LINE.clear(t.x, t.z) &&
    (t.z < -5 || t.z > 57 || Math.min(distTo(UPPER_PATH, t.x, t.z), distTo(MOTOR_PATH, t.x, t.z)) > 3.25) &&
    Math.min(distTo(ROAD, t.x, t.z), distTo(ROPE_WAY, t.x, t.z), distTo(ROPE_WAY0, t.x, t.z)) > 2.4);
}
