// A short-wheelbase mountain bus. The step is cut right through the
// kerbside, just ahead of the front axle. The driver sits opposite it.
// Local +z is forwards. Dimensions in metres from the road.
import { Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { contact } from '../../engine/contact';
import { Deck, DeckShape } from '../../engine/deck';
import type { RGB } from '../../engine/math';
import { Batch, type Mats, write } from './make';

const PUTTY: RGB = [0.93, 0.916, 0.78];
const GRIME: RGB = [0.54, 0.52, 0.454];
const BLUE: RGB = [0.253, 0.448, 0.487];
const DEEP: RGB = [0.143, 0.216, 0.254];
const RED: RGB = [0.87, 0.25, 0.126];
const TIRE: RGB = [0.077, 0.08, 0.104];
const IRON: RGB = [0.15, 0.163, 0.2];
const STEEL: RGB = [0.53, 0.559, 0.558];
const WHITE: RGB = [0.96, 0.99, 1.0];
const LENS: RGB = [0.213, 0.316, 0.407];
const GOLD: RGB = [1.04, 0.758, 0.244];
const LAMP: RGB = [1.71, 1.47, 1.06];
const BRAKE: RGB = [1.5, 0.119, 0.088];
const R = 0.365;
const AXLES = [-2.105, 1.155];
const CLOTH: RGB = [0.281, 0.396, 0.474];
const PIPING: RGB = [0.12, 0.185, 0.219];
const FLOOR = 0.584;
const place = (b: Builder) => (x: number, y: number, z: number) => b.reset().translate(x, y, z);

function tyre(side: number, mat: Mats) {
  const b = new Builder();
  const at = place(b);
  const hub = (x: number, y = 0, z = 0) => at(side * x, y, z).rotateZ(-side * Math.PI / 2);
  hub(-0.128).prism(R, R, 0.256, 16, { color: TIRE, capBottom: true, capTop: true });
  hub(0.127).prism(0.331, 0.284, 0.026, 16, { color: IRON, colorTop: TIRE, capTop: true });
  hub(0.153).prism(0.205, 0.177, 0.022, 12, { color: STEEL, colorTop: PUTTY, capTop: true });
  hub(0.175).prism(0.108, 0.102, 0.027, 10, { color: IRON, colorTop: STEEL, capTop: true });
  hub(0.2).prism(0.066, 0.055, 0.041, 8, { color: IRON, capTop: true });
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    hub(0.173, Math.sin(a) * 0.14, Math.cos(a) * 0.14).rotateY(-side * a).box(0.062, 0.009, 0.039, IRON);
    hub(0.201, Math.sin(a) * 0.083, Math.cos(a) * 0.083).prism(0.013, 0.013, 0.011, 5, { color: IRON, capTop: true });
    // Cross chains over the shoulder of the tyre.
    at(0, 0, 0).rotateX(a).translate(0, -0.009, R).box(0.266, 0.018, 0.012, STEEL);
    at(0, 0, 0).rotateX(a).translate(side * 0.143, -0.009, 0.315).rotateY(-side * 0.23).box(0.021, 0.018, 0.112, STEEL);
  }
  b.bake([]);
  return new Mesh(b.build(), mat.enamel);
}

