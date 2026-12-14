// A service walk. The two deep girders across the wash carry both the
// power conduit and a plank deck. Above them, pairs of legs set in the
// slope bear a string of short stair flights. The handrail is low enough
// to vault anywhere. The main cable cuts across the view at the top.
import type { V3 } from '../../engine/builder';
import { type RGB, clamp, lerp, rng } from '../../engine/math';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import { Batch, makeMats } from './make';
import { at } from './terrain';
import { TRACE } from './traverse';

const STEEL: RGB = [0.52, 0.58, 0.61];
const HEEL: RGB = [0.245, 0.276, 0.32];
const LEAD: RGB = [0.37, 0.396, 0.45];
const ICE: RGB = [1.04, 1.09, 1.21];
const OXIDE: RGB = [0.69, 0.134, 0.084];
const SAND: RGB = [0.82, 0.78, 0.63];

export function passWalk(c: Ctx) {
  const r = rng(3099);
  const mats = makeMats(c.engine.shared, c.tex, c.local);
  // Drop the stairs from the draw list a section at a time.
  let k = new Batch(mats);
  const tangents = TRACE.slice(1).map(([t, n], i) => {
    const [a, b] = TRACE[i];
    const d = Math.hypot(t - a, n - b);
    return [(t - a) / d, (n - b) / d, d];
  });
  // Mitre all the pieces at the same angle. At the sharp last turn
  // the outer handrail runs over a metre beyond the centre of the deck.
  const normals = TRACE.map((_, i) => {
    const [a, b] = tangents[Math.max(0, i - 1)];
    const [u, v] = tangents[Math.min(i, tangents.length - 1)];
    const d = 1 + a * u + b * v;
    return [(b + v) / d, -(a + u) / d];
  });
  for (let i = 1; i < TRACE.length; i++) {
    const wood = k.on('wood'), metal = k.on('enamel'), snow = k.on('snow');
    const [t, n, h] = TRACE[i - 1], [a, b, y] = TRACE[i];
    const [p, q] = normals[i - 1], [m, v] = normals[i];
    const length = tangents[i - 1][2];
    const isBridge = i === 1, stair = i > 1 && i < 10;
    const pad = stair ? 0.85 / length : 0;
    const up = (s: number) => lerp(h, y, clamp((s - pad) / (1 - pad * 2)));
    const pos = (s: number, x: number, dh: number, level = up(s)): V3 => {
      const [px, pz] = at(lerp(t, a, s) + lerp(p, m, s) * x, lerp(n, b, s) + lerp(q, v, s) * x);
      return [px, level + dh, pz];
    };
    const w = 1.05;
    const width = isBridge ? 0.61 : 0.29;
    const cuts = stair ? [0, pad, 1 - pad, 1] : [0, 1];
    for (let j = 1; j < cuts.length; j++) {
      const from = cuts[j - 1], to = cuts[j];
      const span = length * (to - from);
      const rise = up(to) - up(from);
      // The feet follow a ramp. The individual noses make a fine edge
      // in profile while keeping the climb steady at a run.
      k.col.reset().quad(pos(from, -w, 0), pos(from, w, 0), pos(to, w, 0), pos(to, -w, 0));
      wood.reset().quad(pos(from, -w, -0.189), pos(from, w, -0.189), pos(to, w, -0.189), pos(to, -w, -0.189), [0, 0, 2, span], HEEL);
      const flight = rise > 1;
      const count = Math.ceil(flight ? rise / 0.173 : span / 0.21);
      let dust = 0.23;
      for (let step = 0; step < count; step++) {
        const s0 = lerp(from, to, step / count), s1 = lerp(from, to, (step + 1) / count);
        const h0 = up(s0), h1 = up(s1), top = flight ? h1 : h0;
        const light = 0.84 + 0.27 * r();
        const tint: RGB = [light * 0.86, light * 0.844, light * 0.81];
        const near = (x: number, dh = 0) => pos(s0, x, dh, top);
        const far = (x: number, dh = 0) => pos(s1, x, dh, h1);
        wood.reset().quad(near(-w), near(w), far(w), far(-w), [0, 0, 2.2, 0.33], tint, tint, STEEL, STEEL);
        if (flight) wood.quad(near(-w, h0 - top), near(w, h0 - top), near(w), near(-w), [0, 0, 2.1, 0.22], HEEL, HEEL, STEEL, STEEL);
        // Dirt churned into the centre, a bank of windblown snow on
        // the uphill edge and occasional patches across a whole tread.
        const drift = 0.17 + r() * 0.31;
        snow.reset().quad(near(w - dust, 0.008), near(w, 0.063), far(w, 0.079), far(w - drift, 0.009), [0, 0, 0.4, 0.3], STEEL, ICE, ICE, STEEL);
        snow.quad(near(-w, 0.039), near(-w + drift * 0.4, 0.006), far(-w + dust * 0.41, 0.008), far(-w, 0.052), [0, 0, 0.3, 0.22], ICE, STEEL, STEEL, ICE);
        dust = drift;
        if (flight) wood.quad(near(-w, -0.039), near(w, -0.039), near(w, 0.007), near(-w, 0.007), [0.3, 0, 0.78, 0.08], LEAD);
      }
      for (const sign of [-1, 1]) {
        const x = w * sign;
        const line = (z: number, size: number, color: RGB, off = 0) =>
          bar(metal, pos(from, x + off, z), pos(to, x + off, z), size, color);
        line(-0.173, 0.122, STEEL);
        line(-width + 0.071, 0.097, HEEL);
        wood.reset().quad(pos(from, x, -0.12), pos(to, x, -0.12), pos(to, x, -width), pos(from, x, -width), [0, 0, span, width], LEAD, LEAD, HEEL, HEEL);
        // A black conduit and its hangers just below the eastern flange.
        if (sign > 0) line(-0.22, 0.066, HEEL, 0.122);
        if (i === 13 && sign < 0) continue;
        line(1.051, 0.061, STEEL);
        line(0.52, 0.034, LEAD);
        if (i % 3 !== 0) bar(snow, pos(from, x, 1.091), pos(to, x, 1.091), 0.047, ICE);
        k.fence.reset().quad(pos(from, x, -0.08), pos(to, x, -0.08), pos(to, x, 1.06), pos(from, x, 1.06));
      }
    }
    const count = Math.ceil(length / 2.08);
    const feet: [V3, V3][] = [];
    for (let j = 0; j < count; j++) {
      const s = j / count;
      const prop = isBridge ? j === 1 || j === count - 1 : j === 0 || j === Math.floor(count / 2);
      for (const sign of [-1, 1]) {
        const x = sign * w;
        if (i !== 13 || sign > 0) bar(metal, pos(s, x, -0.253), pos(s, x, 1.081), 0.069, LEAD, STEEL);
        if (isBridge) {
          bar(metal, pos(s, x, -0.141), pos(s, x, -width), 0.084, STEEL);
          const end = (j + 1) / count;
          bar(metal, pos(s, x, 0.023), pos(end, x, 1.03), 0.045, LEAD);
          bar(metal, pos(s, x, 1.03), pos(end, x, 0.023), 0.045, LEAD);
        }
        if (!prop) continue;
        const head = pos(s, x * 0.88, -0.201);
        const bottom = c.ground.surface(head[0], head[2], head[1] + 0.1);
        const depth = Math.max(0.41, Math.min(12, head[1] - bottom + 0.31));
        const tail: V3 = [head[0], head[1] - depth, head[2]];
        feet.push([head, tail]);
        bar(metal, tail, head, isBridge ? 0.217 : 0.134, HEEL, STEEL);
        const size = isBridge ? 0.76 : 0.49;
        k.on('conc').reset().translate(...tail).box(size, 0.62, size, LEAD, STEEL, 0.67);
        c.ground.circle(head[0], head[2], 0.145, tail[1], head[1]);
      }
      if (prop) {
        const [[a, b], [m, v]] = feet;
        bar(metal, a, m, 0.17, HEEL);
        bar(metal, a, v, 0.086, LEAD);
        bar(metal, m, b, 0.086, LEAD);
        feet.length = 0;
      }
    }

    // Four pools of light along the whole walk, between long dark
    // sections. The paired stripes also appear on the two stations.
    if ([1, 4, 8, 12].includes(i)) {
      const side = i === 12 ? -1 : 1;
      const x = side * 1.23;
      const light = pos(0, side * 0.711, 2.907);
      const p = pos(0, x, 0);
      const base = c.floor(p[0], p[2]);
      bar(metal, [p[0], Math.max(p[1] - 4, base - 0.211), p[2]], pos(0, x, 3.19), 0.084, HEEL, STEEL);
      bar(metal, pos(0, x, 3.19), pos(0, side * 0.715, 3.089), 0.062, STEEL);
      const yaw = Math.atan2(p[0] - light[0], p[2] - light[2]);
      metal.reset().translate(light[0], light[1] + 0.036, light[2]).rotateY(yaw).box(0.272, 0.156, 0.484, LEAD, STEEL);
      k.on('glow').reset().translate(...light).rotateY(yaw).box(0.212, 0.055, 0.385, [1, 0.915, 0.701]);
      k.lights.push({ pos: light, color: [2.1, 1.758, 1.32], range: 7.67 });
      if (i === 1 || i === 12) {
        const mark = (d: number, x0: number) => metal.reset().translate(p[0], p[1] + 1.572, p[2]).rotateY(yaw).translate(d, 0, x0);
        mark(0, 0).box(0.094, 0.392, 0.836, STEEL, SAND);
        for (const sign of [-1, 1]) for (const j of [-1, 0, 1]) {
          mark(0.053 * sign, j * 0.186).translate(0, 0.073, -0.051).rotateX(0.43).box(0.021, 0.27, j ? 0.098 : 0.161, j ? HEEL : OXIDE);
        }
        snow.reset().translate(p[0], p[1] + 1.959, p[2]).rotateY(yaw).box(0.163, 0.064, 0.873, ICE);
      }
    }
    if (i === 3 || i === 8 || i === TRACE.length - 1) {
      k.finish(c.root, c.ground);
      k = new Batch(mats);
    }
  }
}
