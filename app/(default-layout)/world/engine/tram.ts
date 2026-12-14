// The carrier and the line. A single car, two ropes. Its four grooved
// wheels ride on the heavy, stationary track rope. A lighter rope is
// clamped to the carriage below the wheels and returns on the other
// side of the trestles. Positive X is always the boarding side.
import { BufferGeometry, Float32BufferAttribute, Group, LineSegments, Mesh, type Object3D, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from './builder';
import { RISE, RUN, SADDLES, floorAt } from './cable';
import { Deck, DeckShape } from './deck';
import type { Engine } from './engine';
import { type RGB, TAU, hash2, noise2 } from './math';
import { customMaterial, psxMaterial } from './shaders';
import type { Solid } from './solid';
import { makeTexture, type Textures } from './textures';

export const ROPE = 5.36;
const HAUL = 4.68;
const RETURN = -1.96;
const IRON: RGB = [0.29, 0.32, 0.37];
const COAL: RGB = [0.079, 0.087, 0.093];
const STEEL: RGB = [0.58, 0.64, 0.66];
const ZINC: RGB = [0.78, 0.81, 0.79];
const RED: RGB = [0.81, 0.196, 0.11];
const OXIDE: RGB = [0.45, 0.113, 0.069];
const CREAM: RGB = [0.96, 0.91, 0.74];
const YELLOW: RGB = [1, 0.66, 0.142];
const LIGHT: RGB = [1.1, 1.06, 0.83];
const TIMBER: RGB = [1.33, 1.36, 1.31];
const SLATE: RGB = [0.42, 0.49, 0.49];
const SNOW: RGB = [1.1, 1.14, 1.2];
const SIDES = [-1, 1];
const at = (b: Builder, x: number, y: number, z: number) => b.reset().translate(x, y, z);

function brace(b: Builder, p: V3, q: V3, w: number, c: RGB, d = w) {
  const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2];
  const h = Math.hypot(x, y, z);
  at(b, ...p).rotateY(Math.atan2(x, z)).rotateX(Math.acos(y / h)).box(w, h, d, c, c, 1);
}

// Painted sheet with flecks coming off along the fold. The same enamel
// appears on the edges of the platforms and on the nose of the car.
export function enamel() {
  return makeTexture(64, 64, (x, y) => {
    const k = 0.82 + 0.13 * noise2(x / 4, y / 16, 39) + 0.07 * hash2(x, y, 4);
    const rust = (Math.min(63 - y, y) < 2 && hash2(x, y, 7) < 0.24) || hash2(x, y, 27) < 0.006;
    return rust ? [0.43, 0.29, 0.24, 1] : [k, k, k, 1];
  });
}

export function finishes(e: Engine, tex: Textures, paint: ReturnType<typeof enamel>) {
  const base = (map: Textures['wood']) => psxMaterial(e.shared, {
    map, vertexColors: true, baked: true, texFade: [43, 195],
  });
  return {
    paint: base(paint),
    wood: base(tex.wood),
    stone: base(tex.stone),
    lamp: psxMaterial(e.shared, { map: tex.white, lit: false, vertexColors: true }),
  };
}
type Finish = ReturnType<typeof finishes>;

export class Batch {
  paint = new Builder();
  wood = new Builder();
  stone = new Builder();
  lamp = new Builder();
  lights: BakedLight[] = [];

  build(o: Object3D, mats: Finish, solid?: Solid) {
    for (const key of ['paint', 'wood', 'stone', 'lamp'] as const) {
      const b = this[key];
      if (!b.triangles) continue;
      if (key !== 'lamp') b.bake(this.lights);
      const m = new Mesh(b.build(), mats[key]);
      o.add(m);
      if (key !== 'lamp') solid?.add(m);
    }
  }
}

/** A running wheel and its two cheeks, seen from the side. */
function wheel(b: Builder, x: number, y: number, z: number, r: number, rim: RGB) {
  const hub = (from: number, radius: number, w: number, color: RGB) =>
    at(b, x + from, y, z).rotateZ(-Math.PI / 2).prism(radius, radius, w, 10, { color, capTop: true, capBottom: true });
  hub(-0.052, r, 0.104, COAL);
  hub(-0.065, r + 0.019, 0.026, rim);
  hub(0.039, r + 0.019, 0.026, rim);
  hub(-0.102, r * 0.32, 0.204, STEEL);
}

