// A tide shed on piles. The skiff fits between the two stages and
// four tails off a common drum bring its cradle up out of the water.
import { Group, Mesh, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import { play } from '../../engine/foley';
import { type RGB, clamp, rng, scaleRGB, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { DockKit } from './dock';
import { SEA } from './terrain';

export const SLIP = { x: 105.36, y: SEA + 0.8, z: -52.292 };
const tar: RGB = [0.171, 0.206, 0.213];
const wet: RGB = [0.298, 0.327, 0.344];
const oak: RGB = [0.794, 0.731, 0.67];
const gray: RGB = [0.757, 0.844, 0.829];
const tin: RGB = [0.614, 0.677, 0.724];
const straw: RGB = [1.25, 0.746, 0.208];
const salt: RGB = [1.057, 1.076, 0.959];
const oxide: RGB = [0.73, 0.254, 0.173];
const SIDES = [-1, 1];
const LOWER = -1.945, RAISED = 0.261;

function bar(b: Builder, a: V3, p: V3, w: number, col: RGB, end: RGB = col) {
  const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2];
  const len = Math.hypot(x, y, z);
  b.reset().translate(...a).rotateY(Math.atan2(x, z)).rotateX(Math.atan2(Math.hypot(x, z), y)).box(w, len, w, col, end);
}

export class Shed {
  readonly root = new Group();
  readonly deck: Deck;
  private crib = new Group();
  private drops = new Group();
  private shaft = new Group();
  private toggle = new Group();
  private drive = 0;
  private up = false;
  private drum = 0;
  private drain = 0;
  private dropsDue = 0;
  private y = LOWER;

  constructor(private k: DockKit) {
    const { x, y, z } = SLIP;
    const shared = k.engine.shared;
    const r = rng(3505);
    const wood = new Builder(), iron = new Builder(), solid = new Builder(), glow = new Builder();
    const light: BakedLight[] = [];
    const pos = (u: number, h: number, v: number) => new Vector3(x + u, y + h, z + v);
    const o = (u: number, h: number, v: number) => wood.reset().translate(u, h, v);
    const m = (u: number, h: number, v: number) => iron.reset().translate(u, h, v);
    const wall = (u: number, h: number, v: number, w: number, l: number, d: number) =>
      solid.reset().translate(u, h, v).box(w, l, d);
    const board = (u: number, v: number, w: number, d: number) => {
      wall(u, -0.244, v, w, 0.244, d);
      k.boards.push([x + u, z + v, 0, w / 2 + 0.05, d / 2 + 0.05, y - 0.3, y + 0.5]);
      const n = Math.ceil(Math.max(w, d) / 0.247);
      const along = w < d;
      const step = (along ? d : w) / n;
      for (let i = 0; i < n; i++) {
        const a = (i - n * 0.5 + 0.5) * step;
        const col = scaleRGB(oak, r() * 0.42 + 0.648);
        o(along ? u : u + a, -0.123, along ? v + a : v).rotateY(along ? 0 : Math.PI / 2)
          .box(along ? w : d, 0.122, step - 0.009, wet, col, 0.713);
      }
    };
    const pier = (u: number, v: number, width: number, h: number) => {
      const bottom = clamp(k.solid.surface(x + u, z + v) - y - 0.45, -10, -1.86);
      o(u, bottom, v).prism(width, width * 0.84, h - bottom, 7, { color: tar, colorTop: oak, capTop: true, vRepeat: 3 });
      k.solid.circle(x + u, z + v, width * 0.92, bottom + y, y + h);
      m(u, h - 0.13, v).prism(width * 0.927, width * 0.927, 0.071, 7, { color: wet, colorTop: tin });
    };
    this.root.position.copy(pos(0, 0, 0));
    k.root.add(this.root);
    const front = -5.69, rear = 5.689, pitch = 0.357;
    const end = -7.67, back = 8.023;
    const half = 4.937, gap = 3.026;
    // From the square of decking where the gangway leaves the path.
    const join = 88.4 - x;
    board((join - half) / 2, 7.44, -half - join, 1.392);
    for (const side of SIDES) {
      const v = 7.44 + side * 0.525;
      o((join - half) / 2, -0.32, v).box(-half - join, 0.2, 0.12, wet, oak, 0.39);
      for (let i = 0; i <= 4; i++) {
        const u = join + 1.091 + 2.736 * i;
        pier(u, v, 0.105, side < 0 ? 0.17 : 0.91);
        if (side === 1 && i < 4) {
          o(u + 1.368, 0.819, v).box(2.736, 0.09, 0.075, wet, oak);
          bar(wood, [u, -1.459, v], [u + 1.716, -0.324, v], 0.12, wet);
        }
      }
    }
    // Bring the rail round both turns. These boards keep a run on
    // the gangway, but can be hurdled anywhere along it.
    const rim = (join - 3.111) / 2;
    const len = -3.111 - join;
    wall(rim, -0.18, 7.995, len, 1.073, 0.087);
    for (const u of [join, -3.111]) pier(u, 7.966, 0.085, 0.916);
    o(join + 0.551, 0.82, 7.966).box(1.127, 0.088, 0.076, oak);
    o(-4, 0.82, 7.966).box(1.79, 0.088, 0.076, oak);
    o(rim, 0.306, 7.966).box(len, 0.081, 0.07, wet, oak);
    // A short return bridges the last step from the shore walk.
    wall(join - 0.132, 0, 8.218, 0.35, 0.884, 0.531);
    pier(join - 0.265, 8.432, 0.074, 0.913);
    bar(wood, [join, 0.824, 7.966], [join - 0.265, 0.824, 8.432], 0.085, oak);
    board(0, (4.121 + back) * 0.5, 2 * half, back - 4.121);
    for (const s of SIDES) {
      board(s * (half + gap) / 2, (end + 4.121) / 2, half - gap, 4.121 - end);
      for (const u of [gap + 0.179, half - 0.236]) {
        o(s * u, -0.462, 0.163).box(0.244, 0.351, 15.65, tar, wet);
        for (const v of [-7.414, front, -2.01, 1.784, 4.021, rear, 7.752]) {
          pier(s * u, v, 0.166, v < front ? 0.503 : -0.085);
          if (u > 4 && v <= rear && v >= front) {
            bar(wood, [s * u, -1.768, v], [s * (u - 1.47), -0.36, v], 0.13, wet);
          }
        }
      }
      // Rub rails. A row of old tyres just above the water.
      o(s * gap, -0.526, -1.78).box(0.138, 0.471, 11.774, tar, oak);
      wall(s * gap, -1.049, -1.762, 0.126, 1.08, 11.753);
      for (const v of [-6.451, -3.2, 0.843, 3.14]) {
        const u = s * (gap - 0.113);
        for (let k = 0; k < 10; k++) {
          m(u, -0.436, v).rotateX(k * Math.PI / 5).translate(0, 0.24, 0).box(0.182, 0.128, 0.195, tar, wet);
        }
        for (const a of SIDES) bar(iron, [u, -0.22, v + a * 0.153], [u + s * 0.23, 0, v + a * 0.221], 0.025, tin);
      }
      m(s * 3.864, 0, -6.862).box(0.293, 0.066, 0.547, tar);
      for (const v of [-6.996, -6.758]) {
        m(s * 3.864, 0.05, v).prism(0.085, 0.079, 0.143, 6, { color: wet });
        m(s * 3.864, 0.19, v).prism(0.122, 0.12, 0.037, 6, { color: gray, capTop: true });
      }
    }
    o(0, -0.687, 4.131).box(6.19, 0.72, 0.19, wet, oak);
    wall(0, -1.131, 4.131, 6.115, 1.162, 0.19);

    // Gables in tarred cedar and iron over a king-post frame.
    // The top beam above the well is high enough for the boat, cradle
    // and its little lantern to come up together.
    for (const v of [front, -2.687, 0, 2.687, rear]) {
      o(0, 3.948, v).box(9.63, 0.258, 0.192, wet, oak, 0.47);
      o(0, 4.182, v).box(0.187, 1.663, 0.145, wet, oak);
      for (const s of SIDES) {
        const u = s * 4.661;
        o(u, -0.042, v).box(0.214, 4.222, 0.221, wet, oak);
        bar(wood, [u, 3.18, v], [u * 0.77, 4.13, v], 0.16, oak);
        bar(wood, [u * 1.12, 3.959, v], [0, 5.887, v], 0.172, gray, oak);
        bar(wood, [u * 0.56, 4.933, v], [0, 4.201, v], 0.127, oak, wet);
        if (v === rear || v === front) {
          o(s * 2.922, -0.051, v).box(0.199, 4.102, 0.196, wet, gray);
          wall(s * 2.922, -0.322, v, 0.202, 4.413, 0.203);
          bar(wood, [s * 2.922, 3.081, v], [s * 1.944, 4.024, v], 0.151, oak, wet);
        }
      }
    }
    for (const s of SIDES) {
      const u = s * 4.822;
      for (const h of [0.185, 1.279, 2.55, 3.795]) o(u, h, 0).box(0.164, 0.137, 11.56, wet, oak);
      wall(u, 0, 0, 0.153, 4.014, 11.524);
      for (let i = 0; i < 49; i++) {
        const v = (i - 24) * 0.235;
        const col = scaleRGB([0.565, 0.7, 0.743], 0.69 + r() * 0.54);
        const window = i % 12 >= 3 && i % 12 <= 9;
        const h = window ? 1.473 : 4.137;
        const bottom = -0.18 - r() * 0.181;
        o(u + s * (0.075 + r() * 0.02), bottom, v).box(0.065, h - bottom, 0.23, wet, col, 0.9);
        if (window) o(u + s * 0.082, 2.41, v).box(0.069, 1.716, 0.23, col, oak);
      }
      for (const v of [-4.23, -1.41, 1.41, 4.23]) {
        o(u, 1.41, v).box(0.31, 0.091, 1.77, wet, gray);
        o(u, 2.4, v).box(0.273, 0.147, 1.77, wet, gray);
        for (let j = -2; j <= 2; j++) m(u, 1.471, v + j * 0.41).box(0.088, 0.966, 0.056, tin);
        m(u, 1.94, v).box(0.09, 0.052, 1.67, wet);
        // A few panes are gone. The light behind the others comes
        // from the lamps on the roof ties.
        for (let j = 0; j < 4; j++) {
          if (r() < 0.218) continue;
          const pane = scaleRGB([0.332, 0.369, 0.367], 0.391 + 0.7 * r());
          glow.reset().translate(u, 1.479, v + j * 0.41 - 0.612).box(0.022, 0.921, 0.397, wet, pane);
        }
      }
      for (const v of [front, rear]) {
        for (let j = 0; j < 21; j++) {
          const a = s * (j + 0.5) * 0.229;
          if (v === rear && (s === 1 || j < 13)) {
            o(a, 0, v).box(0.225, 4.09, 0.134, wet, gray);
          }
          const h = 1.878 - Math.abs(a) * 0.366;
          o(a, 4.064, v).box(0.224, h, 0.136, scaleRGB(gray, 0.72 + r() * 0.35), wet);
        }
        if (s === 1) o(0, 4.082, v + Math.sign(v) * 0.107).box(9.76, 0.143, 0.108, wet, salt);
      }
      const roof = (b: Builder) => b.reset().translate(0, 5.997, 0).rotateZ(-s * pitch).translate(s * 2.91, 0, 0);
      roof(solid).box(5.821, 0.097, 12.96);
      for (let j = 0; j < 19; j++) {
        const v = (j - 9) * 0.68;
        const col = scaleRGB([0.47, 0.571, 0.622], 0.686 + r() * 0.493);
        roof(iron).translate(0, 0, v).box(5.838, 0.076, 0.677, wet, col, 0.691);
        roof(iron).translate(0, 0.073, v - 0.337).box(5.838, 0.042, 0.029, col, tin);
      }
      for (const v of [-6.436, 6.436]) roof(wood).translate(0, -0.168, v).box(5.851, 0.219, 0.113, oak, salt);
      m(s * 5.36, 3.871, 0).box(0.15, 0.091, 13.07, wet, tin);
      m(s * 5.017, -0.824, 5.523).prism(0.079, 0.079, 4.711, 6, { color: tin });
    }
    wall(0.954, 0, rear, 7.838, 4.11, 0.178);
    m(0, 6.028, 0).box(0.364, 0.132, 13.047, wet, gray);

    // A strip of enamel above the mouth. Paired tracks of red against
    // white pick out the two jambs from a moving boat, even in fog.
    for (const s of SIDES) {
      for (let j = 0; j < 7; j++) {
        m(s * 2.922, j * 0.338 + 0.158, front - 0.115).box(0.207, 0.336, 0.047, j % 2 ? oxide : salt);
      }
      m(s * 4.66, 0.088, front - 0.124).box(0.254, 3.871, 0.078, oxide, wet);
    }
    // Vent under the ridge. The fan of thin louvers casts a bar of
    // shadow across the weatherboards below it.
    m(0, 4.686, front - 0.13).box(1.92, 0.712, 0.151, tar);
    for (let i = 0; i < 6; i++) m(0, 4.699 + 0.116 * i, front - 0.196).rotateX(-0.463).box(1.981, 0.045, 0.196, wet, gray);
    for (const [u, v, h, range] of [[0, front - 0.39, 4.033, 7.16], [-3.713, 0, 3.04, 6.2], [3.696, 2.75, 3.16, 7.7], [-3.81, rear + 0.416, 2.832, 5.902]]) {
      const col: RGB = u === 0 ? [0.994, 1.061, 1.06] : [1.07, 0.839, 0.623];
      const line = h + 0.119;
      bar(iron, [u, line, v], [u, 4.302, Math.max(front, Math.min(rear, v))], 0.039, tar);
      m(u, line - 0.121, v).prism(0.313, 0.103, 0.192, 7, { color: wet, colorTop: gray, capTop: true, capBottom: true });
      glow.reset().translate(u, h - 0.105, v).prism(0.121, 0.138, 0.097, 7, { color: col, capBottom: true });
      k.lamp(pos(u, h - 0.064, v), col, u === 0 ? 1.236 : 0.79, 126);
      light.push({ pos: [u, h - 0.097, v], range, color: scaleRGB(col, 1.725) });
    }

    // A common shaft goes from the motor over the port stage to the
    // return bearings, with a winding drum above each sling.
    this.shaft.position.set(0, 3.667, 0);
    this.root.add(this.crib, this.drops, this.shaft, this.toggle);
    const fall = new Builder(), cradle = new Builder();
    const single = psxMaterial(shared, { map: k.tex.metal, vertexColors: true });
    const sling = 2.286;
    for (const s of SIDES) {
      const u = s * 2.49;
      const drive = new Builder();
      drive.reset().translate(0, 0, -2.848).rotateX(Math.PI / 2).prism(0.052, 0.052, 5.697, 7, { color: wet });

      for (const v of [-sling, sling]) {
        drive.reset().translate(0, 0, v - 0.26).rotateX(Math.PI / 2)
          .prism(0.192, 0.192, 0.539, 9, { color: tin, capTop: true, capBottom: true });
        for (const dz of [-0.294, 0.294]) {
          drive.reset().translate(0, 0, v + dz).rotateX(Math.PI / 2)
            .prism(0.231, 0.231, 0.047, 10, { color: oxide, capTop: true, capBottom: true });
          bar(iron, [u, 3.606, v + dz], [u, 4.04, Math.sign(v) * 2.686], 0.097, tin);
        }
        drive.reset().translate(0, -0.011, v - 0.26).box(0.411, 0.043, 0.54, straw);
        fall.reset().translate(u + 0.191, 0, v).box(0.026, 1, 0.026, gray);
        cradle.reset().translate(u + 0.19, -0.31, v).box(0.111, 0.46, 0.186, wet, straw);
      }
      const roller = new Mesh(drive.build(), single);
      roller.position.set(u, 0, 0);
      this.shaft.add(roller);
      cradle.reset().translate(s * 2.516, -0.28, 0).box(0.295, 0.236, 6.891, wet, tin);
    }
    for (const v of [-sling, sling]) {
      cradle.reset().translate(0, -0.364, v).box(5.612, 0.232, 0.233, wet, tin);
      m(0, 3.813, Math.sign(v) * 2.677).box(5.62, 0.205, 0.21, wet, tin);
    }
    // Long padded bunks and a slatted working floor.
    for (const u of [-1.26, 0, 1.26]) cradle.reset().translate(u, -0.269, 0).box(0.127, 0.192, 6.73, wet, tin);
    for (let i = -15; i <= 15; i++) {
      cradle.reset().translate(0, -0.114, i * 0.22).box(4.841, 0.112, 0.197, tar, scaleRGB(oak, 0.869 + r() * 0.31));
    }
    for (const s of SIDES) cradle.reset().translate(s * 0.519, -0.023, 0).box(0.135, 0.084, 6.216, wet, straw);
    this.crib.add(new Mesh(cradle.build(), single));
    this.drops.add(new Mesh(fall.build(), single));

    this.deck = new Deck(this.crib, new DeckShape().box(-2.614, 2.614, -3.419, 3.419, -0.24, 0.046).build(), 'metal');

    // The transverse drive and its two right-angle gearboxes, just
    // aft of the last pair of drums. The pendant hangs below the motor.
    m(-3.441, 3.639, 2.943).rotateZ(-Math.PI / 2).prism(0.064, 0.064, 6.187, 6, { color: tin });
    for (const s of SIDES) m(s * 2.49, 3.468, 2.969).box(0.446, 0.421, 0.417, wet, oxide);
    m(-4.189, 3.624, 2.969).rotateZ(-Math.PI / 2)
      .prism(0.273, 0.273, 0.76, 9, { color: oxide, capTop: true, capBottom: true });
    for (let i = 0; i < 7; i++) m(-4.067 + i * 0.081, 3.624, 2.969).rotateZ(-Math.PI / 2)
      .prism(0.287, 0.287, 0.024, 9, { color: wet, capTop: true, capBottom: true });
    m(-3.838, 3.897, 2.96).box(0.541, 0.19, 0.38, wet);
    const hand: V3 = [-3.204, 1.189, 2.008];
    bar(iron, [-3.217, 3.704, 2.917], [-3.217, 3.872, 2.01], 0.052, tar);
    bar(iron, [-3.217, 3.872, 2.01], hand, 0.032, tar);
    m(hand[0], 0.932, hand[2]).box(0.207, 0.585, 0.234, straw, [1.34, 1.031, 0.443]);
    for (const h of [0.919, 1.51]) m(hand[0], h, hand[2]).box(0.246, 0.04, 0.267, tar);
    for (const s of SIDES) {
      m(hand[0], hand[1] + s * 0.171, hand[2] + 0.13).box(0.054, 0.033, 0.039, wet);
      m(hand[0], hand[1] + s * 0.171, hand[2] - 0.13).box(0.054, 0.033, 0.039, wet);
    }
    this.toggle.position.set(...hand);
    const lever = new Builder();
    lever.rotateZ(Math.PI / 2).prism(0.029, 0.027, 0.274, 6, { color: gray });
    lever.translate(0, 0.194, 0).prism(0.041, 0.041, 0.131, 6, { color: oxide, capTop: true });
    this.toggle.add(new Mesh(lever.build(), single));
    k.thing('hoist', 'Throw the switch', pos(...hand), 0.559, () => this.pull(), 3.417).nested = true;

    this.root.add(new Mesh(wood.bake(light).build(), psxMaterial(shared, { map: k.tex.wood, vertexColors: true, baked: true })),
      new Mesh(iron.bake(light).build(), psxMaterial(shared, { map: k.tex.metal, vertexColors: true, baked: true })),
      new Mesh(glow.build(), psxMaterial(shared, { map: k.tex.white, vertexColors: true, lit: false })));
    const skin = new Mesh(solid.build(), single);
    skin.position.set(x, y, z);
    k.solid.add(skin);
    skin.geometry.dispose();
    this.pose();
  }

  private pose() {
    this.crib.position.y = this.y;
    this.drops.position.y = this.y;
    this.drops.scale.y = 3.667 - this.y;
    this.toggle.rotation.z = this.up ? -0.56 : 0.56;
    for (const drive of this.shaft.children) drive.rotation.z = this.y / 0.192;
    this.deck.refresh();
  }

  private pull() {
    const a = this.k.engine.audio;
    this.up = !this.up;
    this.pose();
    play(a, 'contact', 0.28, (f) => {
      f.ring(0.001, 562, 0.031, 0.5, 0.06);
      f.noise(0, 5766, 2, 0.029, 0.26);
      f.ring(0.076, 96, 0.052, 0.59, 0.14);
      f.ring(0.074, 2118, 0.04, 0.091);
      f.noise(0.073, 1770, 2, 0.046, 0.17);
    }, 0.201);
  }

  reset() {
    this.y = LOWER;
    this.up = false;
    this.drive = this.drum = this.drain = this.dropsDue = 0;
    this.pose();
  }

  update(dt: number) {
    if (dt <= 0) return;
    if (this.drain > 0) {
      const r = this.k.rand;
      this.drain -= dt;
      this.dropsDue += (this.up ? this.drain * 34 : 171) * dt;
      while (this.dropsDue > 1) {
        this.dropsDue--;
        const u = r() * 4.8 - 2.4, v = (Math.floor(r() * 32) - 15.5) * 0.22;
        this.k.spray.spawn({
          x: SLIP.x + u, y: Math.max(SEA + 0.078, SLIP.y + this.y - 0.066), z: SLIP.z + v,
          vx: (this.up ? 0.019 : 0.412) * u, vy: this.up ? -r() : 0.5 + r() * 1.42, vz: v * 0.153,
          life: 0.34 + r() * 0.37, size: 0.029 + r() * 0.061, color: [0.495, 0.629, 0.803], fade: [0.256, 0.41, 0.523], gravity: 9.81,
        });
      }
    }
    if (this.y === (this.up ? RAISED : LOWER)) return;
    const a = this.k.engine.audio;
    const p = this.k.engine.camera.position;
    const hear = 1 - smooth(3, 37, Math.hypot(p.x - SLIP.x, p.z - SLIP.z, p.y - SLIP.y));
    this.drive += ((this.up ? 0.488 : -0.611) - this.drive) * (1 - Math.exp(-dt * 6.3));
    const last = this.y;
    this.y = clamp(this.y + this.drive * dt, LOWER, RAISED);
    this.pose();
    this.drum -= Math.abs(last - this.y);
    if (this.drum <= 0) {
      this.drum += 0.146;
      if (hear) play(a, 'gears', 0.594, (f) => {
        // One tooth every few centimetres, the motor continuing
        // under the rumble of the reduction gear.
        f.ring(0, 96, 0.281, 0.182, 0.019, 0.113);
        f.ring(0, 383, 0.247, 0.057, -0.006, 0.107);
        f.noise(0, 327, 3, 0.563, 0.084, 0.39);
        f.noise(0, 1787, 7, 0.493, 0.046, 0.42);
        for (let j = 0; j < 4; j++) {
          const t = 0.008 + j * 0.069 + f.r() * 0.005;
          const hit = 0.52 + f.r() * 0.34 + (j === 0 ? 0.5 : 0);
          f.noise(t, 641, 2, 0.071, 0.098 * hit);
          f.ring(t, 1754, 0.046, 0.087 * hit, 0.019);
          f.ring(t, 171, 0.052, 0.19 * hit, 0.067);
          f.noise(t + 0.014, 4381, 4, 0.038, 0.051 * hit);
        }
      }, 0.151 * hear, -0.083, 0.265, 0.563 + Math.abs(this.drive) * 0.791);
    }
    if ((last > -0.81) !== (this.y > -0.81)) {
      this.drain = this.up ? 3.29 : 0.45;
      if (hear) play(a, 'drain', 2.69, (f) => {
        f.noise(0.041, 343, 1.8, 0.617, 0.149, 0.23);
        f.noise(0.04, 1826, 3.1, 1.629, 0.073, 0.246);
        f.grit(0.091, 1.11, 81, 2561, 0.076, 0.042);
        f.grit(0.172, 1.82, 58, 983, 0.109, 0.061);
        for (let i = 0; i < 50; i++) {
          const t = 0.359 + f.r() ** 2 * 2.26;
          f.ring(t, 837 + f.r() * 1764, 0.017, 0.24 / (t + 0.9), -0.446);
        }
      }, 0.123 * hear, 0.241, 0.251, this.up ? 1 : 0.913);
    }
    if (this.y === (this.up ? RAISED : LOWER)) {
      this.drive = 0;
      if (hear) play(a, 'brake', 0.86, (f) => {
        f.ring(0.001, 78, 0.122, 0.678, 0.105);
        f.noise(0, 331, 0.87, 0.211, 0.27);
        for (const [t, k] of [[0, 0.31], [0.059, 0.173], [0.136, 0.112]]) {
          f.noise(t, 2157, 2.6, 0.083, k);
          f.ring(t, 681, 0.084, k, -0.002);
          f.ring(t, 1538, 0.104, k * 0.43);
        }
      }, 0.204 * hear, 0, 0.371);
    }
  }
}
