// Four and a half metres of rigid hull, an inflatable collar and a
// long-shaft outboard. The keeper leaves her facing the east channel.
import { Group, Mesh } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { SPAN, lettering } from '../../engine/dials';
import type { Engine } from '../../engine/engine';
import { type RGB, clamp, scaleRGB } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Textures } from '../../engine/textures';
import { Vehicle } from '../../engine/vehicle';
import { SEA } from './terrain';

const charcoal: RGB = [0.148, 0.151, 0.167], rubber: RGB = [0.279, 0.263, 0.252];
const orange: RGB = [1.064, 0.389, 0.118], cord: RGB = [1.25, 0.94, 0.557];
const dull: RGB = [0.496, 0.512, 0.549], bright: RGB = [1.112, 1.067, 0.919];
const coat: RGB = [0.861, 0.864, 0.784], ink: RGB = [0.128, 0.16, 0.219];
const wheel: V3 = [0, 0.989, -0.581];

// Centre of the collar at each section, radius, and the angle of
// its outward normal in plan. The furthest two stations turn round
// the stem. Local +Z goes forward and +X is port.
const ribs = [
  [0.798, 0.541, -2.304, 0.074, 0],
  [0.798, 0.521, -2.195, 0.167, 0],
  [0.798, 0.518, -1.859, 0.231, 0],
  [0.798, 0.518, -1.283, 0.231, 0],
  [0.798, 0.523, -0.645, 0.231, 0],
  [0.798, 0.526, 0.114, 0.231, 0],
  [0.788, 0.549, 0.773, 0.231, 0.082],
  [0.701, 0.614, 1.341, 0.229, 0.313],
  [0.476, 0.689, 1.784, 0.218, 0.666],
  [0.266, 0.758, 2.002, 0.213, 1.147],
  [0, 0.769, 2.043, 0.211, Math.PI / 2],
];

