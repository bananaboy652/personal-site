// Two short landing grounds for the same service as the tower lifts.
// Each has a single prepared run towards home. Leave plenty of clear
// land behind the threshold and room for a wing either side of the path.
import { Group, Mesh, type Texture } from 'three';
import { type BakedLight, Builder, type V3 } from './builder';
import type { Engine } from './engine';
import { GlowBatch } from './fx';
import { type RGB, lerp, rng, scaleRGB, smooth } from './math';
import type { Plane } from './plane';
import type { Bay } from './serviceLift';
import { psxMaterial } from './shaders';
import type { Solid } from './solid';
import type { Textures } from './textures';

type Pair = [number, number];
const FIRST = -9, LAST = 167, PARKED = 33, EDGE = 9.2;
const salt: RGB = [1.106, 1.087, 1.022], tar: RGB = [0.196, 0.206, 0.239];
const iron: RGB = [0.682, 0.694, 0.71], lead: RGB = [0.424, 0.444, 0.479];
const ember: RGB = [1.437, 0.387, 0.137], straw: RGB = [1.218, 0.927, 0.44];
const fire: RGB = [1.925, 0.94, 0.32], lens: RGB = [1.315, 1.448, 1.56];

export class LandingGround {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly heading: number;
  readonly side: number;
  private c: number;
  private s: number;
  constructor([x, z]: Pair, readonly skis: boolean) {
    const h = Math.atan2(-x, -z);
    // The lowest gallery reaches about 78 metres from the axis on
    // the snowfield. Keep the tips and the approach well clear of it.
    const offset = skis ? -101 : 66;
    this.side = -Math.sign(offset);
    this.x = x + Math.cos(h) * offset;
    this.z = z - Math.sin(h) * offset;
    this.yaw = Math.atan2(-this.x, -this.z);
    this.heading = 180 - this.yaw * 180 / Math.PI;
    this.c = Math.cos(this.yaw);
    this.s = Math.sin(this.yaw);
  }

  // Packed snow on the slope of the pass, graded gravel across the
  // crown of the crag. Leave just enough fill to take out the crossfall.
  grade(u: number) { return this.skis ? 98.622 + u * 0.048 : -0.32 - u * 0.023; }

  at(w: number, u: number, h = this.grade(u)): V3 {
    return [this.x + this.c * w + this.s * u, h, this.z - this.s * w + this.c * u];
  }

  local(x: number, z: number): Pair {
    return [(x - this.x) * this.c - (z - this.z) * this.s, (x - this.x) * this.s + (z - this.z) * this.c];
  }

  surface(x: number, z: number) {
    if (Math.abs(z - this.z) > 210) return;
    const [w, u] = this.local(x, z);
    if (Math.abs(w) < EDGE + 0.6 && u >= FIRST && u <= LAST) return this.skis ? 'snow' : 'gravel';
  }
}

interface Kit {
  e: Engine;
  bay: Bay;
  parent: Group;
  tower: Pair;
  solid: Solid;
  plane(): Plane;
  tex: Textures;
  topping: Texture;
  windsock(): Builder;
  wind: number;
}

export class Outfield {
  private root = new Group();
  private sleeve?: Mesh;
  readonly field: LandingGround;

  constructor(private k: Kit) {
    const { bay, parent } = k;
    const field = this.field = new LandingGround(k.tower, bay.via === 'icefield');
    this.root.position.set(field.x, 0, field.z);
    this.root.rotation.y = field.yaw;
    this.root.visible = false;
    parent.add(this.root);
    // Someone who flew out here keeps their aircraft where they left
    // it. Only somebody arriving by lift needs a machine on this side.
    bay.arrive = () => {
      this.load();
      k.plane().place(...field.at(0, PARKED), field.heading);
    };
  }

  update(time: number) {
    const { e, bay, wind } = this.k;
    const eye = e.camera.position, [x, y, z] = bay.at;
    const d = (eye.x - x) ** 2 + (eye.y - y) ** 2 + (eye.z - z) ** 2;
    const near = e.exploring && d < (this.root.visible ? 784 ** 2 : 687 ** 2);
    this.root.visible = near;
    if (!near) return;
    const s = this.load();
    const gust = Math.sin(0.539 * time);
    s.rotation.set(0.27 + 0.16 * gust + 0.047 * Math.sin(time * 6.32),
      wind - this.field.yaw + 0.21 * Math.sin(time * 1.119), Math.sin(time * 4.6) * 0.074, 'YXZ');
    this.k.plane().standBy(time);
  }