function body(k: Batch) {
  const b = k.on('enamel'), g = k.on('glass');
  const at = place(b), light = place(k.on('glow'));
  // Ladder frame, transmission and steps. A lowered well between the
  // longitudinal chassis rail and the door, bright nosing at both risers.
  for (const s of [-1, 1]) at(0.39 * s, 0.268, -0.18).box(0.119, 0.22, 5.31, IRON);
  for (const z of AXLES) at(0, 0.284, z).box(1.63, 0.167, 0.228, TIRE, IRON);
  at(0, 0.194, -1.37).box(0.562, 0.22, 1.92, TIRE, IRON);
  at(0, 0.391, -0.63).box(2, FLOOR - 0.391, 4.49, IRON, DEEP);
  at(-0.251, 0.398, 2.266).box(1.498, FLOOR - 0.398, 1.316, IRON, DEEP);
  at(0.78, 0.2, 2.207).box(0.581, 0.089, 1.156, IRON, STEEL);
  at(1.043, 0.272, 2.207).box(0.039, 0.02, 1.146, GOLD);
  at(0.489, 0.26, 2.207).box(0.055, 0.323, 1.157, IRON, STEEL);
  at(0.469, 0.556, 2.207).box(0.106, 0.032, 1.134, GOLD);
  for (let i = 0; i < 5; i++) at(0.569 + i * 0.09, 0.29, 2.207).box(0.044, 0.005, 1.074, IRON);
  for (const s of [-1, 1]) {
    const x = s * 1.017;
    const end = s > 0 ? 1.606 : 2.774;
    const side = (y: number, h: number, a: number, d: number, lo: RGB, hi = lo, trim = 0) => {
      at(x + s * trim, y, (a + d) / 2).box(0.079, h, d - a, lo, hi, 0.69);
    };
    // High belt line, two stripes and the old paint visible at the sills.
    side(0.79, 0.575, -2.786, end, GRIME, PUTTY);
    side(0.79, 0.107, -2.783, end, BLUE, BLUE, 0.012);
    side(0.941, 0.069, -2.78, end, RED, RED, 0.012);
    side(1.296, 0.063, -2.799, end, IRON, STEEL, 0.016);
    side(2.394, 0.253, -2.804, 2.782, GRIME, PUTTY);
    side(2.578, 0.058, -2.83, 2.804, BLUE, STEEL, 0.031);
    for (const [a, d] of [[-2.8, -2.556], [-1.656, 0.706], [1.606, end]]) {
      if (d <= a) continue;
      side(0.237, 0.558, a, d, DEEP, BLUE);
      side(0.226, 0.06, a, d, IRON, STEEL, 0.017);
    }
    for (const z of AXLES) {
      const arc = (off: number, r: number, i: number): V3 => [s * off, R + r * Math.sin(i * Math.PI / 8), z + r * Math.cos(i * Math.PI / 8)];
      for (let i = 0; i < 8; i++) {
        const j = i + 1, a = arc(1.06, 0.45, i), c = arc(1.06, 0.45, j);
        const quad = (p: V3, q: V3, r: V3, v: V3, color: RGB) => {
          if (s > 0) b.reset().quad(p, q, r, v, [0, 0, 0.2, 0.2], color);
          else b.reset().quad(v, r, q, p, [0, 0, 0.2, 0.2], color);
        };
        quad(a, c, [c[0], 0.818, c[2]], [a[0], 0.818, a[2]], BLUE);
        quad(arc(1.088, 0.421, i), arc(1.088, 0.421, j), arc(1.088, 0.46, j), arc(1.088, 0.46, i), IRON);
        quad(arc(0.69, 0.421, i), arc(0.69, 0.421, j), arc(1.089, 0.421, j), arc(1.089, 0.421, i), TIRE);
      }
      at(s * 0.782, 0.525, z).box(0.43, 0.295, 0.864, IRON, DEEP);
      at(s * 0.879, 0.096, z - 0.453).rotateX(0.11).box(0.304, 0.279, 0.028, TIRE);
    }
    for (const z of [-1.409, -0.208, 0.465]) at(x + s * 0.045, 0.264, z).box(0.012, 0.527, 0.015, DEEP);
    for (const z of [-1.22, 0.001]) at(x + s * 0.051, 0.733, z).box(0.026, 0.041, 0.167, IRON, STEEL);
    for (let i = 0; i < 6; i++) at(s * 1.066, 0.369 + i * 0.052, -0.852).box(0.018, 0.029, 0.709, IRON);
    // Opening hoppers, rubbers, a latch on each and draught marks
    // along the bottom. Thin glass. The valley shows through both sides.
    const posts = [-2.765, -1.647, -0.562, 0.523, 1.606];
    if (s < 0) posts.push(2.765);
    for (let i = 0; i < posts.length; i++) {
      const z = posts[i];
      at(x, 1.33, z).box(0.092, 1.083, 0.114, IRON, DEEP);
      at(s * 1.064, 1.35, z).box(0.013, 1.059, 0.058, GRIME, PUTTY);
      if (!i) continue;
      const a = posts[i - 1] + 0.04, d = z - 0.04;
      g.reset().quad([x, 1.36, a], [x, 1.36, d], [x, 2.41, d], [x, 2.41, a], [0, 0, 1, 1], [0.47, 0.57, 0.63], STEEL, LENS, LENS);
      for (const y of [1.341, 2.105, 2.36]) at(x, y, (a + d) / 2).box(0.066, 0.044, d - a, IRON, STEEL);
      at(x - 0.051 * s, 2.106, a + 0.199).box(0.053, 0.061, 0.113, IRON);
    }
    // Corner posts turn through 45 degrees into the front and rear caps.
    for (const face of [-1, 1]) {
      const z = face * 2.845;
      const corner = (y: number) => at(s * 0.946, y, z).rotateY(s * face * 0.785);
      corner(0.255).box(0.252, 0.574, 0.081, DEEP, BLUE);
      corner(0.829).box(0.252, 1.78, 0.081, GRIME, PUTTY);
      corner(0.923).translate(0, 0, face * 0.042).box(0.247, 0.072, 0.038, RED);
      light(0.866 * s, 2.51, face * 2.957).box(0.087, 0.052, 0.039, face > 0 ? GOLD : BRAKE);
    }
    // Projecting mirror brackets, a rubber boot and a polished back.
    at(1.137 * s, 2.32, 2.724).box(0.411, 0.031, 0.037, IRON);
    at(1.321 * s, 1.978, 2.724).box(0.034, 0.368, 0.036, IRON);
    at(1.296 * s, 1.672, 2.727).rotateY(0.19 * s).box(0.196, 0.341, 0.108, TIRE, IRON);
    at(1.307 * s, 1.689, 2.668).rotateY(0.19 * s).box(0.157, 0.307, 0.017, LENS, STEEL);
  }
}

