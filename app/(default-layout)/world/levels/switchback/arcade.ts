// THE COVERED LANE OFF MAIN STREET
// Between the eating place on the corner and the block north of it a lane runs
// back from the street under a roof of its own: the town's arcade, twenty
// metres of it, lamps hung down the middle, every shop shuttered for the night
// but one. That one is the game corner: three cabinets against the wall with
// their screens going, each showing off in its own way to nobody, and beside
// them a row of capsule machines. Turn a crank and a capsule drops: one of a
// dozen small toys. What you have is kept between visits.
// It is open at both ends: the far end comes out among the houses behind.
//
// Built in a frame of its own: z runs in from the street, x is across the
// lane (the block with the game corner on its wall is at +x), y is the ground.
import { Mesh, type ShaderMaterial } from 'three';
import { Builder } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { type Uniforms, psxMaterial } from '../../engine/shaders';
import type { Textures } from '../../engine/textures';
import { type Batch, Frame, IRON, lantern, pendant, write } from './make';
import type { P3 } from './road';
import { at } from './terrain';
import { ARCADE, type TownLamp, YAW_T } from './town';

/** The dozen toys the capsule machines hold. */
export const TOYS = ['Paper crane', 'Tin fox', 'Glass marble', 'Tiny tower', 'Snow globe', 'Lucky cat', 'Toy truck', 'Wind-up train', 'Moon rabbit', 'Brass bell', 'Spinning top', 'Pocket lantern'];

export interface Arcade {
  lamps: TownLamp[];
  /** the three cabinets: their screens (each a sheet of its own, so that it can change colour), and where they are */
  screens: { mesh: Mesh; mat: ShaderMaterial; at: P3 }[];
  /** the capsule machines' cranks */
  crank: P3;
}

export function arcadeFrame(ground: (x: number, z: number) => number): Frame {
  const [x, z] = at(ARCADE.t1, ARCADE.n);
  return new Frame(x, ground(x, z), z, YAW_T + Math.PI);
}

