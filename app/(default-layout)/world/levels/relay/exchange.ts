// The two ends of the same building stand on opposite sides of the hill.
// Past the blue insulators the tiles still match, but the moor outside doesn't.
import { type V3 } from '../../engine/builder';
import { type RGB, clamp, smooth } from '../../engine/math';
import { type Kit, type Site, TUBE } from './lowkit';
import { LOW_SIGN } from './lowtex';
import { strut } from './station';

export const STATIONS = [
  { key: 'exchange:bay', x: 14, z: 414, yaw: Math.PI },
  { key: 'exchange:field', x: -55, z: -559, yaw: Math.PI },
];

const MODULE = 7.5;
const BLOCK: RGB = [0.77, 0.83, 0.83];
const EDGE: RGB = [0.29, 0.35, 0.38];
const TILE: RGB = [0.31, 0.46, 0.49];
const PAINT: RGB = [0.93, 0.54, 0.22];
const PIPE: RGB = [0.51, 0.26, 0.2];

export function foundation(kit: Kit, x: number, z: number) {
  return Math.max(kit.ground(x, z), kit.ground(x - 7, z), kit.ground(x + 7, z)) + 0.24;
}

function bench(s: Site, x: number, y: number, z: number) {
  for (const a of [-1, 1]) s.at('paint', x, y, z + a * 0.83).box(0.31, 0.39, 0.085, EDGE);
  s.at('paint', x, y + 0.35, z).box(0.18, 0.09, 2.44, EDGE);
  for (let n = -1; n <= 1; n++) {
    const a = z + n * 0.79;
    s.at('paint', x, y + 0.43, a).box(0.54, 0.08, 0.71, PAINT);
    s.at('paint', x + Math.sign(x) * 0.24, y + 0.51, a).rotateZ(-Math.sign(x) * 0.18).box(0.07, 0.53, 0.69, PAINT);
  }
}