function ends(k: Batch) {
  const at = place(k.on('enamel')), light = place(k.on('glow'));
  const glass = k.on('glass');
  for (const s of [-1, 1]) {
    const z = s * 2.937;
    at(0, 0.235, z).box(1.788, 0.683, 0.104, DEEP, BLUE);
    at(0, 0.91, z).box(1.787, 0.131, 0.107, GRIME, PUTTY);
    at(0, 0.922, z + s * 0.045).box(1.807, 0.074, 0.056, RED);
    at(0, 0.236, z + s * 0.076).box(1.986, 0.176, 0.138, IRON, STEEL);
    at(0, 0.293, z + s * 0.146).box(1.989, 0.084, 0.022, TIRE);
    at(0, 0.257, z + s * 0.162).box(0.427, 0.19, 0.02, [0.15, 0.31, 0.262]);
    write(k.on('text').reset().translate(0, 0.285, z + s * 0.176).rotateY(s > 0 ? 0 : Math.PI), '07 36', 0.092, WHITE);
    at(0, 2.393, s * 2.831).box(1.816, 0.244, 0.236, GRIME, PUTTY);
    at(0, 2.587, s * 2.885).box(1.983, 0.055, 0.158, BLUE, STEEL);
  }
  at(0, 0.443, 2.993).box(1.013, 0.427, 0.053, TIRE);
  for (let i = 0; i < 6; i++) at(0, 0.484 + 0.06 * i, 3.024).box(0.988, 0.019, 0.032, IRON, STEEL);
  at(0, 0.563, 3.051).box(0.127, 0.119, 0.02, GRIME, PUTTY);
  for (const s of [-1, 1]) {
    at(s * 0.702, 0.499, 2.994).box(0.373, 0.321, 0.065, TIRE, IRON);
    for (const x of [0.614, 0.765]) {
      at(x * s, 0.669, 3.017).rotateX(Math.PI / 2).prism(0.087, 0.079, 0.03, 8, { color: STEEL });
      light(x * s, 0.669, 3.051).rotateX(Math.PI / 2).prism(0.073, 0.067, 0.009, 8, { color: x < 0.7 ? PUTTY : LAMP, capTop: true });
    }
    light(s * 0.704, 0.521, 3.033).box(0.242, 0.048, 0.026, [1.08, 0.451, 0.069]);
    at(s * 0.794, 0.417, -2.992).box(0.173, 0.463, 0.044, TIRE);
    light(s * 0.794, 0.46, -3.018).box(0.138, 0.107, 0.019, BRAKE);
    at(s * 0.794, 0.615, -3.018).box(0.138, 0.104, 0.019, STEEL, WHITE);
    at(s * 0.794, 0.75, -3.018).box(0.138, 0.096, 0.019, GOLD);
    at(s * 0.885, 1.016, 2.913).rotateX(-0.074).box(0.111, 1.396, 0.122, IRON, DEEP);
    at(s * 0.787, 1.033, -2.927).box(0.178, 1.392, 0.109, GRIME, PUTTY);
    // Wiper spindles and parallel arms.
    at(s * 0.298, 1.036, 3.014).rotateX(-0.093).rotateZ(s * 0.814).box(0.024, 0.489, 0.027, IRON);
    at(s * 0.345, 1.058, 3.02).rotateX(-0.093).rotateZ(s * 0.814).box(0.014, 0.487, 0.024, IRON);
    at(s * 0.31, 1.114, 3.036).rotateX(-0.093).rotateZ(s * 1.19).box(0.024, 0.648, 0.019, TIRE);
  }
  at(0, 1.014, 2.987).box(1.782, 0.135, 0.083, IRON, DEEP);
  glass.reset().quad([-0.885, 1.105, 2.978], [0.885, 1.105, 2.978], [0.885, 2.41, 2.826], [-0.885, 2.41, 2.826], [0, 0, 1, 1], STEEL, STEEL, LENS, LENS);
  at(0, 1.12, 2.941).rotateX(-0.107).box(0.051, 1.299, 0.047, IRON);
  at(0, 1.033, -2.936).box(1.715, 0.42, 0.092, GRIME, PUTTY);
  at(0, 1.438, -2.943).box(1.435, 0.048, 0.106, IRON, STEEL);
  glass.reset().quad([0.711, 1.45, -2.941], [-0.711, 1.45, -2.941], [-0.711, 2.412, -2.941], [0.711, 2.412, -2.941], [0, 0, 1, 1], STEEL, STEEL, LENS, LENS);
  for (let i = 0; i < 7; i++) at(0, 0.498 + i * 0.049, -2.99).box(0.993, 0.02, 0.035, TIRE);
  // The destination roll and a separate number blind.
  at(0, 2.252, 2.882).box(1.608, 0.32, 0.191, DEEP, IRON);
  light(0.179, 2.284, 2.982).box(1.166, 0.243, 0.018, [1.07, 1, 0.762]);
  light(-0.587, 2.284, 2.982).box(0.321, 0.243, 0.018, RED);
  write(k.on('text').reset().translate(-0.587, 2.326, 2.996), '07', 0.152, [2.1, 2.1, 1.85]);
  at(0, 2.176, -2.946).box(0.424, 0.237, 0.129, IRON);
  write(k.on('text').reset().translate(0, 2.209, -3.017).rotateY(Math.PI), '07', 0.152, [2, 1.85, 1.4]);
}

