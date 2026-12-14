// The view from inside the harness. A pair of risers under load or
// the leading edges of two inflated sleeves stay in the corners. The
// pilot can look all the way up the lines to the underside of the cells.
import { Float32BufferAttribute, Group, Mesh, PerspectiveCamera, Scene, type ShaderMaterial, type WebGLRenderer } from 'three';
import { Builder, type V3 } from './builder';
import { type RGB, clamp, hash2, hex, lerp, rad, scaleRGB, smooth } from './math';
import type { Player } from './player';
import { psxMaterial, type Uniforms } from './shaders';
import { makeTexture } from './textures';

const coat = hex('#425463'), seam = hex('#212835'), black = hex('#131923'), suede = hex('#343844');
const tape = hex('#ec6533'), rim = hex('#ffd091'), silver = hex('#b7c1bc'), light = hex('#e1e2cf');
const sail = hex('#2d606c'), blue = hex('#283e52'), gold = hex('#e18d42');
const point = (a: V3, b: V3, f: number): V3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];

function arm(b: Builder, a: V3, end: V3, r: number, R: number, color: RGB, top: RGB = color, sides = 8) {
  const x = end[0] - a[0], y = end[1] - a[1], z = end[2] - a[2];
  const d = Math.hypot(x, y, z);
  b.reset().translate(...a).rotateY(Math.atan2(x, z)).rotateX(Math.acos(clamp(y / d, -1, 1)));
  b.prism(r, R, d, sides, { color, colorTop: top, twist: 0.5, capTop: true, vRepeat: d * 1.8 });
}

function sleeve(b: Builder, a: V3, wrist: V3) {
  let prev = a, radius = 0.089;
  for (const [t, r, color] of [
    [0.33, 0.081, seam], [0.51, 0.079, coat], [0.54, 0.074, seam],
    [0.67, 0.077, coat], [0.72, 0.068, blue], [0.75, 0.069, silver],
    [0.79, 0.066, tape], [0.84, 0.064, coat], [0.86, 0.059, seam],
    [0.9, 0.061, coat], [0.935, 0.053, black], [0.974, 0.051, suede], [1, 0.045, black],
  ] as const) {
    const next = point(a, wrist, t);
    arm(b, prev, next, radius, r, scaleRGB(color, 0.67), color, 9);
    prev = next;
    radius = r;
  }
}

// One side. The two arms have independent travel at the shoulder.
function membrane() {
  const b = new Builder();
  const wrist: V3 = [0.499, -0.236, -0.68];
  const elbow: V3 = [0.313, -0.309, -0.25];
  // Sewn baffles from the chest to the forearm.
  const at = (u: number, v: number): V3 => {
    const cell = Math.abs((u * 6) % 1 - 0.5);
    return [
      0.161 + u * (0.371 - 0.068 * v),
      -0.298 + u * 0.118 - v * 0.092 - cell * (0.008 + 0.028 * v),
      -0.562 - u * 0.108 + v * (0.268 + 0.068 * u),
    ];
  };
  const wedges = [0, 0.04, 0.07, 0.086, 0.153, 0.168, 0.333, 1];
  const colors = [blue, silver, seam, tape, rim, sail, blue];
  for (let i = 0; i < 12; i++) {
    const u = i / 12, U = (i + 1) / 12;
    for (let j = 0; j < colors.length; j++) {
      const v = wedges[j], V = wedges[j + 1], c = colors[j];
      b.quad(at(u, v), at(U, v), at(U, V), at(u, V), [0, v * 4, 0.5, V * 4],
        scaleRGB(c, i % 2 ? 1 : 0.65), scaleRGB(c, i % 2 ? 0.65 : 1), scaleRGB(c, 0.5), scaleRGB(c, 0.68));
    }
  }
  sleeve(b, elbow, wrist);
  // Open glove, fingers together, palm down. Thumb on the inboard seam.
  arm(b, wrist, [0.548, -0.207, -0.755], 0.041, 0.047, black, suede);
  for (let i = 0; i < 4; i++) {
    const x = 0.53 + i * 0.023, y = -0.198 + 0.005 * Math.sin(i);
    const z = -0.757 + i * 0.013;
    const k = [0.85, 1, 0.9, 0.67][i];
    const knuckle: V3 = [x, y, z], mid: V3 = [x + 0.035, y + 0.016, z - 0.045 * k];
    arm(b, [x - 0.016, y - 0.013, z + 0.027], knuckle, 0.015, 0.014, seam, coat, 6);
    arm(b, knuckle, mid, 0.013, 0.011, black, suede, 6);
    arm(b, mid, [x + 0.065, y + 0.023, z - 0.073 * k], 0.0116, 0.008, black, seam, 6);
  }
  arm(b, [0.505, -0.236, -0.714], [0.486, -0.215, -0.769], 0.023, 0.016, suede, black);
  arm(b, [0.486, -0.215, -0.769], [0.494, -0.212, -0.797], 0.016, 0.009, black);
  return b;
}

