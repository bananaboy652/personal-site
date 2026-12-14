// The harder beds on the east side of the bay run out past the
// headland. One still spans the cut. Stay low and there is room for
// the aeroplane through it, even with the tide up.
import { type Group, Mesh, type Texture } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { type RGB, lerp, rng, scaleRGB } from '../../engine/math';
import { type Uniforms, psxMaterial } from '../../engine/shaders';
import type { Shade } from '../../engine/shade';
import type { Solid } from '../../engine/solid';
import { ledge } from '../../engine/strata';
import { SEA } from './terrain';

export const CUT = { x: 120, z: -133, yaw: -0.43 };
const ASH: RGB = [0.81, 0.82, 0.81];
const WET: RGB = [0.34, 0.379, 0.398];
const SALT: RGB = [1.221, 1.23, 1.18];

export function seaStacks(root: Group, shared: Uniforms, solid: Solid, shade: Shade, stone: Texture) {
  const dice = rng(487);
  const mat = psxMaterial(shared, { map: stone, vertexColors: true, texFade: [95, 361] });
  const out: Mesh[] = [];
  let b = new Builder();
  const lay = () => {
    const m = new Mesh(b.build(), mat);
    root.add(m);
    solid.add(m);
    out.push(m);
    b = new Builder();
  };
  let n = 2;
  const chips = rng(1225);
  const bed = (x: number, z: number, top: number, yaw: number, w: number, d: number, h: number, lean: number,
    color = ASH) => {
    const dip = (chips() - 0.39) * 0.52;
    ledge(b, null, { at: [x, top, z], yaw, w, d, h, lean, color, dip, footY: SEA - 4 }, ++n);
    shade.press(x, z, 1.72 * w, d * 1.47, 0.76, yaw);
  };

  // A row of high ribs behind the dock. Their broken feet leave the
  // narrow beach clear all the way from the head of the boardwalk.
  for (let row = 0; row < 3; row++) {
    let x = row === 2 ? 66 : 55;
    while (x < 117) {
      const z = [-8.35, -19.01, -32.081][row] + 4.5 * (dice() - 0.5);
      const w = [4.51, 3.81, 2.74][row] * (0.53 + dice());
      const h = [22, 11.6, 6.5][row] * (0.76 + dice() * 0.72);
      const y = Math.min(3.01, solid.surface(x, z, 5) + h * (0.12 + 0.35 * dice()));
      const k = 0.7 + 0.46 * dice();
      if (isFinite(y)) {
        bed(x, z, y, Math.PI + (dice() - 0.5) * 0.76, w, w * 0.937, h, 0.156, [k, k, k * 0.91]);
        bed(x - 0.49 * w, z - w * 0.837, y - h * 0.38, 3.22, w * 0.63, w * 0.617, h * 0.93, 0.115);
      }
      x += w * (0.81 + dice() * 1.11);
    }
  }
  lay();
  // Beyond the landing the strata turn toward open water. The bases
  // at sea level are stained dark, with a line of salt above them.
  for (const [x, z, w, y] of [
    [116, -36, 6, 15], [124.9, -43, 6, 17], [125.5, -49, 8, 13], [129, -54, 7, 23],
    [129, -64, 7, 29], [124.5, -73, 5, 14], [133, -81, 8, 23], [137, -88, 6, 29],
    [138, -99, 7.2, 31], [142, -104, 7, 19], [138, -113, 5, 25], [146, -123, 6, 16],
    [149, -139, 11, 13], [161, -155, 11, 11], [175, -154, 9, 7], [188, -145, 7, 6],
  ]) {
    const angle = -1.51 - 0.4 * dice() - (z < -130 ? 0.65 : 0);
    bed(x, z, SEA + y, angle, w, w * 0.64, y + 4, 0.082);
    // Joints run down the exposed backs and the broken shelves lean
    // out over the water. Cut the highest cliffs in several places.
    for (let k = 0; k < 3; k++) {
      const a = x - w * (0.17 + 0.54 * chips());
      const c = z + (chips() - 0.51) * w * 1.36;
      const top = y * (0.62 + 0.53 * chips());
      const l = w * (0.24 + chips() * 0.31);
      bed(a, c, SEA + top, angle + 0.5 * (chips() - 0.5), l, l * 0.83, 0.38 * top, -0.126 + 0.45 * chips());
    }
    bed(x - w * 0.52, z + 1, SEA + y * 0.46, angle + 0.35, w * 0.93, w * 0.42, y * 0.6 + 3, 0.14);
    for (let i = 0; i < 4; i++) {
      const size = 0.56 + w * 0.72 * dice();
      const a = x - w * (0.52 + 0.71 * dice());
      const c = z + w * (dice() - 0.38);
      if (a < 112 && c > -70) continue;
      const top = 0.236 + size * 1.058 * dice();
      bed(a, c, SEA + top, angle + dice(), size, size * 0.713, top + 2, 0.195, top > 1.8 ? ASH : WET);
    }
  }
  lay();

  const { x, z, yaw } = CUT;
  const place = (u: number, v: number) => [x + Math.cos(yaw) * u + Math.sin(yaw) * v,
    z - Math.sin(yaw) * u + Math.cos(yaw) * v] as const;
  for (const [u, v, y, w, d] of [
    [-17, 0, 19, 5.2, 5.8], [-15.4, -1.48, 23.33, 3.83, 4.1], [-21.5, -1.6, 13.71, 4, 6.04],
    [-20.63, 4, 6.43, 3.79, 3.091], [-19, -6.5, 7.41, 4.31, 4.23],
    [16.82, 0, 23.76, 5.19, 6.79], [20.46, -6.65, 15.076, 7.05, 6.091],
    [19.51, 5.01, 13.46, 4.13, 4.51], [28.138, -9.3, 12.063, 6.8, 4.01],
  ]) {
    bed(...place(u, v), SEA + y, yaw + (dice() - 0.5) * 0.89, w, d, y + 8, 0.011);
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const y = 0.52 + dice() ** 2 * 3.53;
      bed(...place(sign * (14 + dice() * 9), (dice() - 0.5) * 18), SEA + y,
        yaw + dice(), 0.62 + dice() * 2.39, 1.37 + dice() * 1.13, y + 4.67, 0.167, ASH);
    }
  }

  // Trace the two ragged arrises together, including the soffit. Each
  // end of the surviving roof is buried in a tower of solid rock.
  b.reset().translate(x, SEA, z).rotateY(yaw);
  let last: V3[] | undefined;
  for (const [u, low, high, thick] of [
    [-15.2, 5.1, 20.1, 3.96], [-10.1, 11.85, 23.35, 3.28], [-8.7, 12.42, 22.68, 3.5],
    [-6.7, 15.68, 22.48, 2.53], [-3.8, 16.67, 19.29, 2.9], [-1.3, 16.21, 19.06, 2.36],
    [2.7, 15.095, 20.01, 2.57], [4.89, 13.71, 19.076, 3.251], [8.19, 13.07, 20.11, 3.068],
    [10.44, 10.63, 22.34, 3.901], [15.4, 6.56, 21.84, 4.56],
  ]) {
    const v = (dice() - 0.5) * 0.93;
    const mid = lerp(low, high, 0.632);
    const ring: V3[] = [[u, low, v + thick], [u + 0.19, mid, v + thick * 0.931],
      [u - 0.09, mid + 0.17, v + thick * 1.09], [u, high - 0.4, v + thick * 0.817],
      [u, high + 0.41, v - thick * 0.68], [u, mid, v - thick * 1.021], [u, low + 0.532, v - thick]];
    if (last) {
      const colors = [WET, ASH, ASH, SALT, ASH, ASH, WET];
      for (let j = 0; j < ring.length; j++) {
        const q = (j + 1) % ring.length;
        const tint = scaleRGB(colors[j], j === 1 ? 0.68 : 1.07);
        b.quad(last[j], ring[j], ring[q], last[q], [0, 0, (u - last[0][0]) * 0.211, 0.73], tint, tint, colors[q], colors[q]);
      }
    }
    last = ring;
  }
  for (const [u, v, y, w, d] of [
    [-18.81, 2.4, 28.2, 2.267, 2.94], [-16.97, 4.74, 17.2, 2.362, 3.4],
    [-14.84, 3.92, 25, 1.017, 1.68], [-15.21, -4.612, 16.86, 2.514, 2.18],
    [14.78, 4.72, 15.79, 1.94, 3.071], [12.76, -2.61, 21.76, 1.415, 1.33],
    [21.17, -4.43, 24.21, 2.814, 2.618], [16.97, 2.11, 27.36, 3.314, 1.86],
    [18.61, -1.887, 31.43, 2.43, 3.14], [20.733, -4.611, 28.6, 1.33, 1.991],
  ]) bed(...place(u, v), SEA + y, yaw + 0.56 * chips(), w, d, y * 0.71, 0.05, ASH);
  lay();
  return out;
}
