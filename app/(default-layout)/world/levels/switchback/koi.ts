// A handful of carp overwinter in the warm part of the spring. Their
// backs are just below the reflecting sheet. Separate movement of the
// tail, paired fins and head lets them turn quite sharply in the shallows.
import { Group, Mesh, Vector3 } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { type Interactable } from '../../engine/engine';
import { type RGB, TAU, clamp, rng, scaleRGB, smooth } from '../../engine/math';
import { customMaterial, ripple } from '../../engine/shaders';
import type { Ctx } from './afield';
import type { Batch, Frame } from './make';
import type { Pond } from './pond';
import { joinery, shadow } from './village';

const pearl: RGB = [0.83, 0.86, 0.79];
const ink: RGB = [0.023, 0.052, 0.061];
const orange: RGB = [0.99, 0.21, 0.048];
const gold: RGB = [1.01, 0.63, 0.16];
const slate: RGB = [0.36, 0.45, 0.53];
const grains: RGB = [1.14, 0.79, 0.39];
const kinds = [
  [orange, pearl, orange, pearl, orange, pearl],
  [pearl, ink, pearl, orange, pearl, pearl],
  [orange, orange, gold, orange, orange, gold],
  [pearl, pearl, pearl, pearl, orange, pearl],
  [ink, slate, gold, ink, ink, slate],
];

function carp(kind: RGB[]) {
  // Rings from the tail wrist to the upper lip. Relatively deep
  // through the shoulder, with a nearly flat underside.
  const b = new Builder();
  const rings = [[-0.31, 0.023], [-0.21, 0.044], [-0.086, 0.083], [0.021, 0.097],
    [0.149, 0.093], [0.238, 0.059], [0.278, 0.023]];
  const pt = (i: number, j: number): V3 => {
    const [x, r] = rings[i];
    const a = j * TAU / 9;
    return [x, r * Math.cos(a) * 0.6, r * Math.sin(a)];
  };
  const mask = (i: number, j: number) => scaleRGB(kind[j === 7 && i % 2 ? i - 1 : i], 0.74 + 0.26 * Math.cos(j * TAU / 9));
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < 9; ++j) {
      const col = mask(i, j);
      b.quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), [0, 0, 1, 1], col);
    }
  }
  const tone = kind[0] === ink ? slate : [0.77, 0.67, 0.49] as RGB;
  const fin = (a: V3, d: V3, c: V3) => b.tri(a, d, c, [0, 0], [1, 0], [0, 1], tone, tone, scaleRGB(tone, 0.49));
  for (const s of [-1, 1]) {
    fin([-0.27, 0.01, 0], [-0.396, 0, 0], [-0.487, 0, 0.093 * s]);
    fin([0.11, 0, s * 0.064], [-0.034, 0, s * 0.052], [-0.063, -0.02, 0.17 * s]);
    fin([-0.084, 0, s * 0.04], [-0.194, 0, s * 0.03], [-0.211, -0.025, s * 0.097]);
    b.reset().translate(0.221, 0.022, 0.054 * s).blob(0.013, { detail: 0, color: ink, colorTop: ink });
    b.reset();
  }
  fin([-0.196, 0.053, 0], [0.071, 0.05, 0], [-0.083, 0.075, 0]);
  return b.build();
}

const dish = [-3.61, 0.554, 3.61];
const centre = [-2.33, 1.26];

