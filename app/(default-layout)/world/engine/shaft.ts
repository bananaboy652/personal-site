// Two-sided car. The same stamp is on the lintel and the far shutter
// so you can recognise it on a return trip, even with the door up.
import { type Group, Mesh, type Texture } from 'three';
import type { AudioEngine } from './audio';
import { Builder, type V3 } from './builder';
import type { Engine } from './engine';
import { play } from './foley';
import { type RGB, scaleRGB } from './math';
import type { Bay } from './serviceLift';
import { psxMaterial } from './shaders';

const black: RGB = [0.019, 0.022, 0.028], tread: RGB = [0.06, 0.063, 0.066];
const blue: RGB = [0.079, 0.119, 0.174], cold: RGB = [0.211, 0.225, 0.239];
const plate: RGB = [0.147, 0.143, 0.124], cream: RGB = [0.81, 0.753, 0.591];
const brass: RGB = [0.474, 0.304, 0.136], light: RGB = [1.1, 0.914, 0.647];

function stamp(b: Builder, place: Bay['to']) {
  b.push().translate(0, -0.19, 0).box(0.72, 0.374, 0.031, black, cold)
    .translate(0, 0.014, 0.019).box(0.693, 0.344, 0.015, [0.06, 0.091, 0.108]).pop();
  const line = (x: number, y: number, X: number, Y: number, col = cream, w = 0.019) => {
    b.push().translate(x, y, 0.03).rotateZ(Math.atan2(x - X, Y - y))
      .box(w, Math.hypot(X - x, Y - y), 0.009, col).pop();
  };
  if (place === 'switchback') {
    for (const [x, h, w] of [[-0.086, 0.119, 0.149], [0.102, 0.055, 0.119]]) {
      line(x - w, -0.053, x, h);
      line(x, h, x + w, -0.053);
      line(x - w * 0.45, h - 0.069, x + w * 0.44, h - 0.069, [0.416, 0.687, 0.869]);
    }
    line(-0.244, -0.112, 0.219, -0.112);
  } else if (place === 'relay') {
    line(-0.054, -0.113, 0, 0.126);
    line(0, 0.126, 0.054, -0.113);
    line(-0.134, -0.112, 0.134, -0.112);
    for (const d of [-1, 1]) for (const k of [0.123, 0.199]) {
      line(d * (k - 0.043), 0.128, d * k, 0.048);
      line(d * k, 0.048, d * (k - 0.043), -0.032);
    }
    line(0, 0.076, 0, 0.133, [1, 0.257, 0.14], 0.032);
  } else {
    line(0, -0.063, 0, 0.127, cream, 0.051);
    line(-0.052, 0.079, 0.052, 0.079);
    line(-0.215, -0.043, 0.206, 0.055);
    for (const x of [-0.175, -0.035, 0.105]) {
      line(x - 0.041, -0.108, x + 0.028, -0.074);
      line(x + 0.028, -0.074, x + 0.101, -0.108);
    }
  }
  for (const x of [-0.31, 0.31]) b.push().translate(x, 0, 0.031).box(0.014, 0.016, 0.017, cold).pop();
}

function slats(b: Builder) {
  const base: RGB = [0.128, 0.151, 0.164];
  for (let i = 0; i < 18; i++) {
    const v = 0.386 + i / 21 + 0.051 * Math.cos(i * 2.357);
    b.push().translate(0, i * 0.136, 0).box(2.113, 0.121, 0.051, scaleRGB(base, v), scaleRGB(base, v * 1.11))
      .translate(0, 0.118, 0).box(2.112, 0.018, 0.058, black, scaleRGB(cold, v)).pop();
    for (const x of [-0.868, 0.868]) b.push().translate(x, i * 0.136 + 0.064, 0)
      .box(0.018, 0.018, 0.06, scaleRGB(cold, v)).pop();
  }
}