export function carrier(line: Group, mats: Finish) {
  // A work lamp under the eaves and diffuse light from both open
  // doors. Keep the paint the same colour whichever side of the divide
  // the car is on. Leave the global sun and sky uniforms untouched.
  for (const { uniforms: u } of [mats.paint, mats.wood]) {
    u.uAmbient = { value: new Vector3(0.115, 0.152, 0.202) };
    u.uHemi = { value: new Vector3(0.13, 0.19, 0.27) };
    for (const key of ['uSunCol', 'uFillCol', 'uRimCol']) u[key] = { value: new Vector3() };
  }
  const car = new Group(), bogie = new Group();
  line.add(car);
  car.add(bogie);
  bogie.position.y = ROPE;
  const batch = new Batch();
  const { paint: b, wood, lamp } = batch;
  const p = (x: number, y: number, z: number) => at(b, x, y, z);
  // A short open-sided work car. Clipped corners leave a view down
  // through the gap between the board ends and the edge of the sill.
  p(0, -0.19, 0).box(2.14, 0.115, 2.65, COAL, IRON);
  for (const x of [-0.83, 0, 0.83]) p(x, -0.27, 0).box(0.09, 0.124, 2.76, IRON);
  for (let i = 0; i < 17; i++) at(wood, 0, -0.075, (i - 8) * 0.154).box(2.12, 0.075, 0.148, STEEL, TIMBER, 0.96);
  for (const side of SIDES) {
    const z = side * 1.36;
    p(0, -0.159, z).box(1.91, 1.01, 0.071, OXIDE, RED);
    p(0, 0.775, z).box(2.015, 0.137, 0.099, CREAM);
    p(0, 0.9, z).box(2.033, 0.05, 0.133, IRON, STEEL);
    p(0, 2.075, z).box(2.04, 0.17, 0.085, CREAM);
    p(0, 0.94, z).box(0.039, 1.14, 0.048, STEEL);
    for (const sign of SIDES) {
      const x = sign * 0.988;
      p(x, -0.15, side * 1.29).rotateY(sign * side * 0.85).box(0.212, 1, 0.077, OXIDE, RED);
      p(x, 0.81, side * 1.29).rotateY(sign * side * 0.85).box(0.211, 1.38, 0.073, CREAM);
      p(x * 0.923, 0.94, z).box(0.048, 1.14, 0.066, IRON);
      for (const y of [0.12, 0.28, 0.44, 0.6]) p(sign * 0.56, y, z).box(0.56, 0.032, 0.093, RED);
      p(sign * 0.72, -0.33, side * 1.401).box(0.34, 0.23, 0.16, COAL);
      p(sign * 0.72, 0.678, side * 1.41).box(0.13, 0.054, 0.024, CREAM);
      p(sign * 0.87, 1.077, side * 1.3).box(0.071, 0.86, 0.032, STEEL);
    }
    // Each side has a broad opening and a return panel to lean on.
    for (const x of [-1.051, 1.051]) {
      p(x, -0.149, side * 0.982).box(0.071, 1.01, 0.528, OXIDE, RED);
      p(x, 0.775, side * 0.982).box(0.092, 0.146, 0.531, CREAM);
      p(x, 0.92, side * 0.733).box(0.062, 1.231, 0.074, CREAM);
      p(x, 0.939, side * 1.198).box(0.048, 1.2, 0.055, IRON);
      p(x, 0.61, side * 0.697).box(0.031, 0.89, 0.033, STEEL);
    }
    p(side * 1.046, -0.14, 0).box(0.113, 0.153, 1.49, IRON, YELLOW);
    p(side * 1.045, 2.07, 0).box(0.094, 0.156, 2.47, CREAM);
    // A curved roof of overlapping folded metal.
    p(side * 0.85, 2.17, 0).rotateZ(-side * 0.251).box(0.61, 0.107, 2.9, IRON, ZINC);
    for (const x of [-0.77, 0.77]) p(x, 2.03, side * 0.76).rotateZ(-x * 0.34).box(0.63, 0.083, 0.073, IRON);
    p(0, 2.135, side * 0.76).box(1.07, 0.078, 0.073, IRON);
    p(0, 2.126, side * 0.36).box(0.63, 0.072, 0.18, IRON);
    at(lamp, 0, 2.093, side * 0.36).box(0.47, 0.033, 0.103, LIGHT);
  }
  p(0, 2.229, 0).box(1.13, 0.124, 2.9, IRON, ZINC);
  for (const x of [-0.41, -0.12, 0.12, 0.41]) p(x, 2.352, 0).box(0.029, 0.029, 2.9, STEEL);
  // A pull cord beside the opening, operating the signal bell.
  p(-0.863, 1.53, -0.69).prism(0.014, 0.014, 0.58, 5, { color: CREAM });
  p(-0.863, 1.462, -0.69).prism(0.056, 0.033, 0.152, 7, { color: YELLOW, capBottom: true });
  p(-0.863, 1.422, -0.69).prism(0.013, 0.013, 0.039, 5, { color: OXIDE });
  for (const z of [-0.712, 0.712]) {
    p(-1.02, 1.43, z).box(0.13, 0.21, 0.082, IRON);
    at(lamp, -0.952, 1.46, z).box(0.02, 0.083, 0.053, [0.97, 0.61, 0.14]);
  }
  // The hanger bends round the haul rope on the platform side.
  for (const t of SIDES) {
    p(0.056, 2.34, t * 0.61).box(1.08, 0.093, 0.19, IRON);
    brace(b, [0, 2.39, t * 0.61], [0.335, 4.21, t * 0.07], 0.142, STEEL, 0.097);
    brace(b, [0.335, 4.21, t * 0.07], [0.335, 5.04, t * 0.07], 0.148, STEEL, 0.112);
  }
  p(0.335, 3.9, 0).box(0.189, 0.123, 0.452, IRON);
  batch.lights.push({ pos: [0, 1.98, 0], range: 3.84, color: [1.05, 0.96, 0.71] });
  batch.build(car, mats);
  const truck = new Batch();
  for (const z of [-0.74, -0.37, 0.37, 0.74]) wheel(truck.paint, 0, 0.169, z, 0.145, ZINC);
  for (const t of SIDES) {
    at(truck.paint, 0.152, 0.063, t * 0.555).box(0.153, 0.18, 0.73, STEEL);
    brace(truck.paint, [0.15, 0.162, t * 0.65], [0.334, -0.29, 0], 0.125, IRON);
    at(truck.paint, 0.061, HAUL - ROPE - 0.077, t * 0.337).box(0.2, 0.172, 0.192, IRON, STEEL);
    brace(truck.paint, [0.148, HAUL - ROPE, t * 0.337], [0.33, -0.263, 0], 0.069, IRON);
  }
  at(truck.paint, 0.173, -0.318, 0).rotateZ(-Math.PI / 2).prism(0.126, 0.126, 0.322, 9, { color: IRON, capTop: true });
  truck.build(bogie, mats);
  const hit = new DeckShape().floor(-1.09, 1.09, -1.36, 1.36, 0.006).floor(-1.12, 1.12, -1.44, 1.44, 2.37);
  for (const t of SIDES) {
    hit.wall(-1.024, t * 1.32, 1.024, t * 1.32, -0.13, 1.13);
    for (const x of [-1.04, 1.04]) hit.wall(x, t * 0.724, x, t * 1.32, -0.09, 2.16);
  }
  return { car, bogie, deck: new Deck(car, hit.build(), 'metal') };
}

