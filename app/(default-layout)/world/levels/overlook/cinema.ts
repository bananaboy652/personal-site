// Behind the fire, an outdoor picture house. The lamp house is just high
// enough to throw the film over a truck; the lane carries on under the screen.
import { type Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { type RGB, rng } from '../../engine/math';
import { customMaterial, psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { AMBER, BRASS, ICE, INK, IRON, MILK, Works, beam } from '../../engine/works';
import { pass } from './cut';
import { Reel } from './reel';
import { heightAt } from './terrain';
import { laid, layWay } from './ways';

const PINE: RGB = [0.85, 0.66, 0.54];
const PITCH: RGB = [0.34, 0.28, 0.3];
const ROOF: RGB = [0.92, 0.25, 0.15];

function screen(w: Works, reel: Reel) {
  const { timber: b, trim, glass } = w;
  const z = 48, y = 5, half = 9.6, high = 10.8;
  for (const x of [-9.9, -4.95, 0, 4.95, 9.9]) {
    const y0 = heightAt(x, z) - 0.35;
    b.reset().translate(x, y0, z + 0.28).box(0.32, 16.55 - y0, 0.34, PITCH, PINE);
    beam(b, [x, y0, z + 5], [x, 11, z + 0.28], 0.24, PINE);
    trim.reset().translate(x, y0 + 0.4, z + 5).box(0.64, 0.53, 0.7, IRON);
    if (x < 9) {
      beam(trim, [x, y, z + 0.5], [x + 4.95, 16, z + 0.5], 0.1, BRASS);
      beam(trim, [x, 16, z + 0.5], [x + 4.95, y, z + 0.5], 0.1, IRON);
    }
  }
  for (const h of [y - 0.24, y + high]) b.reset().translate(0, h, z).box(20.3, 0.24, 0.38, PINE, BRASS);
  b.reset().translate(0, y, z).box(half * 2, high, 0.13, PITCH, PINE);
  b.reset().translate(0, y - 0.3, z - 0.45).box(20.6, 0.18, 1, PINE);
  // Break the picture into small panels so it still holds together right under the screen.
  const picture = new Builder();
  const pt = (u: number, v: number): V3 => [half * (1 - u * 2), y + v * high, z - 0.1];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) {
    const u = i / 8, v = j / 5, u1 = (i + 1) / 8, v1 = (j + 1) / 5;
    picture.quad(pt(u, v), pt(u1, v), pt(u1, v1), pt(u, v1), [u, v, u1, v1]);
  }
  const film = new Mesh(picture.build(), psxMaterial(w.e.shared, { map: reel.texture, lit: false }));
  w.root.add(film);
  for (const side of [-1, 1]) {
    const x = side * 9.93;
    for (let i = 0; i < 5; i++) {
      trim.reset().translate(x, 4.8 + 2.7 * i, z - 0.26).box(0.42, 0.2, 0.27, BRASS);
      glass.reset().translate(x, 4.83 + 2.7 * i, z - 0.405).box(0.17, 0.08, 0.02, AMBER);
    }
    const at: V3 = [x, 16.6, z];
    glass.reset().translate(...at).prism(0.13, 0.1, 0.3, 6, { color: [1, 0.21, 0.09], capTop: true });
    w.lamp(at, 1.5, [1, 0.24, 0.1]);
    w.lights.push({ pos: [side * 5, 7, 45], color: [0.68, 0.69, 1.5], range: 13 });
    // A pair of battered speaker horns.
    for (const dy of [0, 1.1]) {
      trim.reset().translate(x + side * 0.69, 6 + dy, z).rotateY(side * 0.28).rotateX(-1.75)
        .prism(0.2, 0.56, 0.9, 8, { color: IRON, colorTop: MILK });
      trim.translate(0, 0.82, 0).prism(0.5, 0.49, 0.045, 8, { color: INK, capTop: true });
      trim.reset().translate(x + side * 0.34, 5.94 + dy, z).box(0.85, 0.12, 0.12, IRON);
    }
  }
}

function booth(w: Works) {
  const { timber: b, steel, glass, trim } = w;
  const x = 7.6, z = 13, y = 0.72;
  // Timber siding on the lower half, a wide view out through the upper.
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) b.reset().translate(x + s * 2.1, y - 0.9, z + t * 1.7).box(0.2, 4.45, 0.2, PINE);
    b.reset().translate(x + 2.1 * s, y, z).box(0.1, 1.36, 3.4, PINE);
    b.reset().translate(x, y, z + s * 1.7).box(4.2, 1.36, 0.12, PINE);
    for (const t of [-1, 0, 1]) trim.reset().translate(x + t * 1.06, y + 1.36, z + 1.7 * s).box(0.055, 2, 0.09, PITCH);
    trim.reset().translate(x, y + 1.34, z + s * 1.71).box(4.36, 0.12, 0.29, MILK);
    trim.reset().translate(x, y + 3.1, z + s * 1.71).box(4.36, 0.3, 0.2, PINE);
    for (let i = 0; i < 5; i++) trim.reset().translate(x, y + i * 0.26, z + 1.78 * s).box(4.2, 0.035, 0.05, PITCH);
    // Patched tin roof, pitched along the optical axis.
    steel.reset().translate(x + 1.24 * s, y + 3.61, z).rotateZ(-s * 0.22).box(2.56, 0.14, 4.22, ROOF);
    for (let i = -4; i <= 4; i++) trim.reset().translate(x + 1.24 * s, y + 3.75, z + i * 0.46).rotateZ(-s * 0.22).box(2.54, 0.05, 0.045, BRASS);
  }
  b.reset().translate(x, y - 0.93, z).box(4.4, 0.93, 3.53, PITCH, PINE);
  for (let j = 0; j < 4; j++) trim.reset().translate(x + 1.35, y + j * 0.33, z - 0.9).box(0.85, 0.32, 1, j % 2 ? PINE : IRON);
  trim.reset().translate(x, y, z).box(1.5, 1.26, 1.2, PITCH);
  trim.reset().translate(x, y + 1.26, z).box(0.84, 0.9, 1.42, IRON);
  for (const offset of [-0.55, 0.55]) {
    trim.reset().translate(x - 0.22, y + 2.46, z + offset).rotateY(Math.PI / 2).helm(0.44, BRASS, 0.084);
    trim.reset().translate(x - 0.25, y + 2.46, z + offset).rotateZ(-Math.PI / 2).prism(0.36, 0.36, 0.51, 10, { color: INK, capTop: true });
  }
  const lens: V3 = [x - 0.3, y + 1.87, z + 1.49];
  trim.reset().translate(x, y + 1.7, z + 0.46).rotateY(-0.23).rotateX(1.4).prism(0.2, 0.28, 1, 8, { color: BRASS });
  glass.reset().translate(...lens).prism(0.17, 0.17, 0.3, 8, { color: ICE, capTop: true });
  w.lamp(lens, 1.7, ICE, 4.5);
  w.lamp([x + 0.86, y + 2.5, z - 0.76], 1.4, AMBER, 6);
  trim.reset().translate(x + 0.86, y + 2.6, z - 0.76).prism(0.34, 0.1, 0.36, 8, { color: BRASS });
  glass.reset().translate(x + 0.86, y + 2.42, z - 0.76).box(0.18, 0.24, 0.18, AMBER);
  const light = new Builder();
  const corners: V3[] = [[-9.6, 5, 47.86], [9.6, 5, 47.86], [9.6, 15.8, 47.86], [-9.6, 15.8, 47.86]];
  for (let i = 0; i < 4; i++) light.tri(lens, corners[i], corners[(i + 1) % 4], [0, 0], [1, 1], [0, 1], [0.36, 0.71, 1], [0.11, 0.16, 0.26], [0.11, 0.16, 0.26]);
  const haze = customMaterial(w.e.shared, {
    blend: 'add', twoSided: true,
    vertex: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = psxSnap(projectionMatrix * viewMatrix * vec4(position, 1.0));
      }`,
    fragment: `
      varying vec2 vUv;
      void main() {
        float w = min(vUv.x, vUv.y - vUv.x);
        float dust = smoothstep(0., .18, w) * (1. - .8 * vUv.y);
        gl_FragColor = vec4(.46, .71, 1., .095 * dust);
      }`,
  });
  w.root.add(new Mesh(light.build(), haze));
}

function midway(w: Works, fire: [number, number]) {
  const ground = (x: number, z: number) => w.solid.floor(x, z, heightAt(x, z) + 0.4);
  const lane = new Builder();
  layWay(lane, [[0, 1], [0.8, 8], [-2, 16], [-4, 24], [-3, 33], [2.5, 44], [2.5, 53], [6, 59], [18, 59], [24, 45], [23, 22], [25, 10], [31, 5], [43, 4]], { half: 1.55, fire, ground, fadeIn: 4, fadeOut: 4, seed: 725 });
  layWay(lane, [[15, -4], [14, 9], [14, 24], [11, 30], [4, 34], [-2, 34]], { half: 1.35, fire, ground, fadeOut: 5, seed: 726 });

  const r = rng(182);
  const { timber: b, trim, glass } = w;
  for (const s of [-1, 1]) {
    let prev: V3 | undefined;
    for (const z of [7, 22, 36, 48]) {
      const x = (z === 7 ? 4.7 : z === 48 ? 11.9 : 12) * s;
      const y = ground(x, z);
      const h = z === 7 ? 3.9 : 5.5;
      b.reset().translate(x, y - 0.16, z).prism(0.15, 0.1, h + 0.48, 7, { color: PINE, colorTop: PITCH, capTop: true, vRepeat: 5 });
      for (const dy of [0.4, 0.69, h]) trim.reset().translate(x, y + dy, z).prism(0.17, 0.17, 0.1, 7, { color: BRASS });
      if (prev) {
        let a = prev;
        for (let j = 1; j <= 10; j++) {
          const t = j / 10;
          const u = x * t + prev[0] * (1 - t), v = z * t + prev[2] * (1 - t);
          const top = (y + h) * t + prev[1] * (1 - t) - 3.6 * t * (1 - t);
          const next: V3 = [u, top, v];
          beam(trim, a, next, 0.036, INK);
          a = next;
          if (j % 2 || j === 10) continue;
          trim.reset().translate(u, top - 0.16, v).box(0.11, 0.18, 0.11, INK);
          glass.reset().translate(u, top - 0.34, v).prism(0.06, 0.1, 0.21, 5, { color: AMBER, capBottom: true });
          w.lamp([u, top - 0.22, v], 0.93, [0.72, 0.34, 0.14], j === 4 ? 7 : 0);
        }
      }
      prev = [x, y + h, z];
    }
    // The arm of each old parking speaker faces its own empty space.
    for (const z of [18, 23, 28, 33, 38]) {
      const x = 10 * s, y = ground(x, z);
      b.reset().translate(x, y - 0.1, z).box(0.1, 1.25, 0.12, PINE);
      trim.reset().translate(x, y + 1.08, z).box(0.64, 0.12, 0.12, BRASS);
      trim.reset().translate(x - 0.24 * s, y + 0.86, z).box(0.28, 0.45, 0.27, IRON);
      for (let i = 0; i < 4; i++) trim.reset().translate(x - 0.24 * s, y + 0.99 + i * 0.052, z - 0.14).box(0.22, 0.023, 0.026, INK);
      glass.reset().translate(x - 0.24 * s, y + 1.23, z - 0.14).box(0.04, 0.03, 0.02, z === 28 ? ICE : AMBER);
    }
    for (let j = 0; j < 3; j++) {
      const x = 7.8 * s, z = 18 + j * 5, y = ground(x, z), a = -s * 0.23;
      for (const k of [-1, 1]) b.reset().translate(x + k * 0.77, y - 0.16, z + k * s * 0.18).rotateY(a).box(0.13, 0.61, 0.55, PITCH);
      w.e.level?.interactables.push({
        id: `back-row-${s}-${j}`, label: 'Sit', walkOnly: true, marker: false,
        center: new Vector3(x, y + 0.54, z), radius: 0.66, reach: 2.6,
        hidden: () => w.e.down,
        onClick: () => w.e.sit([x, y + 0.51, z], 180 + s * 15, 13),
      });
      b.reset().translate(x, y + 0.42, z).rotateY(a).box(2.1, 0.09, 0.59, PINE);
      trim.reset().translate(x, y + 0.51, z).rotateY(a).translate(0, 0, -0.27).rotateX(-0.16).box(2.1, 0.41, 0.08, j === 1 ? ROOF : PINE);
    }
    const rocks = w.trim;
    for (let i = 0; i < 23; i++) {
      const x = s * (15.8 + r() * 3), z = 15 + 35 * r();
      const size = 0.23 + r() * 0.83;
      rocks.reset().translate(x, ground(x, z) - 0.09, z).rotateY(r() * 5).blob(size, { seed: 2 + i, detail: 0, color: INK, colorTop: IRON, squash: [1.2, 0.73, 1] });
    }
  }
  laid(w.batch(lane, w.tex.ground).material, 2.5);
  const light = new Builder();
  for (const l of w.lights) {
    const [x, y, z] = l.pos;
    const radius = l.range * 0.64;
    const strength = Math.max(0, 1 - (y - ground(x, z)) / l.range) ** 2 * 0.33;
    for (let i = 0; i < 12; i++) {
      const edge = (n: number): V3 => {
        const dx = x + Math.cos(n * Math.PI / 6) * radius, dz = z + Math.sin(n * Math.PI / 6) * radius;
        return [dx, ground(dx, dz) + 0.06, dz];
      };
      light.tri([x, ground(x, z) + 0.05, z], edge(i + 1), edge(i), [0, 0], [1, 0], [1, 1],
        [strength * l.color[0], strength * l.color[1], strength * l.color[2]], [0, 0, 0], [0, 0, 0]);
    }
  }
  w.root.add(new Mesh(light.build(), laid(psxMaterial(w.e.shared, { map: w.tex.ground, lit: false, blend: 'add', vertexColors: true }), 3)));
}

export class Cinema {
  private film: Reel;
  private inside = false;
  private works: Works;

  constructor(e: Engine, root: Group, solid: Solid, tex: Textures, fire: [number, number], answer: () => void) {
    this.film = new Reel(e, answer);
    const w = this.works = new Works(e, root, solid, tex, 40);
    booth(w);
    screen(w, this.film);
    midway(w, fire);
    pass(w, fire);
    w.finish();
  }

  update(dt: number) {
    const { e, root } = this.works;
    const eye = e.camera.position;
    root.visible = e.exploring && Math.hypot(eye.x, eye.z - 30) < 380;
    const p = e.player;
    const through = e.exploring && Math.abs(p.x - 7) < 3.9 && p.z >= 112 && p.z < 127 && p.y > 4 && p.y < 10.9;
    if (through && !this.inside && !p.flying) e.onTravel?.('switchback', 'road');
    this.inside = through;
    if (root.visible && eye.z < 49 && Math.hypot(eye.x, eye.z - 30) < 110) this.film.update(dt);
  }

  dispose() {
    this.film.dispose();
  }
}
