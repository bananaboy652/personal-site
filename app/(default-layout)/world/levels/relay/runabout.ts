// No 7's little two-seater. The frame is only 1.44 m across. The rear
// engine sits under a short tipping bed. The well in front of the seats is
// open right down to the skid plate, clear of both pedals and boots.
import { Group, Mesh, type ShaderMaterial, type Texture } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { SPAN, lettering, tuner } from '../../engine/dials';
import type { Engine } from '../../engine/engine';
import { type RGB, TAU, clamp } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Vehicle } from '../../engine/vehicle';
import { type Builders, GALV, STEEL, panel, strut } from './station';
import { SIGN } from './textures';

const SEAT = 0.72;
export const EYE: V3 = [-0.28, SEAT + 0.63, 0.1];
export const WHEEL: V3 = [-0.28, 1.08, -0.28];

const BLACK: RGB = [0.104, 0.099, 0.115];
const TREAD: RGB = [0.194, 0.185, 0.18];
const GREY: RGB = [0.24, 0.241, 0.262];
const RAIL: RGB = [0.37, 0.344, 0.312];
const BODY: RGB = [0.841, 0.549, 0.149];
const LIP: RGB = [0.98, 0.732, 0.295];
const LEATHER: RGB = [0.231, 0.246, 0.27];
const HALF = Math.PI / 2;
const AXLE = 0.768;
const TRACK = 0.612;

// Each tyre turns about x through its own centre. The cleats cross
// the crown on a slant, with the bosses proud of the sidewall.
function tyre(side: number) {
  const b = new Builder();
  b.translate(-side * 0.106, 0, 0).rotateZ(-side * HALF)
    .prism(0.275, 0.275, 0.195, 14, { color: BLACK, colorTop: TREAD, capBottom: true });
  b.translate(0, 0.194, 0).prism(0.276, 0.242, 0.022, 14, { color: TREAD, colorTop: BLACK, capTop: true });
  b.translate(0, 0.021, 0).prism(0.158, 0.14, 0.009, 12, { color: STEEL, capTop: true });
  b.translate(0, 0.009, 0).prism(0.122, 0.102, 0.004, 12, { color: GREY, capTop: true });
  b.translate(0, 0.004, 0).prism(0.051, 0.039, 0.027, 8, { color: STEEL, capTop: true });
  for (let i = 0; i < 4; i++) {
    b.push().rotateY(i * HALF).translate(0.073, 0, 0).box(0.021, 0.018, 0.023, GALV).pop();
  }
  for (let j = 0; j < 14; j++) {
    b.push().rotateY(j * TAU / 14).translate(0.271, -0.126, 0).rotateX(-0.29).translate(0, -0.103, 0)
      .box(0.026, 0.213, 0.062, GREY, TREAD).pop();
  }
  return b.build();
}