export function buildArcade(k: Batch, F: Frame, shared: Uniforms, tex: Textures): Arcade {
  const lamps: TownLamp[] = [];
  const [W, L, H] = [ARCADE.wide / 2, ARCADE.t1 - ARCADE.t0, 4.3];
  const post: RGB = [0.8, 0.6, 0.5];
  // underfoot: flags swept clear of snow
  F.at(k.on('road')).quad([-W, 0.07, L], [W, 0.07, L], [W, 0.07, 0], [-W, 0.07, 0], [0, 0, 2, 8], [0.5, 0.52, 0.62]);
  // the roof: rafters across, boards over them, snow on top
  for (let z = 0; z <= L + 0.01; z += 2.5) {
    for (const s of [-1, 1]) F.at(k.on('wood')).translate(s * W * 0.5, H + 0.28, z).rotateZ(-s * 0.22).box(W + 0.2, 0.12, 0.12, post);
    F.at(k.on('wood')).translate(0, H - 0.05, z).box(W * 2, 0.1, 0.1, post);
  }
  for (const [name, lift, c] of [['under', 0.36, [1.0, 0.8, 0.66]], ['snow', 0.5, [1.02, 1.07, 1.18]]] as ['under' | 'snow', number, RGB][]) {
    F.at(k.on(name)).quad([-W - 0.2, H + lift - 0.56, L + 0.4], [0, H + lift, L + 0.4], [0, H + lift, -0.4], [-W - 0.2, H + lift - 0.56, -0.4], [0, 0, 2, 8], c);
    F.at(k.on(name)).quad([0, H + lift, L + 0.4], [W + 0.2, H + lift - 0.56, L + 0.4], [W + 0.2, H + lift - 0.56, -0.4], [0, H + lift, -0.4], [0, 0, 2, 8], c);
  }
  // over the mouth: its name, a lantern either side
  F.at(k.on('wood')).translate(0, 3.1, -0.2).box(W * 2, 0.9, 0.12, [0.5, 0.36, 0.3]);
  write(F.at(k.on('text')).translate(0, 3.34, -0.27).rotateY(Math.PI), 'ARCADE', 0.27, [0.83, 0.78, 0.69]);
  for (const s of [-1, 1]) {
    lantern(k, (b) => F.at(b).translate(s * (W - 0.4), 2.4, -0.3), 0.44, [0.82, 0.72, 0.6]);
    const p = F.pt(s * (W - 0.4), 2.6, -0.4);
    k.light(p, [0.56, 0.53, 0.43], 5);
    lamps.push({ at: p, color: [0.65, 0.55, 0.45], size: 0.48, flame: 0.1 });
  }
  // lamps hung down the middle
  for (let z = 3; z < L; z += 5) {
    pendant(k, (b) => F.at(b).translate(0, H - 0.05, z), 0.7, [0.5, 0.16, 0.14], [0.87, 0.92, 0.93]);
    const p = F.pt(0, H - 1.0, z);
    k.light(p, [0.52, 0.61, 0.71], 6);
    lamps.push({ at: p, color: [0.47, 0.53, 0.61], size: 0.65 });
  }
  // the shops: a shutter down on each, and what it sells written over it
  const shops: [number, number, string][] = [[-1, 3, 'TEA'], [-1, 8, 'BOOKS'], [-1, 13, 'CLOCKS'], [-1, 18, 'WOOL'], [1, 3, 'RICE'], [1, 18, 'TOYS']];
  for (const [s, z, name] of shops) {
    const face = (b: Builder, y: number, out: number) => F.at(b).translate(s * (W - out), y, z).rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
    face(k.on('shutter'), 0.06, 0.05).box(3.4, 2.5, 0.07, [0.5, 0.53, 0.62]);
    face(k.on('panel'), 2.7, 0.06).box(3.4, 0.5, 0.06, [0.24, 0.3, 0.42]);
    write(face(k.on('text'), 2.82, 0.1), name, 0.24, [1.2, 1.15, 1.0]);
  }
  // THE GAME CORNER: an awning with its name, three cabinets, the capsule machines
  const wallX = W - 0.05;
  F.at(k.on('cloth')).translate(wallX - 0.7, 2.75, 11).rotateZ(0.3).box(1.6, 0.05, 7.6, [0.6, 0.16, 0.14], [0.8, 0.22, 0.18]);
  F.at(k.on('panel')).translate(wallX - 1.45, 2.3, 11).box(0.05, 0.42, 7.6, [0.14, 0.15, 0.22]);
  write(F.at(k.on('text')).translate(wallX - 1.48, 2.4, 11).rotateY(-Math.PI / 2), 'GAME CORNER', 0.22, [1.3, 1.0, 0.42]);
  const screens: Arcade['screens'] = [];
  const bodies: RGB[] = [[0.2, 0.3, 0.62], [0.62, 0.2, 0.2], [0.2, 0.5, 0.36]];
  bodies.forEach((c, i) => {
    const z = 8 + i * 1.1;
    const cab = (b: Builder) => F.at(b).translate(wallX - 0.42, 0.06, z).rotateY(-Math.PI / 2);
    // (a cabinet: a base, a sloped desk with a stick and two buttons, the hood round its screen, a lit marquee)
    cab(k.on('panel')).box(0.76, 0.86, 0.8, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], c);
    cab(k.on('panel')).translate(0, 0.86, 0.16).rotateX(0.35).box(0.74, 0.07, 0.5, [0.1, 0.1, 0.13]);
    cab(k.on('panel')).translate(-0.16, 0.93, 0.26).prism(0.018, 0.018, 0.1, 5, { color: IRON });
    cab(k.on('glow')).translate(-0.16, 1.03, 0.26).prism(0.035, 0.035, 0.04, 6, { color: [1.6, 0.3, 0.2], capTop: true });
    for (const d of [0.06, 0.2]) cab(k.on('glow')).translate(d, 0.95 - d * 0.1, 0.3).prism(0.03, 0.03, 0.02, 6, { color: [1.4, 1.2, 0.3], capTop: true });
    cab(k.on('panel')).translate(0, 0.86, -0.16).box(0.76, 1.0, 0.48, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], c);
    cab(k.on('panel')).translate(0, 1.86, -0.06).box(0.76, 0.2, 0.68, c);
    cab(k.on('glow')).translate(0, 1.89, 0.285).box(0.66, 0.14, 0.01, [1.5, 1.2, 0.5]);
    F.at(k.fence).translate(wallX - 0.42, 0, z).box(0.84, 2, 0.8);
    // its screen: a sheet of its own
    const sb = new Builder();
    cab(sb).translate(0, 1.0, 0.1).quad([-0.3, 0, 0], [0.3, 0, 0], [0.3, 0.74, 0], [-0.3, 0.74, 0]);
    const mat = psxMaterial(shared, { map: tex.white, lit: false, tint: [0.5, 0.5, 0.5] });
    const mesh = new Mesh(sb.build(), mat);
    const p = F.pt(wallX - 0.9, 1.5, z);
    k.light(p, [c[0] * 1.2 + 0.3, c[1] * 1.2 + 0.3, c[2] * 1.2 + 0.3], 3.2);
    screens.push({ mesh, mat, at: p });
  });
  // The capsule machines: four in a row, each a tub of capsules on a stand, a crank, a slot.
  const tubs: RGB[] = [[0.9, 0.3, 0.25], [0.3, 0.6, 0.9], [0.95, 0.8, 0.3], [0.4, 0.8, 0.5]];
  tubs.forEach((c, i) => {
    const z = 12.2 + i * 0.62;
    const m = (b: Builder) => F.at(b).translate(wallX - 0.34, 0.06, z).rotateY(-Math.PI / 2);
    m(k.on('panel')).box(0.5, 0.62, 0.5, [0.9, 0.9, 0.95], [1.1, 1.1, 1.15]);
    m(k.on('panel')).translate(0, 0.62, 0).box(0.5, 0.26, 0.5, c);
    m(k.on('glass')).translate(0, 0.88, 0).box(0.46, 0.44, 0.46, [0.6, 0.66, 0.75]);
    m(k.on('panel')).translate(0, 1.32, 0).box(0.5, 0.06, 0.5, c);
    for (let n = 0; n < 7; n++) m(k.on('glow')).translate(-0.14 + (n % 3) * 0.14, 0.9 + Math.floor(n / 3) * 0.12, -0.1 + (n % 2) * 0.16).prism(0.06, 0.06, 0.09, 6, { color: tubs[(i + n) % 4].map((v) => v * 0.75) as RGB, capTop: true });
    m(k.on('panel')).translate(0, 0.74, 0.26).rotateX(Math.PI / 2).prism(0.07, 0.07, 0.03, 8, { color: [1.2, 1.2, 1.25], capTop: true });
    m(k.on('panel')).translate(0, 0.74, 0.3).box(0.03, 0.1, 0.03, IRON);
    m(k.on('panel')).translate(0, 0.2, 0.255).box(0.2, 0.14, 0.02, [0.08, 0.08, 0.1]);
  });
  F.at(k.fence).translate(wallX - 0.34, 0, 13.13).box(0.6, 1.5, 2.5);
  // (what lights the row: a lamp of its own, hung from the awning over the front of it)
  pendant(k, (b) => F.at(b).translate(wallX - 0.6, 2.79, 13.1), 0.66, [0.5, 0.16, 0.14], [2.2, 1.9, 1.5], 0.2);
  const tubLamp = F.pt(wallX - 0.6, 1.9, 13.1);
  k.light(tubLamp, [1.3, 1.2, 1.0], 4);
  lamps.push({ at: tubLamp, color: [0.85, 0.78, 0.62], size: 0.55 });
  return { lamps, screens, crank: F.pt(wallX - 0.66, 0.9, 13.13) };
}