export type GroundAt = (x: number, z: number) => number;

function mast(batch: Batch, s: number, ground: GroundAt) {
  const { paint: b, stone } = batch;
  const f = floorAt(s);
  const cy = f + ROPE, x = -3.36;
  const height = cy - ground(x, s);
  const levels = Math.max(3, Math.ceil(height / 3.5));
  const foot = Math.min(2.48, 0.66 + height * 0.039);
  const half = (k: number) => foot + (0.51 - foot) * k / levels;
  const low = Math.max(...SIDES.flatMap((a) => SIDES.map((d) => ground(x + a * foot, s + d * foot)))) + 0.57;
  const level = (k: number) => low + (cy - 0.85 - low) * k / levels;
  const corner = (a: number, d: number, k: number): V3 => [x + a * half(k), level(k), s + d * half(k)];
  for (const a of SIDES) for (const d of SIDES) {
    const [tx, , tz] = corner(a, d, 0);
    const base = ground(tx, tz) - 0.55;
    at(stone, tx, base, tz).box(1.15, low - base, 1.19, IRON, ZINC);
    at(b, tx, low, tz).box(0.71, 0.08, 0.71, IRON);
    brace(b, corner(a, d, 0), corner(a, d, levels), 0.146, STEEL);
    for (let k = 0; k < levels; k++) {
      if (d === 1) brace(b, corner(a, -1, k), corner(a, 1, k), 0.081, IRON);
      if (a === 1) brace(b, corner(-1, d, k), corner(1, d, k), 0.081, IRON);
      brace(b, corner(a, d, k), corner(a, -d, k + 1), 0.068, SLATE);
      brace(b, corner(a, d, k), corner(-a, d, k + 1), 0.066, SLATE);
    }
  }
  // Service platform at the head. The overhanging saddle is open
  // towards the car. The load wheels travel on top of the track rope.
  at(b, x, cy - 1, s).box(1.9, 0.19, 1.98, IRON, STEEL);
  at(b, x, cy - 0.8, s).box(0.6, 0.83, 0.69, STEEL);
  at(b, x * 0.54, cy - 0.42, s).box(-x - 0.34, 0.29, 0.42, IRON, STEEL);
  brace(b, [x, cy - 1.85, s], [-0.41, cy - 0.31, s], 0.114, IRON);
  const slope = (floorAt(s + 1) - floorAt(s - 1)) / 2;
  at(b, -0.096, cy - 0.263, s).rotateX(-Math.atan(slope)).box(0.335, 0.207, 2.28, STEEL);
  at(b, -0.052, cy - 0.088, s).rotateX(-Math.atan(slope)).box(0.198, 0.052, 2.37, IRON);

  // The two light ropes have rollers, not a fixed saddle. The grip
  // passes the inner roller on its open side.
  for (const offset of [RETURN, 0]) {
    const y = f + HAUL - 0.169;
    for (const z of [-0.24, 0.24]) wheel(b, offset, y + z * slope, s + z, 0.15, IRON);
    at(b, offset - 0.209, y - 0.065, s).box(0.139, 0.54, 0.181, STEEL);
    at(b, offset - 0.162, y - 0.067, s).rotateX(-Math.atan(slope)).box(0.128, 0.13, 0.76, SLATE);
  }
  // Galvanised ladder with an extension that comes above the deck.
  const lx = x - foot - 0.14, end = cy + 0.25;
  for (const z of SIDES) {
    at(b, lx, low, s + 0.262 * z).box(0.048, end - low, 0.049, STEEL);
    for (let y = cy - 1; y > low; y -= 3.26) at(b, (lx + x) / 2, y, s + 0.262 * z).box(x - lx, 0.08, 0.082, IRON);
  }
  for (let y = cy - 0.97; y > low; y -= 0.321) at(b, lx, y, s).box(0.048, 0.047, 0.56, STEEL);
  for (const d of SIDES) {
    for (const t of [-0.87, 0, 0.87]) at(b, x + t, cy - 0.81, s + d * 0.91).box(0.055, 0.98, 0.061, YELLOW);
    for (const y of [cy - 0.32, cy + 0.16]) at(b, x, y, s + d * 0.91).box(1.82, 0.054, 0.066, YELLOW);
  }
}

