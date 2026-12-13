// The yard dipole is cut for the middle of the two FM programmes.
// Leave a 36 mm gap for the centre insulator under the weather box.
import { Group, Mesh, Vector3, type ShaderMaterial, type DataTexture } from 'three';
import type { AudioEngine } from '../../engine/audio';
import { Builder } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { play } from '../../engine/foley';
import { fontAtlas } from '../../engine/font';
import { hash2, type RGB } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { Stereo } from '../../engine/stereo';
import { makeTexture } from '../../engine/textures';
import { type Channel, FM } from '../../engine/tracks';
import { HUT, MAST, YARD } from './land';
import { type Builders, CABLE, DARK, GALV, INSIDE, ROOM, STEEL, run } from './station';
import { stamp } from './textures';

export const AERIAL = {
  x: MAST[0] - 10.7, z: MAST[1] + 0.5, height: 5.57, offset: 0.837,
  arm: 0.95 * 299.792458 / (2 * (FM[0] + FM[1])) - 0.018,
  entry: HUT.x - 2.6, sill: YARD + 0.813,
};

export const STATIONS = ['Carrier', 'Numbers', 'Dance band', ...FM.map(n => n.toFixed(1) + ' FM'), 'Line', 'Off'];
export const speaker = new Vector3(...INSIDE.set).add(new Vector3(0.189, 0, -0.167));

// A paper cone in a small cabinet. The binder on the back takes the
// return from the boxes down the hill as well as the aerial feed.
function speakerBox({ ctx, out }: NonNullable<ReturnType<AudioEngine['graph']>>) {
  const input = ctx.createBiquadFilter();
  input.channelCount = 1;
  input.channelCountMode = 'explicit';
  input.type = 'highpass';
  input.frequency.value = 255;
  input.Q.value = 0.71;
  const cone = ctx.createBiquadFilter();
  cone.type = 'peaking';
  cone.frequency.value = 1280;
  cone.gain.value = 3;
  cone.Q.value = 1.3;
  const top = ctx.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 3170;
  top.Q.value = 0.6;
  const level = ctx.createGain(), pan = ctx.createStereoPanner();
  level.gain.value = 0;
  input.connect(cone).connect(top).connect(level).connect(pan).connect(out);
  return { ctx, level, pan, top, fm: new Stereo(ctx, input) };
}

export function switchSound(a: AudioEngine, on: boolean, pan: number) {
  play(a, 'bakelite', 0.31, m => {
    m.noise(0, 1670, 0.58, 0.042, 0.16);
    m.ring(0, 488, 0.018, 0.21, 0.22);
    m.noise(0.038, 3160, 0.69, 0.023, 0.27);
    for (const [f, v] of [[154, 0.34], [303, 0.23], [854, 0.11], [1850, 0.069]])
      m.ring(0.038, f, 0.042, v, 0.1);
    m.noise(0.047, 910, 0.55, 0.054, 0.12);
    m.ring(0.061, 2312, 0.035, 0.035);
  }, 0.31, pan, 0.17, on ? 1.06 : 0.86);
}

export function detent(a: AudioEngine, station: number, power: boolean, pan: number) {
  play(a, 'selector', 0.21, m => {
    m.noise(0, 2210, 1.43, 0.058, 0.14, 0.65);
    m.ring(0.039, 310, 0.028, 0.33, 0.3);
    m.ring(0.039, 1360, 0.013, 0.34, 0.11);
    m.noise(0.04, 4860, 0.72, 0.016, 0.17);
    m.noise(0.067, 922, 1.9, 0.022, 0.145);
    m.ring(0.068, 718, 0.017, 0.13);
  }, 0.28, pan, 0.08, 0.9 + 0.025 * station);
  if (!power || station === STATIONS.length - 1) return;
  a.noise({ dur: 0.23, gain: 0.118, type: 'bandpass', f: [720, 3130], q: 1.05, at: 0.04, pan });
  if (station < 3) a.tone({ f: [1560, 427], dur: 0.142, type: 'sine', gain: 0.045, at: 0.067, pan });
}

