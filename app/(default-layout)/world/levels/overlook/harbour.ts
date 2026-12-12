// The lower road was for bringing boats up, once. A net loft, a row of old
// fog whistles on a common wind chest, and the light vessel they came off.
import { type BufferAttribute, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { type RGB, TAU, lerp } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { makeTexture } from '../../engine/textures';
import { AMBER, BRASS, ICE, INK, IRON, MILK, type Works, beam } from '../../engine/works';
import type { Ctx } from './explore';
import { SEA, heightAt } from './terrain';
import { laid, layWay } from './ways';

export const HAUL: [number, number][] = [
  [-46, -140], [-50, -146], [-51, -155], [-47, -164], [-42, -173], [-42, -184], [-42, -201],
];
export const FOOTPATH: [number, number][] = [[-30, -183], [-35, -183.6], [-39, -185.4], [-42, -186]];
export const CORK: RGB = [1.38, 0.48, 0.15];
export const PATINA: RGB = [0.2, 0.53, 0.5];
export const OAK: RGB = [1.09, 1.02, 0.94];
const TAR: RGB = [0.47, 0.42, 0.45];
const OXBLOOD: RGB = [0.78, 0.19, 0.13];
const CHEST = SEA + 1.19;
export const TREAD = { x: -38.7, y: CHEST, z: -216.8, width: 2.55 };
export const WHEEL = new Vector3(-40.3, CHEST + 1.08, -218.1);
const PIPES = [0, 5, 7, 10, 12, 14];
export const SHIP = { x: 168, z: -966 };
export const LANYARD = new Vector3(SHIP.x - 0.74, SEA + 4.14, SHIP.z - 3.57);

export function cordage() {
  return makeTexture(32, 32, (x, y) => {
    const u = (x + y) % 16, v = (32 + x - y) % 16;
    if (u < 3 && v < 3) return [1, 0.98, 0.8, 1];
    const k = Math.min(u, v);
    const a = k === 0 ? 1 : k < 3 ? 0.6 : 0;
    return [a, a, a, a ? 1 : 0];
  });
}

function light(w: Works, x: number, y: number, z: number, tint = AMBER, k = 1) {
  w.trim.reset().translate(x, y + 0.11 * k, z).prism(0.32 * k, 0.11 * k, 0.18 * k, 6, { color: IRON, capTop: true });
  w.glass.reset().translate(x, y - 0.16 * k, z).prism(0.15 * k, 0.15 * k, 0.28 * k, 6, { color: tint, capBottom: true });
  w.lamp([x, y, z], 1.25 * k, tint, 6 * k);
}

function piles(w: Works, x: number, z: number, top: number, below = 4) {
  w.timber.reset().translate(x, SEA - below, z).prism(0.24, 0.2, top - SEA + below, 6, { color: TAR, colorTop: OAK, capTop: true, vRepeat: 2 });
  w.trim.reset().translate(x, top - 0.25, z).prism(0.22, 0.22, 0.14, 6, { color: IRON });
}

function dryingRack(w: Works, twine: ShaderMaterial, x: number, z: number, high: number, width: number) {
  const b = new Builder();
  const hang = (t: number, up: number): V3 => {
    const sag = Math.sin(t * Math.PI);
    return [x + sag * (0.75 - up * 0.6), high - (1 - up) * 2.2 - sag * (0.6 + up * 0.23), z + t * width];
  };
  for (let i = 0; i < 10; i++) {
    const a = i / 10, d = (i + 1) / 10;
    b.quad(hang(a, 0), hang(d, 0), hang(d, 1), hang(a, 1), [a * 6, 0, d * 6, 3], IRON, IRON, PATINA, PATINA);
    beam(w.trim, hang(a, 1), hang(d, 1), 0.047, BRASS);
    w.trim.reset().translate(...hang(a + 0.05, 1)).rotateX(1.57).translate(0, -0.09, 0)
      .prism(0.09, 0.09, 0.18, 5, { color: i % 3 ? CORK : MILK, capTop: true, capBottom: true });
  }
  w.root.add(new Mesh(b.build(), twine));
}

/** The short side shelters the upturned hull. Leave a truck's width open, straight through to the water. */
function loft(w: Works, twine: ShaderMaterial, boards: number[][], c: Ctx) {
  const { timber: wood, steel, trim } = w;
  const land = (x: number, z: number) => w.solid.floor(x, z, heightAt(x, z) + 0.4);
  const dirt = new Builder();
  const fire: [number, number] = [c.fire.x, c.fire.z];
  layWay(dirt, HAUL, { ground: land, fire, half: 1.52, seed: 44, wear: 0.87, fadeIn: 4, fadeOut: 3 });
  layWay(dirt, FOOTPATH, { ground: land, fire, half: 0.46, seed: 121, wear: 0.69, fadeIn: 1.5, fadeOut: 1.7 });
  w.root.add(new Mesh(dirt.build(), laid(psxMaterial(w.e.shared, { map: w.tex.ground, twoSided: true, vertexColors: true }), 3.5)));

  // A gate for hauling the spar out of a hull, where the pines end.
  for (const side of [-1, 1]) {
    const x = -42 + 3.5 * side;
    const y = land(x, -178) - 0.45;
    wood.reset().translate(x, y, -178).box(0.45, 9.7, 0.45, TAR, OAK);
    beam(wood, [x, y, -174.3], [x, y + 6.5, -178], 0.24, OAK);
    beam(wood, [x, SEA + 7.4, -178], [x - side * 2, SEA + 10.25, -178], 0.19, OAK);
    for (const h of [7.7, 8.4]) trim.reset().translate(x, SEA + h, -178).box(0.48, 0.34, 0.48, h > 8 ? MILK : CORK);
    light(w, x, SEA + 6.2, -177.5);
  }
  wood.reset().translate(-42, SEA + 10.25, -178).box(8.4, 0.47, 0.52, TAR, OAK);
  trim.reset().translate(-42, SEA + 10.72, -178).box(8.4, 0.09, 0.56, PATINA);
  for (const z of [-178.32, -177.65]) trim.reset().translate(-43.4, SEA + 10.3, z).rotateX(Math.PI / 2)
    .prism(0.44, 0.44, 0.13, 9, { color: BRASS, capTop: true, capBottom: true });
  trim.reset().translate(-43.4, SEA + 9.2, -177.65).box(0.06, 1.1, 0.06, INK);
  trim.reset().translate(-43.4, SEA + 8.8, -177.65).box(0.42, 0.5, 0.29, IRON, CORK);

  // The deck, its two slips and the far, crosswise stage over the wind chest.
  const stage = (x: number, z: number, width: number, length: number) => {
    wood.reset().translate(x, CHEST - 0.26, z).box(width, 0.26, length, TAR, OAK, 0.66);
    boards.push([x, z, 0, width / 2, length / 2, CHEST - 0.3, CHEST + 0.5]);
  };
  // Beach the first planks in the sand. The shore drops too far for a plain sill.
  wood.reset().translate(-40.5, CHEST, -200.91).rotateX(0.196).translate(0, -0.22, 1.75)
    .box(8.3, 0.22, 3.5, TAR, OAK, 0.63);
  boards.push([-40.5, -199.21, 0, 4.15, 1.72, CHEST - 0.8, CHEST + 0.18]);
  stage(-40.5, -203.7, 8.3, 5.6);
  stage(-42, -210.4, 4.6, 7.8);
  stage(-34, -217.15, 20.6, 5.7);
  wood.reset().translate(-23.45, CHEST - 0.56, -217.15).box(0.68, 0.23, 4.64, TAR, OAK);
  trim.reset().translate(-23.3, CHEST - 0.33, -217.15).box(0.16, 0.04, 4.63, CORK);
  for (const z of [-206.8, -210.5, -214, -219.7]) {
    for (const x of [-44, -40]) piles(w, x, z, CHEST + 0.38);
    wood.reset().translate(-42, CHEST - 0.49, z).box(4.6, 0.25, 0.24, TAR);
  }
  for (const x of [-37.8, -34.4, -30.1, -25.2]) for (const z of [-219.7, -214.62]) piles(w, x, z, CHEST + 0.28);
  for (const z of [-206.7, -212]) light(w, -44, CHEST + 1.33, z, AMBER, 0.9);
  for (const z of [-206.7, -212]) wood.reset().translate(-44, CHEST - 0.48, z).box(0.16, 1.65, 0.16, TAR, OAK);

  // A long, low tin roof over the wreck and the workbench. The ridge is off centre.
  const ridge = -41.15;
  for (const z of [-194.9, -200.44, -206]) {
    for (const x of [-48.5, -36.65]) {
      const y = Math.min(land(x, z), SEA) - 0.6;
      wood.reset().translate(x, y, z).box(0.34, SEA + 6.34 - y, 0.34, TAR, OAK);
      beam(wood, [x, SEA + 4.02, z], [lerp(x, ridge, 0.4), SEA + 6.15, z], 0.19, OAK);
      beam(wood, [x, SEA + 6, z], [ridge, SEA + 8.6, z], 0.27, OAK);
    }
    wood.reset().translate(-42.6, SEA + 5.98, z).box(12.4, 0.3, 0.32, TAR, OAK);
    wood.reset().translate(ridge, SEA + 6, z).box(0.25, 2.47, 0.25, OAK);
    trim.reset().translate(-42.6, SEA + 6.08, z + 0.19).box(12.5, 0.12, 0.045, CORK);
    light(w, -42, SEA + 5.7, z, AMBER, 1.22);
  }
  for (const x of [-49.28, -35.9]) {
    const l = Math.hypot(x - ridge, 2.85);
    const roof = (b: Builder, z: number) => b.reset().translate(ridge, SEA + 8.58, z)
      .rotateZ(Math.atan2(-2.85, x - ridge)).translate(l / 2, x < ridge ? -0.17 : 0, 0);
    for (let j = 0; j < 4; j++) roof(steel, -205.29 + j * 3.2).box(l, 0.17, 3.2, j === 2 ? [0.68, 1.28, 1.12] : [0.52, 0.91, 1.05]);
    for (let j = 0; j <= 16; j++) roof(trim, -206.89 + j * 0.8).box(l, 0.28, 0.064, IRON);
    trim.reset().translate(x, SEA + 5.55, -200.49).box(0.16, 0.34, 12.96, OXBLOOD, CORK);
  }
  trim.reset().translate(ridge, SEA + 8.58, -200.49).box(0.36, 0.23, 12.96, CORK);
  for (const x of [-48.55, -36.64]) {
    wood.reset().translate(x, SEA + 0.3, -200.44).box(0.18, 2.45, 11.36, TAR, OAK);
    wood.reset().translate(x, SEA + 4.9, -200.44).box(0.18, 0.92, 11.36, TAR, OAK);
    for (const z of [-197.73, -203.22]) wood.reset().translate(x, SEA + 2.73, z).box(0.18, 2.18, 0.15, OAK);
  }
  dryingRack(w, twine, -48.36, -205.9, SEA + 5.24, 5.35);
  dryingRack(w, twine, -48.36, -200.39, SEA + 5.24, 5.32);

  // Winch and haul rope, hanging through a block on the beam.
  const spool = (y: number, z: number, r: number, width: number, k: RGB) => trim.reset().translate(-46 - width / 2, SEA + y, z)
    .rotateZ(-Math.PI / 2).prism(r, r, width, 10, { color: k, capTop: true, capBottom: true, uRepeat: 3 });
  wood.reset().translate(-46, SEA - 0.5, -195.8).box(2, 2.7, 1.4, TAR, OAK);
  spool(2.85, -195.8, 0.54, 1.47, BRASS);
  for (const x of [-46.8, -45.2]) {
    trim.reset().translate(x, SEA + 2.17, -195.8).box(0.12, 0.84, 0.92, PATINA);
    trim.reset().translate(x - 0.08, SEA + 2.85, -195.8).rotateZ(-Math.PI / 2).prism(0.76, 0.76, 0.16, 10, { color: IRON, capTop: true, capBottom: true });
  }
  spool(5.8, -200.46, 0.34, 0.23, IRON);
  beam(trim, [-46, SEA + 3.35, -195.8], [-46, SEA + 5.8, -200.65], 0.057, MILK);
  beam(trim, [-46, SEA + 5.8, -200.65], [-46, SEA + 1.42, -200.65], 0.057, MILK);

  // The mending table, by the window: spare floats in a tray, a shuttle, tea gone cold.
  for (const z of [-204.7, -201.6]) wood.reset().translate(-37.45, CHEST, z).box(1.13, 0.88, 0.16, TAR, OAK);
  wood.reset().translate(-37.45, CHEST + 0.88, -203.13).box(1.25, 0.1, 3.66, TAR, OAK);
  trim.reset().translate(-37.42, CHEST + 0.98, -204).box(0.8, 0.12, 1.28, PATINA);
  for (let i = 0; i < 6; i++) trim.reset().translate(-37.59 + (i % 2) * 0.32, CHEST + 1.16, -204.38 + Math.floor(i / 2) * 0.37)
    .rotateX(Math.PI / 2).prism(0.115, 0.12, 0.28, 6, { color: i % 2 ? CORK : MILK, capTop: true, capBottom: true });
  trim.reset().translate(-37.54, CHEST + 0.98, -202.91).rotateY(-0.38).box(0.08, 0.05, 0.52, BRASS);
  trim.reset().translate(-37.68, CHEST + 0.98, -202.23).prism(0.083, 0.09, 0.18, 8, { color: MILK });
  trim.reset().translate(-37.68, CHEST + 1.13, -202.23).prism(0.084, 0.084, 0.01, 8, { color: INK, capTop: true });
  trim.reset().translate(-37.78, CHEST + 1.02, -202.23).box(0.08, 0.09, 0.038, MILK);
  light(w, -37.22, CHEST + 2.56, -203.25, AMBER, 0.84);
  beam(trim, [-37.22, CHEST + 2.7, -203.25], [-36.69, CHEST + 2.7, -203.25], 0.05, IRON);
  wood.reset().translate(-38.56, CHEST, -203.34).prism(0.29, 0.19, 0.46, 6, { color: TAR });
  trim.reset().translate(-38.56, CHEST + 0.44, -203.34).prism(0.34, 0.34, 0.11, 7, { color: OXBLOOD, colorTop: CORK, capTop: true });
}

function whistle(b: Builder, x: number, y: number, z: number, yaw: number, k = 1) {
  const at = () => b.reset().translate(x, y, z).rotateY(yaw).rotateX(1.4).scale(k);
  at().translate(0, -0.2, 0).prism(0.18, 0.32, 0.85, 9, { color: PATINA, colorTop: BRASS, capBottom: true });
  at().translate(0, 0.65, 0).prism(0.32, 0.69, 0.59, 9, { color: BRASS, colorTop: CORK });
  at().translate(0, 1.24, 0).prism(0.73, 0.73, 0.13, 9, { color: BRASS, capTop: true, capBottom: true });
  at().translate(0, 1.37, 0).prism(0.62, 0.62, 0.017, 9, { color: INK, capTop: true });
  at().translate(0, 1.39, 0).prism(0.175, 0.175, 0.05, 7, { color: IRON, capTop: true });
}

export function organ(w: Works, twine: ShaderMaterial, boards: number[][], c: Ctx) {
  loft(w, twine, boards, c);
  const { trim, steel } = w;
  const { z, width } = TREAD;
  const keys = new Builder();
  // A pair of braces running up the diminishing rank of pipes.
  for (const dz of [-2.76, -2.18]) {
    beam(trim, [TREAD.x - 0.43, CHEST + 3.35, z + dz], [TREAD.x + 5.42 * width, CHEST + 3.35, z + dz], 0.13, IRON);
    for (let j = 0; j < 5; j++) {
      const x = TREAD.x + j * width;
      beam(trim, [x, CHEST + (j % 2 ? 3.3 : 1.12), z + dz], [x + width, CHEST + (j % 2 ? 1.12 : 3.3), z + dz], 0.1, PATINA);
    }
  }
  const valves = PIPES.map((note, i) => {
    const x = TREAD.x + i * width;
    const high = SEA + 2.55 + 9.5 * Math.pow(2, -note / 9);
    const tube = (b: Builder, y: number, h: number, r: number, color: RGB) => b.reset().translate(x, y, z - 2.44)
      .prism(r, r, h, 8, { color, capTop: true, uRepeat: 2, vRepeat: h * 0.5 });
    tube(steel, SEA - 1, high - SEA + 1, 0.37, [0.88, 1.46, 1.35]);
    for (const y of [CHEST + 0.65, CHEST + 2.89, high - 0.5]) tube(trim, y, 0.16, 0.44, BRASS);
    tube(trim, high - 0.21, 0.45, 0.39, PATINA);
    whistle(trim, x, high, z - 2.44, (i - 2) * 0.115, 1.22 - i * 0.06);
    if (i > 0) beam(trim, [x - width, high - 1.1, z - 2.44], [x, high - 1.1, z - 2.44], 0.18, IRON);
    // The six brass grates are the six keys, each over its own inlet.
    const first = keys.triangles * 3;
    keys.reset().translate(x, CHEST, z).box(2.18, 0.096, 3.65, [0.26, 0.42, 0.43]);
    for (let j = -3; j <= 3; j++) keys.reset().translate(x + j * 0.258, CHEST + 0.096, z).box(0.135, 0.015, 2.86, INK);
    for (const dz of [-1.62, 1.62]) keys.reset().translate(x, CHEST + 0.096, z + dz).box(2.25, 0.035, 0.18, [0.95, 0.62, 0.29]);
    const spindle = keys.triangles * 3;
    keys.reset().translate(x + 0.61, CHEST + 0.65, z - 2.39).prism(0.089, 0.089, 0.78, 6, { color: MILK });
    keys.reset().translate(x + 0.61, CHEST + 1.38, z - 2.39).prism(0.19, 0.19, 0.17, 7, { color: CORK, capTop: true });
    trim.reset().translate(x + 0.61, CHEST + 0.52, z - 2.39).prism(0.165, 0.165, 0.56, 7, { color: IRON, capTop: true });
    trim.reset().translate(x, SEA + 0.56, z - 2.9).rotateX(-Math.PI / 2).prism(0.46, 0.56, 0.83, 8, { color: PATINA, capTop: true });
    trim.reset().translate(x, SEA + 0.56, z - 3.74).rotateX(-Math.PI / 2).prism(0.44, 0.44, 0.05, 8, { color: INK, capTop: true });
    const lamp = w.lamp([x, CHEST + 0.28, z], 1.92, [0, 0, 0]);
    const mouth = w.lamp([x, high + 0.34, z - 0.55 + i * -0.06], 1.8, [0, 0, 0]);
    w.lights.push({ pos: [x, CHEST + 2.48, z - 1.53], color: [0.31, 0.48, 0.58], range: 3.5 });
    return { x, note, lamp, mouth, hot: 0, first, spindle, end: keys.triangles * 3 };
  });
  trim.reset().translate(-40.42, CHEST + 1.04, z - 2.44).rotateZ(-Math.PI / 2).prism(0.2, 0.2, 15, 7, { color: CORK });
  trim.reset().translate(WHEEL.x, CHEST - 0.1, WHEEL.z - 0.3).box(0.29, 1.41, 0.38, PATINA);
  trim.reset().translate(WHEEL.x, WHEEL.y, WHEEL.z - 1.2).rotateX(Math.PI / 2).prism(0.13, 0.13, 1.29, 7, { color: IRON, capTop: true });
  const handle = w.batch(new Builder().helm(0.49, BRASS, 0.084), w.tex.ground);
  handle.position.copy(WHEEL);
  light(w, -40.33, CHEST + 2.28, z - 2.4, AMBER, 1.13);
  trim.reset().translate(-40.33, CHEST, z - 2.4).box(0.12, 2.2, 0.12, IRON);
  trim.reset().translate(-25.2, CHEST + 0.21, z + 2.18).box(0.14, 0.47, 0.14, IRON);
  light(w, -25.2, CHEST + 0.8, z + 2.18, ICE);
  const pos = w.batch(keys, w.tex.ground).geometry.attributes.position as BufferAttribute;
  const rest = Float32Array.from(pos.array);
  const press = (v: (typeof valves)[number], k: number) => {
    for (let j = v.first; j < v.end; j++) pos.setY(j, rest[j * 3 + 1] + (j < v.spindle ? -0.09 : 0.39) * k);
    pos.needsUpdate = true;
  };
  return { valves, handle, press, glow: w.glow };
}

/** A landing on the low southern tooth of the island. The centre line looks through the doorway. */
export function stair(w: Works, boards: number[][]) {
  const x = 63, z = -546, deck = SEA + 0.94;
  const { timber, trim } = w;
  timber.reset().translate(x, deck - 0.27, z).box(4.8, 0.27, 12, TAR, OAK, 0.6);
  boards.push([x, z, 0, 2.4, 6, deck - 0.42, deck + 0.48]);
  for (const side of [-1, 1]) {
    for (const dz of [-5.6, 0, 5.6]) piles(w, x + side * 2.17, z + dz, deck + 0.4, 10);
    const a = x + side * 2.15;
    timber.reset().translate(a, deck, z - 5.6).box(0.26, 2.18, 0.26, TAR, OAK);
    light(w, a, deck + 2.28, z - 5.6, AMBER, 1.1);
    // A step out of the water, and fenders to lie alongside.
    timber.reset().translate(x + side * 2.68, SEA + 0.28, z + 1.04).box(0.61, 0.26, 8, TAR, OAK);
    for (const d of [3.8, -1.1]) trim.reset().translate(x + side * 3, SEA + 0.23, z + d)
      .rotateZ(-Math.PI / 2).prism(0.41, 0.41, 0.18, 8, { color: INK, capTop: true, capBottom: true });
  }
  const rock = new Builder();
  // Each flight buries the lower ends of its steps in the rock. A single face over
  // their noses keeps the eye still, even when the traveller comes up at a run.
  const flights = [[552, 0.94], [558, 2.18], [566, 8.03], [568, 8.03], [575.2, 9.46], [579, 9.46]];
  for (let i = 1; i < flights.length; i++) {
    const [s, a] = flights[i - 1], [t, b] = flights[i];
    const n = Math.max(1, Math.ceil((b - a) / 0.22));
    const run = (t - s) / n;
    const shade: RGB = [0.84, 0.79, 0.81];
    for (let j = 0; j < n; j++) {
      const y = SEA + lerp(a, b, (j + 1) / n);
      rock.reset().translate(x, y - 1.53, -s - (j + 0.5) * run).box(4.64, 1.53, run + 0.015, IRON, shade, 0.43);
    }
    for (const side of [-1, 1]) {
      const line = x + side * 2.23;
      beam(w.timber, [line, SEA + a - 0.06, -s], [line, SEA + b - 0.06, -t], 0.37, OAK, 0.45);
      const px = line + side * 0.38;
      rock.reset().translate(px, SEA + a - 4, -s).box(0.93, 4.74, 0.97, IRON, shade, 0.46);
      trim.reset().translate(px, SEA + a + 0.7, -s).box(1, 0.12, 1.05, PATINA);
      if (i !== 4) light(w, px, SEA + a + 0.98, -s, ICE, 0.94);
    }
    w.solid.triangle(x - 2.32, SEA + a, -s, x + 2.32, SEA + a, -s, x - 2.32, SEA + b, -t);
    w.solid.triangle(x + 2.32, SEA + a, -s, x - 2.32, SEA + b, -t, x + 2.32, SEA + b, -t);
  }
  w.batch(rock, w.tex.stone);
}

/** One long double blink out beyond the arch. The low stern is a step out of the water;
 *  the wheelhouse has lost its windows but not the lanyard on the foghorn. */
export function lightship(w: Works, boards: number[][]) {
  const { x, z } = SHIP;
  const deck = SEA + 2.48;
  const { timber, trim, glass } = w;
  const at = (b: Builder, dx: number, dy: number, dz: number) => b.reset().translate(x + dx, deck + dy, z + dz);
  const hull = new Builder();
  // From transom to stem: beam and sheer. A salt-white belt and the old antifouling showing at the tide line.
  const stations = [[12, 2.65, 0.01], [8.2, 4.15, 0.12], [-4.6, 4.2, 0.25], [-10, 3, 0.68], [-14, 0.13, 1.07]];
  const point = ([d, half, high]: number[], side: number, level: number): V3 =>
    [x + side * (half - (level < -1 ? 0.27 : 0)), deck + level + (level < -1 ? 0 : high), z + d];
  for (let j = 1; j < stations.length; j++) {
    const a = stations[j - 1], b = stations[j];
    for (const s of [-1, 1]) {
      const band = (from: number, to: number, colour: RGB) => hull.reset()
        .quad(point(a, s, from), point(b, s, from), point(b, s, to), point(a, s, to), [0, 0, 3, 0.6], colour);
      band(-4.4, -2.1, INK);
      band(-2.1, -0.43, OXBLOOD);
      band(-0.43, -0.18, MILK);
      band(-0.18, 0.18, PATINA);
      beam(trim, point(a, s, 0.2), point(b, s, 0.2), 0.16, OAK);
    }
    timber.reset().quad(point(a, -1, 0), point(a, 1, 0), point(b, 1, 0), point(b, -1, 0), [0, 0, 4, 3], OAK);
  }
  const back = stations[0];
  hull.quad(point(back, -1, -4.4), point(back, 1, -4.4), point(back, 1, 0), point(back, -1, 0), [0, 0, 2, 1], INK, INK, OXBLOOD, OXBLOOD);
  boards.push([x, z, 0, 4.2, 14, deck - 0.37, deck + 1.65]);
  for (let j = 0; j < 6; j++) at(timber, 0, -2.16 + j * 0.35, 14.7 - j * 0.48).box(3.8, 0.26, 0.56, TAR, OAK);
  for (const s of [-1, 1]) {
    beam(trim, [x + s * 1.8, deck - 2.26, z + 15], [x + s * 1.8, deck - 0.2, z + 12], 0.16, PATINA);
    at(trim, s * 2.41, 0, 11.37).box(0.29, 0.66, 0.33, IRON);
    at(trim, s * 2.41, 0.65, 11.37).box(0.55, 0.11, 0.54, PATINA);
    at(timber, s * 3.8, -0.16, 7.26).box(0.18, 2.8, 0.2, TAR, OAK);
    light(w, x + s * 3.8, deck + 2.76, z + 7.26, AMBER, 1.31);
    for (let j = 0; j < 4; j++) at(trim, s * 4.2, -1.45, -3 + j * 2.7).rotateZ(Math.PI / 2)
      .prism(0.48, 0.48, 0.25, 8, { color: INK, capTop: true, capBottom: true });
    beam(trim, [x + s * 3.84, deck + 2.6, z + 7.26], [x, deck + 14, z + 4], 0.069, IRON);
    beam(trim, [x + s * 3.69, deck + 0.39, z - 6], [x, deck + 14, z + 4], 0.069, IRON);
  }
  // Two doors on the same line. From the foot of the ladder you can see through them to the bow.
  for (const s of [-1, 1]) {
    at(timber, s * 2.45, 0, -1.24).box(0.18, 1.45, 6.3, TAR, OAK);
    for (const d of [-4.25, -2.26, -0.17, 1.82]) at(timber, s * 2.45, 1.42, d).box(0.18, 1.95, 0.19, TAR, OAK);
    for (const d of [-4.24, 1.8]) {
      at(timber, s * 1.71, 0, d).box(1.55, 1.46, 0.22, TAR, OAK);
      at(timber, s * 0.95, 1.42, d).box(0.17, 1.95, 0.22, OAK);
    }
    at(trim, s * 2.57, 1.36, -1.24).box(0.14, 0.12, 6.4, CORK);
    at(trim, s * 2.49, 3.11, -1.24).box(0.25, 0.28, 6.4, MILK);
  }
  at(timber, 0, 3.31, -1.22).box(5.87, 0.24, 7.16, OAK);
  at(trim, 0, 3.54, -1.22).box(5.9, 0.14, 7.24, PATINA);
  boards.push([x, z - 1.22, 0, 2.96, 3.64, deck + 3.2, deck + 4.1]);
  at(timber, 1.84, 0.1, -0.18).box(0.96, 0.51, 2.56, OAK);
  at(trim, 1.84, 0.61, -0.18).box(0.94, 0.19, 2.54, PATINA);
  at(trim, 1.84, 0.8, 0.73).box(0.79, 0.15, 0.41, MILK);
  at(trim, -1.6, 0.14, -3.2).box(0.28, 1.18, 0.32, IRON);
  at(trim, -1.6, 1.36, -3.03).rotateX(-0.37).helm(0.46, [0.92, 0.58, 0.19], 0.068);
  const rope = new Builder().box(0.044, 2.14, 0.044, MILK);
  rope.reset().translate(0, -0.14, 0).box(0.12, 0.37, 0.12, CORK);
  rope.reset().translate(0, -0.16, 0).box(0.36, 0.11, 0.12, BRASS);
  const pull = w.batch(rope, w.tex.ground);
  pull.position.copy(LANYARD);
  light(w, x, deck + 2.98, z - 1.6, AMBER, 1.58);
  for (const s of [-1, 1]) whistle(trim, x + s * 0.72, deck + 4, z - 4.4, Math.PI + s * 0.14, 1.36);
  // The lantern and its day mark. A broad gallery on iron knees makes a perch above the wheelhouse.
  for (const s of [-1, 1]) {
    beam(w.steel, [x + s * 1.8, deck, z + 4], [x + s * 0.36, deck + 14, z + 4], 0.54, MILK);
    beam(w.steel, [x, deck + 10, z + 4], [x + s * 2.1, deck + 13.5, z + 4], 0.26, MILK);
    for (let j = 2; j < 10; j++) at(trim, 0, 0.8 + j * 1.3, 4).rotateZ(0.4 * s).box(3.66 - j * 0.27, 0.1, 0.12, OXBLOOD);
  }
  at(w.steel, 0, 13.5, 4).prism(2.68, 2.68, 0.36, 10, { color: MILK, capTop: true, capBottom: true });
  at(trim, 0, 13.86, 4).prism(1.44, 1.37, 1.06, 8, { color: OXBLOOD, colorTop: CORK, capTop: true });
  at(glass, 0, 14.91, 4).prism(1.21, 1.21, 1.94, 8, { color: AMBER, colorTop: [1.2, 0.98, 0.79] });
  for (let i = 0; i < 8; i++) at(trim, 0, 14.9, 4).rotateY((i / 8) * TAU).translate(1.22, 0, 0).box(0.13, 2, 0.14, INK);
  at(trim, 0, 16.84, 4).prism(1.84, 0.14, 1.43, 8, { color: OXBLOOD, colorTop: CORK, capBottom: true });
  at(w.steel, 0, 18.2, 4).prism(0.13, 0.09, 3.34, 5, { color: OAK });
  at(trim, 0, 19.5, 4).blob(0.82, { detail: 0, jitter: 0, color: INK, colorTop: INK });
  w.lights.push({ pos: [x, deck + 11, z + 4], range: 8, color: [1.8, 0.6, 0.3] });
  w.batch(hull, w.tex.ground, true);
  const lamps = [-1, 1].map((s) => w.lamp([x, deck + 15.9, z + 4 + s * 1.26], 6, AMBER));
  return { glow: w.glow, lamps, pull };
}

/** Keep the scoria walkable between the quay and the door. Survey pins are set in pairs
 *  so that at night the little iron stair can be followed in either direction. */
export function ascent(w: Works, c: Ctx, quay: { x: number; z: number }) {
  const { x, z } = c.tower;
  const r = Math.hypot(quay.x - x, quay.z - z);
  const nx = (quay.x - x) / r, nz = (quay.z - z) / r;
  w.lights.push({ pos: [quay.x, SEA + 4.3, quay.z], color: [1.25, 0.7, 0.34], range: 11 });
  const ground = (d: number, u: number): V3 => {
    const px = x + nx * d + nz * u, pz = z + nz * d - nx * u;
    return [px, w.solid.floor(px, pz, SEA + 32), pz];
  };
  for (let i = 0; i < 12; i++) {
    const d = r - 11 - i * 8;
    for (const u of [-1.64, 1.64]) {
      const [px, py, pz] = ground(d, u);
      w.trim.reset().translate(px, py - 0.22, pz).prism(0.15, 0.11, 0.81, 6, { color: IRON, colorTop: PATINA, capTop: true });
      w.glass.reset().translate(px, py + 0.36, pz).prism(0.126, 0.126, 0.09, 6, { color: i % 3 ? AMBER : ICE });
      if (i % 2 === 0) w.lamp([px, py + 0.48, pz], 0.86, i % 3 ? AMBER : ICE, 5.5);
    }
    if (i === 11 || (i > 3 && i < 6)) continue;
    for (let j = 0; j < 8; j++) {
      const [a, b, e, f] = [ground(d - j, -1.26), ground(d - j, 1.26), ground(d - j - 0.58, 1.26), ground(d - j - 0.58, -1.26)];
      w.trim.reset().translate(0, 0.09, 0).quad(a, b, e, f, [0, 0, 2.5, 0.54], j % 4 ? IRON : PATINA);
    }
  }
}