export function exchange(s: Site) {
  const e = s.kit.c.engine;
  s.r = 50;
  const bottom = (z: number) => Math.max(s.g(0, z), s.g(-7, z), s.g(7, z)) + 0.24;
  const points: number[] = [];
  for (let i = -6; i <= 6; i++) points.push(bottom(i * MODULE));
  // The hall is carried clear of the mud. The outer bays follow the slope.
  const height = (i: number) => Math.abs(i) < 2 ? 0 : points[i + 6];
  const tube = (x: number, y: number, z: number, cold: boolean) => {
    const light: RGB = cold ? [0.66, 0.88, 0.86] : [1, 0.52, 0.22];
    s.at('paint', x, y + 0.06, z).box(0.51, 0.12, 2.6, EDGE);
    for (const side of [-1, 1]) s.at('glow', x + side * 0.1, y, z).box(0.075, 0.068, 2.4, light);
    s.light(s.p(x, y - 0.2, z), 7.9, [light[0] * 1.36, light[1] * 1.36, light[2] * 1.36]);
    s.glow(s.p(x, y - 0.05, z), 1.65, [light[0] * 0.45, light[1] * 0.45, light[2] * 0.45]);
  };
  for (let i = -6; i < 6; i++) {
    const z = i * MODULE;
    const a = height(i), b = height(i + 1);
    const rise = b - a;
    const angle = -Math.atan2(rise, MODULE);
    const span = Math.hypot(MODULE, rise);
    const mid = (a + b) / 2;
    // Each strip is wide enough for the buggy. A gap of raw ground runs down either side.
    for (let k = -5; k < 5; k++) {
      const x = k * 1.5;
      if (k === 2 || k === -3) continue;
      const slab = s.at('conc', x, a, z).rotateX(angle);
      for (let j = 0; j < 5; j++) {
        const f = span * j / 5, g = span * (j + 1) / 5;
        slab.quad([0, 0, g], [1.5, 0, g], [1.5, 0, f], [0, 0, f], [0, 0, 1, 1], (i + k + j) % 2 ? BLOCK : [0.69, 0.76, 0.77]);
      }
    }
    for (const side of [-1, 1]) {
      for (const edge of [3, 4.5, 7.5]) {
        const face = s.at('conc', side * edge, a, z);
        const dir = edge === 4.5 ? -side : side;
        face.quad([0, 0, 0], [0, b - a, MODULE], [0, b - a - 1.2, MODULE], [0, -1.2, 0], [0, 0, 4 * dir, 1], EDGE);
      }
      for (const offset of [2.71, 4.74]) s.at('paint', side * offset, mid + 0.016, z + MODULE / 2).rotateX(angle).box(0.12, 0.014, span - 0.1, PAINT);
      for (const offset of [3.48, 4.09]) s.at('paint', side * offset, mid - 0.28, z + MODULE / 2).rotateX(angle).box(0.1, 0.12, span, EDGE);
      const x = side * 5.15;
      const station = s.at('conc', x, a, z);
      station.box(0.62, 4.42, 0.66, BLOCK);
      for (const side2 of [-1, 1]) strut(station, [0, 2.74, 0], [side2 * 1.39, 4.37, 0], 0.4, BLOCK, 0.63);
      s.at('paint', x, a + 0.03, z).box(0.68, 0.8, 0.72, TILE);
      s.at('paint', x, a + 0.82, z).box(0.69, 0.1, 0.73, PAINT);
      // Every column has the same number.
      const sign = s.at('sign', x, a + 1.65, z + 0.34);
      sign.quad([-0.23, 0, 0], [0.23, 0, 0], [0.23, 0.57, 0], [-0.23, 0.57, 0], LOW_SIGN.seven, [1.35, 1.29, 1.1]);
      const direction = side * 2.1;
      s.at('paint', direction, mid + 3.92, z + MODULE / 2).rotateX(angle).box(0.17, 0.17, span, PIPE);
      s.at('paint', direction, a + 3.88, z).box(0.26, 0.26, 0.21, EDGE);
      if (i % 2 === (side < 0 ? 0 : 1) || (side > 0 && i % 2 === -1)) bench(s, side * 6.8, mid, z + 3.6);
      if ((i + 8) % 3 === (side === 1 ? 1 : 2)) tube(side * 6.15, mid + 3.98, z + MODULE / 2, false);
    }
    s.at('conc', 0, mid + 4.5, z + MODULE / 2).rotateX(angle).box(15.9, 0.33, span + 0.04, TILE, BLOCK);
    s.at('conc', 0, a + 4.15, z).box(16.1, 0.37, 0.61, BLOCK);
    if (i !== -2 && i !== 4) tube(0, mid + 3.88, z + MODULE / 2, true);
    for (const side of [-1, 1]) {
      const z0 = z + MODULE / 2;
      // Broad pipes continue on top of the roof, then end in thin air.
      s.at('paint', side * 5, mid + 4.88, z0).rotateX(angle).box(0.64, 0.6, span, EDGE);
    }
  }
  // The paired busbars and their wet, blue light.
  for (const side of [-1, 1]) {
    const x = side * 2.58;
    s.at('paint', x, 0, 0).box(0.32, 4.2, 0.44, EDGE);
    for (let i = 0; i < 8; i++) {
      s.at('paint', x, 0.23 + i * 0.46, 0).prism(0.28, 0.19, 0.18, 8, { color: TILE, capTop: true, capBottom: true });
      s.at('glow', x - side * 0.17, 0.13 + i * 0.46, 0).box(0.05, 0.25, 0.46, [0.36, 0.93, 1]);
    }
    const at = s.p(x, 1.2, 0);
    s.light(at, 5, [0.22, 1.06, 1.34]);
    s.glow(at, 1.65, [0.17, 0.43, 0.49]);
    s.at('glow', side * 1.17, 0.025, 0).box(2.32, 0.01, 0.08, TUBE);
  }
  s.at('glow', 0, 3.76, 0).box(4.8, 0.055, 0.08, TUBE);
  for (let i = -1; i <= 1; i++) {
    const p = s.p(0, 0, i * 30);
    s.floors.push({ x: p[0], z: p[2], r: 16, kind: 'concrete', y0: s.y - 7, y1: s.y + 8 });
  }

  let previous = NaN;
  let tick = 0;
  s.tick = (dt, se) => {
    const p = e.player;
    const x = p.x - s.x, z = p.z - s.z;
    const gap = Math.hypot(x, z);
    if (gap < 18 && (tick -= dt) <= 0) {
      tick = 1.02;
      e.audio.tone({ f: [460, 174], gain: 0.043 * smooth(18, 2, gap), dur: 0.071, type: 'triangle', pan: clamp(x / 9, -1, 1), send: 0.65 });
    }
    const crossed = previous * z <= 0 && previous !== 0 && Math.abs(z - previous) < 12;
    previous = z;
    if (!crossed || Math.abs(x) > 2.31 || p.y < s.y - 0.3 || p.y > s.y + 3.4 || e.carried || e.down || p.flying || se.under < 0.7) return;
    const other = STATIONS.find((o) => o.key !== s.key)!;
    const dy = foundation(s.kit, other.x, other.z) - s.y;
    const v = e.explore.vehicle;
    const exit = z < 0 ? -1 : 1;
    p.x = other.x + x;
    p.z = other.z + z + exit * 0.25;
    p.y += dy;
    if (v) {
      v.x = p.x;
      v.y = p.y;
      v.z = p.z;
      v.camY += dy;
    }
    e.tow.clear();
    e.audio.noise({ dur: 0.24, gain: 0.1, type: 'bandpass', f: [1900, 180], q: 2, send: 0.8 });
    e.audio.chime(-12, { gain: 0.055, decay: 6 });
    if (e.settings.motion) e.flash(0.12, 0.25, 0.29);
  };
}