function landing(k: Batch, f: Frame) {
  const { pos, box } = joinery(k, f);
  for (const s of [-1, 1]) {
    const x = -2.7 + 1.22 * s;
    box('wood', x, 0.22, 4.53, 0.18, 0.149, 3.44, [0.26, 0.19, 0.14]);
    for (const z of [3.1, 5.94]) {
      pos('wood', x, -0.12, z).prism(0.118, 0.11, 0.47, 7, { color: [0.38, 0.28, 0.17] });
    }
  }
  for (let i = 0; i < 15; i++) {
    const z = 2.92 + i * 0.229;
    box('boards', -2.7, 0.35, z, 3.21, 0.091, 0.22, [0.39, 0.31, 0.27], [0.72, 0.56, 0.43]);
    for (const x of [-4.18, -1.22]) box('snow', x, 0.44, z, 0.17 + 0.13 * Math.sin(i * 0.9), 0.047, 0.229, pearl);
  }
  f.at(k.col).translate(-2.7, 0, 4.52).box(3.21, 0.44, 3.42);
  // A low lacquer dish on the last few boards. The scattering
  // direction takes the grains clear of the end of the boards.
  const [x, , z] = dish;
  shadow(k, f, x, 0.453, z, 1.17, 1.17);
  pos('panel', x, 0.445, z).prism(0.14, 0.24, 0.11, 14, { color: [0.47, 0.077, 0.04], colorTop: orange, capTop: true });
  pos('panel', x, 0.548, z).prism(0.22, 0.206, 0.025, 14, { color: ink, colorTop: ink, capTop: true });
  for (let i = 0; i < 27; i++) {
    const a = i * 2.4, r = 0.035 * Math.sqrt(i);
    box('panel', x + r * Math.cos(a), 0.572, z + r * Math.sin(a), 0.039, 0.023, 0.044, grains);
  }
  k.light(f.pt(-3.29, 1.65, 3.51), [0.68, 0.63, 0.61], 3.45);
}

interface Fish {
  x: number;
  z: number;
  heading: number;
  speed: number;
  phase: number;
  beat: number;
  mesh: Mesh;
  wag: { value: number };
}

export class Shoal {
  readonly feed: Interactable;
  private fish: Fish[] = [];
  private root = new Group();
  private seed = rng(76);
  private food = 0;
  private landed = true;
  private next = 0;

  constructor(private c: Ctx, private f: Frame, private pond: Pond, k: Batch) {
    landing(k, f);
    this.root.position.set(f.x, f.y, f.z);
    this.root.rotation.y = f.yaw;
    c.root.add(this.root);
    const r = this.seed;
    for (let i = 0; i < 7; i++) {
      const wag = { value: r() * 6 };
      const mat = customMaterial(c.engine.shared, {
        twoSided: true, uniforms: { uBeat: wag },
        vertex: `
          attribute vec3 color;
          varying vec3 vPaint;
          uniform float uBeat;
          void main(){
            vec3 p = position;
            float t = clamp((.17-p.x)*1.5,0.,1.);
            p.z += sin(uBeat-4.*t)*(.012+.133*t*t);
            p.x += .048*t*t*abs(sin(uBeat-4.*t));
            p.y += .034*sin(uBeat+1.)*smoothstep(.096,.17,abs(position.z));
            vec4 w = modelMatrix * vec4(p,1.);
            vec3 n = normalize(mat3(modelMatrix)*normal);
            vPaint = mix(vec3(.019,.079,.12),color,.64+.2*abs(n.y));
            vPaint *= .84+.11*sin(w.x*4.+w.z*7.-uTime*.91);
            gl_Position = psxSnap(projectionMatrix * viewMatrix * w);
          }
        `,
        fragment: 'varying vec3 vPaint; void main(){ gl_FragColor = vec4(vPaint,1.); }',
      });
      const mesh = new Mesh(carp(kinds[i % kinds.length]), mat);
      mesh.scale.setScalar(0.74 + r() * 0.39);
      mesh.userData.noHook = true;
      this.root.add(mesh);
      const phase = i * TAU / 7;
      this.fish.push({ phase, mesh, x: 3.88 * Math.cos(phase), z: 2.45 * Math.sin(phase),
        heading: phase + 1.57, speed: 0.38, beat: r() * TAU, wag });
    }
    const p = f.pt(dish[0], dish[1], dish[2]);
    this.feed = {
      id: 'koi', label: 'Feed the koi', center: new Vector3(p.x, p.y, p.z), radius: 0.59, walkOnly: true, marker: false,
      reach: 3.8, hidden: () => this.food > 6, onClick: () => this.scatter(),
    };
    this.root.visible = false;
  }

  private scatter() {
    this.food = 10;
    this.landed = false;
    const r = this.seed;
    const [x, , z] = dish;
    const p = this.f.pt(x, 0.78, z), target = this.f.pt(centre[0], 0, centre[1]);
    for (let i = 0; i < 20; i++) {
      this.c.puffs.spawn({ ...p, vx: (target.x - p.x) * 1.61 + (r() - 0.5) * 1.75, vy: 1.98 + r() * 0.38,
        vz: (target.z - p.z) * 1.61 + (r() - 0.5), gravity: 10, life: 0.625, alpha: 1, size: 0.049, color: grains });
    }
    this.c.engine.audio.noise({ gain: 0.037, f: [2700, 3910], q: 1.38, dur: 0.35, send: 0.27 });
  }