const enamel: RGB = [0.37, 0.44, 0.44], black: RGB = [0.114, 0.131, 0.139];
const ivory: RGB = [0.91, 0.88, 0.77];
const dial = ['CW', 'SW', 'MW', ...FM.map(x => x.toFixed(1)), 'LINE'];
const W = 156, H = 33;
const needle = (i: number) => -0.057 + (i === dial.length ? -0.011 : i * 0.058);

function glass() {
  const font = fontAtlas();
  const atlas = (font.image as { data: Uint8Array }).data;
  const mask = new Uint8Array(W * H);
  dial.forEach((label, i) => stamp(mask, W, atlas, label, 13 + i * 26 - Math.round(label.length * 2.8), 5));
  font.dispose();
  return makeTexture(W, H, (x, y) => {
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (edge < 2) return [0.09, 0.11, 0.12];
    if (mask[(H - 1 - y) * W + x] || y === 15 || (y <= 12 && x % 26 === 13) || (y <= 6 && x % 26 % 5 === 3))
      return [0.15, 0.12, 0.093];
    const k = Math.min(edge / 6, 1) * (0.62 + hash2(x, y, 205) * 0.09);
    return [k, k * 0.92, k * 0.72, 1 - k];
  }, false);
}

export class Receiver {
  private box?: ReturnType<typeof speakerBox>;
  private dial: DataTexture;
  private glass: ShaderMaterial;
  private pointer: Mesh;
  private knob: Mesh;
  private meter: Mesh;
  private pick = 0;
  private last = 0;

  constructor(e: Engine, b: Builders, group: Group, paint: ShaderMaterial) {
    const [x, , z] = INSIDE.set;
    const y = INSIDE.desk[1];
    const at = (u: number, h: number, d: number, mat = b.paint) => mat.reset().translate(x - u, y + h, z - d).rotateY(Math.PI);
    for (const side of [-1, 1]) {
      for (const depth of [-1, 1]) at(side * 0.284, 0, depth * 0.109).box(0.051, 0.032, 0.066, black);
      at(side * 0.328, 0.017, 0, b.wood).box(0.027, 0.319, 0.351, [0.76, 0.5, 0.29], [0.97, 0.72, 0.54]);
    }
    at(0, 0.026, 0).box(0.635, 0.304, 0.335, DARK, enamel);
    at(0, 0.043, 0.159).box(0.603, 0.272, 0.023, STEEL);
    // Cut-outs on the cover. A pressed grille over the single speaker.
    for (let i = 0; i < 14; i++) at((i - 6.5) * 0.032, 0.33, -0.046).box(0.016, 0.003, 0.131, black);
    at(-0.188, 0.066, 0.17).box(0.181, 0.225, 0.012, black);
    for (let i = 0; i < 12; i++) at(-0.188, 0.068 + i * 0.019, 0.179).box(0.177, 0.01, 0.008, enamel, STEEL);
    for (const u of [-0.29, 0.29]) for (const h of [0.059, 0.3])
      at(u, h, 0.17).rotateX(Math.PI / 2).prism(0.007, 0.007, 0.004, 6, { color: DARK, capTop: true });
    at(0.088, 0.201, 0.165).box(0.365, 0.093, 0.027, black);
    const face = new Builder();
    at(0.088, 0.21, 0.18, face).quad([-0.174, 0, 0], [0.174, 0, 0], [0.174, 0.073, 0], [-0.174, 0.073, 0], [0, 0, 1, 1]);
    this.dial = glass();
    this.glass = psxMaterial(e.shared, { map: this.dial, emissive: [1, 0.62, 0.21] });
    group.add(new Mesh(face.build(), this.glass));

    // A small meter on the left reads signal strength, above the volume control.
    at(-0.026, 0.122, 0.169).box(0.124, 0.068, 0.025, black);
    at(-0.026, 0.13, 0.181).box(0.108, 0.052, 0.005, ivory);
    for (let i = -3; i <= 3; i++) at(-0.026 + 0.014 * i, 0.165, 0.184).rotateZ(-i * 0.19)
      .box(0.004, 0.009, 0.003, i < 2 ? black : [0.85, 0.12, 0.06]);
    const turn = (p: Builder, u: number, h: number, d: number) => {
      const mesh = new Mesh(p.build(), paint);
      mesh.position.set(x - u, y + h, z - d);
      mesh.rotation.set(0, Math.PI, 0);
      group.add(mesh);
      return mesh;
    };
    this.meter = turn(new Builder().box(0.005, 0.051, 0.003, black), -0.026, 0.13, 0.187);
    this.pointer = turn(new Builder().box(0.006, 0.031, 0.006, [1.29, 0.17, 0.06]), needle(0), 0.212, 0.184);
    for (const [u, h, r] of [[-0.026, 0.088, 0.026], [0.104, 0.126, 0.055], [0.225, 0.126, 0.034]]) {
      at(u, h, 0.17).rotateX(Math.PI / 2).prism(r + 0.011, r + 0.011, 0.012, 16, { color: DARK, capTop: true });
      at(u, h, 0.181).rotateX(Math.PI / 2).prism(r, r, 0.038, 12, { color: black, colorTop: DARK, capTop: true });
      if (r < 0.055) at(u, h, 0.22).rotateZ(r * 31).box(0.006, r, 0.004, ivory);
    }
    const knob = new Builder();
    for (let i = 0; i < 18; i++) knob.reset().rotateZ(i * Math.PI / 9).translate(0, 0.046, -0.017).box(0.005, 0.011, 0.036, DARK);
    knob.reset().translate(0, 0.012, 0).box(0.007, 0.042, 0.004, ivory);
    this.knob = turn(knob, 0.104, 0.126, 0.22);

    const inlet = ROOM.z1 - 0.05, u = AERIAL.entry, h = AERIAL.sill;
    b.paint.reset().translate(u, h - 0.06, inlet).box(0.177, 0.15, 0.116, GALV);
    run(b.felt, [[u, h, inlet - 0.039], [u + 0.14, h - 0.108, inlet - 0.104], [u + 0.37, h + 0.022, inlet],
      [x - 0.51, y + 0.044, inlet - 0.018], [x - 0.289, y + 0.129, inlet - 0.022], [x - 0.201, y + 0.136, z + 0.143]], 0.019, CABLE);
    run(b.felt, [[x + 0.15, y + 0.097, z + 0.145], [x + 0.165, y + 0.038, inlet], [x + 0.235, ROOM.y + 0.093, inlet],
      [ROOM.x1 - 0.066, ROOM.y + 0.093, inlet], [ROOM.x1 - 0.066, ROOM.y + 0.093, INSIDE.breakers[2]],
      [ROOM.x1 - 0.066, INSIDE.breakers[1], INSIDE.breakers[2]]], 0.023, DARK);
  }