function chassis(b: Builders) {
  const p = b.paint.reset(), f = b.felt.reset();
  // Lower cradle, drop pan and fuel tank under the seats.
  p.push().translate(0, 0.25, 0).box(0.68, 0.173, 2.19, BLACK, GREY).pop();
  p.push().translate(0, 0.22, -0.33).box(1.1, 0.05, 0.62, GREY, BLACK).pop();
  p.push().translate(0, 0.29, 0.105).box(1.1, 0.291, 0.532, GREY).pop();
  p.push().translate(0, 0.41, 0.79).box(0.786, 0.25, 0.66, RAIL, BLACK).pop();
  for (const d of [-1, 1]) {
    p.push().translate(d * 0.529, 0.242, -0.172).box(0.088, 0.133, 1.02, BLACK, GREY).pop();
    p.push().translate(d * 0.61, 0.208, -0.06).box(0.149, 0.05, 0.622, RAIL, STEEL).pop();
    p.push().translate(d * 0.552, 0.414, 0.078).box(0.045, 0.189, 0.52, BODY, LIP).pop();
    // Seats with an inset back pad and yellow piping.
    const s = d * 0.28;
    f.push().translate(s, SEAT - 0.14, 0.041).box(0.459, 0.136, 0.451, BLACK, LEATHER).pop();
    f.push().translate(s, SEAT - 0.021, 0.028).box(0.38, 0.021, 0.419, LEATHER, GREY).pop();
    f.push().translate(s, SEAT - 0.03, 0.258).rotateX(0.135)
      .box(0.421, 0.47, 0.092, BLACK, LEATHER)
      .translate(0, 0.139, -0.042).box(0.367, 0.278, 0.037, LEATHER, RAIL)
      .translate(0, 0.242, -0.017).box(0.366, 0.014, 0.008, LIP).pop();
    // Front pillars rake back. Keep the rear bow high for the ears.
    const x = d * 0.554;
    strut(p, [x, 0.49, 0.346], [x, 1.794, 0.346], 0.05, GREY);
    strut(p, [x, 0.366, -0.451], [x, 0.858, -0.552], 0.046, GREY);
    strut(p, [x, 0.842, -0.552], [x, 1.687, -0.351], 0.044, GREY);
    strut(p, [x, 1.687, -0.351], [x, 1.794, 0.346], 0.044, GREY);
    strut(p, [x, 1.587, 0.346], [x, 1.754, 0.173], 0.039, GREY);
    strut(p, [x, 1.749, 0.355], [x, 0.869, 0.863], 0.042, RAIL);
    // Drop tube at the side of the seat.
    strut(p, [x, 0.835, 0.34], [x, 0.839, -0.026], 0.038, RAIL);
    strut(p, [x, 0.839, -0.026], [x, 0.575, -0.173], 0.035, RAIL);
    strut(p, [x, 0.575, -0.173], [x, 0.575, -0.495], 0.037, RAIL);
    p.push().translate(x, 0.74, -0.475).box(0.064, 0.195, 0.133, GREY).pop();
    // Leave room above the tyre for 16 cm of bump travel.
    for (const z of [-AXLE, AXLE]) {
      p.push().translate(d * 0.579, 0.75, z).box(0.304, 0.053, 0.57, BLACK, RAIL).pop();
      for (const end of [-1, 1]) {
        const x = d * 0.579;
        strut(p, [x, 0.773, z + end * 0.267], [x, 0.591, z + end * 0.382], 0.294, GREY, 0.045);
      }
      f.push().translate(d * 0.609, 0.205, z + 0.379).rotateX(-0.06).box(0.249, 0.403, 0.019, BLACK).pop();
    }
  }
  for (const [y, z] of [[1.794, 0.346], [1.687, -0.351], [1.18, 0.354]]) {
    p.push().translate(0, y - 0.019, z).box(1.146, 0.044, 0.044, GREY, RAIL).pop();
  }
  p.push().translate(0, 1.603, -0.351).rotateX(0.23).box(1.087, 0.089, 0.025, BODY, LIP).pop();
  // Rolled edges on the nose. Recess the radiator screen.
  p.push().translate(0, 0.407, -0.791).box(0.825, 0.412, 0.639, BODY, LIP).pop();
  p.push().translate(0, 0.802, -0.815).rotateX(-0.149).box(0.91, 0.065, 0.608, BODY, LIP).pop();
  p.push().translate(0, 0.447, -1.12).box(0.426, 0.274, 0.04, BLACK).pop();
  p.push().translate(0, 0.32, -1.134).box(0.873, 0.112, 0.105, GREY, RAIL).pop();
  for (let i = 0; i < 5; i++) {
    p.push().translate(0, 0.468 + 0.049 * i, -1.143).rotateX(-0.37).box(0.392, 0.016, 0.032, GREY, RAIL).pop();
  }
  p.push().translate(0, 0.729, -0.5).box(1.063, 0.207, 0.165, GREY, RAIL).pop();
  // Hinged load bed. The centre between the mudguards is lower,
  // with a drain and a pair of rails to strap the test boxes to.
  p.push().translate(0, 0.663, 0.769).box(0.866, 0.067, 0.782, BODY, RAIL).pop();
  p.push().translate(0, 0.567, 1.129).box(0.847, 0.341, 0.07, BODY, LIP).pop();
  p.push().translate(0, 0.888, 1.132).box(0.862, 0.025, 0.079, RAIL).pop();
  p.push().translate(0, 0.264, 1.134).box(0.861, 0.102, 0.083, GREY, RAIL).pop();
  p.push().translate(0, 0.428, 1.135).box(0.682, 0.134, 0.057, BLACK, GREY).pop();
  for (const d of [-1, 1]) {
    const x = d * 0.613;
    p.push().translate(x, 0.797, AXLE).box(0.178, 0.049, 0.672, BODY, LIP).pop();
    p.push().translate(x, 0.786, -AXLE).box(0.231, 0.038, 0.533, BODY, LIP).pop();
    p.push().translate(d * 0.433, 0.671, 0.75).box(0.06, 0.206, 0.752, BODY, LIP).pop();
    p.push().translate(d * 0.433, 0.856, 0.75).box(0.088, 0.044, 0.781, RAIL).pop();
    p.push().translate(d * 0.472, 0.625, 1.106).box(0.18, 0.17, 0.104, BLACK, GREY).pop();
    p.push().translate(d * 0.472, 0.644, 1.164).box(0.138, 0.087, 0.019, [0.73, 0.066, 0.05]).pop();
    p.push().translate(d * 0.472, 0.737, 1.164).box(0.138, 0.043, 0.02, LIP).pop();
    p.push().translate(d * 0.332, 0.505, -1.139).box(0.206, 0.214, 0.076, GREY, RAIL).pop();
    p.push().translate(d * 0.332, 0.622, -1.175).rotateX(-HALF)
      .prism(0.092, 0.084, 0.023, 10, { color: GALV, capTop: true }).pop();
  }
  p.push().translate(-0.151, 0.583, 1.167).box(0.306, 0.244, 0.01, BLACK).pop();
  panel(b.sign.reset().translate(-0.151, 0.592, 1.175), 0.289, 0.22, SIGN.door);
}