export function furnishings(e: Engine, root: Group, white: Texture, bay: Bay) {
  // Local light stays on in the lift while the sky and all the other
  // lights change. The bright parts are cut into the same pass.
  const mat = psxMaterial(e.shared, { map: white, vertexColors: true, lit: false });
  const b = new Builder(), dark = bay.to === 'overlook' ? blue : scaleRGB(plate, 0.53);
  const at = (x: number, y: number, z: number) => b.reset().translate(x, y, z);
  const block = (at: V3, dims: V3, a: RGB, c = a) => b.reset().translate(...at).box(...dims, a, c);
  block([0, -0.24, -1.418], [3.238, 0.253, 3.606], black, plate);
  block([0, 0.004, -1.442], [2.386, 0.018, 3.211], tread);
  for (let i = 0; i < 17; i++) {
    const y = 0.019 + (i % 3) * 0.001;
    block([0, y, -2.947 + i * 0.174], [2.366, 0.004, 0.163], scaleRGB(plate, 0.483 + 0.23 * Math.sin(i / 6)));
  }
  for (const z of [-2.7, -0.361]) {
    block([0, 0.023, z], [2.376, 0.006, 0.091], brass);
    for (let j = -6; j < 7; j++) at(j * 0.18, 0.027, z).rotateY(0.532).box(0.079, 0.003, 0.106, black);
  }
  // Hood, soffit, drip edges and the sealed tubes over the car.
  block([0, 2.511, -1.491], [2.67, 0.73, 3.146], plate, black);
  block([0, 3.205, -1.384], [3.538, 0.21, 3.898], dark, cold);
  block([0, 3.167, 0.48], [3.582, 0.06, 0.159], black, dark);
  for (let i = -3; i <= 3; i++) block([0.49 * i, 3.413, -1.364], [0.039, 0.027, 3.814], dark);
  for (const z of [-2.437, -0.554]) {
    block([0, 2.439, z], [1.267, 0.077, 0.278], black, dark);
    block([0, 2.428, z], [1.092, 0.032, 0.217], light);
  }
  block([0, 0, -3.157], [3.224, 3.29, 0.201], black);
  for (const d of [-1, 1]) {
    block([1.425 * d, 0, -1.48], [0.409, 3.257, 3.296], black, dark);
    block([1.315 * d, -0.06, 0], [0.592, 3.254, 0.323], black, dark);
    block([1.041 * d, 0, 0], [0.096, 2.546, 0.364], tread, cold);
    block([1.528 * d, 0.04, 0.161], [0.103, 3.137, 0.093], black, cold);
    at(1.271 * d, 0.979, 0.179).box(0.221, 0.464, 0.065, tread, cold)
      .translate(0, 0.045, 0.035).box(0.159, 0.33, 0.021, black)
      .translate(0, 0.074, 0.021).box(0.066, 0.162, 0.012, brass, cream);
    for (let j = 0; j < 6; j++) {
      const atZ = -0.268 - 0.5 * j;
      block([1.208 * d, 0.173, atZ], [0.035, 2.332, 0.476], scaleRGB(tread, 0.85), scaleRGB(cold, 0.82));
      for (const y of [0.288, 2.238]) block([1.185 * d, y, atZ + 0.184], [0.02, 0.029, 0.033], black);
      if (!(j % 2)) block([1.131 * d, 0.879, atZ - 0.228], [0.151, 0.08, 0.05], plate);
    }
    block([1.051 * d, 0.92, -1.509], [0.069, 0.063, 2.799], brass, cream);
    block([1.066 * d, 0.15, -1.533], [0.066, 0.173, 2.822], black, plate);
    block([1.07 * d, 0, -3.047], [0.162, 2.463, 0.246], black, cold);
    block([d * 1.271, 0.013, -0.022], [0.101, 2.392, 0.103], black);
  }
  // A shut door at the other end and a steeply lit lintel.
  slats(at(0, 0, -3.027));
  stamp(at(0, 1.714, -2.981), bay.to);
  // Rubber stops take the blow from the lip of a trolley.
  for (const d of [-1, 1]) {
    block([0.704 * d, 0.053, -2.883], [0.473, 0.162, 0.151], tread, cold);
    block([0.704 * d, 0.074, -2.802], [0.439, 0.139, 0.085], black, tread);
  }
  block([0, 2.435, 0.075], [2.759, 0.739, 0.196], black, dark);
  stamp(at(0, 2.822, 0.199).scale(1.23), bay.to);
  for (const j of [-1, 0, 1]) {
    const x = 0.729 + 0.145 * j;
    at(x, 2.803, 0.199).rotateX(Math.PI / 2).prism(0.061, 0.054, 0.047, 8, { color: brass, colorTop: light, capTop: true });
  }
  block([-0.769, 2.661, 0.198], [0.456, 0.276, 0.026], tread);
  for (let j = 0; j < 6; j++) block([-0.769, 2.681 + j * 0.041, 0.218], [0.403, 0.02, 0.034], black, cold);
  const brake = new Builder();
  for (const z of [-2.934, -0.111]) brake.reset().translate(0, 2.224, z).box(0.38, 0.075, 0.039, [1.185, 0.3, 0.1]);
  const tell = new Mesh(brake.build(), mat);
  const slat = new Builder();
  slats(slat);
  const front = new Mesh(slat.build(), mat);
  root.add(new Mesh(b.build(), mat), tell);
  return { front, tell };
}

export function rollers(a: AudioEngine, opening: boolean) {
  play(a, 'steel-shutter', 1.46, m => {
    m.noise(0, 176, 1.32, 0.12, 0.16);
    m.ring(0, 208, 0.064, 0.184);
    m.noise(0.028, 876, 1.84, 1.033, 0.085, 0.55);
    m.ring(0, 119, 0.557, 0.114, -0.049, 0.133);
    for (let i = 0; i < 18; i++) {
      const t = 1.049 * (Math.acos(1 - (2 * i + 1) / 18) / Math.PI);
      m.noise(t, 1316, 1.783, 0.029, 0.132);
      m.ring(t + 0.003, 434 + 14 * m.r(), 0.016, 0.118, 0.068);
      m.ring(t + 0.011, 1312, 0.027, 0.032);
    }
    m.ring(1.032, 81, 0.086, 0.591, 0.243);
    m.noise(1.028, 307, 0.761, 0.084, 0.32);
    m.grit(1.062, 0.114, 16, 2544, 0.099);
  }, opening ? 0.183 : 0.238, -0.036, 0.319, opening ? 0.998 : 0.967);
}

export function motor(a: AudioEngine, arrival: boolean) {
  play(a, arrival ? 'goods-stop' : 'goods-start', 1.283, m => {
    m.ring(0.006, 46, 0.231, 0.615, arrival ? 0.294 : -0.197, 0.017);
    m.ring(0.008, 101, 0.218, 0.278, 0.094);
    m.noise(0.011, 193, 1.03, 0.172, 0.224);
    m.ring(0.163, 479, 0.162, 0.129);
    m.grit(0.025, 0.132, 9, 819, 0.142);
    if (arrival) {
      m.ring(0.259, 808, 0.344, 0.181);
      m.ring(0.261, 816, 0.182, 0.113);
      m.ring(0.259, 1737, 0.271, 0.042);
    }
  }, 0.305, 0, 0.444);
}