export function tender(e: Engine, tex: Textures, quay: { x: number; z: number }, swell: (x: number, z: number) => number) {
  const shell = new Group(), body = new Builder(), lights = new Builder(), lid = new Builder();
  const deck = new DeckShape();
  const at = (x: number, y: number, z: number) => body.reset().translate(x, y, z);
  const rail = (p: V3, q: V3, w: number, c: RGB, lit = false) => {
    const x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2];
    const len = Math.hypot(x, y, z);
    (lit ? lights : body).reset().translate(...p).rotateY(Math.atan2(x, z)).rotateX(Math.acos(y / len))
      .box(w, len, w, scaleRGB(c, 0.862), c);
  };

  // Light grey underneath, the orange cloth of five chambers, a
  // rubbing strake and reflector patches at the seams.
  for (const sign of [-1, 1]) {
    const tube = (i: number, ang: number, extra = 0): V3 => {
      const [x, y, z, r, a] = ribs[i];
      const u = (r + extra) * Math.cos(ang);
      return [sign * (x + u * Math.cos(a)), y + (r + extra) * Math.sin(ang), z + u * Math.sin(a)];
    };
    at(0.798 * sign, 0.541, -2.303).rotateX(-Math.PI / 2)
      .prism(0.076, 0.048, 0.028, 7, { color: rubber, colorTop: ink, capTop: true });
    // Screws pinch the two mounting brackets against the transom.
    at(sign * 0.129, 0.31, -1.934).box(0.061, 0.313, 0.291, ink, dull)
      .translate(0, 0.126, 0.193).rotateX(1.57).prism(0.016, 0.022, 0.123, 6, { color: dull });
    for (let i = 0; i + 1 < ribs.length; i++) {
      const p = ribs[i], q = ribs[i + 1];
      for (let f = -5; f < 5; f++) {
        const a = (f - 0.5) * Math.PI / 5, b = a + Math.PI / 5;
        const c = i === 0 || f === 0 ? charcoal : f < -1 || f === 4 ? rubber : orange;
        const k = i === 1 ? 0.74 : f === 0 ? 0.92 : 1;
        const [lo, hi] = sign > 0 ? [a, b] : [b, a];
        body.reset().quad(tube(i, lo), tube(i, hi), tube(i + 1, hi), tube(i + 1, lo),
          [0, 0, 0.24, 1], scaleRGB(c, k), scaleRGB(c, k), c, c);
      }
      if (i < 2) continue;
      if (i === 4 || i === 7) {
        for (let n = 1; n < 5; n++) {
          const p = tube(i, (n - 0.5) * Math.PI / 5, 0.001);
          const q = tube(i, (n + 0.5) * Math.PI / 5, 0.001);
          rail(p, q, 0.014, scaleRGB(orange, 0.62));
        }
      }
      const a = tube(i, -1.58), b = tube(i + 1, -1.58);
      const chine = ([, , z]: number[]): V3 => [0, Math.max(0, z - 0.99) * 0.471, z];
      body.reset().quad(a, b, chine(q), chine(p), undefined, dull, coat, ink, ink);
      const floor = ([x, , z]: number[]): V3 => [x * sign, Math.max(0.296, (z - 0.97) * 0.32 + 0.296), z];
      const L = floor(p), R = floor(q), C: V3 = [0, R[1], R[2]], D: V3 = [0, L[1], L[2]];
      body.quad(L, D, C, R, undefined, dull, coat, coat, dull);
      deck.face(L, D, C, R).wall(L[0], L[2], R[0], R[2], -0.88, q[1] + 0.265);
      if (i % 2 === 0 && i < 9) {
        const [x, y, z] = p;
        at(x * sign, y + 0.221, z).rotateY(-p[4] * sign).box(0.135, 0.019, 0.062, bright);
      }
      const start = tube(i, 0.721, 0.013), end = tube(i + 1, 0.721, 0.013);
      const low: V3 = [(start[0] + end[0]) / 2 + 0.069 * sign, (start[1] + end[1]) / 2 - 0.089, (start[2] + end[2]) / 2];
      if (i < 8) {
        rail(start, low, 0.017, cord);
        rail(low, end, 0.017, cord);
        at(...start).box(0.059, 0.044, 0.111, rubber);
      }
      // Keep the swell below the sole when the boat rolls over a crest.
      lid.quad([sign * p[0], p[1], p[2]], [sign * q[0], q[1], q[2]], [0, q[1], q[2]], [0, p[1], p[2]], undefined, bright);
    }
  }

  at(0, 0.111, -1.821).box(1.494, 0.438, 0.077, ink, coat);
  deck.wall(-0.8, -1.821, 0.8, -1.821, -0.88, 0.916);
  // Non-slip ribs, fuel can and stern seat with a padded back.
  for (let i = -5; i <= 5; i++) at(i * 0.096, 0.294, -0.26).box(0.019, 0.011, 2.46, dull);
  at(-0.351, 0.301, -1.485).box(0.346, 0.202, 0.474, ink, orange)
    .translate(0.073, 0.189, -0.14).prism(0.049, 0.049, 0.046, 7, { color: charcoal, capTop: true });
  at(0, 0.304, -1.079).box(0.827, 0.342, 0.449, rubber, coat).translate(0, 0.342, 0)
    .box(0.844, 0.081, 0.458, charcoal, dull);
  at(0, 0.702, -1.344).rotateX(-0.117).box(0.844, 0.273, 0.075, ink, rubber);
  deck.box(-0.418, 0.418, -1.383, -0.841, 0.295, 0.728);
  // A low console, two gauges and a push-pull throttle.
  at(0, 0.301, -0.129).box(0.628, 0.612, 0.52, dull, coat)
    .translate(0, 0.591, 0).box(0.686, 0.161, 0.561, dull, bright);
  at(0, 1.035, -0.246).rotateX(0.392).box(0.582, 0.119, 0.184, charcoal, ink);
  const face = lettering([7, 6], 10);
  const needles: Mesh[] = [];
  const flat = psxMaterial(e.shared, { map: tex.white, lit: false, vertexColors: true });
  const inked = psxMaterial(e.shared, { map: face, lit: false, tint: [0.82, 1.137, 1.056] });
  for (let i = 0; i < 2; i++) {
    const x = i ? -0.126 : 0.126;
    at(x, 1.12, -0.326).rotateX(-1.18).prism(0.074, 0.069, 0.042, 8, { color: dull, colorTop: rubber, capTop: true });
    const dial = new Group(), disc = new Builder(), pointer = new Builder();
    dial.rotation.set(-0.391, Math.PI, 0, 'YXZ');
    dial.position.set(x, 1.138, -0.37);
    const r = 0.059;
    disc.quad([-r, -r, 0], [r, -r, 0], [r, r, 0], [-r, r, 0], [i / 2, 0, (i + 1) / 2, 1]);
    pointer.translate(0, -0.008, 0.003).box(0.0044, 0.057, 0.002, cord, [1.12, 0.272, 0.068]);
    const needle = new Mesh(pointer.build(), flat);
    needles.push(needle);
    dial.add(new Mesh(disc.build(), inked), needle);
    shell.add(dial);
  }
  rail([0, 0.909, -0.393], wheel, 0.059, charcoal);
  rail([-0.344, 0.799, -0.211], [-0.399, 1.029, -0.304], 0.039, dull);
  at(-0.398, 1.023, -0.305).box(0.097, 0.055, 0.054, rubber, orange);
  deck.box(-0.33, 0.33, -0.395, 0.13, 0.296, 1.11);
  at(0, 0.324, 1.326).box(0.915, 0.302, 0.698, ink, coat).translate(0, 0.303, 0)
    .box(0.919, 0.038, 0.701, dull, rubber);
  deck.box(-0.458, 0.458, 0.974, 1.679, 0.296, 0.664);
  // The little two-colour light faces the bow. White all round on
  // the after pole, high enough to be seen over the driver's head.
  for (const d of [-1, 1]) {
    const color: RGB = d === 1 ? [1, 0.172, 0.054] : [0.13, 0.949, 0.573];
    at(d * 0.31, 0.979, 0.048).box(0.081, 0.129, 0.143, charcoal);
    lights.reset().translate(d * 0.35, 1.002, 0.083).box(0.052, 0.062, 0.091, color);
  }
  at(0.529, 0.35, -1.616).box(0.042, 1.75, 0.042, rubber, bright)
    .translate(0, 1.682, 0).box(0.106, 0.069, 0.106, ink);
  lights.reset().translate(0.529, 2.091, -1.616).prism(0.048, 0.05, 0.092, 6, { color: [1.2, 1.12, 0.913], capTop: true });
  body.bake([{ pos: [0, 1.284, 0.057], color: [0.211, 0.283, 0.31], range: 2.3 }]);
  const mat = psxMaterial(e.shared, { map: tex.white, vertexColors: true, twoSided: true });
  const hidden = psxMaterial(e.shared, { map: tex.white, twoSided: true });
  hidden.colorWrite = false;
  const cover = new Mesh(lid.build(), hidden);
  cover.renderOrder = 1;
  const motor = new Builder();
  motor.translate(0, -0.379, 0).box(0.132, 1.059, 0.205, ink, dull);
  motor.reset().translate(0, 0.439, -0.046).box(0.281, 0.243, 0.323, rubber, charcoal);
  for (const [y, w, W, h] of [[0.654, 0.198, 0.267, 0.111], [0.765, 0.267, 0.263, 0.314], [1.079, 0.263, 0.21, 0.061]]) {
    motor.reset().translate(0, y, -0.071).scale(0.826, 1, 1.17).prism(w, W, h, 8, { color: ink, colorTop: y > 1 ? dull : rubber, capTop: true, twist: 0.5 });
  }
  motor.reset().translate(0, 0.803, -0.071).scale(0.826, 1, 1.17).prism(0.27, 0.269, 0.053, 8, { color: orange, colorTop: cord, twist: 0.5 });
  motor.reset().translate(0, -0.069, -0.031).box(0.288, 0.017, 0.399, charcoal, dull);
  motor.reset().translate(0, -0.241, -0.217).rotateX(Math.PI / 2)
    .prism(0.074, 0.047, 0.35, 8, { color: ink, colorTop: dull, capTop: true, capBottom: true });
  for (let j = 0; j < 3; j++) motor.reset().translate(0, -0.241, -0.164).rotateZ(j * 2.094)
    .rotateX(0.15).rotateY(0.461).box(0.103, 0.167, 0.018, dull, coat);
  for (let j = 0; j < 4; j++) motor.reset().translate(0, 0.913 + 0.029 * j, -0.357).box(0.119, 0.018, 0.014, ink);
  const drive = new Mesh(motor.build(), mat);
  drive.position.z = -2.032;
  const rim = new Mesh(new Builder().helm(0.141, rubber, 0.024).build(), mat);
  rim.position.set(...wheel);
  rim.rotation.x = 0.437;
  shell.add(new Mesh(body.build(), psxMaterial(e.shared, { map: tex.white, baked: true, vertexColors: true, twoSided: true })),
    new Mesh(lights.build(), flat), cover, drive, rim);

  const a = -Math.PI / 8, u = 3.6, w = 2.735;
  shell.position.set(quay.x + Math.cos(a) * w + Math.sin(a) * u, SEA - 0.23, quay.z - Math.sin(a) * w + Math.cos(a) * u);
  shell.rotation.y = -0.1634;
  const launch = new Vehicle(e, {
    object: shell, kind: 'boat', label: 'Take the launch', forward: Math.PI, half: [1.034, 2.285],
    maxSpeed: 17.8, accel: 4.62, turn: 54, reverse: 3.92, draft: 0.23, swell, chase: [7.23, 2.691],
    seat: [0, 1.363, -1.053], helm: { at: wheel, radius: 0.141, lean: 0.437 }, out: [0, 0.31, 0.604],
  });
  launch.deck = new Deck(shell, deck.build(), 'metal');
  launch.interactable.id = 'tender';
  return {
    launch, face,
    update(dt: number) {
      const p = e.camera.position;
      shell.visible = Math.hypot(launch.x - p.x, launch.y - p.y, launch.z - p.z) < 461;
      if (!shell.visible) return;
      if (!launch.occupied && !launch.moved) launch.moor(dt, SEA);
      needles[0].rotation.z = SPAN * (1 - 2 * clamp(launch.kmh / 70));
      const revs = launch.occupied ? 700 + launch.rpm * 4500 : 0;
      needles[1].rotation.z = SPAN * (1 - 2 * clamp(revs / 6000));
      drive.rotation.y = launch.steer * 0.558;
      rim.rotation.z = launch.steer * 2.85;
    },
  };
}