  update(dt: number, t: number, station: number, power: boolean, line: boolean) {
    const on = station !== STATIONS.length - 1 && power;
    if (this.last !== station) {
      this.last = station;
      this.pick = 0;
    }
    this.pick += dt;
    this.glass.uniforms.uEmissive.value.set(1.17, 0.76, 0.35).multiplyScalar(on ? 1 : 0.05);
    const dial = 1 - Math.exp(-dt * 29);
    this.pointer.position.x += dial * (INSIDE.set[0] - needle(station) - this.pointer.position.x);
    this.knob.rotation.z += dial * (1.22 - (station === STATIONS.length - 1 ? -1 : station) * 0.551 - this.knob.rotation.z);
    const strength = on && this.pick > 0.085 ? [0.91, 0.63, 0.34, 0.84, 0.69, line ? 0.56 : 0.02][station] : 0;
    const creep = strength * (0.984 + 0.015 * Math.cos(t * 16));
    this.meter.rotation.z += (1 - Math.exp(-dt * 8)) * (0.89 - creep * 1.87 - this.meter.rotation.z);
  }

  listen(a: AudioEngine, channel: Channel, gain: number, pan: number, inside: boolean) {
    if (!channel || gain < 0.008 || a.inCar) return this.stop();
    const graph = a.graph();
    if (!graph) return;
    const box = this.box ??= speakerBox(graph);
    const now = box.ctx.currentTime;
    box.level.gain.setTargetAtTime(0.61 * gain, now, 0.043);
    box.pan.pan.setTargetAtTime(pan, now, 0.034);
    box.top.frequency.setTargetAtTime(inside ? 3170 : 1550, now, 0.06);
    box.fm.play(channel);
    box.fm.write();
  }

  stop() { this.box?.fm.play(0); }

  dispose() {
    this.stop();
    this.box?.pan.disconnect();
    this.dial.dispose();
  }
}
