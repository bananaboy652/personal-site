// A chart of the near shore. Trace the actual faces of the coast,
// including isolated rocks and the feet of the arch. Depth colours the
// shallows. Horizontal distance to dry land catches foam at steep faces
// where the bottom is metres down even a hand's breadth off the rock.
import {
  type BufferGeometry, type Matrix4, DataTexture, LinearFilter, RGFormat, UnsignedByteType, Vector4,
} from 'three';
import type { Camera } from 'three';
import type { AudioEngine } from '../../engine/audio';
import { hearing } from '../../engine/hearing';
import { rng, clamp } from '../../engine/math';
import { SEA } from './terrain';

const LEFT = -288, BACK = -466, W = 1088, H = 936, SCALE = 2;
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
  trace(g: BufferGeometry, world?: Matrix4) {
    const local = g.getAttribute('position');
    const p = world ? local.clone().applyMatrix4(world) : local;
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

  private roll = rng(4661);
  private next = 0;

  /** Listen for a breaker where the foam actually is. Scan the shore
   *  at the instant the wave hits, then let it run back over the stones.
   *  The small random shift puts successive waves on either side of
   *  the listener. Out in open water there's only the slow, low swell. */
  surf(dt: number, ear: Camera, audio: AudioEngine) {
    const { x, y, z } = ear.position;
    if (Math.abs(y - SEA) > 19 || (this.next -= dt) > 0) return;
    const r = this.roll;
    this.next = 0.52;
    const X = Math.round((x - LEFT + 11 * (r() - 0.5)) * SCALE);
    const Z = Math.round((z - BACK + 11 * (r() - 0.5)) * SCALE);
    let closest = 48 * 48, line;
    for (let iz = Math.max(0, Z - 48); iz < Math.min(H, Z + 48); iz += 2) {
      for (let ix = Math.max(0, X - 48); ix < Math.min(W, X + 48); ix += 2) {
        const k = this.sheet[2 * (iz * W + ix) + 1];
        if (k < 141 || k >= 255) continue;
        const d2 = (ix - X) ** 2 + (iz - Z) ** 2;
        if (d2 < closest) {
          closest = d2;
          line = { x: LEFT + ix / SCALE, y: SEA, z: BACK + iz / SCALE };
        }
      }
    }
    if (!line) return;
    const { gain, pan } = hearing(ear, line, 8);
    this.next = 1.66 + r() * 2.46;
    const strength = gain * (0.68 + 0.43 * r());
    const bend = r() - 0.5;
    audio.noise({ dur: 1.3, attack: 0.22, f: [197, 648], q: 0.85, pan, gain: 0.37 * strength, send: 0.45 });
    audio.noise({ dur: 1.86, attack: 0.53, f: [630, 1650], q: 0.41, pan: pan * 0.67, gain: 0.115 * strength, send: 0.23 });
    audio.noise({ dur: 2.84, attack: 0.51, at: 0.44, f: [2730, 1153], q: 0.65, pan: 0.72 * pan + 0.39 * bend, gain: 0.053 * strength });
    if (gain > 0.26) {
      for (let i = 0; i < 7; i++) {
        const at = 0.28 + i * 0.17 + r() * 0.14;
        const f = 620 + r() * 1280;
        audio.noise({ dur: 0.26 + r() * 0.36, attack: 0.072, at, f: [f, f * 1.6], q: 1.44, pan: pan * 0.69 + 0.33 * (r() - 0.5), gain: 0.092 * strength });
      }
    }
  }

  dispose() {
    this.chart.dispose();
  }
}