function fittings() {
  const p = new Builder();
  const pipe: RGB = [0.482, 0.43, 0.332];
  for (const d of [-1, 1]) {
    const x = d * 0.34;
    // Tilt latches, hinge and reflectors on each end of the tailgate.
    p.reset().translate(x, 0.772, 1.174).box(0.084, 0.112, 0.021, GREY);
    p.reset().translate(x, 0.799, 1.191).box(0.046, 0.068, 0.012, STEEL);
    p.reset().translate(x, 0.542, 1.162).box(0.127, 0.049, 0.054, RAIL);
    p.reset().translate(d * 0.41, 0.286, 1.182).box(0.051, 0.041, 0.017, [0.729, 0.138, 0.047]);
    // Bull bar returns to the two front corners of the skid plate.
    p.reset();
    strut(p, [x, 0.315, -1.138], [x, 0.46, -1.253], 0.031, RAIL);
    strut(p, [x, 0.46, -1.253], [x, 0.762, -1.21], 0.031, RAIL);
    p.reset().translate(d * 0.501, 0.721, -1.102).box(0.092, 0.052, 0.028, LIP);
    strut(p.reset(), [d * 0.226, 0.803, -1.096], [d * 0.226, 0.873, -0.587], 0.026, RAIL);
    p.reset().translate(d * 0.561, 0.305, 0.366).box(0.072, 0.8, 0.069, GREY);
    for (let j = 0; j < 7; j++) {
      p.reset().translate(d * 0.623, 0.254, 0.217 - 0.089 * j).box(0.108, 0.009, 0.025, BLACK);
    }
    // A sleeve for the map on the inside of the grab rail.
    p.reset().translate(d * 0.526, 0.631, 0.11).box(0.051, 0.217, 0.245, GREY, RAIL);
  }
  p.reset().translate(0, 0.742, -1.21).box(0.706, 0.029, 0.034, RAIL);
  p.reset().translate(0, 0.455, -1.253).box(0.706, 0.029, 0.034, RAIL);
  // Silencer, towing eye and a small receiver for the drawbar.
  p.reset().translate(0.271, 0.43, 0.771).rotateX(HALF)
    .prism(0.093, 0.096, 0.36, 9, { color: pipe, capTop: true })
    .translate(0.01, 0.36, 0.013).prism(0.027, 0.027, 0.107, 7, { color: RAIL })
    .translate(0, 0.101, 0).prism(0.022, 0.022, 0.002, 7, { color: BLACK, capTop: true });
  p.reset().translate(0, 0.262, 1.188).box(0.092, 0.057, 0.19, GREY);
  p.reset().translate(0, 0.31, 1.242).prism(0.023, 0.029, 0.06, 7, { color: GALV, capTop: true });
  // Tool roll and the receiver's survey case in the bed.
  p.reset().translate(0.222, 0.738, 0.774).box(0.3, 0.242, 0.534, GREY, RAIL);
  p.reset().translate(0.222, 0.96, 0.774).box(0.317, 0.037, 0.556, STEEL, GALV);
  p.reset().translate(0.222, 0.991, 0.774).box(0.037, 0.021, 0.221, BLACK);
  p.reset().translate(-0.338, 0.789, 0.936).rotateZ(-HALF).prism(0.079, 0.094, 0.388, 9,
    { color: [0.294, 0.263, 0.191], colorTop: [0.4, 0.393, 0.294], capBottom: true, capTop: true });
  for (const z of [0.597, 0.947]) {
    p.reset().translate(0.222, 0.729, z).box(0.329, 0.28, 0.031, BLACK);
    p.reset().translate(0.064, 0.889, z).box(0.023, 0.049, 0.055, GALV);
  }
  for (const x of [-0.29, -0.017]) {
    p.reset().translate(x, 0.789, 0.936).rotateZ(-HALF).prism(0.095, 0.095, 0.029, 9, { color: GREY });
  }
  // Whip aerial and its sprung foot.
  p.reset().translate(0.541, 1.791, 0.351).prism(0.028, 0.019, 0.088, 6, { color: GREY });
  strut(p.reset(), [0.541, 1.835, 0.351], [0.53, 2.267, 0.431], 0.009, STEEL);
  // Dash, rubber gaiter, pedals and a grab handle.
  p.reset().translate(0.032, 0.264, -0.072).box(0.099, 0.354, 0.21, GREY);
  p.reset().translate(0.032, 0.55, -0.072).prism(0.042, 0.009, 0.206, 7, { color: BLACK });
  p.translate(0, 0.217, 0).blob(0.029, { detail: 0, color: LEATHER });
  for (const x of [-0.33, -0.223]) p.reset().translate(x, 0.304, -0.51).rotateX(-0.368).box(0.082, 0.134, 0.026, BLACK);
  for (const x of [0.138, 0.436]) p.reset().translate(x, 0.833, -0.39).box(0.018, 0.021, 0.081, RAIL);
  p.reset().translate(0.287, 0.831, -0.35).box(0.339, 0.029, 0.023, BLACK);
  const [wx, wy, wz] = WHEEL;
  strut(p.reset(), [wx, wy - 0.261, wz - 0.328], [wx, wy, wz], 0.048, GREY);
  return p;
}