export function cables(e: Engine, root: Group, mats: Finish, solid: Solid, ground: GroundAt) {
  const wires: number[] = [];
  const line = new Batch();
  for (const s of SADDLES.slice(1, -1)) mast(line, s, ground);

  // Keep the silhouette of the long wires down to one pixel at a
  // distance. Near them there is a section thick enough to hook.
  const segment = (p: V3, q: V3, w: number) => {
    wires.push(...p, ...q);
    brace(line.paint, p, q, w, IRON);
  };
  for (const [x, h, width] of [[0, ROPE, 0.057], [0, HAUL, 0.031], [RETURN, HAUL, 0.031]]) {
    for (let k = 1; k < SADDLES.length; k++) {
      const start = SADDLES[k - 1], end = SADDLES[k];
      const n = Math.ceil((end - start) / 4.65);
      let p: V3 = [x, floorAt(start) + h, start];
      for (let j = 1; j <= n; j++) {
        const s = start + (end - start) * j / n;
        const q: V3 = [x, floorAt(s) + h, s];
        segment(p, q, width);
        p = q;
      }
    }
    for (const s of [0, RUN]) {
      const y = floorAt(s) + h;
      const sign = s ? 1 : -1;
      if (h === ROPE) {
        segment([x, y, s], [x, y, s + sign * 4.5], width);
        segment([x, y, s + sign * 4.5], [x, y - 4.91, s + sign * 9.6], width);
      } else segment([x, y, s], [x, y, s + sign * 4.15], width);
    }
  }
  // Ropes take a grapple. A walker shouldn't run into an invisible
  // wall where two sloping pieces meet.
  const m = new Mesh(line.paint.bake([]).build(), mats.paint);
  m.name = 'crossing/ropes';
  root.add(m);
  solid.add(m, { wall: false });
  const feet = new Mesh(line.stone.bake([]).build(), mats.stone);
  root.add(feet);
  solid.add(feet);
  const wire = customMaterial(e.shared, {
    vertex: /* glsl */ `
      varying vec3 vColor;
      void main(){
        vec4 p = modelMatrix * vec4(position, 1.0);
        vec3 d = p.xyz - cameraPosition;
        vColor = mix(vec3(.055,.072,.097), fogColor(d), fogAmount(p.xyz, length(d)));
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragment: 'varying vec3 vColor; void main(){ gl_FragColor=vec4(vColor,1.0); }',
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(wires, 3));
  root.add(new LineSegments(g, wire));
}

// The bullwheel lies flat. The spokes turn with the rope, at its
// linear speed divided by the radius. A pin at the high station takes
// the motor drive. The low axle is mounted on a tensioning slide.
function sheave(line: Group, mats: Finish, y: number, z: number) {
  const spindle = new Group();
  line.add(spindle);
  spindle.position.set(RETURN / 2, y + HAUL, z);
  const drum = new Batch();
  const b = drum.paint;
  const n = 20, r = -RETURN / 2;
  for (let j = 0; j < n; j++) {
    const a = TAU * j / n;
    at(b, Math.sin(a) * r, -0.101, Math.cos(a) * r).rotateY(a).box(0.327, 0.202, 0.109, OXIDE, RED);
    if (j % 2 === 0) at(b, Math.sin(a) * r / 2, -0.07, Math.cos(a) * r / 2).rotateY(a).box(0.09, 0.14, r, IRON, RED);
  }
  at(b, 0, -0.21, 0).prism(0.223, 0.223, 0.42, 10, { color: STEEL, capBottom: true, capTop: true });
  drum.build(spindle, mats);
  return spindle;
}

export const CALL: V3 = [1.68, 1.23, -1.66];
export const CORD: V3 = [-0.863, 1.534, -0.69];

/** Open-sided landing. The machines live at the very back, behind
 * the berth. The only enclosed room is a narrow operator's office. */
export function terminal(line: Group, mats: Finish, solid: Solid, ground: GroundAt, high: boolean) {
  const s = high ? RUN : 0, y = high ? RISE : 0;
  const sign = high ? 1 : -1;
  const group = new Group();
  group.position.set(0, y, s);
  line.add(group);
  const hall = new Batch();
  const { paint: b, wood, stone, lamp } = hall;
  const p = (x: number, y: number, z: number) => at(b, x, y, z);
  const g = (u: number, v: number) => ground(u, v + s) - y;
  const block = (x: number, z: number, w: number, d: number, top: number) => {
    const h = Math.min(top - 0.33, g(x, z) - 0.79);
    at(stone, x, h, z).box(w, top - h, d, SLATE, ZINC, 0.96);
    p(x, top, z).box(w * 0.84, 0.085, d * 0.84, IRON);
  };
  // Stringers, boards, coping and the two little fenders.
  for (const z of [-4.87, -1.72, 1.72, 4.87]) {
    for (const x of [1.64, 4.75]) {
      block(x, z, 0.69, 0.91, -0.416);
      if (x > 4 || Math.abs(z) > 4) {
        p(x, -0.29, z).box(0.17, 3.43, 0.17, IRON, STEEL);
        p(x, 0, z).box(0.273, 0.23, 0.27, SLATE);
      }
    }
    p(3.179, -0.313, z).box(3.91, 0.192, 0.179, IRON);
  }
  for (const x of [1.29, 3.05, 4.88]) p(x, -0.25, 0).box(0.141, 0.155, 10.84, IRON, STEEL);
  for (let i = 0; i < 52; i++) {
    const z = (i - 25.5) * 0.207;
    at(wood, 3.164, -0.112, z).box(3.83, 0.11, 0.202, STEEL, i % 7 === 0 ? ZINC : TIMBER, 1.2);
    p(1.46, 0, z).box(0.071, 0.013, 0.198, i % 9 ? YELLOW : CREAM);
  }
  p(1.204, -0.246, 0).box(0.077, 0.24, 10.82, SLATE, STEEL);
  for (const t of SIDES) {
    p(1.136, -0.352, 1.08 * t).box(0.059, 0.33, 0.4, COAL);
    p(3.17, 0.006, t * 5.28).box(3.86, 0.086, 0.123, STEEL);
    for (const z of [1.7, 3.31, 4.91]) p(1.48, 0, t * z).box(0.062, 1.03, 0.062, SLATE);
    for (const h of [0.46, 0.99]) {
      p(1.48, h, t * 3.32).box(0.069, 0.06, 3.24, STEEL);
      // Leave the opening for the walkway at the line end only.
      if (t === sign) p(3.13, h, t * 4.91).box(3.3, 0.06, 0.066, STEEL);
      else for (const x of [1.84, 4.42]) p(x, h, t * 4.91).box(0.75, 0.06, 0.066, STEEL);
      p(4.73, h, t * 3.32).box(0.065, 0.06, 3.22, STEEL);
    }
    brace(b, [1.6, 2.32, 4.87 * t], [2.45, 3.14, 4.87 * t], 0.088, SLATE);
  }

  // A short stair level across even on the side of the hill.
  const foot = Math.max(g(8.6, -1.16), g(8.6, 1.16), g(8.6, 0));
  const count = Math.max(5, Math.ceil(-foot / 0.167)), going = 3.52 / count;
  for (let i = 0; i < count; i++) {
    const dh = (foot - 0.015) * (i + 1) / count;
    const x = 5.08 + (i + 0.5) * going;
    at(wood, x, dh - 0.14, 0).box(going, 0.14, 2.54, SLATE, TIMBER, 1.07);
    p(x + going / 2 - 0.031, dh - 0.064, 0).box(0.073, 0.065, 2.54, STEEL);
    if (i % 3 === 0) for (const t of SIDES) p(x, dh - 0.08, 1.23 * t).box(0.071, 1.04, 0.072, STEEL);
  }
  for (const t of SIDES) {
    brace(b, [4.77, 1.13, 1.226 * t], [8.57, foot + 0.96, 1.226 * t], 0.082, ZINC);
    brace(b, [4.77, -0.21, 1.221 * t], [8.57, foot - 0.24, 1.221 * t], 0.185, SLATE);
  }

  // Sheet roof on four braced rafters. The fascia bears two slashes,
  // also painted on the bend and on the path out of the woods.
  for (const x of [1.58, 4.74]) p(x, 2.89, 0).box(0.151, 0.189, 10.98, IRON);
  for (const z of [-4.87, -1.72, 1.72, 4.87]) {
    p(3.31, 3.029, z).box(4.276, 0.118, 0.15, STEEL);
    for (const t of SIDES) {
      brace(b, [3.31, 3.84, z], [3.31 + 2.2 * t, 3.13, z], 0.121, IRON);
      brace(b, [3.31, 3.11, z], [3.31 + 1.09 * t, 3.49, z], 0.071, STEEL);
      brace(b, [4.75, 2.27, z], [4.75, 2.94, z + 0.72 * t], 0.084, SLATE);
    }
    p(3.31, 3.12, z).box(0.089, 0.66, 0.086, STEEL);
  }
  for (const t of SIDES) {
    for (let i = 0; i < 14; i++) {
      const z = (i - 6.5) * 0.81;
      p(3.31 + t * 1.11, 3.536, z).rotateZ(-t * 0.308).box(2.34, 0.069, 0.81, IRON, i % 5 ? SLATE : STEEL);
      p(3.31 + t * 1.11, 3.595, z + 0.4).rotateZ(-t * 0.308).box(2.34, 0.044, 0.039, STEEL);
      if (high) p(3.31 + t * 1.11, 3.609, z).rotateZ(-t * 0.308).box(2.35, 0.12 + i % 3 * 0.014, 0.808, SNOW);
    }
    p(3.31 + t * 2.17, 3.038, 0).box(0.093, 0.18, 11.38, OXIDE, RED);
  }
  p(3.31, 3.893, 0).box(0.236, high ? 0.31 : 0.091, 11.4, STEEL, high ? SNOW : ZINC);
  for (const z of [-1.65, 1.65]) {
    p(2.87, 2.786, z).box(1.16, 0.16, 0.19, IRON);
    at(lamp, 2.87, 2.741, z).box(0.87, 0.055, 0.087, LIGHT);
    hall.lights.push({ pos: [2.87, 2.66, z], range: 6.35, color: [1.23, 1.26, 1.16] });
    p(4.72, 2.844, z).box(0.201, 0.123, 0.215, STEEL);
  }
  p(4.9, 2.406, 0).box(0.075, 0.58, 2.11, SLATE, CREAM);
  for (const t of SIDES) p(4.955, 2.496, 0.36 * t).rotateX(0.49).box(0.064, 0.423, 0.21, IRON);
  p(4.955, 2.476, 0).rotateX(0.49).box(0.063, 0.45, 0.24, RED);

  // The reverse of the enamel sign is a section of the line. The
  // red cap is this platform and the little ticks mark the saddles.
  const profile = (s: number): V3 => [4.844, 2.547 + floorAt(s) * 0.0038, 0.79 - s / RUN * 1.58];
  for (let i = 0; i < SADDLES.length; i++) {
    const s = SADDLES[i];
    const [, yy, zz] = profile(s);
    if (i) brace(b, profile(SADDLES[i - 1]), profile(s), 0.034, IRON);
    if (s !== 0 && s !== RUN) p(4.845, yy - 0.089, zz).box(0.026, 0.089, 0.035, STEEL);
    else p(4.83, yy - 0.072, zz).box(0.061, 0.144, 0.129, Boolean(s) === high ? RED : IRON);
  }
  for (const dy of [0, 0.056]) for (let i = 0; i < 4; i++) {
    const wave = (j: number): V3 => [4.85, 2.455 + dy + (j % 2) * 0.026, 0.42 + j * 0.054];
    brace(b, wave(i), wave(i + 1), 0.022, IRON);
  }
  for (const j of SIDES) brace(b, [4.85, 2.668, -0.51], [4.85, 2.507, -0.51 + j * 0.151], 0.046, IRON);

  // Siding, the counter and wired lights in the little operating cabin.
  const cz = 3.68 * sign;
  for (let i = 0; i < 15; i++) {
    const x = 2.691 + i * 0.147;
    at(wood, x, 0.022, 4.83 * sign).box(0.14, 2.899, 0.119, STEEL, TIMBER, 1.4);
    at(wood, x, 0.022, 2.535 * sign).box(0.14, 1.08, 0.119, STEEL, TIMBER, 1.4);
  }
  for (const [h, size] of [[1.094, 0.107], [2.194, 0.762]]) p(3.702, h, 2.538 * sign).box(2.271, size, 0.165, SLATE, STEEL);
  p(3.702, 1.184, 2.46 * sign).box(2.4, 0.071, 0.413, STEEL, ZINC);
  for (const x of [2.601, 3.14, 4.156, 4.761]) p(x, 1.17, 2.533 * sign).box(0.064, 1.041, 0.073, IRON);
  for (const x of [2.602, 4.741]) {
    at(wood, x, 0.008, cz).box(0.109, 1.18, 2.3, STEEL, TIMBER);
    p(x, 2.194, cz).box(0.11, 0.761, 2.31, STEEL);
    for (const i of [-1, 0, 1]) p(x, 1.14, cz + i * 1.1).box(0.094, 1.06, 0.088, ZINC);
    p(x, 1.176, cz).box(0.18, 0.072, 2.4, ZINC);
  }
  p(3.92, 1.245, 2.85 * sign).box(0.721, 0.42, 0.37, SLATE);
  for (const x of [3.75, 4.12]) {
    p(x, 1.414, 2.648 * sign).box(0.204, 0.16, 0.051, IRON);
    at(lamp, x, 1.434, 2.617 * sign).box(0.161, 0.087, 0.018, [0.56, 0.64, 0.5]);
    p(x, 1.276, 2.663 * sign).box(0.086, 0.091, 0.09, COAL);
  }
  p(3.65, 2.663, cz).box(0.381, 0.152, 0.38, IRON);
  at(lamp, 3.65, 2.61, cz).box(0.231, 0.061, 0.22, LIGHT);
  hall.lights.push({ pos: [3.66, 2.38, cz], range: 4.9, color: [0.83, 0.67, 0.44] });
  // Bell circuit. The switch is reached from the platform.
  const [bx, by, bz] = CALL;
  p(bx, 0, bz).box(0.144, 1.44, 0.138, STEEL);
  p(bx, by - 0.23, bz).box(0.246, 0.517, 0.307, SLATE, STEEL);
  p(bx + 0.13, by - 0.151, bz).box(0.054, 0.232, 0.22, YELLOW);
  p(bx + 0.139, by - 0.041, bz).rotateZ(-Math.PI / 2).prism(0.066, 0.061, 0.096, 9, { color: RED, capTop: true });
  p(bx, 1.51, bz).prism(0.089, 0.089, 0.152, 8, { color: COAL });
  at(lamp, bx, 1.543, bz).prism(0.092, 0.092, 0.086, 8, { color: [0.96, 0.64, 0.19] });

  // Return wheel, track rope anchorage and its foundations.
  const z = sign * 4.15;
  for (const x of [-2.52, 0.64]) {
    block(x, z, 0.94, 1.37, -0.24);
    p(x, -0.223, z).box(0.224, 5.63, 0.281, IRON, STEEL);
    for (const t of SIDES) {
      block(x, z + t * 1.412, 0.68, 0.81, -0.29);
      brace(b, [x, -0.27, z + t * 1.412], [x, 3.83, z], 0.16, SLATE);
    }
  }
  p(-0.94, ROPE - 0.29, z).box(3.72, 0.211, 0.441, STEEL);
  p(0, ROPE - 0.137, z + sign * 0.43).box(0.221, 0.112, 1.33, IRON);
  p(RETURN / 2, HAUL - 0.51, z).box(0.18, 1.07, 0.214, ZINC);
  for (const k of [3.824, 4.022, 4.231]) p(-0.98, k, z).box(3.51, 0.098, 1.13, SLATE, STEEL);
  if (high) {
    // Vertical reduction gear, a drum brake on the fast shaft, and
    // the motor on a cradle slung below the head beams.
    p(-1.02, 3.21, z).box(0.92, 0.62, 0.8, IRON);
    for (let i = 0; i < 9; i++) p(-1.014, 3.22 + i * 0.063, z).box(1.019, 0.032, 0.91, STEEL);
    p(-1.36, 3.064, z).box(1.99, 0.151, 1.03, SLATE);
    for (const t of SIDES) {
      p(-2.2, 3.14, z + t * 0.382).box(0.082, 0.743, 0.073, STEEL);
      p(-1.585, 3.17, z + t * 0.27).box(0.151, 0.485, 0.175, OXIDE);
    }
    for (const [x, d, r, c] of [
      [-1.98, 0.67, 0.085, ZINC], [-1.65, 0.164, 0.266, SLATE],
      [-2.28, 0.596, 0.271, IRON], [-2.346, 0.091, 0.231, STEEL],
    ] as const) p(x, 3.517, z).rotateZ(-Math.PI / 2).prism(r, r, d, 10, { color: c, capTop: true, capBottom: true });
    for (let i = 0; i < 8; i++) p(-1.965, 3.495, z).rotateX(i * Math.PI / 4).translate(0, 0.253, 0).box(0.5, 0.061, 0.036, SLATE);
    // The power riser ducks under the operating cabin.
    p(-2.6, -0.45, z + 0.209).box(0.061, 4.05, 0.064, COAL);
    p(-2.382, 3.532, z + 0.209).box(0.506, 0.067, 0.064, COAL);
  } else {
    // A gravity take-up. Two falls from the sliding axle pass over
    // the end pulleys and down to a stack of cast slabs in steel guides.
    const end = z - 2.092;
    block(-0.98, end, 1.731, 1.31, -0.376);
    for (const t of SIDES) {
      const x = -0.98 + 0.401 * t;
      p(x, 3.88, z - 0.852).box(0.171, 0.165, 2.59, IRON);
      p(x, 4.044, z - 0.981).box(0.107, 0.044, 2.141, ZINC);
      p(-0.98 + 0.694 * t, -0.38, end).box(0.087, 4.47, 0.168, SLATE);
      brace(b, [-0.98 + 0.694 * t, 0.77, end], [x, 3.933, z - 0.81], 0.087, IRON);
      wheel(b, x, 4.099, end + 0.187, 0.174, RED);
      p(x, 4.283, z - 1.057).box(0.03, 0.031, 1.7, COAL);
      p(x, 2.18, end).prism(0.022, 0.022, 1.976, 5, { color: COAL });
    }
    p(-0.98, 4.08, end + 0.179).box(1.517, 0.088, 0.081, STEEL);
    for (let i = 0; i < 8; i++) p(-0.98, 0.603 + i * 0.201, end).box(1.21, 0.193, 0.752, IRON, SLATE);
    for (const t of SIDES) p(-0.98 + 0.401 * t, 0.572, end).box(0.069, 1.713, 0.776, STEEL);
    // A low barrier leaves the travel of the weight clear underneath.
    for (const t of SIDES) p(-0.98 + 0.973 * t, -1.433, end - 0.844).box(0.067, 1.577, 0.067, ZINC);
    for (const h of [-0.477, 0.032]) p(-0.98, h, end - 0.844).box(2.051, 0.068, 0.068, YELLOW);
  }
  block(0, sign * 9.6, 1.75, 1.96, 0.387);
  p(0, 0.389, sign * 9.6).box(0.31, 0.26, 0.37, IRON);
  hall.build(group, mats, solid);
  // Deck and stair each bear on a continuous surface. The open joint
  // between two boards can never be wide enough to lose a foot down.
  const tread = new DeckShape().floor(1.155, 5.088, -5.4, 5.4, 0)
    .face([5.08, 0, -1.27], [8.6, foot, -1.27], [8.6, foot, 1.27], [5.08, 0, 1.27]);
  const ramp = new Mesh(tread.build());
  group.add(ramp);
  solid.add(ramp, { wall: false });
  group.remove(ramp);
  ramp.geometry.dispose();
  return sheave(line, mats, y, s + z);
}

// An inspection walk for reaching the return sheaves with the car
// stopped. The footway has its own pair of suspension ropes. Keep the
// car side of the span clear of the swing of the cabin.
const PIERS = [5.36, 82, 192, 255, RUN - 5.36];
const DECK = [0, 21.86, 49.06, 59.72, RISE];
const DIP = [1.71, 3.41, 1.18, 0.21];

export function walkway(s: number) {
  const i = s < PIERS[1] ? 0 : s < PIERS[2] ? 1 : s < PIERS[3] ? 2 : 3;
  const f = (s - PIERS[i]) / (PIERS[i + 1] - PIERS[i]);
  return DECK[i] * (1 - f) + f * DECK[i + 1] - 4 * DIP[i] * f * (1 - f);
}

export function* catwalk(root: Group, mats: Finish, solid: Solid, ground: GroundAt) {
  const batch = new Batch(), { wood, stone, lamp, lights } = batch;
  const paint = new Builder();
  const deck = new Builder();
  const centre = 3.13, half = 0.941;
  const amber: RGB = [1.34, 0.668, 0.182];
  const lead: RGB = [0.26, 0.28, 0.32];
  const silver: RGB = [0.773, 0.81, 0.78];
  const hang = (i: number, t: number) => DECK[i] * (1 - t) + DECK[i + 1] * t
    + 5.47 - 4 * (DIP[i] + 3.93) * t * (1 - t);
  const marker = (side: number, y: number, z: number) => {
    const x = centre + 1.014 * side;
    at(paint, x, y + 1.005, z).box(0.208, 0.194, 0.224, SLATE, STEEL);
    at(lamp, x, y + 1.191, z).prism(0.063, 0.057, 0.158, 6, { color: amber });
    at(paint, x, y + 1.348, z).box(0.173, 0.054, 0.19, IRON, ZINC);
    lights.push({ pos: [x - 0.118 * side, y + 1.27, z], range: 4.93, color: [1.52, 0.817, 0.282] });
  };

  for (let k = 0; k < PIERS.length; k++) {
    yield;
    const z = PIERS[k], y = DECK[k];
    const end = k === 0 || k === 4;
    for (const d of SIDES) {
      const x = centre + 1.132 * d;
      const base = Math.min(ground(x, z), y - 0.96);
      at(stone, x, base - 0.97, z).box(0.93, 1.38, 1.27, IRON, ZINC);
      at(paint, x, base + 0.41, z).box(0.61, 0.13, 0.79, COAL);
      at(paint, x, base + 0.54, z).box(0.212, y + 5.04 - base, 0.256, IRON, STEEL);
      const n = Math.ceil((y - base - 0.6) / 3.25);
      for (let j = 0; j < n; j++) {
        const h = (y - base - 0.72) / n;
        const low = base + 0.53 + j * h;
        brace(paint, [x, low, z], [2 * centre - x, low + h, z], 0.097, SLATE);
        if (d === 1) at(paint, centre, low + h, z).box(2.342, 0.105, 0.17, STEEL);
      }
      at(paint, x, y + 5.33, z).box(0.47, 0.274, 0.57, STEEL);
      at(paint, x, y + 0.48, z).box(0.222, 0.436, 0.266, YELLOW);
      if (end) {
        const t = z < 40 ? -1 : 1;
        brace(paint, [x, y + 5.44, z], [x, y - 0.37, z + t * 9.84], 0.061, COAL);
        at(stone, x, y - 1.964, z + t * 9.84).box(0.66, 1.719, 0.9, SLATE, STEEL);
      }
    }
    at(paint, centre, y + 5.07, z).box(2.44, 0.23, 0.32, IRON, ZINC);
    if (!end) for (const d of SIDES) {
      brace(paint, [centre + d * 1.14, y + 3.77, z], [centre + d * 0.24, y + 5.086, z], 0.125, STEEL);
    }
    if (k === 4) continue;
    const run = PIERS[k + 1] - z;
    const count = Math.ceil(run / 3.22);
    for (let j = 0; j < count; j++) {
      const t = j / count, u = (j + 1) / count;
      const s = z + run * t, next = z + run * u;
      const h = walkway(s), H = walkway(next);
      // A continuous surface under the grating. The repeating silver
      // edges mark where two removable panels meet over each crossbeam.
      const a = centre - half, b = centre + half;
      deck.quad([a, h, s], [a, H, next], [b, H, next], [b, h, s], [0, 0, 1.8, 3.6], SLATE, STEEL, STEEL, SLATE);
      at(paint, centre, h - 0.192, s).box(2.179, 0.166, 0.13, IRON);
      at(wood, centre, h, s).box(1.86, 0.016, 0.055, silver);
      for (const d of SIDES) {
        const x = centre + d * half;
        for (const high of [0.033, 0.56, 1.08]) {
          brace(paint, [x, h + high, s], [x, H + high, next], high < 0.1 ? 0.142 : 0.049, high > 1 ? ZINC : IRON);
        }
        const rail = x + d * 0.061;
        const top = hang(k, t);
        brace(paint, [rail, top, s], [rail, hang(k, u), next], 0.069, IRON);
        at(paint, x, h - 0.148, s).box(0.066, 1.28, 0.068, STEEL);
        at(paint, rail, h - 0.169, s).box(0.031, top - h + 0.18, 0.033, SLATE);
        at(paint, rail, top - 0.08, s).box(0.092, 0.138, 0.112, STEEL);
        if (j % 4 === 2) at(paint, x, h + 0.79, s).box(0.076, 0.178, 0.078, YELLOW);
      }
      if (j % 7 === 2) marker(j % 2 ? -1 : 1, h, s);
    }
  }
  yield;
  const mesh = new Mesh(deck.bake(lights).build(), mats.paint);
  mesh.name = 'crossing/walk';
  root.add(mesh);
  solid.add(mesh, { wall: false });
  // Only the rails and supports are walls. The walking surface above
  // has no risers to catch a toe or a fast low pass.
  yield;
  const m = new Mesh(paint.bake(lights).build(), mats.paint);
  m.name = 'crossing/rail';
  root.add(m);
  solid.add(m);
  batch.build(root, mats);
  return lights.map(l => l.pos);
}
