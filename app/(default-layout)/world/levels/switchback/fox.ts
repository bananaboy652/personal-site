// A red fox in its winter coat. The nose points along +z. The two
// postures share a skull, ears and eyes so it can turn to look behind.
import { Group, Mesh, type Texture } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { contact } from '../../engine/contact';
import type { Engine } from '../../engine/engine';
import { play } from '../../engine/foley';
import { hearing } from '../../engine/hearing';
import { clamp, type RGB } from '../../engine/math';
import { psxMaterial, type Uniforms } from '../../engine/shaders';

const BACK: RGB = [0.67, 0.278, 0.139];
const RED: RGB = [1.07, 0.48, 0.174];
const GOLD: RGB = [1.2, 0.672, 0.316];
const THROAT: RGB = [1.15, 1.054, 0.908];
const DUSK: RGB = [0.72, 0.628, 0.541];
const SOCK: RGB = [0.184, 0.113, 0.109];
const INK: RGB = [0.042, 0.033, 0.055];

type Section = [z: number, y: number, width: number, depth: number, coat: RGB, under?: RGB, x?: number];

/** Follow the spine from rump to muzzle, rolling the colour of the
 * underside up over the flanks. Section widths and depths are radii. */
function coat(b: Builder, ...sections: Section[]) {
  const ring = ([z, y, w, h, top, bottom = top, x = 0]: Section, k: number) => {
    const a = k * Math.PI / 4;
    const p: V3 = [x + Math.sin(a) * w, y + Math.cos(a) * h, z];
    return { p, c: k >= 3 && k <= 5 ? bottom : top };
  };
  for (let i = 1; i < sections.length; i++) {
    const prev = sections[i - 1], next = sections[i];
    for (let j = 0; j < 8; j++) {
      const a = ring(prev, j), b1 = ring(next, j);
      const c = ring(next, j + 1), d = ring(prev, j + 1);
      b.quad(a.p, b1.p, c.p, d.p, undefined, a.c, b1.c, c.c, d.c);
    }
  }
}

function paw(b: Builder, x: number, y: number, z: number) {
  b.reset().translate(x, y, z);
  coat(b, [-0.032, 0.019, 0, 0, INK], [-0.012, 0.024, 0.024, 0.024, SOCK, INK],
    [0.03, 0.016, 0.027, 0.016, SOCK, INK], [0.046, 0.011, 0, 0, INK]);
}

function sitting() {
  const b = new Builder();
  // From tailbone to chin. Turn the long axis upright.
  b.rotateX(-Math.PI / 2);
  coat(b, [0, 0.048, 0, 0, SOCK], [0.056, 0.066, 0.101, 0.15, BACK],
    [0.165, 0.036, 0.123, 0.174, RED, BACK], [0.312, -0.029, 0.112, 0.134, RED, GOLD],
    [0.446, -0.075, 0.077, 0.087, BACK, GOLD], [0.522, -0.091, 0, 0, RED]);
  coat(b, [0.15, -0.138, 0, 0, DUSK], [0.25, -0.145, 0.071, 0.056, GOLD, THROAT],
    [0.36, -0.14, 0.083, 0.062, GOLD, THROAT], [0.47, -0.128, 0, 0, THROAT]);
  for (const s of [-1, 1]) {
    b.reset().translate(0.092 * s, 0, -0.03).rotateX(-Math.PI / 2);
    coat(b, [0.012, 0, 0.031, 0.068, SOCK], [0.103, 0, 0.062, 0.115, RED, BACK],
      [0.216, 0.017, 0.033, 0.064, RED], [0.265, 0.032, 0, 0, BACK]);
    b.reset().translate(s * 0.056, 0, 0.119).rotateX(-Math.PI / 2);
    coat(b, [0.018, 0, 0.017, 0.018, INK], [0.135, 0.005, 0.024, 0.022, SOCK],
      [0.215, 0.034, 0.034, 0.039, BACK, RED], [0.312, 0.034, 0.04, 0.046, RED]);
    paw(b, s * 0.056, 0, 0.128);
  }
  // The brush lies flat, curving round the near haunch and over the toes.
  const brush: [number, number, number, RGB][] = [
    [0, -0.144, 0.042, BACK], [0.103, -0.196, 0.057, BACK], [0.18, -0.133, 0.073, RED],
    [0.217, -0.026, 0.078, RED], [0.198, 0.094, 0.081, GOLD], [0.13, 0.186, 0.063, RED],
    [0.09, 0.207, 0.06, THROAT], [-0.001, 0.226, 0.042, THROAT], [-0.1, 0.22, 0, DUSK],
  ];
  b.reset();
  const tuft = (i: number, j: number): V3 => {
    const [x, z, r] = brush[i];
    const prev = brush[Math.max(0, i - 1)], next = brush[Math.min(i + 1, brush.length - 1)];
    const a = Math.atan2(next[0] - prev[0], next[1] - prev[1]), w = Math.sin(j * Math.PI / 4) * r;
    return [x + Math.cos(a) * w, 0.026 + r * (0.52 + 0.86 * Math.cos(j * Math.PI / 4)), z - Math.sin(a) * w];
  };
  for (let i = 1; i < brush.length; i++) {
    const c = brush[i][3], p = brush[i - 1][3];
    for (let j = 0; j < 8; j++) {
      b.quad(tuft(i - 1, j), tuft(i, j), tuft(i, j + 1), tuft(i - 1, j + 1), undefined, p, c, c, p);
    }
  }
  return b;
}