function roof(k: Batch) {
  const b = k.on('enamel'), at = place(b), light = place(k.on('glow'));
  at(0, 2.585, 0).box(2.041, 0.078, 5.766, GRIME, PUTTY);
  // Extruded crown, drip rail on the edge and a pressed vent cover
  // just aft of the hatch. Road heat has kept the middle clear.
  const outline = [[-1.051, 2.62], [-0.961, 2.72], [-0.788, 2.77], [0, 2.815], [0.788, 2.77], [0.961, 2.72], [1.051, 2.62]];
  b.reset();
  for (let i = 1; i < outline.length; i++) {
    const [x, y] = outline[i - 1], [u, v] = outline[i];
    b.quad([x, y, 2.905], [u, v, 2.905], [u, v, -2.905], [x, y, -2.905], [0, 0, 1, 3], PUTTY);
    b.quad([x, 2.61, 2.905], [u, 2.61, 2.905], [u, v, 2.905], [x, y, 2.905], [0, 0, 1, 1], GRIME, GRIME, PUTTY, PUTTY);
    b.quad([u, 2.61, -2.905], [x, 2.61, -2.905], [x, y, -2.905], [u, v, -2.905], [0, 0, 1, 1], GRIME, GRIME, PUTTY, PUTTY);
  }
  at(0, 2.773, -1.479).box(1.207, 0.11, 1.575, DEEP, STEEL);
  at(0, 2.871, -1.479).box(1.223, 0.084, 1.586, STEEL, PUTTY);
  for (let i = 0; i < 12; i++) at(0, 2.95, -2.046 + i * 0.103).box(0.83, 0.017, 0.051, IRON, DEEP);
  at(0, 2.785, 0.672).box(0.878, 0.056, 0.964, IRON);
  at(0, 2.84, 0.672).box(0.815, 0.041, 0.9, STEEL, PUTTY);
  for (const z of [-1.74, -0.297, 1.15]) {
    at(0, 2.543, z).box(0.281, 0.05, 1.056, STEEL);
    for (const s of [-1, 1]) light(s * 0.054, 2.528, z).box(0.075, 0.021, 0.95, [1.16, 1.24, 1.25]);
    k.light({ x: 0, y: 2.467, z }, [0.37, 0.401, 0.396], 2.53);
  }
}