// Let the lower wishbones rise and fall with the hub centres.
// The joints above sit inside the body and the hub.
function wishbone(d: number) {
  const b = new Builder();
  for (const z of [-0.138, 0.138]) strut(b, [0, 0, z], [d * 0.361, 0, 0], 0.045, GREY);
  strut(b, [0, 0.086, 0], [d * 0.361, 0.086, 0], 0.053, RAIL);
  return b.build();
}

export class Runabout {
  readonly wheels: Mesh[] = [];
  private arms: Mesh[] = [];
  private close = new Group();
  private handle = new Group();
  private needle: Mesh;
  private lamps: Mesh;
  private rear: Mesh;
  private channels: Mesh[] = [];
  private face = lettering([6], 10);

  constructor(private e: Engine, group: Group, b: Builders, paint: ShaderMaterial, white: Texture) {
    chassis(b);
    const gear = this.close;
    group.add(gear);
    const flat = psxMaterial(e.shared, { map: white, lit: false, vertexColors: true });
    const tread = [tyre(-1), tyre(1)];
    const pair = [wishbone(-1), wishbone(1)];
    for (const z of [-AXLE, AXLE]) for (let i = 0; i < 2; i++) {
      const d = 2 * i - 1;
      const wheel = new Mesh(tread[i], paint);
      wheel.position.set(d * TRACK, 0.3, z);
      this.wheels.push(wheel);
      // The large wheels still belong to the silhouette at a distance.
      group.add(wheel);
      const arm = new Mesh(pair[i], paint);
      arm.position.set(d * 0.197, 0.259, z);
      this.arms.push(arm);
      gear.add(arm);
    }
    const trim = fittings(), lamps = new Builder(), rear = new Builder();
    for (const d of [-1, 1]) {
      lamps.reset().translate(d * 0.332, 0.622, -1.198).rotateX(-HALF).prism(0.078, 0.066, 0.01, 10,
        { color: LIP, colorTop: [1.5, 1.39, 1.22], capTop: true });
      rear.reset().translate(d * 0.472, 0.65, 1.176).box(0.127, 0.072, 0.009, [0.95, 0.149, 0.098]);
    }
    this.lamps = new Mesh(lamps.build(), flat);
    this.rear = new Mesh(rear.build(), psxMaterial(e.shared, { map: white, vertexColors: true, lit: false }));
    group.add(this.lamps, this.rear);

    this.handle.position.set(...WHEEL);
    this.handle.rotation.x = -0.67;
    const rim = new Builder().rotateZ(Math.PI).helm(0.16, BLACK, 0.023);
    rim.reset().translate(0, 0.15, 0).box(0.012, 0.025, 0.026, LIP);
    this.handle.add(new Mesh(rim.build(), paint));
    gear.add(this.handle);

    const cluster = new Group();
    cluster.position.set(-0.28, 1.02, -0.503);
    cluster.rotation.x = -0.42;
    gear.add(cluster);
    trim.reset().translate(-0.28, 1.02, -0.503).rotateX(-0.42).translate(0, -0.122, -0.066).box(0.214, 0.208, 0.121, GREY, BLACK);
    trim.translate(0, 0.203, 0.005).box(0.231, 0.015, 0.167, BLACK, GREY);
    const dial = new Builder().translate(0, -0.077, 0);
    dial.quad([-0.077, 0, 0], [0.077, 0, 0], [0.077, 0.154, 0], [-0.077, 0.154, 0]);
    const hand = new Builder().translate(0, -0.012, 0.006).box(0.005, 0.078, 0.002, LIP, [1, 0.297, 0.083]);
    hand.reset().translate(0, -0.007, 0.01).box(0.012, 0.014, 0.002, GREY);
    this.needle = new Mesh(hand.build(), flat);
    cluster.add(new Mesh(dial.build(), psxMaterial(e.shared, { map: this.face, lit: false })), this.needle);
    trim.reset().translate(0.011, 0.904, -0.485).rotateX(-0.36)
      .box(0.196, 0.099, 0.104, GREY, BLACK).translate(0, 0.018, 0.053).box(0.152, 0.061, 0.006, BLACK);
    for (const x of [-0.058, 0.058]) trim.push().translate(x, 0.03, 0.005).rotateX(HALF).prism(0.015, 0.017, 0.017, 8,
      { color: RAIL, capTop: true }).pop();
    for (const channel of ['886', '962']) {
      const bits = new Builder().translate(0.011, 0.904, -0.485).rotateX(-0.36).translate(-0.024, 0.047, 0.062).scale(1.49);
      tuner(bits, channel);
      const mesh = new Mesh(bits.build(), flat);
      gear.add(mesh);
      this.channels.push(mesh);
    }
    gear.add(new Mesh(trim.build(), paint));
  }

  update(v: Vehicle, dt: number) {
    this.lamps.visible = this.rear.visible = v.occupied;
    (this.rear.material as ShaderMaterial).uniforms.uTint.value.setScalar(v.stopLight ? 1.72 : 0.44);
    const cam = this.e.camera.position;
    this.close.visible = cam.distanceToSquared(v.o.object.position) < 62 ** 2;
    if (!this.close.visible) return;
    for (let i = 0; i < 4; i++) {
      const rise = v.wheels[i].travel / 0.361;
      this.arms[i].rotation.z = Math.atan(i % 2 ? rise : -rise);
      this.arms[i].scale.x = Math.sqrt(1 + rise * rise);
    }
    // Share the driver’s reach and lag (Figure).
    this.handle.rotation.z += (-v.steer - this.handle.rotation.z) * (1 - Math.exp(-8 * dt));
    const kph = 3.6 * (Math.abs(v.speed) + v.spin);
    this.needle.rotation.z = SPAN * (1 - 2 * clamp(kph / 60));
    const a = this.e.audio;
    const station = v.occupied && a.enabled && a.inCar ? a.station : 0;
    this.channels[0].visible = station === 1;
    this.channels[1].visible = station === 2;
  }

  dispose() {
    this.face.dispose();
  }
}