function muzzle() {
  const b = new Builder();
  coat(b, [-0.114, -0.003, 0, 0, BACK], [-0.058, 0.005, 0.09, 0.078, RED, GOLD],
    [0.014, 0.007, 0.107, 0.09, RED, THROAT], [0.072, -0.003, 0.083, 0.071, RED, THROAT],
    [0.111, -0.021, 0.045, 0.045, GOLD, THROAT], [0.168, -0.031, 0.026, 0.022, RED, THROAT],
    [0.185, -0.031, 0, 0, INK]);
  coat(b, [0.156, -0.021, 0, 0, SOCK], [0.171, -0.02, 0.025, 0.018, INK],
    [0.187, -0.021, 0.018, 0.011, INK], [0.19, -0.019, 0, 0, SOCK]);
  for (const s of [-1, 1]) {
    // Wide white whisker pads, breaking into two tufts below the ear.
    const a: V3 = [s * 0.028, -0.021, 0.145];
    const d: V3 = [s * 0.086, -0.003, 0.074];
    const e: V3 = [s * 0.083, -0.039, 0.072];
    const f: V3 = [s * 0.037, -0.066, 0.068];
    b.quad(a, d, e, f, undefined, THROAT, THROAT, THROAT, DUSK);
    b.quad(d, [s * 0.135, 0.004, -0.011], [s * 0.101, -0.043, -0.027], e, undefined, THROAT, THROAT, DUSK, THROAT);
    b.quad(e, [s * 0.115, -0.052, -0.018], [s * 0.049, -0.082, 0.012], f, undefined, THROAT, DUSK, DUSK, THROAT);
  }
  return b;
}

function leg(front: boolean) {
  const b = new Builder();
  b.rotateX(-Math.PI / 2);
  // A high heel behind, a low wrist in front.
  if (front) {
    coat(b, [-0.279, -0.012, 0.013, 0.012, INK], [-0.246, -0.002, 0.018, 0.016, SOCK],
      [-0.13, 0.026, 0.025, 0.023, SOCK], [-0.077, 0.027, 0.034, 0.043, BACK, RED],
      [0.022, -0.008, 0.043, 0.058, RED], [0.069, 0, 0, 0, RED]);
  } else {
    coat(b, [-0.279, 0.022, 0.016, 0.016, INK], [-0.176, 0.079, 0.02, 0.02, SOCK],
      [-0.123, -0.018, 0.036, 0.053, BACK, RED], [-0.052, -0.02, 0.048, 0.079, BACK, RED],
      [0.008, 0, 0.048, 0.066, RED], [0.049, 0, 0, 0, RED]);
  }
  paw(b, 0, -0.298, front ? 0.012 : -0.022);
  return b;
}