const BELL: V3 = [0.438, 1.817, 0.684];
// One of the folding leaves. The hinge of the second travels with the
// free end of the first, the outer shoe runs in a straight track.
function leaf(m: Mats) {
  const k = new Batch(m);
  const at = place(k.on('enamel'));
  for (const z of [-0.024, -0.528]) at(0, 0.243, z).box(0.069, 2.157, 0.054, IRON, DEEP);
  at(0, 0.25, -0.276).box(0.054, 0.275, 0.526, DEEP, BLUE);
  at(0, 0.887, -0.276).box(0.056, 0.173, 0.511, GRIME, PUTTY);
  at(0, 0.927, -0.276).box(0.067, 0.069, 0.51, RED);
  at(0, 2.304, -0.276).box(0.071, 0.091, 0.533, IRON);
  at(-0.056, 0.99, -0.241).box(0.048, 0.495, 0.024, GOLD);
  k.on('glass').quad([0, 0.509, -0.524], [0, 0.509, -0.021], [0, 2.322, -0.021], [0, 2.322, -0.524], [0, 0, 1, 1], STEEL, STEEL, LENS, LENS);
  const group = new Group();
  k.finish(group);
  return group;
}

function inside(k: Batch) {
  const at = place(k.on('enamel')), cloth = place(k.on('cloth')), light = place(k.on('glow'));
  // Three transverse seats, a long tip-up bench on the other side.
  // Keep an aisle wide enough for boots and a coat on either side.
  for (const z of [-1.291, -0.426, 0.439]) {
    at(-0.697, FLOOR, z).box(0.168, 0.388, 0.154, IRON, STEEL);
    at(-0.692, 0.918, z).box(0.504, 0.079, 0.464, DEEP);
    cloth(-0.698, 0.965, z).box(0.516, 0.118, 0.477, PIPING, CLOTH, 2.6);
    cloth(-0.698, 1.009, z - 0.206).rotateX(-0.141).box(0.52, 0.614, 0.116, PIPING, CLOTH, 2.6);
    at(-0.698, 1.568, z - 0.293).rotateX(-0.141).box(0.459, 0.071, 0.125, STEEL, PUTTY);
    at(-0.451, 1.474, z - 0.248).box(0.124, 0.045, 0.064, STEEL);
  }
  at(0.803, FLOOR, -0.779).box(0.28, 0.415, 2.567, DEEP, STEEL);
  for (let i = 0; i < 5; i++) {
    const z = 0.26 - 0.511 * i;
    cloth(0.72, 0.961, z).box(0.488, 0.113, 0.499, PIPING, CLOTH, 2.71);
    cloth(0.886, 1.049, z).rotateZ(-0.092).box(0.091, 0.458, 0.499, PIPING, CLOTH, 2.48);
  }
  at(0, FLOOR, -2.503).box(1.94, 0.41, 0.74, IRON, DEEP);
  for (let i = -1; i <= 1; i++) {
    cloth(i * 0.626, 0.989, -2.434).box(0.617, 0.113, 0.539, PIPING, CLOTH, 2.88);
    cloth(i * 0.626, 1.034, -2.68).rotateX(-0.147).box(0.615, 0.517, 0.126, PIPING, CLOTH, 2.74);
  }
  // Stanchions, the cord and three loose grab handles.
  for (const x of [-0.482, 0.482]) {
    at(x, 2.362, -0.438).box(0.036, 0.037, 4.071, STEEL, PUTTY);
    for (const z of [0.684, -2.084]) at(x, 1.07, z).prism(0.02, 0.02, 1.502, 6, { color: STEEL, colorTop: PUTTY });
    at(x, 1.826, -0.674).box(0.011, 0.014, 2.73, GOLD);
  }
  for (const z of [-1.752, -1.069, -0.368]) {
    at(0.482, 2.174, z).box(0.024, 0.208, 0.051, IRON, PIPING);
    for (const s of [-1, 1]) at(0.482, 2.06, z + s * 0.072).rotateX(-s * 0.503).box(0.023, 0.144, 0.019, PUTTY);
    at(0.482, 2.046, z).box(0.03, 0.024, 0.156, PUTTY);
  }
  at(0.482, 1.715, 0.684).box(0.089, 0.194, 0.143, GRIME, GOLD);
  light(...BELL).rotateZ(Math.PI / 2).prism(0.044, 0.04, 0.018, 8, { color: RED, capTop: true });
  // Behind the driver, a low bulkhead with a rail and fare equipment.
  at(-0.541, FLOOR, 1.354).box(0.84, 0.847, 0.092, DEEP, STEEL);
  at(-0.128, 0.618, 1.366).prism(0.022, 0.022, 1.944, 6, { color: STEEL, colorTop: PUTTY });
  at(-0.534, 1.433, 1.356).box(0.823, 0.034, 0.057, STEEL, PUTTY);
  at(-0.182, 0.608, 2.155).box(0.248, 0.768, 0.31, BLUE, DEEP);
  at(-0.182, 1.364, 2.155).box(0.286, 0.06, 0.321, IRON, STEEL);
  at(-0.182, 1.424, 2.155).box(0.143, 0.006, 0.078, TIRE);
  at(-0.181, 1.411, 2.263).box(0.225, 0.14, 0.058, IRON);
  light(-0.181, 1.459, 2.228).box(0.126, 0.041, 0.011, [0.36, 0.936, 0.682]);
}

