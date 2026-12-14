// Black-faced ewes. Their feet stay in place when they raise their heads.
// A flock notices an engine coming up the road well before a walker.
import { Group, Mesh, Vector3, type ShaderMaterial } from 'three';
import { Builder } from '../../engine/builder';
import { contact } from '../../engine/contact';
import type { Engine, Interactable } from '../../engine/engine';
import { play, type Foley } from '../../engine/foley';
import { hearing } from '../../engine/hearing';
import { type RGB, TAU, clamp, smooth } from '../../engine/math';
import { PASTURE } from './pasture';
import type { GroundAt } from './stays';
import { strut } from './station';

const coal: RGB = [0.181, 0.179, 0.179], dark: RGB = [0.066, 0.059, 0.055], ash: RGB = [0.391, 0.347, 0.329];
const wool: RGB = [0.762, 0.701, 0.563], cream: RGB = [1.359, 1.299, 1.173];

function head() {
  const b = new Builder();
  const tuft = { detail: 0, jitter: 0.136, color: wool, colorTop: cream };
  b.translate(0, 0.038, 0.144).blob(0.167, { ...tuft, detail: 1, squash: [1, 1.13, 1.31] });
  b.reset().translate(0, 0.092, 0.296).blob(0.123, { ...tuft, squash: [1.09, 1.18, 1.24] });
  b.reset().translate(0, 0.107, 0.406).rotateX(0.43)
    .blob(0.124, { detail: 1, jitter: 0.033, squash: [0.827, 0.935, 1.312], color: dark, colorTop: ash })
    .translate(0, -0.03, 0.139).blob(0.084, { detail: 1, jitter: 0.046, squash: [0.943, 0.88, 1.22], color: dark, colorTop: coal })
    .translate(0, 0.005, 0.084).blob(0.043, { detail: 0, squash: [1.36, 0.725, 0.768], color: dark, colorTop: ash });
  b.reset().translate(0, 0.201, 0.384).blob(0.099, { ...tuft, squash: [1.125, 0.7, 1] });
  for (const side of [-1, 1]) {
    b.reset().translate(side * 0.133, 0.161, 0.336).rotateY(0.192 * side).rotateZ(side * -0.314)
      .blob(0.059, { detail: 0, squash: [1.819, 0.536, 0.93], color: dark, colorTop: ash });
    b.reset().translate(side * 0.091, 0.124, 0.466).rotateY(side * 1.05)
      .blob(0.02, { detail: 0, squash: [1.126, 0.923, 0.741], color: ash, colorTop: [1.44, 1.318, 0.849] })
      .translate(0, -0.003, 0.011).box(0.022, 0.009, 0.004, dark)
      .translate(-side * 0.007, 0.006, 0.005).box(0.006, 0.005, 0.004, [1.92, 1.84, 1.72]);
  }
  b.reset().translate(-0.16, 0.114, 0.355).box(0.023, 0.041, 0.009, [0.96, 0.674, 0.143]);
  return b.build();
}

function frame(index: number, feet: (x: number, z: number) => number) {
  const b = new Builder(), seed = index + 313;
  const fleece = { detail: 0, jitter: 0.094, color: wool, colorTop: cream, seed };
  b.translate(0, 0.553, -0.038).blob(0.29, { ...fleece, detail: 1, squash: [0.883, 1, 1.724] });
  b.reset().translate(0, 0.586, -0.297).blob(0.254, { ...fleece, squash: [0.941, 1.084, 1.061] });
  b.reset().translate(0, 0.558, 0.24).blob(0.244, { ...fleece, squash: [0.994, 1.04, 1.019] });
  b.reset().translate(0, 0.504, -0.504).blob(0.092, { ...fleece, squash: [0.671, 1.64, 0.73] });
  for (const d of [-1, 1]) {
    for (const z of [-0.306, 0.266]) {
      const x = d * 0.144;
      const stride = ((index % 3 === 0 ? -1 : 1) * d) * 0.047;
      const u = z + stride;
      const y = feet(x, u);
      const knee = z < 0 ? z - 0.065 : z + 0.024;
      b.reset().translate(x * 0.975, 0.4, z).blob(0.125, { ...fleece, squash: [0.79, 1.34, 1.06] });
      b.reset();
      strut(b, [x, 0.42, z], [x, 0.197, knee], 0.063, ash);
      strut(b, [x, 0.218, knee], [x, y + 0.035, u], 0.043, coal);
      b.reset().translate(x, y - 0.011, u + 0.013).box(0.056, 0.066, 0.083, dark, coal);
    }
    for (let j = 0; j < 4; j++) {
      b.reset().translate(d * 0.165, 0.536 + Math.cos(j) * 0.028, -0.27 + j * 0.169)
        .blob(0.115, { ...fleece, seed: seed + j, squash: [0.756, 1.45, 1.403] });
    }
  }
  return b.build();
}

