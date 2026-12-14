// A wake stays on the water after its owner has gone. Each section
// remembers its original course. Two crests spread out from the bow,
// a slower stream of bubbles follows the propeller. Both ride the
// same triangles of swell as the hull.
import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, type Texture, type Vector3,
} from 'three';
import { play } from '../../engine/foley';
import type { AudioEngine } from '../../engine/audio';
import type { Particles } from '../../engine/fx';
import { clamp, rad, rng, smooth } from '../../engine/math';
import { type Uniforms, customMaterial } from '../../engine/shaders';
import type { Vehicle } from '../../engine/vehicle';
import { SEA } from './terrain';

const N = 78;
const LIFE = 3.36;

export class Wash {
  private trail = Array.from({ length: N }, () => ({ x: 0, z: 0, dx: 0, dz: 0, way: 0, age: LIFE }));
  private gap = 0;
  private emit = 0;
  private dice = rng(271);
  private count = 0;
  private pos = new BufferAttribute(new Float32Array(N * 6 * 3), 3).setUsage(DynamicDrawUsage);
  private shape = new BufferAttribute(new Float32Array(N * 6 * 3), 3).setUsage(DynamicDrawUsage);
  readonly mesh: Mesh;

  constructor(shared: Uniforms, map: Texture, private v: Vehicle, private width: number, private length: number) {
    const geo = new BufferGeometry(), ix = [];
    for (let i = 0; i < (N - 1) * 6; i += 2) ix.push(i, i + 1, i + 6, i + 6, i + 1, i + 7);
    geo.setIndex(ix);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('shape', this.shape);
    const material = customMaterial(shared, {
      uniforms: { map: { value: map } }, blend: 'alpha', twoSided: true,
      vertex: /* glsl */ `
        attribute vec3 shape;
        varying vec3 vShape;
        varying vec2 vWorld;
        void main() {
          vShape = shape;
          vWorld = position.xz;
          gl_Position = psxSnap(projectionMatrix * viewMatrix * vec4(position, 1.));
        }`,
      fragment: /* glsl */ `
        varying vec3 vShape;
        varying vec2 vWorld;
        uniform sampler2D map;
        uniform float uTime;
        uniform vec3 uAmbient;
        void main() {
          vec2 uv = floor(vWorld * 12.) / 12.;
          float s = texture2D(map, uv * .163 + vec2(.04, -.071) * uTime).r;
          float t = texture2D(map, uv * .337 - vec2(.033, .093) * uTime).g;
          float u = vShape.x + .35 * (t - .5);
          float edge = 1. - smoothstep(.19,.981,abs(u));
          float age = vShape.y;
          float foam = .58 * s + .42 * t;
          float fleck = smoothstep(.531,.601,foam + .191 * edge - age * .154);
          float k = vShape.z * edge * (.31 + .69 * fleck);
          vec3 water = vec3(.123,.232,.259) + uAmbient * .64;
          gl_FragColor = vec4(water + vec3(.403,.407,.458) * foam * fleck, k);
        }`,
    });
    this.mesh = new Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  reset() {
    this.mesh.visible = false;
    this.gap = this.count = 0;
  }

  update(dt: number, eye: Vector3, level: (x: number, z: number) => number, spray: Particles) {
    const v = this.v, speed = v.speed;
    const plane = v.o.kind === 'plane';
    const way = v.airborne || v.y > SEA + 1.67 || v.surface !== 'water' ? 0 : Math.abs(speed);
    if (Math.abs(v.x - eye.x) + Math.abs(v.z - eye.z) > 263 || eye.y > SEA + 96) {
      if (this.count) this.reset();
      return;
    }
    const list = this.trail;
    if (!this.count && way < 0.86) return;
    for (let i = 0; i < this.count; i++) list[i].age += dt;
    while (this.count && list[this.count - 1].age >= LIFE) this.count--;
    this.gap -= dt;
    if (way >= 0.86) {
      // Leave the previous section where it was laid and draw the tip
      // right at the bow, even above 60 frames per second.
      if (!this.count || this.gap <= 0) {
        list.unshift(list.pop()!);
        this.count = Math.min(this.count + 1, N);
        this.gap = clamp(this.gap, -0.032, 0) + clamp(0.49 / way, 0.044, 0.11);
      }
      const sample = list[0];
      const sign = speed < 0 ? -1 : 1;
      sample.x = v.x;
      sample.z = v.z;
      sample.dx = Math.sin(rad(v.heading)) * sign;
      sample.dz = -Math.cos(rad(v.heading)) * sign;
      sample.way = way;
      sample.age = 0;
      // Never join two unrelated stretches of water across a flight.
      if (this.count > 1 && (list[1].age > 0.27 || Math.hypot(list[1].x - v.x, list[1].z - v.z) > 6)) this.count = 1;
      if (way > 2 && eye.y < SEA + 32) {
        const k = smooth(2, 14, way);
        const r = this.dice;
        this.emit = Math.min(this.emit + dt * (5 + k * 79), 6);
        while (this.emit >= 1) {
          this.emit--;
          for (let d = -1; d <= 1; d += 2) {
            const surge = (r() * 0.27 - 0.09) * this.length;
            const x = v.x - sample.dz * this.width * d + sample.dx * surge;
            const z = v.z + sample.dx * this.width * d + sample.dz * surge;
            const side = (0.821 + r() * 1.93 + 2.05 * k) * d;
            const slip = (r() - 0.19) * way * 0.3;
            spray.spawn({ x, z, y: level(x, z) + 0.088, life: 0.177 + 0.214 * r(),
              size: (0.082 + 0.24 * r()) * (0.46 + k * 0.54), grow: 1.74, color: [0.762, 0.851, 0.894], fade: [0.152, 0.263, 0.34],
              vx: slip * sample.dx - side * sample.dz, vz: slip * sample.dz + side * sample.dx,
              vy: 0.6 + (1 + 1.91 * k) * r(), gravity: 10.8 });
          }
        }
      }
    }
    this.mesh.visible = this.count >= 2;
    if (this.count < 2) return;
    let vertex = 0;
    for (let i = 0; i < this.count; i++) {
      const { x, z, age, way, dx, dz } = list[i];
      const life = age / LIFE, k = smooth(0.86, 8.8, way);
      const grey = (1 - smooth(0.056, 1, life)) * (0.28 + k * 0.72) * (1 - smooth(110, 192, Math.hypot(x - eye.x, z - eye.z)));
      const distance = age * way;
      const breadth = this.width * (plane ? 1 : 0.37 + 0.62 * smooth(0, 1.59, distance));
      for (let strip = -1; strip <= 1; strip++) {
        const lateral = strip * (breadth + age * clamp(0.276 * way, 0.8, 4.141));
        const extent = strip ? 0.304 + k * 0.171 + age * 0.784 : 0.627 + k * 0.472 + age * 1.36;
        const fore = strip ? this.length * 0.57 : -this.length * 0.82;
        const strength = strip ? grey * (0.913 - 0.28 * life)
          : plane ? 0 : grey * (0.67 + 0.3 * Math.cos(distance * 1.815));
        for (let side = -1; side <= 1; side += 2) {
          const w = lateral + side * extent;
          const X = x + dx * fore - dz * w, Z = z + dz * fore + dx * w;
          this.pos.setXYZ(vertex, X, level(X, Z) + 0.057, Z);
          this.shape.setXYZ(vertex++, side, life, strength);
        }
      }
    }
    this.pos.needsUpdate = this.shape.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, 18 * (this.count - 1));
  }
}