  update(dt: number, time: number) {
    const e = this.c.engine;
    const q = e.camera.position;
    this.root.visible = Math.hypot(q.x - this.f.x, q.z - this.f.z, q.y - this.f.y) < 33;
    this.food = Math.max(0, this.food - dt);
    if (!this.root.visible) return;
    if (!this.landed && this.food < 9.41) {
      this.landed = true;
      const at = this.f.pt(centre[0], 0, centre[1]);
      ripple(this.pond.water, time, at.x, at.z, 0.65);
      for (let i = 0; i < 6; i++)
        e.audio.tone({ f: [461 + 41 * i, 851 + 80 * i], type: 'sine', gain: 0.034, send: 0.52, dur: 0.078, at: i * 0.041 });
    }
    const [x, z] = this.f.local(e.player.x, e.player.z);
    const wading = e.exploring && e.player.y - this.f.y < 0.31 && e.player.y > this.f.y - 0.2;
    const eat = smooth(0, 1.91, this.food) * smooth(9.46, 8.86, this.food);
    this.next -= dt;
    for (const f of this.fish) {
      const a = f.phase + time * (0.117 + f.phase * 0.009);
      const w = Math.sin(f.phase * 3);
      // Drift around the deeper part, turn into a disturbance, and
      // separate before turning together away from splashing feet.
      const orbit = 0.57 * time + f.phase;
      const tx = (4 + 0.92 * w) * Math.cos(a) * (1 - eat) + (centre[0] + Math.cos(orbit) * 0.68) * eat;
      const tz = 2.44 * Math.sin(a + 0.41 * w) * (1 - eat) + (centre[1] + Math.sin(orbit) * 0.72) * eat;
      let u = (tx - f.x) * 0.91, v = (tz - f.z) * 0.91;
      const avoid = (px: number, pz: number, radius: number, power: number) => {
        const d = Math.max(0.01, Math.hypot(f.x - px, f.z - pz));
        const push = smooth(radius, 0, d) * power / d;
        u += (f.x - px) * push;
        v += (f.z - pz) * push;
      };
      for (const other of this.fish) if (f !== other) avoid(other.x, other.z, 0.78, 1.38);
      if (wading) avoid(x, z, 2.59, 6);
      avoid(2.26, 2.87, 0.91, 2);
      avoid(4.44, 1.1, 1.2, 2);
      const h = Math.atan2(v, u) - f.heading;
      const flee = wading && Math.hypot(f.x - x, f.z - z) < 1.63;
      const speed = 0.23 + Math.min(Math.hypot(u, v) * 0.82, flee ? 2.24 : eat ? 1.31 : 0.74);
      f.heading += clamp(Math.atan2(Math.sin(h), Math.cos(h)) * 4.2, -3.49, 3.49) * dt;
      f.speed += (speed - f.speed) * (1 - Math.exp(-dt * (flee ? 8 : 3.65)));
      f.x += dt * Math.cos(f.heading) * f.speed;
      f.z += dt * Math.sin(f.heading) * f.speed;
      const extent = Math.max(1, Math.hypot(f.x / 5.4, f.z / 3.01));
      f.x /= extent;
      f.z /= extent;
      f.beat += dt * (3.3 + f.speed * 4.47);
      f.mesh.position.set(f.x, 0.103, f.z);
      f.mesh.rotation.y = -f.heading;
      f.wag.value = f.beat;
      if (this.next <= 0 && eat > 0.5 && Math.hypot(f.x - centre[0], f.z - centre[1]) < 0.91) {
        this.next = 0.53 + 0.67 * this.seed();
        const p = this.f.pt(f.x, 0, f.z);
        ripple(this.pond.water, time, p.x, p.z, 0.37);
        e.audio.tone({ f: [460, 793], dur: 0.09, type: 'sine', gain: 0.026, send: 0.5 });
      }
    }
  }
}