// One catch in the throat as it opens, then the note breaks up toward
// the end of the breath. A pulse train through three vocal resonances.
function call(m: Foley) {
  const base = 187 + m.r() * 43;
  const end = 0.656 + m.r() * 0.278;
  const tremor = TAU * (7.68 + m.r() * 1.95);
  const box = (hz: number, width: number) => {
    let a = 0, b = 0;
    const k = Math.exp(-Math.PI * width / 24000), f = 2 * k * Math.cos(TAU * hz / 24000);
    return (x: number) => {
      const y = x + a * f - b * k * k;
      b = a;
      a = y;
      return y * (1 - k);
    };
  };
  const low = box(778 + m.r() * 83, 144), nose = box(1662 + m.r() * 119, 231), high = box(2929, 595);
  let phase = 0, pitch = 0;
  const rough = 0.024 + 0.053 * m.r();
  m.mix(t => {
    const open = smooth(0, 0.154, t) * smooth(end, end * 0.74, t);
    const beat = Math.sin(t * tremor + 0.983 * Math.cos(14 * t));
    const hiccup = Math.sin(t * 79.2 + Math.cos(t * tremor)) * 0.026;
    const p = base * (0.74 + 0.46 * open + 0.061 * beat - 0.19 * t + hiccup + pitch);
    phase += p / 24000;
    if (phase >= 1) {
      pitch = (m.r() - 0.5) * rough;
      phase -= 1;
    }
    const h = (0.096 - phase) * 33;
    const x = (phase * 2 - 1) - 1.27 * Math.exp(-h * h) + (m.r() - 0.5) * (1.023 - 0.603 * open);
    const v = low(x) * 0.965 + (nose(x) * 2.945 + 2.14 * high(x)) * open;
    return v * smooth(0.011, 0.105, t) * smooth(end, end - 0.082, t) * (0.761 + 0.344 * beat);
  });
  m.noise(0.017, 1684, 0.884, 0.084, 0.029);
  m.noise(end - 0.066, 924, 0.781, 0.16, 0.042);
}

function ewe(i: number, ground: GroundAt, paint: ShaderMaterial, neck: ReturnType<typeof head>) {
  const { x, z, yaw, size } = PASTURE[i];
  const y = ground(x, z), c = Math.cos(yaw) * size, s = Math.sin(yaw) * size;
  const h = (u: number, v: number) => (ground(x + u * c + v * s, z - u * s + v * c) - y) / size;
  const root = new Group();
  root.position.set(x, y, z);
  root.scale.setScalar(size);
  // The spine follows the turf in both directions. Correct each hoof
  // against its own triangle where a sheep straddles two facets.
  const pitch = -Math.atan((h(0, 0.46) - h(0, -0.46)) / 0.92);
  root.rotation.set(pitch, yaw, Math.atan(2 * (h(0.25, 0) - h(-0.25, 0)) * Math.cos(pitch)), 'YXZ');
  const foot = new Vector3();
  const body = frame(i, (u, v) => {
    let k = 0;
    for (let j = 0; j < 3; j++) {
      foot.set(u, k, v).applyQuaternion(root.quaternion).multiplyScalar(size);
      k += (ground(x + foot.x, z + foot.z) - y - foot.y) / size;
    }
    return k;
  });
  const shade = contact(0.437, 0.71, 0.72);
  shade.position.y = 0.016;
  const face = new Mesh(neck, paint);
  face.position.set(0, 0.607, 0.261);
  face.rotation.order = 'YXZ';
  face.rotation.x = 1.04;
  root.add(new Mesh(body, paint), face, shade);
  root.visible = false;
  root.userData.noHook = true;
  return { root, face, shade, yaw, size, up: 0, startle: 0, wait: 0, voice: 0, pause: 0,
    phase: 14.7 * i, ear: new Vector3(x, y + size * 0.62, z), id: i };
}

type Ewe = ReturnType<typeof ewe>;
export class Flock {
  readonly animals: Ewe[];
  private next = 0;