function riser() {
  const b = new Builder();
  const wrist: V3 = [0.396, -0.204, -0.456];
  sleeve(b, [0.36, -0.381, -0.197], wrist);
  // Brake toggle and keeper. The lifting tapes run past the hand.
  const buckle: V3 = [0.391, 0.014, -0.533];
  const web: V3 = [0.402, -0.246, -0.481];
  const link: V3 = [0.416, 0.227, -0.53];
  arm(b, web, link, 0.018, 0.011, black, coat, 5);
  arm(b, [0.387, -0.162, -0.522], buckle, 0.007, 0.004, tape, gold, 5);
  arm(b, buckle, link, 0.004, 0.003, rim, silver);
  for (const y of [-0.037, 0.137]) {
    const x = 0.408 + 0.028 * y, z = -0.501 - y * 0.107;
    b.reset().translate(x, y, z).rotateX(-0.1).box(0.041, 0.023, 0.029, black, silver);
    b.translate(0, 0.007, 0.017).box(0.026, 0.011, 0.003, seam);
  }
  for (let i = 0; i < 7; i++) b.reset().translate(0.407 + i * 0.0007, 0.026 + i * 0.011, -0.487 - i * 0.0012)
    .box(0.016, 0.003, 0.003, i % 3 ? seam : gold);
  arm(b, [0.351, -0.131, -0.535], [0.454, -0.138, -0.503], 0.011, 0.011, tape, gold);
  arm(b, wrist, [0.423, -0.145, -0.512], 0.045, 0.046, seam, suede);
  for (let i = 0; i < 4; i++) {
    const x = 0.37 + i * 0.024, y = -0.119 + (i === 3 ? -0.014 : i ? 0.002 : -0.003);
    const z = -0.509 + i * 0.006;
    arm(b, [x + 0.012, -0.173, z + 0.022], [x, y, z], 0.016, 0.014, black, coat, 7);
    arm(b, [x, y, z], [x - 0.002, y - 0.009, z - 0.033], 0.014, 0.011, suede, black, 7);
    arm(b, [x - 0.002, y - 0.009, z - 0.033], [x, y - 0.032, z - 0.031], 0.011, 0.007, black);
  }
  arm(b, [0.381, -0.184, -0.486], [0.359, -0.139, -0.524], 0.021, 0.015, black, suede);
  arm(b, [0.359, -0.139, -0.524], [0.372, -0.127, -0.544], 0.015, 0.009, suede, black);
  return b;
}

function foil() {
  const b = new Builder();
  const colors = [light, silver, sail, gold, tape, blue];
  const edge = (u: number, v: number): V3 => {
    const belly = Math.sin(Math.PI * (u * 6 % 1));
    const a = u * 1.03;
    return [4.78 * Math.sin(a), 5.44 - 4.61 * (1 - Math.cos(a)) - 0.124 * belly + 0.134 * Math.sin(v * Math.PI) - v * 0.342,
      -2.17 + u * u * 0.667 + v * (3.31 - 1.112 * u * u)];
  };
  const cuts = [0, 0.042, 0.059, 0.19, 0.48, 0.75, 0.87, 0.91, 1];
  for (let i = 0; i < 24; i++) {
    const u = i / 24, U = (i + 1) / 24;
    const x = edge(u, 0), X = edge(U, 0);
    const raise = ([x, y, z]: V3): V3 => [x, y + 0.26, z + 0.026];
    b.quad(x, X, raise(X), raise(x), undefined, seam, seam, blue, blue);
    for (let j = 0; j < cuts.length - 1; j++) {
      const v = cuts[j], V = cuts[j + 1];
      const c = j === 0 ? tape : j === 1 || j === 7 ? seam : j === 6 ? light : colors[i >> 2];
      const tint = (i: number) => scaleRGB(c, i % 4 ? (i % 2 ? 0.8 : 1.04) : 0.51);
      b.quad(edge(u, v), edge(U, v), edge(U, V), edge(u, V), [i, v * 9, i + 1, V * 9],
        tint(i), tint(i + 1), tint(i + 1), tint(i));
    }
  }
  for (const v of [0.095, 0.76]) for (let i = 0; i < 3; i++) {
    const loop: V3 = [0.416, 0.227, -0.53];
    const fork = point(loop, edge((i * 2 + 1.5) / 6, v), 0.34);
    arm(b, loop, fork, 0.0032, 0.0054, silver, seam, 4);
    for (let k = 1; k <= 2; k++) arm(b, fork, edge((2 * i + k) / 6, v), 0.0055, 0.006, seam, silver, 4);
  }
  return b;
}

