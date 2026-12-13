// A chart of the near shore. Trace the actual faces of the coast,
// including isolated rocks and the feet of the arch. Depth colours the
// shallows. Horizontal distance to dry land catches foam at steep faces
// where the bottom is metres down even a hand's breadth off the rock.
import {
  type BufferGeometry, DataTexture, LinearFilter, RGFormat, UnsignedByteType, Vector4,
} from 'three';
import { clamp } from '../../engine/math';
import { SEA } from './terrain';

const LEFT = -288, BACK = -288, W = 1088, H = 576, SCALE = 2;
const DEPTH = 5;
const step = 32;

export class Tide {
  private sheet = new Uint8Array(W * H * 2);
  private chart = new DataTexture(this.sheet, W, H, RGFormat, UnsignedByteType);
  readonly uniforms = {
    uChart: { value: this.chart },
    uShore: { value: new Vector4(SCALE / W, SCALE / H, -LEFT * SCALE / W, -BACK * SCALE / H) },
    uLevel: { value: SEA },
  };

  constructor() {
    this.chart.minFilter = this.chart.magFilter = LinearFilter;
  }

  /** Every point of a triangle in a square grid, as seen from above. */
  trace(g: BufferGeometry) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      const a = p.getY(i) - SEA, b = p.getY(i + 1) - SEA, c = p.getY(i + 2) - SEA;
      if (Math.max(a, b, c) < -DEPTH || Math.min(a, b, c) > 1.7) continue;
      const x0 = (p.getX(i) - LEFT) * SCALE - 0.5, z0 = (p.getZ(i) - BACK) * SCALE - 0.5;
      const x1 = (p.getX(i + 1) - LEFT) * SCALE - 0.5, z1 = (p.getZ(i + 1) - BACK) * SCALE - 0.5;
      const x2 = (p.getX(i + 2) - LEFT) * SCALE - 0.5, z2 = (p.getZ(i + 2) - BACK) * SCALE - 0.5;
      const xMin = Math.max(1, Math.ceil(Math.min(x0, x1, x2))), xMax = Math.min(W - 2, Math.floor(Math.max(x0, x1, x2)));
      const zMin = Math.max(1, Math.ceil(Math.min(z0, z1, z2))), zMax = Math.min(H - 2, Math.floor(Math.max(z0, z1, z2)));
      if (xMin > xMax || zMin > zMax) continue;
      const d = (x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0);
      if (Math.abs(d) < 1e-6) continue;
      for (let z = zMin; z <= zMax; z++) {
        for (let x = xMin; x <= xMax; x++) {
          const u = ((x - x0) * (z2 - z0) - (z - z0) * (x2 - x0)) / d;
          const v = ((z - z0) * (x1 - x0) - (x - x0) * (z1 - z0)) / d;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const y = a + u * (b - a) + v * (c - a);
          const j = (z * W + x) * 2;
          this.sheet[j] = Math.max(this.sheet[j], 255 * clamp((y + DEPTH) / (DEPTH + 1)));
          if (y >= 0) this.sheet[j + 1] = 255;
        }
      }
    }
  }

  finish() {
    const a = this.sheet;
    const near = (i: number, j: number, s: number) => {
      const k = i + j;
      a[i] = Math.max(a[i], a[i + s] - step, a[k] - step,
        a[k + s] - 45, a[k - s] - 45);
    };
    for (let i = 2 * W + 1; i < a.length - 2 * W; i += 2) near(i, -W * 2, -2);
    for (let i = a.length - 2 * W - 1; i > 2 * W; i -= 2) near(i, W * 2, 2);
    this.chart.needsUpdate = true;
  }

  dispose() {
    this.chart.dispose();
  }
}