// The sheet coming off the chine and the little cavities that
// collapse in it. Shorter and louder off the lower rail in a turn.
export function breaking(a: AudioEngine, speed: number, heel: number, r: () => number) {
  const roll = clamp(heel * 3, -1, 1);
  const k = clamp(speed / 16), side = (r() - 0.5) * 0.97 - roll * 0.35;
  play(a, 'bow-water', 0.882, m => {
    m.noise(0.025, 167 + m.r() * 172, 0.795, 0.786, 0.267, 0.21 + 0.357 * m.r());
    m.noise(0.016, 973 + m.r() * 1308, 0.57, 0.842, 0.114, 0.319 + 0.323 * m.r());
    m.noise(m.r() * 0.213, 536, 1.83, 0.302, 0.098, 0.32);
    m.grit(0.06 + 0.19 * m.r(), 0.462, 86, 2219, 0.154, 0.033);
    for (let i = 0; i < 61; i++) {
      const g = m.r();
      m.ring(g * 0.73, 217 + m.r() ** 2 * 1340, 0.005 + m.r() * 0.017, (1 - 0.69 * g) * 0.111, -0.43);
    }
  }, (0.023 + k * 0.039 + Math.abs(roll) * 0.021) * (0.64 + 0.55 * r()), side, 0.039, 0.64 + r() * 0.591);
  return 0.291 + 0.243 * r() - k * 0.22;
}