export type Fox = ReturnType<typeof buildFox>;
export function buildFox(shared: Uniforms, map: Texture) {
  const mat = psxMaterial(shared, { map, vertexColors: true, twoSided: true, tint: [1.53, 1.47, 1.41] });
  const mesh = (b: Builder) => new Mesh(b.build(), mat);
  const group = new Group(), run = new Group(), head = new Group();
  const sit = mesh(sitting()), shade = contact(0.39, 0.41, 0.8);
  head.rotation.order = 'YXZ';
  head.add(mesh(muzzle()));
  const ears: Mesh[] = [], eyes: Mesh[] = [];
  const legs: { limb: Mesh; half: number }[] = [];
  for (const s of [-1, 1]) {
    const b = new Builder();
    const tip: V3 = [0, 0.121, -0.013];
    const l: V3 = [-0.047, -0.006, 0.026], r: V3 = [0.047, -0.006, 0.026], back: V3 = [0, 0.014, -0.041];
    b.tri(l, r, tip, [0, 0], [1, 0], [1, 1], GOLD, RED, INK);
    b.tri(r, back, tip, [0, 0], [1, 0], [1, 1], BACK, SOCK, INK);
    b.tri(back, l, tip, [0, 0], [1, 0], [1, 1], SOCK, BACK, INK);
    b.tri([-0.034, 0.009, 0.026], [0.034, 0.009, 0.026], [0, 0.102, -0.006], [0, 0], [1, 0], [1, 1], DUSK, SOCK, INK);
    const ear = mesh(b);
    ear.position.set(s * 0.067, 0.052, -0.001);
    ears.push(ear);
    const mask = new Builder();
    coat(mask, [-0.018, 0, 0, 0, INK], [0.002, 0, 0.022, 0.012, INK],
      [0.009, 0, 0.012, 0.009, INK, [0.76, 0.362, 0.08]], [0.011, 0, 0, 0, INK]);
    mask.reset().translate(-0.004, 0.001, 0.011).box(0.005, 0.005, 0.002, [1.55, 1.48, 1.28]);
    const eye = mesh(mask);
    eye.position.set(s * 0.051, 0.018, 0.089);
    eye.rotation.set(0.056, s * 0.694, s * 0.31, 'YXZ');
    eyes.push(eye);
    head.add(ear, eye);
    for (const front of [true, false]) {
      const limb = mesh(leg(front));
      limb.position.set(s * 0.059, 0.289, front ? 0.15 : -0.15);
      run.add(limb);
      legs.push({ limb, half: front ? s : -s });
    }
  }
  const b = new Builder(), brush = new Builder();
  coat(b, [-0.245, 0.28, 0, 0, BACK], [-0.164, 0.278, 0.089, 0.111, RED, BACK],
    [-0.041, 0.29, 0.076, 0.095, BACK, GOLD], [0.115, 0.275, 0.1, 0.125, RED, THROAT],
    [0.186, 0.293, 0.091, 0.124, RED, THROAT], [0.256, 0.34, 0.064, 0.075, GOLD, THROAT],
    [0.31, 0.368, 0, 0, RED]);
  coat(brush, [-0.493, -0.114, 0, 0, THROAT], [-0.391, -0.128, 0.051, 0.055, THROAT, DUSK],
    [-0.339, -0.124, 0.062, 0.068, THROAT, DUSK], [-0.311, -0.119, 0.069, 0.075, RED, BACK],
    [-0.18, -0.077, 0.077, 0.081, RED, BACK], [-0.077, -0.023, 0.061, 0.059, RED, BACK],
    [0.027, 0, 0.036, 0.034, BACK]);
  const tail = mesh(brush);
  tail.position.set(0, 0.322, -0.194);
  run.add(mesh(b), tail);
  run.visible = false;
  group.add(sit, run, head, shade);

  let phase = 0, stride = 0;
  function animate(e: Engine, dt: number, time: number, wood: () => boolean) {
    if (!group.visible) return;
    const blink = clamp(Math.min(Math.abs(time % 6.97 - 1.99), Math.abs(time % 9.12 - 5.41)) * 17, 0.094, 1);
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1;
      const twitch = clamp(1 - Math.abs((time + i * 0.31) % 3.76 - 3.41) * 6);
      ears[i].rotation.set(run.visible ? -0.32 : 0.03, side * (0.34 + twitch * 0.55), -side * (0.23 + twitch * 0.29), 'YXZ');
      eyes[i].scale.y = blink;
    }
    shade.position.set(0, 0.026, run.visible ? -0.04 : 0);
    if (run.visible) {
      const before = Math.floor(phase / Math.PI);
      phase += dt * 17.6;
      const stroke = Math.cos(phase), lift = Math.sin(phase);
      for (const { limb, half } of legs) {
        limb.rotation.x = half * stroke * 0.74;
        limb.position.y = 0.286 + 0.058 * Math.max(0, lift * half);
      }
      run.position.y = -0.01 + 0.022 * stroke * stroke;
      tail.rotation.x = Math.cos(phase * 0.5) * 0.087;
      tail.rotation.y = Math.sin(phase * 0.5) * 0.15;
      head.position.y = 0.388 + run.position.y * 0.81;
      if (before !== Math.floor(phase / Math.PI)) {
        stride++;
        const { gain, pan } = hearing(e.camera, group.position, 3.8);
        if (gain > 0.025 && e.audio.running) {
          const board = wood();
          play(e.audio, board ? 'fox-board' : 'fox-paw', 0.12, (f) => {
            for (const at of [0, 0.022 + f.r() * 0.015]) {
              if (board) {
                f.ring(at, 318, 0.012, 0.71, 0.052);
                f.ring(at, 865, 0.007, 0.31);
                f.grit(at, 0.004, 3, 2800, 0.3);
              } else {
                f.noise(at, 498, 0.75, 0.044, 0.7);
                f.grit(at, 0.019, 11, 2408, 0.26);
              }
            }
          }, gain * (board ? 0.076 : 0.068), pan, 0.09, (stride % 2 ? 1 : 0.88) + 0.13 * Math.random());
        }
      }
    } else {
      head.position.y = 0.49 + 0.004 * Math.sin(time * 3.1);
    }
  }
  return { group, sit, run, head, animate };
}
