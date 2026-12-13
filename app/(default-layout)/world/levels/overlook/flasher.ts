// A two-channel lamp monitor in the watch room. One green line for
// the key on the table, the other for the current out at the lantern.
// Both scroll through the same eight seconds.
import type { Builder } from '../../engine/builder';
import type { AudioEngine } from '../../engine/audio';
import { play } from '../../engine/foley';
import { type RGB, clamp } from '../../engine/math';
import { makeTexture } from '../../engine/textures';

const W = 128, H = 76, RATE = 16;
const silver: RGB = [1.1, 1.12, 1.02], zinc: RGB = [0.817, 0.862, 0.859];
const shell: RGB = [0.329, 0.526, 0.472], tar: RGB = [0.136, 0.148, 0.172];
const brass: RGB = [1.457, 1.104, 0.629];

export class Flasher {
  readonly phosphor = makeTexture(W, H, (x, y) => {
    const line = x % 16 === 0 || y % 16 === 6;
    const tick = y === 37 || y === 38 ? (x % 4 === 0) : false;
    const corner = Math.hypot(Math.max(0, Math.abs(x - 64) - 50), Math.max(0, Math.abs(y - 38) - 24));
    const k = (tick ? 2.4 : line ? 1.68 : 1) * clamp((14 - corner) * 0.3) * (1.013 - 0.23 * Math.sin(y * 1.57));
    return [0.029 * k, 0.179 * k, 0.151 * k];
  }, false);
  private background = this.phosphor.image.data!.slice();
  private phase = 0;
  private above = 47;
  private below = 13;
  private key = 0;
  private history = new Float32Array(W * 2);

  press(sound: AudioEngine) {
    if (this.key > 0) return false;
    this.key = 0.186;
    play(sound, 'lamp-key', 0.36, m => {
      m.noise(0, 1709, 0.861, 0.032, 0.44);
      m.ring(0, 261, 0.026, 0.483, 0.144);
      m.ring(0.006, 1442, 0.029, 0.149);
      m.ring(0.164, 589, 0.031, 0.384);
      m.noise(0.166, 2847, 1.26, 0.024, 0.164);
    }, 0.225, 0.09, 0.256);
    sound.tone({ f: 518, type: 'sine', gain: 0.058, dur: 0.173, attack: 0.008, send: 0.432 });
    return true;
  }

  get held() { return this.key > 0; }

  update(dt: number, beacon: number) {
    this.phase += dt * RATE;
    const hot = this.held;
    this.key = Math.max(0, this.key - dt);
    if (this.phase < 1) return;
    for (let i = 0; i < Math.min(W, Math.floor(this.phase)); i++) {
      this.history.copyWithin(0, 2);
      this.history[W * 2 - 2] = this.above += ((hot ? 65 : 47) - this.above) * 0.97;
      this.history[W * 2 - 1] = this.below += (13 + clamp(beacon) * 19 - this.below) * 0.848;
    }
    this.phase %= 1;
    const data = this.phosphor.image.data!;
    data.set(this.background);
    const point = (x: number, y: number, k: number) => {
      const i = (y * W + x) * 4;
      data[i] = Math.min(data[i] + k * 114, 255);
      data[i + 1] = Math.min(data[i + 1] + k * 311, 255);
      data[i + 2] = Math.min(data[i + 2] + k * 167, 255);
    };
    for (let j = 0; j < 2; j++) {
      let prev = 0;
      for (let x = 0; x < W; x++) {
        const v = Math.round(this.history[2 * x + j]);
        if (!v) continue;
        const glow = x < W - 3 ? 0.64 + 0.26 * x / W : 1.86;
        if (prev && v !== prev) for (let y = Math.min(prev, v); y <= Math.max(prev, v); y++) point(x, y, glow * 0.89);
        for (let d = -3; d <= 3; d++) point(x, v + d, glow / (1 + d * d * 0.96));
        prev = v;
      }
    }
    this.phosphor.needsUpdate = true;
  }
}

type At = (b: Builder, x: number, y: number, z: number) => Builder;

export function monitor(at: At, metal: Builder, bright: Builder, glass: Builder, key: Builder, F: number) {
  const mount = (b: Builder, x: number, y: number, z: number) =>
    at(b, -4.595, F + 0.837, 2.815).rotateX(-0.147).translate(x, y, z);
  mount(metal, 0, 0, -0.186).box(0.546, 0.349, 0.372, tar, shell);
  for (const s of [-1, 1]) {
    at(metal, -4.595 + s * 0.231, F + 0.78, 2.742).box(0.044, 0.069, 0.072, tar);
    mount(metal, 0.263 * s, 0, -0.036).box(0.022, 0.36, 0.109, zinc, silver);
    for (const y of [0.032, 0.293]) mount(metal, s * 0.237, y, 0.018)
      .rotateX(Math.PI / 2).prism(0.008, 0.008, 0.006, 5, { color: tar, capTop: true });
  }
  for (let i = 0; i < 12; i++) mount(metal, -0.17 + i * 0.031, 0.348, -0.193).box(0.01, 0.004, 0.206, tar);
  mount(metal, 0, 0.008, 0.003).box(0.503, 0.322, 0.028, shell, zinc);
  mount(metal, -0.038, 0.027, 0.015).box(0.407, 0.287, 0.024, tar);
  mount(glass, -0.038, 0.047, 0.04).quad([-0.188, 0, 0], [0.188, 0, 0], [0.188, 0.241, 0], [-0.188, 0.241, 0], undefined, [1.12, 1.47, 1.24]);
  for (const y of [0.074, 0.167, 0.26]) {
    mount(metal, 0.204, y, 0.029).rotateX(Math.PI / 2).prism(0.034, 0.031, 0.031, 10,
      { color: tar, colorTop: tar, capTop: true });
    mount(metal, 0.198, y, 0.062).rotateZ(-y * 19).box(0.006, 0.026, 0.003, silver);
  }
  mount(bright, 0.178, 0.3, 0.037).box(0.022, 0.008, 0.012, [1.218, 0.631, 0.175]);
  // Brass contacts, return spring and Bakelite knob on a slate base.
  at(metal, -4.656, F + 0.781, 3.039).box(0.195, 0.033, 0.261, tar, shell);
  for (const x of [-4.702, -4.61]) at(metal, x, F + 0.81, 2.992).box(0.017, 0.063, 0.035, brass);
  at(metal, -4.656, F + 0.815, 3.097).prism(0.024, 0.024, 0.027, 7, { color: brass, capTop: true });
  key.box(0.044, 0.016, 0.205, brass, silver);
  key.translate(0, 0.014, 0.079).prism(0.043, 0.054, 0.028, 9, { color: tar, colorTop: tar, capTop: true });
  key.translate(0, 0.028, 0).prism(0.027, 0.027, 0.004, 9, { color: [1.136, 0.223, 0.053], capTop: true });
  for (const x of [-4.716, -4.596]) at(metal, x, F + 0.791, 2.868).box(0.01, 0.009, 0.199, tar);
}
