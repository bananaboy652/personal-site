// The repeater test set on the north wall. A painted mimic with a real
// lamp for each site. The lamps use the same source as the beacons outside.
import type { DataTexture } from 'three';
import { Builder } from '../../engine/builder';
import { fontAtlas } from '../../engine/font';
import { hash2, type RGB } from '../../engine/math';
import { makeTexture } from '../../engine/textures';
import { HUT, MAST } from './land';
import { DISHES, HUB, LINKS } from './links';
import { type Builders, CABLE, DARK, GALV, INSIDE, ROOM, STEEL, run } from './station';
import { stamp } from './textures';

type Site = { island: { seed: number; x: number; z: number }; num: number };
const W = 240, H = 176;
const STEPS = ['A', 'B', 'C', 'D'];

export class Monitor {
  readonly texture: DataTexture;
  readonly face = new Builder();
  private marks = new Map<number, { cells: number[]; level: number }>();
  constructor(b: Builders, sites: Site[]) {
    const [x, y, z] = INSIDE.chart;
    const steel: RGB = [0.32, 0.38, 0.38];
    const dial = (a: number, h: number, d: number) => b.paint.reset().translate(x + a, y + h, z + d);
    dial(0, -0.83, 0.12).box(1.88, 1.57, 0.25, steel, GALV);
    dial(0, -0.68, 0.264).box(1.74, 1.31, 0.048, DARK, STEEL);
    dial(0, -0.63, 0.293).box(1.66, 1.21, 0.02, STEEL);
    const height = 1.154, width = (height * W) / H;
    this.face.translate(x, y - 0.595, z + 0.306);
    this.face.quad([-width / 2, 0, 0], [width / 2, 0, 0], [width / 2, height, 0], [-width / 2, height, 0], [0, 0, 1, 1]);
    // Zinc channel from the feeder plate, the lever rail underneath
    // the glass, and an earth strap to the copper bar along the wall.
    const tray = HUT.x - HUT.hw + 0.55;
    const ey = ROOM.y + 0.59;
    for (let i = 0; i < 7; i++) {
      const a = tray + (i - 3) * 0.09;
      run(b.felt, [[a, ey, z], [a, ey, z + 0.15], [a, ey - 0.24 + i * 0.024, z + 0.21],
        [a + 1.28, ey - 0.24 + i * 0.024, z + 0.21], [a + 1.28, y - 0.78, z + 0.21]], 0.041, CABLE);
    }
    dial(-1.34, 0.61, 0.05).box(0.064, 0.063, 0.14, DARK);
    dial(-1.31, 0.63, 0.07).box(0.4, 0.026, 0.05, [0.64, 0.41, 0.3]);
    dial(-1.33, -1.46, 0.06).box(0.023, 2.12, 0.051, [0.63, 0.4, 0.22]);
    for (const a of [-0.91, 0.91]) for (const h of [-0.79, 0.67])
      dial(a, h, 0.24).rotateX(Math.PI / 2).prism(0.021, 0.02, 0.02, 6, { color: DARK, capTop: true });
    for (let i = 0; i < 4; i++) {
      const a = 0.03 + i * 0.14;
      dial(a, -0.748, 0.22).rotateX(Math.PI / 2).prism(0.038, 0.038, 0.041, 9, { color: DARK, capTop: true });
      dial(a, -0.748, 0.267).rotateX(Math.PI / 2 + 0.55).prism(0.012, 0.015, 0.088, 6, { color: GALV, capTop: true });
    }
    for (let i = 0; i < 8; i++) dial(-0.72 + 0.086 * i, -0.788, 0.247).box(0.047, 0.067, 0.004, DARK);
    dial(0.7, -0.742, 0.235).rotateX(Math.PI / 2).prism(0.077, 0.077, 0.045, 12, { color: GALV, capTop: true });
    dial(0.7, -0.742, 0.28).rotateX(Math.PI / 2).prism(0.061, 0.061, 0.068, 12, { color: DARK, colorTop: [0.97, 0.61, 0.28], capTop: true });

    const graph = new Uint8Array(W * H);
    const font = fontAtlas();
    const atlas = (font.image as { data: Uint8Array }).data;
    const write = (x: number, y: number, words: string) => stamp(graph, W, atlas, words, x, y, 4);
    const line = (x: number, y: number, u: number, v: number, c: number) => {
      const n = Math.max(Math.abs(x - u), Math.abs(y - v));
      for (let i = 0; i <= n; i++) graph[W * Math.round(y + (v - y) * i / n) + Math.round(x + (u - x) * i / n)] = c;
    };
    const points = new Map<number, [number, number]>();
    for (const o of [{ x: MAST[0], z: MAST[1], seed: HUB }, ...sites.map((s) => s.island)]) {
      points.set(o.seed, [Math.round(90 + o.x * 0.0157), Math.round(118 + o.z * 0.0148)]);
    }
    for (let i = 10; i < 159; i += 15) {
      line(i, 9, i, 165, 1);
      line(8, i, 151, i, 1);
    }
    for (const { first, second } of LINKS) line(...points.get(first.site)!, ...points.get(second.site)!, first.site === HUB ? 3 : 2);
    const lamp = (id: number, x: number, y: number) => {
      const cells: number[] = [];
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const r = i * i + j * j;
        if (r > 10) continue;
        graph[(y + j) * W + x + i] = r >= 8 ? 1 : 5;
        if (r < 6) cells.push(((H - 1 - y - j) * W + x + i) * 4 + 3);
      }
      this.marks.set(id, { cells, level: -1 });
    };
    points.forEach(([x, y], id) => lamp(id, x, y));
    line(159, 6, 159, 169, 2);
    write(171, 13, 'RELAY 07');
    write(171, 29, 'CARRIER');
    line(168, 42, 230, 42, 3);
    DISHES.forEach((d, i) => {
      const n = sites.find((o) => o.island.seed === d.other)!.num;
      lamp(-i - 1, 174, 58 + i * 22);
      write(186, 55 + i * 22, STEPS[i] + '  ' + String(n).padStart(2, '0'));
    });
    line(168, 140, 230, 140, 2);
    write(171, 152, 'LINE TEST');
    font.dispose();
    const colours = [[0.098, 0.16, 0.17], [0.16, 0.24, 0.24], [0.6, 0.71, 0.68], [0.93, 0.63, 0.32], [0.94, 0.88, 0.75], [0.21, 0.12, 0.08]];
    this.texture = makeTexture(W, H, (x, y) => {
      const [r, g, b] = colours[graph[(H - 1 - y) * W + x]];
      const k = 0.86 + hash2(x, y, 725) * 0.14;
      return [r * k, g * k, b * k];
    }, false);
  }

  // Only the filaments change. A handful of steps, and no texture
  // upload at all while the set is off or the hut is out of view.
  light(id: number, strength: number) {
    const mark = this.marks.get(id);
    if (!mark) return;
    const level = Math.min(8, Math.round(strength * 8));
    if (mark.level === level) return;
    mark.level = level;
    const data = this.texture.image.data as Uint8Array;
    for (const i of mark.cells) data[i] = 255 - level * 31;
    this.texture.needsUpdate = true;
  }
}
