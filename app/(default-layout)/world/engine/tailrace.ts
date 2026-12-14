// The relief conduit of the wave station. Inside, the tunnel, the
// sheets of overflow and even the moving patterns on the floor are in
// one coordinate system. Sea level and the plateau have different ones.
import { Group, Mesh } from 'three';
import type { Amb } from './audio';
import { type BakedLight, Builder, type V3 } from './builder';
import type { Survey } from './cable';
import type { Engine } from './engine';
import { type RGB, smooth } from './math';
import { customMaterial, psxMaterial } from './shaders';
import type { Solid } from './solid';
import type { Textures } from './textures';
import { Link } from './through';

export const HALF = 48;
export const tailrace = (line: Survey, bay: boolean) =>
  new Link('tailrace', bay ? 'relay' : 'overlook', line, bay ? 1 : -1, 5, -0.5, 6.7);

export function runoff(line: Survey): Amb[] {
  const fall = (z: number) => {
    const [x, y, worldZ] = line.point(0, 1, z);
    return { at: () => ({ x, y, z: worldZ }), reach: 10 };
  };
  return [
    { kind: 'sea', gain: 0.26, period: 5.2, source: fall(-31) },
    { kind: 'rain', gain: 0.19, source: fall(31) },
    { kind: 'hum', freq: 84, gain: 0.032, level: ({ x, y, z }) =>
      smooth(17, 5, Math.hypot(line.across(x, z), y - line.y)) * smooth(63, 40, Math.abs(line.along(x, z))) },
  ];
}

export function channel(line: Survey, x: number, y: number, z: number) {
  if (Math.abs(y - line.y) > 0.4 || Math.abs(line.along(x, z)) > HALF) return;
  const u = Math.abs(line.across(x, z));
  if (u < 5) return u < 2.95 ? 'water' : 'concrete';
}

const stone: RGB = [0.61, 0.65, 0.67];
const white: RGB = [0.93, 0.91, 0.82];
const slate: RGB = [0.24, 0.29, 0.32];
const ochre: RGB = [0.93, 0.49, 0.14];
const sea: RGB = [0.38, 0.88, 1.03];
const lamp: RGB = [1.32, 0.69, 0.29];
const box = (b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, t = c) =>
  b.reset().translate(x, y, z).box(w, h, d, c, t, 0.27);

// Rain broken by the gate teeth. A short approach in spray lets the
// far opening come into view. Crossing the fall itself only catches a
// few streaks at a time, never an opaque flash across the picture.
function water(e: Engine, tex: Textures, root: Group) {
  const b = new Builder();
  for (const z of [-31, 31]) {
    b.quad([-5, 0, z], [5, 0, z], [5, 6.7, z], [-5, 6.7, z]);
  }
  b.quad([-2.96, 0.046, -HALF], [-2.96, 0.046, HALF], [2.96, 0.046, HALF], [2.96, 0.046, -HALF]);
  const m = new Mesh(b.build(), customMaterial(e.shared, {
    twoSided: true, blend: 'alpha',
    uniforms: { uNoise: { value: tex.waterNoise } },
    vertex: `
      varying vec3 vPoint;
      varying vec3 vTo;
      varying float vSheet;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        gl_Position = psxSnap(projectionMatrix * viewMatrix * p);
        vPoint = position;
        vTo = p.xyz - cameraPosition;
        vSheet = abs(normal.z);
      }
    `,
    fragment: `
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec3 vPoint;
      varying vec3 vTo;
      varying float vSheet;
      void main() {
        vec3 p = vPoint;
        float d = length(vTo);
        float t = floor(24.*uTime)*.041667;
        if (vSheet > .5) {
          float upper = p.y * .075 + t*.51;
          float n = texture2D(uNoise, vec2(p.x*.132,upper)).r;
          float s = texture2D(uNoise, vec2(p.x*.317+n*.024,upper*1.35)).r;
          float froth = 1.-smoothstep(.05,1.05,p.y);
          float drift = smoothstep(7.,29.,d);
          float alpha = .08 + .51*smoothstep(.35,.8,s*n+.28*froth) + .13*froth;
          vec3 spray = mix(vec3(.068,.135,.178),vec3(.48,.83,.94),s*n+froth*.23);
          gl_FragColor = vec4(spray * (1.-drift*.65),mix(alpha,1.,drift)*smoothstep(.15,.83,d));
        } else {
          vec2 uv = vec2(p.x * .16,p.z * .19);
          float a = texture2D(uNoise,uv+vec2(.03,.46)*t).r;
          float s = texture2D(uNoise,uv*.67+vec2(-.023,.28)*t).r;
          float fall = 1.-smoothstep(.4,2.1,abs(abs(p.z)-31.));
          float edge = smoothstep(2.33,2.99,abs(p.x));
          float shine = smoothstep(.47,.73,s*a) * (.44+edge*.37+fall*.62);
          float r = .54+.46*cos(p.z*.3927+a*.72);
          vec3 glint = mix(vec3(.027,.104,.14),vec3(.36,.79,.85),shine+.34*fall);
          gl_FragColor = vec4(glint*(.36+.84*r+.42*fall), .61+.28*a);
        }
      }
    `,
  }));
  m.userData.noHook = true;
  root.add(m);
}

