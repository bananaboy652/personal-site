// Nothing grows quite straight out here except the telephone company's wood.
// Just two batches follow the same permanent runs of poles out into the fog.
import { BufferGeometry, Mesh } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { hash2, lerp } from '../../engine/math';
import { beam, IRON } from '../../engine/works';
import type { Kit, Sense } from './lowkit';

const SPAN = 34;
const PITCH = 128;
const ORIGIN = 43;

export class Lines {
  private runs: Mesh;
  private last = '';

  constructor(private kit: Kit) {
    this.runs = new Mesh(new BufferGeometry(), kit.mats.wood);
    kit.c.root.add(this.runs);
    this.runs.visible = false;
  }

  update(s: Sense) {
    const eye = s.eye;
    this.runs.visible = s.under > 0.55;
    if (!this.runs.visible) return;
    const kx = Math.round((eye.x - ORIGIN) / PITCH), kz = Math.round(eye.z / (2 * SPAN));
    const key = kx + ':' + kz;
    if (this.last === key) return;
    this.last = key;
    const kit = this.kit;
    const b = new Builder();
    for (let row = kx - 2; row <= kx + 2; row++) {
      let before: V3 | null = null;
      const x = ORIGIN + row * PITCH;
      for (let j = kz * 2 - 7; j <= kz * 2 + 7; j++) {
        const z = j * SPAN + 16;
        const y = kit.ground(x, z);
        // Leave the hill and its laid roads alone. A run just ends on either side.
        if (y > -109 || Math.hypot(x - 49, z - 462) < 14 || Math.hypot(x + 85, z + 603) < 15) {
          before = null;
          continue;
        }
        const h = 6.9 + hash2(row, j, 156) * 0.29;
        const stripped = hash2(row, j, 751) < 0.13;
        const top = y + h;
        b.reset().translate(x, y - 0.35, z).prism(0.2, 0.11, h + 0.56, 5, { color: [0.29, 0.25, 0.23], colorTop: IRON, vRepeat: 5, capTop: true });
        b.reset().translate(x, y + 1.24, z).prism(0.19, 0.19, 0.19, 6, { color: [1.64, 1.65, 1.68] });
        if (!stripped) {
          b.reset().translate(x, top - 0.36, z).box(3.2, 0.16, 0.14, IRON);
          for (const side of [-1.36, -0.69, 0.69, 1.36]) {
            b.reset().translate(x + side, top - 0.21, z).box(0.14, 0.22, 0.14, [1.18, 1.28, 1.4]);
          }
          if (before) {
            for (const side of [-1.36, 1.36]) {
              let prev: V3 = [x + side, before[1], before[2]];
              for (let i = 1; i <= 5; i++) {
                const t = i / 5;
                const next: V3 = [x + side, lerp(before[1], top, t) - 3.5 * t * (1 - t), z - SPAN * (1 - t)];
                beam(b, prev, next, 0.044, [0.1, 0.1, 0.15]);
                prev = next;
              }
            }
          }
        }
        before = stripped ? null : [x, top, z];
        const id = 'pole:' + row + ':' + j;
        if (!kit.made.has(id)) {
          kit.c.solid.circle(x, z, 0.17, y, top + 0.2);
          kit.made.add(id);
        }
      }
    }
    this.runs.geometry.dispose();
    this.runs.geometry = b.bake([]).build();
  }

  reset() {
    this.runs.visible = false;
  }

  dispose() {
    this.runs.removeFromParent();
    this.runs.geometry.dispose();
  }
}
