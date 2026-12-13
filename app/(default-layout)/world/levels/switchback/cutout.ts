// The two feeds that come down the lighting column. The canopy
// and the two street lights are on one, the vending machine on
// the other. The truck is on its own battery.
import { Group, Mesh, type Texture, Vector3 } from 'three';
import { Builder } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { play } from '../../engine/foley';
import { hearing } from '../../engine/hearing';
import { type RGB } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { Frame } from './make';

const GRIME: RGB = [0.23, 0.25, 0.238];
const STEEL: RGB = [0.56, 0.591, 0.623];
const ENAMEL: RGB = [0.74, 0.796, 0.758];
const IVORY: RGB = [0.965, 0.95, 0.84];
const BAKELITE: RGB = [0.103, 0.114, 0.148];
const AMBER: RGB = [1.17, 0.628, 0.212];

export class Cutout {
  private handles: Group[] = [];
  private indicators: Mesh[] = [];
  private f: Frame;

  constructor(private e: Engine, root: Group, b: Builder, coat: Texture, x: number, y: number, z: number, yaw: number) {
    const f = this.f = new Frame(x, y, z, yaw);
    const at = (a: number, h: number, d: number) => f.at(b).translate(a, h, d);
    at(0, 0.864, 0.199).box(0.657, 0.839, 0.244, GRIME, STEEL);
    at(0, 0.886, 0.296).box(0.597, 0.795, 0.082, GRIME, ENAMEL);
    at(0, 1.704, 0.219).rotateX(0.046).box(0.693, 0.068, 0.369, GRIME, ENAMEL);
    for (const h of [1.01, 1.531]) at(-0.299, h, 0.322).box(0.041, 0.117, 0.049, GRIME, STEEL);
    for (const h of [0.23, 0.639, 2.23, 3.436, 4.97, 6.151]) at(0, h, 0.127).box(0.237, 0.029, 0.135, GRIME);
    for (const s of [-1, 1]) {
      // Service entrance at the crossarm, drops to the enclosure,
      // gland and armoured conduit down into the bank.
      at(s * 0.042, 1.758, 0.163).prism(0.019, 0.019, 5.997, 6, { color: GRIME, colorTop: STEEL });
      at(s * 0.042, 7.679, 0.164).box(0.065, 0.106, 0.263, GRIME);
      at(s * 0.084, -0.18, 0.182).prism(0.026, 0.026, 1.125, 7, { color: GRIME, colorTop: STEEL });
      at(s * 0.084, 0.785, 0.182).prism(0.036, 0.036, 0.112, 6, { color: GRIME, colorTop: STEEL });
      const u = s * 0.126;
      at(u, 1.023, 0.338).box(0.191, 0.546, 0.059, GRIME, STEEL);
      at(u, 1.036, 0.367).box(0.159, 0.516, 0.042, STEEL, IVORY);
      at(u, 1.145, 0.409).box(0.106, 0.241, 0.014, BAKELITE);
      at(u, 1.414, 0.411).rotateX(Math.PI / 2).prism(0.033, 0.026, 0.022, 8, { color: BAKELITE, capTop: true });
      for (const h of [1.082, 1.501]) at(u, h, 0.408).box(0.031, 0.009, 0.014, GRIME);
      for (const h of [0.93, 1.637]) at(s * 0.228, h, 0.338).box(0.024, 0.024, 0.014, GRIME);
      const group = new Group();
      const p = f.pt(u, 1.265, 0.425);
      group.position.set(p.x, p.y, p.z);
      group.rotation.order = 'YXZ';
      group.rotation.y = yaw;
      const handle = new Builder();
      handle.translate(0, -0.021, 0.049).box(0.068, 0.042, 0.134, BAKELITE);
      handle.reset().translate(0, -0.028, 0.115).box(0.123, 0.057, 0.058, GRIME, BAKELITE);
      handle.reset().translate(0, -0.008, 0.146).box(0.071, 0.017, 0.006, IVORY);
      group.add(new Mesh(handle.build(), psxMaterial(e.shared, { map: coat, vertexColors: true })));
      this.handles.push(group);
      const pilot = new Builder();
      f.at(pilot).translate(u, 1.414, 0.432).rotateX(Math.PI / 2).prism(0.021, 0.019, 0.006, 8, { color: AMBER, capTop: true });
      const glow = new Mesh(pilot.build(), psxMaterial(e.shared, { map: coat, lit: false, vertexColors: true }));
      this.indicators.push(glow);
      root.add(group, glow);
    }
  }

  control(i: number, label: string, use: () => void): Interactable {
    const p = this.f.pt(i ? 0.126 : -0.126, 1.266, 0.502);
    const center = new Vector3(p.x, p.y, p.z);
    return {
      id: i ? 'kiosk-switch' : 'street-switch', label, center, radius: 0.202, reach: 2.82, walkOnly: true, marker: false,
      onClick: () => {
        const h = hearing(this.e.camera, center, 3.4);
        play(this.e.audio, 'cutout', 0.386, (m) => {
          for (const a of [0, 0.036]) {
            m.ring(a, 381, 0.032, 0.41, 0.1);
            m.noise(a, 842, 2.1, 0.041, 0.613);
            m.noise(a + 0.004, 2938, 1.2, 0.021, 0.268);
          }
          m.ring(0.04, 153, 0.044, 0.74, 0.148);
          m.grit(0.041, 0.105, 10, 1843, 0.382);
        }, 0.211 * h.gain, h.pan, 0.201);
        use();
      },
    };
  }

  set(i: number, on: boolean) {
    this.handles[i].rotation.x = on ? -0.752 : 0.752;
    this.indicators[i].visible = on;
  }
}