export function buildTailrace(e: Engine, parent: Group, tex: Textures, solid: Solid, line: Survey, bay: boolean) {
  const root = new Group();
  root.position.set(line.x, line.y, line.z);
  root.rotation.y = line.yaw;
  parent.add(root);
  const base = new Builder(), dark = new Builder(), steel = new Builder(), lights = new Builder();
  const bake: BakedLight[] = [];
  // A low segmental vault. The middle six metres drain between two
  // raised paths. Nothing breaks the full length of either run.
  const crown = (j: number, z: number, inset = 0): V3 => {
    const a = j * Math.PI / 12;
    return [-(5 - inset) * Math.cos(a), 3.21 + (3.49 - inset) * Math.sin(a), z];
  };
  for (let n = -24; n < 24; n++) {
    const z = n * 2;
    for (let j = 0; j < 12; j++) {
      dark.reset().quad(crown(j, z), crown(j + 1, z), crown(j + 1, z + 2), crown(j, z + 2),
        [j / 3, 0, (j + 1) / 3, 0.61], stone);
    }
    for (const s of [-1, 1]) {
      box(dark, 1.5 * s, -0.37, z + 1, 3, 0.37, 2, slate);
      box(dark, 4 * s, -0.3, z + 1, 2, 0.48, 2, stone);
      box(dark, 5.22 * s, 0, z + 1, 0.44, 3.21, 2, slate, white);
      box(steel, 3.12 * s, 0.181, z + 1, 0.074, 0.012, 1.96, n % 4 === 1 ? ochre : white);
    }
    if (n % 4 !== 0) continue;
    const at = z + 4;
    const col = z < -17 ? sea : z >= 16 ? lamp : [0.68, 0.98, 1.15] as RGB;
    // Cast ribs, sway bracing, instrument pipes and a run of lamps
    // low on one side and high on the other.
    for (let j = 0; j < 12; ++j) {
      const a = crown(j, at, 0.089), b = crown(j + 1, at, 0.089);
      steel.reset().translate(...a).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]))
        .translate(Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.5, -0.124, 0)
        .box(Math.hypot(a[0] - b[0], a[1] - b[1]) + 0.093, 0.26, 0.31, slate, stone, 0.5);
    }
    for (const s of [-1, 1]) {
      const top = s > 0 ? 2.6 : 1.52;
      box(steel, s * 4.93, 0.1, at, 0.29, 3.27, 0.34, slate);
      box(steel, s * 4.74, top - 0.08, at, 0.19, 0.39, 2.52, slate);
      box(lights, s * 4.623, top, at, 0.11, 0.2, 2.15, col);
      for (let i = 0; i < 3; i++) box(steel, s * 4.79, 0.61 + i * 0.17, at, 0.13, 0.1, 8, i === 1 ? ochre : stone);
      bake.push({ pos: [s * 4.1, top, at], color: col, range: 8.6 });
    }
    bake.push({ pos: [0, 2.6, z], color: [0.27, 0.44, 0.63], range: 9.5 });
    if (n % 8 === 0) {
      for (const k of [-1, 1]) box(lights, 0.47 * k, 6.251, at, 0.19, 0.17, 0.45, col);
      box(steel, 0, 6.41, at, 1.39, 0.25, 0.58, slate);
      bake.push({ pos: [0, 5.83, at], color: col, range: 8.3 });
    }
  }
  // The concrete outer skin, end walls in the spandrels, and footing
  // under the channel. The blind end has a sealed stoplog on the outside.
  box(base, 0, -10.2, 0, 12, 9.83, 96, slate, stone);
  box(base, 0, 6.78, 0, 12, 0.73, 96, stone);
  for (const s of [-1, 1]) {
    box(base, 5.74 * s, -0.44, 0, 0.52, 7.24, 96, stone);
    box(base, 0, 7.516, 44.26 * s, 11.7, 0.14, 0.73, slate);
    box(base, s * 5.8, 7.49, 0, 0.4, 0.32, 96, white);
    for (let j = 0; j < 12; j++) {
      const z = s * HALF, a = crown(j, z), b = crown(j + 1, z);
      const c: V3 = [b[0], 6.8, z], d: V3 = [a[0], 6.8, z];
      if (s > 0) base.reset().quad(a, b, c, d, [0, 0, 0.46, 1], stone);
      else base.reset().quad(b, a, d, c, [0, 0, 0.46, 1], stone);
    }
    box(base, 5.5 * s, 0, bay ? -47.7 : 47.7, 1, 6.72, 0.6, stone);
    box(steel, 0, 5.76, 31 * s, 7.42, 0.49, 0.44, slate);
    for (const u of [-1, 1]) {
      box(steel, 3.91 * u, 3.14, 31 * s, 1.86, 0.63, 0.35, slate);
      box(lights, u * 2.97, 3.19, 31 * s, 0.17, 0.39, 0.31, sea);
      bake.push({ pos: [u * 1.85, 2.15, s * 31], color: sea, range: 6.03 });
    }
    bake.push({ pos: [0, 2.4, s * 47], color: s > 0 ? lamp : sea, range: 9.65 });
  }
  box(base, 0, -0.4, (bay ? 1 : -1) * 47.79, 11.5, 7.31, 0.42, slate, stone);

  for (const [b, name, map] of [[base, 'skin', tex.concrete], [dark, 'vault', tex.concrete],
    [steel, 'ribs', tex.metal], [lights, 'lantern', tex.white]] as const) {
    const indoor = b === steel || b === dark;
    if (indoor) b.bake(bake);
    const m = new Mesh(b.build(), psxMaterial(e.shared, { map, vertexColors: true, texFade: [19, 82],
      fogScale: b === base ? 1 : 0.061, indoors: indoor, baked: indoor, lit: b !== lights }));
    if (b !== base) m.name = 'crossing/' + name;
    root.add(m);
    if (b === dark || b === base) solid.add(m);
  }
  water(e, tex, root);
  return root;
}