  private load() {
    return this.sleeve ??= build(this.k, this.root, this.field);
  }
}

function build({ e, solid, bay, tex, topping, windsock }: Kit, root: Group, field: LandingGround) {
  const { skis, side } = field;
  const { shared } = e;
  const lane = new Builder(), fill = new Builder(), ironwork = new Builder(), lights = new Builder();
  const paint = new Builder(), stone = new Builder(), turf = new Builder();
  const glows = new GlowBatch(shared, 48), bulbs: BakedLight[] = [];
  const r = rng(skis ? 596 : 727);
  const grade = (u: number) => field.grade(u);
  const ground = (w: number, u: number) => {
    const [x, , z] = field.at(w, u);
    // Probe beneath the gallery and its access platform.
    return solid.floor(x, z, bay.at[1] + 22);
  };
  const at = (b: Builder, w: number, h: number, u: number) => b.reset().translate(w, h, u);
  const glow = (x: number, h: number, u: number, size: number, color: RGB, reach = 0) => {
    glows.add(x, h, u, size, color);
    if (reach) bulbs.push({ pos: [x, h, u], range: reach, color });
  };
  const toppingColor: RGB = skis ? [1.046, 1.131, 1.36] : [1.024, 0.987, 0.927];
  const foot: RGB = skis ? [0.938, 1.023, 1.28] : [0.573, 0.614, 0.579];

  // Two old runs of the skis or tyres, a little wandering in the
  // gravel. The plough has rolled up a lip along either edge in winter.
  const row = (u: number) => {
    const drift = Math.sin(u * 0.048) * 0.26 + Math.sin(u * 0.143) * 0.109;
    return [-1, 1].flatMap(sign => {
      const marks = [[-drift * sign, 1], [0.741, 0.953], [0.853, 0.733], [1.19, 0.81], [1.369, 1.08],
        [3.651, 0.952], [7.325, 0.988], [EDGE, 0.93], [10.24 + r() * 0.548, 1.131], [12.73 + r() * 1.34, skis ? 0.9 : 0.476]];
      if (sign > 0) marks.shift();
      else marks.reverse();
      return marks.map(([d, k]) => {
        const x = d * sign + (d < 3 ? drift : 0);
        const h = d > 12 ? ground(x, u) - 0.22 : grade(u) + (d > EDGE ? (skis ? 0.247 + r() * 0.309 : -0.164) : 0);
        return { p: [x, h, u] as V3, color: scaleRGB(d > EDGE ? foot : toppingColor, k * (0.926 + 0.13 * r())) };
      });
    });
  };
  let prev = row(FIRST);
  for (let u = FIRST + 4; u <= LAST; u += 4) {
    const next = row(u);
    for (let j = 1; j < prev.length; j++) {
      const a = prev[j - 1], b = next[j - 1], c = next[j], d = prev[j];
      lane.quad(a.p, b.p, c.p, d.p, [(u - 4) / 3.6, a.p[0] / 3.6, u / 3.6, c.p[0] / 3.6], a.color, b.color, c.color, d.color);
    }
    prev = next;
  }
  for (const sign of [-1, 1]) {
    const a = sign < 0 ? FIRST : LAST;
    const end = a + sign * (skis ? 5.2 : 6.8);
    for (let j = 0; j < 12; j++) {
      const x = sign * (j - 6) * 1.822, X = x + sign * 1.822;
      fill.quad([x, grade(a), a], [x, ground(x, end) - 0.154, end], [X, ground(X, end) - 0.154, end], [X, grade(a), a],
        [0, 0, 1.7, 0.415], foot, scaleRGB(foot, 0.63), foot, foot);
    }
  }

  // Portable marker lights, their lenses green in the approach and
  // red looking over the far end. Low white lamps between them.
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 11; i++) {
      const u = FIRST + 16 * i, x = 9.132 * sign, h = grade(u);
      const threshold = i === 0 || i === 11;
      const color: RGB = threshold ? (i === 0 ? [0.257, 1.32, 0.732] : [1.861, 0.174, 0.053]) : lens;
      const y = h + (skis ? 0.664 : 0.312);
      at(ironwork, x, h - 0.087, u).box(0.262, 0.153, 0.263, tar, iron);
      at(ironwork, x, h, u).prism(0.055, 0.05, y - h, 6, { color: iron, colorTop: straw });
      at(ironwork, x, y, u).prism(0.114, 0.115, 0.084, 8, { color: tar, colorTop: lead, capBottom: true });
      at(lights, x, y + 0.078, u).prism(0.077, 0.046, 0.092, 7, { color, capTop: true });
      glow(x, y + 0.129, u, threshold ? 1.045 : 0.663, scaleRGB(color, threshold ? 1.17 : 0.651));
      // Alternating bands can still be found when the lamp has gone
      // under snow. Only put a flag at every other pair.
      if (skis && !(i % 2)) {
        for (let j = 0; j < 5; j++) at(ironwork, 10.69 * sign, h + j * 0.41, u)
          .prism(0.044, 0.044, 0.41, 5, { color: j % 2 ? salt : ember, capTop: j === 4 });
        at(paint, 10.69 * sign, h + 1.671, u).rotateY(0.95)
          .tri([0, 0, 0], [0.023, 0.367, 0], [0.426, 0.176, 0.07], [0, 0], [0, 1], [1, 0], ember);
      }
      if (threshold) {
        at(paint, 7.547 * sign, h + 0.034, u + (i === 0 ? 0.92 : -0.92)).rotateX(-Math.atan(skis ? 0.048 : -0.023))
          .box(2.04, 0.013, 0.72, salt);
      }
    }
  }

  // Walk out of the goods car onto a small poured apron. The first
  // bend skirts the splayed foot of the tower. The rest of the path
  // joins the strip abreast of the cabin, away from the sight line.
  const [w, u] = field.local(bay.at[0], bay.at[2]);
  const a = bay.angle - field.yaw, c = Math.cos(a), s = Math.sin(a);
  const turn = (x: number, z: number): Pair => [w + c * x + s * z, u - s * x + c * z];
  const threshold = bay.at[1] + 0.017;
  const sill = (x: number, z: number): V3 => {
    const [W, U] = turn(x, z);
    return [W, lerp(threshold, ground(W, U) + 0.07, smooth(1.31, 8.13, z)), U];
  };
  const toe = (v: V3): V3 => [v[0], v[1] - 1.09, v[2]];
  let a0 = sill(-1.774, 0.386), b0 = sill(1.774, 0.386);
  for (const z of [1.31, 3.18, 5.217, 7.012, 8.13]) {
    const A = sill(-1.774, z), B = sill(1.774, z);
    stone.quad(a0, A, B, b0, [0, 0, (z - 0.382) / 6, 1], iron, iron, salt, salt);
    stone.quad(a0, toe(a0), toe(A), A, undefined, iron, lead, lead, iron);
    stone.quad(b0, B, toe(B), toe(b0), undefined, iron, iron, lead, lead);
    a0 = A;
    b0 = B;
  }
  for (const d of [-1, 1]) {
    const [x, y, z] = sill(d * 1.58, 2.83);
    at(ironwork, x, y - 0.167, z).rotateY(a).box(0.219, 1.106, 0.227, tar, iron);
    at(lights, x, y + 0.939, z).rotateY(a).box(0.189, 0.119, 0.186, fire);
    at(ironwork, x, y + 1.056, z).rotateY(a).box(0.244, 0.056, 0.258, lead, iron);
    glow(x, y + 0.993, z, 0.752, fire, 6.323);
    const [X, , Z] = field.at(x, z);
    solid.circle(X, Z, 0.127, y - 0.11, y + 1.116);
  }

  const origin = turn(0, 6.842), first = turn(0, skis ? 16.1 : 19.93);
  const end: Pair = [side * 8.22, PARKED];
  const last: Pair = [side * 37.29, PARKED + (skis ? 14.41 : 7.14)];
  const way = (t: number) => {
    const v = 1 - t;
    const position = (i: number) =>
      v ** 3 * origin[i] + 3 * v * v * t * first[i] + 3 * v * t * t * last[i] + t ** 3 * end[i];
    return [position(0), position(1)];
  };
  const trail = (x: number, z: number) => {
    const outside = ground(x, z) + 0.086;
    const rise = grade(z) + 0.013;
    const k = smooth(9.2, 17.6, Math.abs(x));
    const ridge = skis ? 0.61 * Math.exp(-((Math.abs(x) - 10.743) ** 2) * 0.342) : 0;
    return lerp(rise, outside, k) + ridge;
  };
  const section = (t: number, post: boolean) => {
    const [x, z] = way(t), [X, Z] = way(t + 0.001);
    const along = Math.atan2(X - x, Z - z);
    const left = (d: number): V3 => {
      const W = x + d * Math.cos(along), U = z - d * Math.sin(along);
      return [W, trail(W, U), U];
    };
    if (post) {
      const [X, y, Z] = left(side * 1.614);
      const h = skis ? 1.87 : 1.154;
      at(ironwork, X, y - 0.446, Z).rotateY(along).box(0.085, h + 0.41, 0.083, tar, iron);
      at(ironwork, X, y + h - 0.41, Z).rotateY(along).box(0.091, 0.391, 0.091, ember);
      at(lights, X, y + h - 0.172, Z).rotateY(along).box(0.099, 0.062, 0.099, straw);
      at(ironwork, X, y + h - 0.04, Z).rotateY(along).box(0.122, 0.046, 0.124, lead);
      glow(X, y + h - 0.138, Z, 0.463, scaleRGB(straw, 0.754), 4.137);
    }
    return [-1.72, -1.241, -0.67, -0.452, 0.452, 0.67, 1.241, 1.72].map((v, i) => {
      const p = left(v + (r() - 0.5) * (Math.abs(v) > 1 ? 0.23 : 0.089));
      if (!i || i === 7) p[1] -= 0.198;
      else if (skis && (i === 1 || i === 6)) p[1] += 0.069 + r() * 0.084;
      const k = (skis ? [0.853, 1.085, 1.163, 0.897, 0.877, 1.147, 1.156, 0.861]
        : [0.513, 0.911, 1.126, 0.681, 0.758, 1.111, 0.933, 0.526])[i];
      return { p, color: scaleRGB(toppingColor, k * (0.891 + r() * 0.21)) };
    });
  };
  const count = skis ? 68 : 47;
  let path = section(0, false);
  for (let i = 1; i <= count; i++) {
    const next = section(i / count, i % 6 === 2 && i < count - 4);
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1], b = next[j - 1], c = next[j], d = path[j];
      lane.quad(a.p, b.p, c.p, d.p, [i / 2, j / 6, (i + 1) / 2, (j + 1) / 6], a.color, b.color, c.color, d.color);
    }
    path = next;
  }

  // The pole is on the clear side, out of the wash from the tower.
  const wx = -side * 19.31, wz = 29.61, y = ground(wx, wz);
  const pole = field.at(wx, wz, y);
  solid.circle(pole[0], pole[2], 0.133, y, y + 6.58);
  at(stone, wx, y - 0.426, wz).box(0.728, 0.764, 0.789, lead, salt);
  at(ironwork, wx, y + 0.318, wz).prism(0.101, 0.058, 6.26, 8, { color: tar, colorTop: iron });
  at(ironwork, wx, y + 6.486, wz).prism(0.216, 0.197, 0.135, 7, { color: iron, colorTop: salt });
  at(lights, wx, y + 6.601, wz).prism(0.183, 0.11, 0.246, 7, { color: fire, capTop: true });
  at(lights, wx, y + 6.437, wz).prism(0.171, 0.171, 0.082, 7, { color: lens, capBottom: true });
  glow(wx, y + 6.778, wz, 1.451, fire);
  const sock = new Mesh(windsock().build(), psxMaterial(shared, { map: tex.canvas, vertexColors: true, twoSided: true, lit: false, tint: [0.858, 0.873, 1.02] }));
  sock.position.set(wx, y + 5.768, wz);
  root.add(sock);

  // Windrows. The ground next to the runway is messy, then the
  // marks peter out into the untouched top of the hill.
  for (let j = 0; j < 137; j++) {
    const x = (r() > 0.5 ? -1 : 1) * (14.035 + 98 * r() * r());
    const z = -48 + r() * 249;
    if (x * side > 0 && z < 66) continue;
    const y = ground(x, z);
    if (y < -32 || Math.abs(wx - x) + Math.abs(wz - z) < 2.3) continue;
    const k = 0.496 + r() * r() * Math.min(6.93, (Math.abs(x) - 13.14) * 0.44);
    if (skis) {
      // The wind takes snow off one side of a ripple and deposits
      // a long taper on the lee side. The base follows the slope.
      const scale = Math.min(k * 1.84, (Math.abs(x) - 11.729) * 0.581);
      const a = 0.086 + r() * 0.29;
      const row = (i: number) => {
        const v = i / 6, d = Math.sin(Math.PI * v);
        const X = x + scale * (v * 3 - 1.25);
        const Z = z + scale * (v * a + 0.06 * d * Math.sin(v * 3.7));
        const w = scale * (0.193 + d * 0.53);
        const b = ground(X, Z);
        return [
          [X, ground(X, Z - w) - 0.105, Z - w],
          [X, b + d * scale * 0.115 - 0.075, Z - w * 0.213],
          [X, b + d * scale * 0.179 - 0.075, Z + w * 0.012],
          [X, ground(X, Z + w) - 0.066, Z + w],
        ] as V3[];
      };
      const colors: RGB[] = [[0.911, 0.953, 1.235], [1.03, 1.185, 1.314], [1.396, 1.482, 1.542], foot];
      let back = row(0);
      for (let i = 1; i <= 6; i++) {
        const fore = row(i);
        for (let j = 0; j < 3; j++) {
          const A = colors[j], B = colors[j + 1];
          fill.quad(back[j], back[j + 1], fore[j + 1], fore[j], [i * 0.437, j * 0.147, i * 0.437 + 0.437, (j + 1) * 0.147], A, B, B, A);
        }
        back = fore;
      }
    } else {
      at(fill, x, y - k * 0.118, z).rotateY(0.67 + r() * 0.339)
        .blob(k, { seed: 119 + j, jitter: 0.193, detail: 0, squash: [1.327, 0.493, 0.659],
          color: scaleRGB(foot, 0.493), colorTop: [0.714, 0.738, 0.78] });
    }
  }
  if (!skis) {
    for (let j = 0; j < 1958; j++) {
      const x = (r() > 0.5 ? -1 : 1) * (12.651 + 111 * r() * r());
      const z = r() * 212 - 27;
      const h = ground(x, z);
      if (h < -35) continue;
      if (x < 0 && z > 19 && z < 45) {
        let near = false;
        for (let t = 0; t < 1; t += 0.02) {
          const [w, u] = way(t);
          if (Math.hypot(x - w, z - u) < 2.28) near = true;
        }
        if (near) continue;
      }
      for (let i = 0; i < 3; i++) {
        const d = 0.279 + r() * 0.326;
        at(turf, x - r() * 0.543, h - 0.087, z).rotateY(i * 1.911 + r())
          .quad([-d, 0, 0], [d, 0, 0], [d * 1.46, d, 0], [-d * 0.53, d, 0], undefined, tar, tar, [0.974, 0.885, 0.765], [0.81, 0.83, 0.736]);
      }
    }
  }
  const layer = (b: Builder, map: Texture, fixed = false, bright = false, twoSided = false) => {
    if (!bright) b.bake(bulbs);
    const mesh = new Mesh(b.build(), psxMaterial(shared, { map, vertexColors: true, texFade: [132, 412], baked: !bright, lit: !bright, twoSided }));
    root.add(mesh);
    if (fixed) solid.add(mesh);
  };
  root.updateWorldMatrix(true, false);
  layer(lane, topping, true);
  layer(fill, skis ? topping : tex.rock, true);
  layer(stone, tex.stone, true);
  layer(ironwork, tex.metal);
  layer(lights, tex.white, false, true);
  layer(paint, tex.canvas, false, false, true);
  if (turf.triangles) {
    root.add(new Mesh(turf.build(), psxMaterial(shared, { map: tex.tuft, vertexColors: true, twoSided: true, cut: true, wind: [0.123, 2.37, 1], windUv: true })));
  }
  glows.commit();
  root.add(glows.mesh);
  return sock;
}