function driver(k: Batch) {
  const at = place(k.on('enamel')), cloth = place(k.on('cloth'));
  const COAT: RGB = [0.158, 0.187, 0.251];
  const FACE: RGB = [0.684, 0.485, 0.382];
  const x = -0.583;
  at(x, FLOOR, 1.883).box(0.506, 0.448, 0.523, IRON);
  cloth(x, 1.015, 1.696).rotateX(-0.12).box(0.497, 0.657, 0.165, PIPING, CLOTH);
  at(-0.271, 0.64, 2.789).box(1.344, 0.711, 0.282, IRON, DEEP);
  at(x, 1.315, 2.71).rotateX(-0.242).box(0.478, 0.134, 0.205, IRON, TIRE);
  at(x, 1.283, 2.583).rotateX(-0.762).prism(0.049, 0.046, 0.218, 6, { color: IRON });
  at(x, 1.453, 2.44).rotateX(-0.795).helm(0.205, TIRE, 0.021);
  at(x, 1.044, 1.903).rotateX(0.09).scale(1, 1, 0.688).prism(0.206, 0.241, 0.452, 7, { color: IRON, colorTop: COAT, capTop: true });
  for (const s of [-1, 1]) {
    cloth(x + s * 0.112, 1.009, 2.067).box(0.176, 0.141, 0.397, IRON, COAT);
    cloth(x + s * 0.192, 1.266, 2.062).rotateX(-0.547).prism(0.065, 0.091, 0.259, 6, { color: COAT, capTop: true });
    cloth(x + s * 0.192, 1.274, 2.06).rotateX(1.006).prism(0.068, 0.053, 0.393, 6, { color: COAT });
    at(x + s * 0.193, 1.469, 2.407).blob(0.059, { squash: [0.81, 1.05, 1.21], color: PUTTY });
  }
  at(x, 1.486, 1.961).prism(0.099, 0.108, 0.121, 7, { color: PUTTY });
  at(x, 1.569, 1.998).scale(0.93, 1, 1).rotateX(0.08).prism(0.097, 0.145, 0.19, 8, { color: FACE, colorTop: GRIME });
  at(x, 1.645, 2.117).box(0.044, 0.042, 0.052, FACE);
  at(x, 1.675, 2.101).box(0.177, 0.038, 0.037, TIRE);
  at(x, 1.58, 1.942).box(0.201, 0.182, 0.128, TIRE);
  at(x, 1.742, 1.999).prism(0.154, 0.181, 0.079, 9, { color: TIRE, colorTop: COAT, capTop: true });
  at(x, 1.747, 2.131).rotateX(0.066).box(0.228, 0.027, 0.139, TIRE);
  at(x, 1.759, 2.149).box(0.046, 0.036, 0.016, GOLD);
}