  constructor(private e: Engine, group: Group, ground: GroundAt, paint: ShaderMaterial, things: Interactable[]) {
    const neck = head();
    this.animals = PASTURE.map((_, i) => {
      const q = ewe(i, ground, paint, neck);
      group.add(q.root);
      things.push({ id: 'sheep-' + i, label: 'Whistle', center: q.ear, radius: 0.574,
        reach: 5, walkOnly: true, marker: false, quiet: () => q.wait > 0 || q.voice > 0, onClick: () => this.whistle(q) });
      return q;
    });
  }

  private whistle(q: Ewe) {
    if (this.next > 0) return;
    const a = this.e.audio;
    this.next = 1.71;
    play(a, 'hill-whistle', 0.66, m => {
      let p = 0;
      const base = 1204 + 151 * m.r();
      m.mix(t => {
        const s = smooth(0, 0.117, t) * smooth(0.562, 0.345, t);
        const f = base + 264 * s - 339 * smooth(0.179, 0.338, t);
        p += TAU * f / 24000;
        return Math.sin(p) * s * (0.78 + 0.121 * Math.sin(t * 49.3)) * (1 - 0.89 * smooth(0.092, 0.163, t) * smooth(0.262, 0.183, t));
      });
      m.noise(0, 1550, 3.88, 0.178, 0.093, 0.271);
      m.noise(0.17, 1118, 4.12, 0.29, 0.085, 0.3);
    }, 0.065, 0, 0.267);
    q.wait = 0.692 + Math.random() * 0.546;
    for (const other of this.animals) if (q.ear.distanceToSquared(other.ear) < 18 ** 2) {
      other.startle = 2.941 + (other.id % 3) * 0.41;
    }
  }

  horn() {
    const v = this.e.explore.vehicle;
    if (v) for (const q of this.animals) {
      if (Math.hypot(v.x - q.ear.x, v.y - q.ear.y, v.z - q.ear.z) < 32) q.startle = 4.1;
    }
  }

  update(dt: number, time: number) {
    this.next = Math.max(0, this.next - dt);
    const e = this.e, v = e.explore.vehicle, p = v || e.player;
    for (const q of this.animals) {
      const d2 = e.camera.position.distanceToSquared(q.ear);
      q.root.visible = d2 < 91 ** 2;
      if (!q.root.visible) {
        q.startle = q.wait = q.voice = 0;
        continue;
      }
      q.shade.visible = d2 < 26 ** 2;
      const dx = p.x - q.ear.x, dz = p.z - q.ear.z;
      const dist = Math.hypot(dx, dz, p.y - q.ear.y);
      const threat = v ? 9 + clamp(Math.abs(v.speed), 0, 13) : 3.62;
      q.pause = Math.max(0, q.pause - dt);
      q.startle = Math.max(0, q.startle - dt);
      q.voice = Math.max(0, q.voice - dt);
      if (!q.pause && dist < threat && dt > 0) {
        q.startle = 1.6 + (q.id % 3) * 0.461;
        q.pause = 6.9 + q.id * 0.89;
      }
      if (q.wait > 0 && (q.wait -= dt) <= 0) {
        const { gain, pan } = hearing(e.camera, q.ear, 6.24);
        play(e.audio, 'ewe', 1.09, call, 0.165 * gain, pan, 0.19, 0.956 / q.size);
        q.voice = 0.865;
      }
      const u = time + q.phase;
      const looking = q.startle > 0 || q.voice > 0;
      const steady = Math.sin(u * 0.31 + Math.sin(u * 0.376) * 0.818);
      const up = looking ? 1 : smooth(0.846, 0.962, steady);
      q.up += (up - q.up) * (1 - Math.exp(-dt * (up > q.up ? 7.3 : 3.14)));
      const turn = Math.atan2(dx, dz) - q.yaw;
      const theta = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -1.42, 1.42);
      const aim = looking ? theta : Math.sin(1.27 * u) * 0.29;
      q.face.rotation.y += (aim - q.face.rotation.y) * (1 - Math.exp(-dt * 5.22));
      const lift = 0.931 + Math.sin(u * 1.317) * 0.051;
      const chin = q.voice ? smooth(0, 0.223, q.voice) * smooth(0.865, 0.707, q.voice) : 0;
      q.face.rotation.x = 1.046 + 0.044 * Math.sin(u * 5.41) - q.up * (lift + 0.325) - chin * (0.194 + 0.047 * Math.sin(u * 51));
      q.face.rotation.z = 0.083 * Math.cos(u * 2.05);
    }
  }
}