export class FlightView {
  private scene = new Scene();
  private camera = new PerspectiveCamera(60, 1, 0.012, 14);
  private frame = new Group();
  private rig = new Group();
  private left: Mesh;
  private right: Mesh;
  private cloth = makeTexture(32, 32, (x, y) => {
    const yarn = 0.886 + hash2(x, y, 44) * 0.114 - ((x + 2 * y) % 8 ? 0 : 0.084);
    return [yarn, yarn, yarn];
  });
  private mat: ShaderMaterial;
  private fabrics: Mesh[] = [];
  private opening = 0;
  private span = 0;
  private clock = 0;

  constructor(shared: Uniforms) {
    this.mat = psxMaterial(shared, { map: this.cloth, twoSided: true, vertexColors: true, baked: true, fogScale: 0 });
    const pair = (b: Builder, group: Group, bounce: number) => {
      const g = b.build();
      g.setAttribute('light', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(bounce), 3));
      const a = new Mesh(g, this.mat), b2 = a.clone();
      a.frustumCulled = b2.frustumCulled = false;
      a.scale.x = -1;
      group.add(a, b2);
      this.fabrics.push(a);
      return [a, b2];
    };
    [this.left, this.right] = pair(membrane(), this.frame, 0.207);
    pair(riser(), this.rig, 0.184);
    pair(foil(), this.rig, 0.277);
    this.frame.add(this.rig);
    this.scene.add(this.frame);
  }

  update(dt: number, pl: Player, cam: PerspectiveCamera, on: boolean, motion: boolean) {
    const mode = pl.flight.mode;
    if (!on) this.opening = this.span = 0;
    else {
      this.opening = clamp(this.opening + dt * (mode === 'chute' ? 5.86 : -9));
      this.span = clamp(this.span + dt * (mode === 'wing' ? 6.43 : -10));
    }
    const { frame, rig, camera } = this;
    rig.visible = this.opening > 0;
    this.left.visible = this.right.visible = this.span > 0;
    if (!rig.visible && !this.left.visible) return;
    this.clock += dt;
    const t = this.clock;
    const bank = motion ? pl.flight.bank : 0;
    // Keep the hands just inside either side in portrait. The rest of
    // the canopy is overhead in the same place at every aspect ratio.
    if (camera.aspect !== cam.aspect || camera.fov === 60) {
      camera.aspect = cam.aspect;
      const half = 0.578 * Math.max(1, 1.28 / cam.aspect);
      camera.fov = Math.atan(half) * 360 / Math.PI;
      camera.updateProjectionMatrix();
      frame.scale.x = Math.max(1.28, cam.aspect) / 1.6;
    }
    camera.position.copy(cam.position);
    camera.quaternion.copy(cam.quaternion);
    frame.position.copy(cam.position);
    frame.quaternion.copy(cam.quaternion);
    const narrow = Math.max(0, 1.28 / cam.aspect - 1);
    const sway = motion ? Math.sin(t * 3.65) * 0.012 + Math.cos(t * 1.41) * 0.01 : 0;
    if (rig.visible) {
      const open = smooth(0, 1, this.opening);
      rig.rotation.set(-rad(Math.max(-12, pl.pitch)) - (1 - open) * 0.457 + sway * 0.3,
        0.021 * bank, sway + bank * 0.086, 'YXZ');
      rig.position.set(0, -0.136 * narrow, 0);
      rig.scale.x = 1.19 - open * 0.19;
    }
    if (this.left.visible) {
      const brace = smooth(0, 1, this.span);
      const air = Math.min(1, Math.hypot(pl.vx, pl.vy, pl.vz) / 38);
      for (const arm of [this.left, this.right]) {
        const d = arm.scale.x;
        const cloth = motion ? 0.0047 * air * Math.sin(t * 24 + d * 1.32) : 0;
        arm.rotation.set(-0.02 + clamp(-pl.pitch, -38, 40) * 0.0012 + cloth, d * 0.094 * (1 - brace),
          -bank * 0.153 + sway * d);
        arm.position.set(d * (1 - brace) * 0.158, -0.098 * narrow - 0.191 * (1 - brace) - (1 - air) * 0.035, 0);
      }
    }
  }

  draw(r: WebGLRenderer) {
    if (!this.rig.visible && !this.left.visible) return;
    r.clearDepth();
    r.render(this.scene, this.camera);
  }

  dispose() {
    this.mat.dispose();
    this.cloth.dispose();
    for (const m of this.fabrics) m.geometry.dispose();
  }
}