export class Coach {
  readonly car = new Group();
  readonly deck: Deck;
  readonly door: Deck;
  readonly bell = new Vector3(...BELL);
  private wings: Group[];
  private wheels: Mesh[] = [];
  private blind: Mesh[] = [];
  private lamps: Mesh;
  private stop: Mesh;

  constructor(m: Mats) {
    const k = new Batch(m);
    body(k);
    ends(k);
    inside(k);
    driver(k);
    roof(k);
    k.finish(this.car);
    this.wings = [leaf(m), leaf(m)];
    this.car.add(...this.wings);
    for (const target of ['STATION', 'PASS']) {
      const b = new Builder();
      write(b.translate(0.173, 2.332, 2.998), target, 0.149, TIRE);
      b.bake([]);
      const name = new Mesh(b.build(), m.text);
      this.blind.push(name);
      this.car.add(name);
    }
    const lit = new Builder(), rear = place(lit);
    for (const x of [-0.794, 0.794]) rear(x, 0.51, -3.036).box(0.14, 0.089, 0.019, WHITE);
    this.lamps = new Mesh(lit.build(), m.glow);
    const sign = new Builder();
    write(sign.translate(0.158, 2.32, 2.772).rotateY(Math.PI), 'STOP', 0.109, [3, 0.67, 0.321]);
    sign.bake([]);
    this.stop = new Mesh(sign.build(), m.text);
    this.car.add(this.lamps, this.stop);
    const shadow = contact(1.78, 4.309, 0.84);
    shadow.position.y = 0.057;
    this.car.add(shadow);
    for (const z of AXLES) {
      for (const s of [-1, 1]) {
        const wheel = tyre(s, m);
        wheel.position.set(s * 0.864, R, z);
        this.wheels.push(wheel);
        const pad = contact(0.419, 0.686, 0.92);
        pad.position.set(wheel.position.x, 0.041, z);
        this.car.add(wheel, pad);
      }
    }
    const shape = new DeckShape()
      .floor(-1.04, 1.043, -2.881, 1.625, FLOOR)
      .floor(-1.04, 0.552, 1.608, 2.922, FLOOR)
      .floor(0.486, 1.08, 1.582, 2.832, 0.289)
      .wall(-1.038, -2.932, -1.038, 2.92, 0.185, 2.737)
      .wall(1.038, -2.932, 1.038, 1.613, 0.185, 2.737)
      .wall(-1.04, -2.932, 1.04, -2.932, 0.185, 2.737)
      .wall(-1.04, 2.829, 1.04, 2.829, 0.185, 2.737)
      .box(-1.04, 1.04, -2.93, 2.91, 2.537, 2.801)
      .box(-1, -0.447, -1.66, 0.717, FLOOR, 1.167)
      .box(-0.98, -0.165, 1.318, 2.834, FLOOR, 1.726)
      .box(0.487, 1.028, -2.1, 0.562, FLOOR, 1.105)
      .box(-1.04, 1.04, -2.908, -2.118, FLOOR, 1.112);
    this.deck = new Deck(this.car, shape.build(), 'metal');
    this.door = new Deck(new Group(), new DeckShape().wall(1.028, 1.607, 1.028, 2.843, 0.09, 2.602).build(), 'metal');
    this.car.add(this.door.object);
    this.update(0, 0, true, false, false, 0);
  }

  update(door: number, run: number, down: boolean, reversing: boolean, requested: boolean, steer: number) {
    this.door.object.visible = door < 0.27;
    const a = 1.514 * door;
    this.wings[0].position.set(1.021, 0, 2.765);
    this.wings[0].rotation.y = a;
    this.wings[1].position.set(1.021 - 0.552 * Math.sin(a), 0, 2.765 - 0.552 * Math.cos(a));
    this.wings[1].rotation.y = -a;
    this.blind[0].visible = down;
    this.blind[1].visible = !down;
    this.lamps.visible = reversing;
    this.stop.visible = requested;
    for (const w of this.wheels) {
      w.rotation.set(run / R, w.position.z > 0 ? steer : 0, 0, 'YXZ');
    }
  }
}
