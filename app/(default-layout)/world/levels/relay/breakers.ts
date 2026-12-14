// Four ways on the east wall. The little lamps are on the load side,
// so a dark hut doesn't stop you seeing which way the mast is set.
import { Mesh, Vector3, type Texture, type DataTexture, type Group, type ShaderMaterial } from 'three';
import { Builder } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { fontAtlas } from '../../engine/font';
import { hash2, type RGB } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { makeTexture } from '../../engine/textures';
import { type Builders, DARK, GALV, INSIDE, ROOM, STEEL } from './station';
import { stamp } from './textures';

const [X, Y, Z] = INSIDE.breakers;
export const circuits = [
  ['lamp', 'Yard lamp', 'YARD'], ['hut', 'Hut', 'HUT'],
  ['mast', 'Mast lights', 'MAST'], ['signal', 'Roof lamp', 'ROOF'],
] as const;
type Way = typeof circuits[number][0];
export type Circuit = Record<Way, boolean>;
export const lever = (i: number) => new Vector3(X - 0.164, Y, Z + (i - 1.5) * 0.2);

export class Breakers {
  private levers: Mesh[] = [];
  private pilots: Mesh[] = [];
  private card: DataTexture;
  constructor(e: Engine, b: Builders, group: Group, paint: ShaderMaterial, white: Texture) {
    const ivory: RGB = [0.97, 0.94, 0.83], base: RGB = [0.29, 0.34, 0.34], tar: RGB = [0.13, 0.16, 0.17];
    const at = (u: number, h: number, d: number, mat = b.paint) => mat.reset().translate(X - d, Y + h, Z + u).rotateY(-Math.PI / 2);
    at(0, -0.33, -0.035).box(0.93, 0.695, 0.141, base, GALV);
    at(0, -0.307, 0.043).box(0.897, 0.647, 0.032, STEEL, GALV);
    at(0, -0.142, 0.053).box(0.823, 0.39, 0.042, DARK);
    at(0, -0.288, 0.056).box(0.81, 0.119, 0.042, tar);
    for (const u of [-0.42, 0.42]) for (const h of [-0.279, 0.308])
      at(u, h, 0.057).rotateX(Math.PI / 2).prism(0.013, 0.012, 0.012, 6, { color: DARK, capTop: true });
    const w = 144, h = 18;
    const labels = new Uint8Array(w * h), font = fontAtlas();
    const atlas = (font.image as {data: Uint8Array}).data;
    const lamp = psxMaterial(e.shared, { map: white, lit: false, tint: [1.43, 0.64, 0.212] });
    circuits.forEach(([, , name], i) => {
      const u = lever(i).z - Z;
      stamp(labels, w, atlas, name, 18 + i * 36 - name.length * 3, 5);
      // Armoured cable in a compression gland, then through a saddle under the roof.
      at(u, 0.351, -0.042).prism(0.047, 0.041, 0.062, 8, { color: DARK, colorTop: STEEL, capTop: true });
      at(u, 0.407, -0.042).prism(0.026, 0.026, ROOM.ceil - Y - 0.407, 7, { color: base });
      at(u, 0.677, -0.038).box(0.103, 0.028, 0.084, GALV);
      at(u, -0.129, 0.075).box(0.163, 0.277, 0.078, [0.55, 0.53, 0.48]);
      at(u, -0.118, 0.112).box(0.146, 0.24, 0.015, tar, GALV);
      for (const h of [-0.108, 0.104]) at(u - 0.059, h, 0.117).box(0.016, 0.008, 0.007, ivory);
      const moving = new Builder().rotateX(Math.PI / 2);
      moving.prism(0.019, 0.024, 0.124, 8, { color: GALV });
      moving.translate(0, 0.113, 0).box(0.125, 0.043, 0.042, ivory, [1.08, 1.02, 0.94]);
      const grip = new Mesh(moving.build(), paint);
      grip.position.set(X - 0.105, Y, Z + u);
      grip.rotation.order = 'YXZ';
      grip.rotation.y = -Math.PI / 2;
      this.levers.push(grip);
      at(u, 0.193, 0.07).rotateX(Math.PI / 2).prism(0.039, 0.036, 0.027, 9, { color: tar, colorTop: [0.49, 0.18, 0.08], capTop: true });
      const lens = at(u, 0.193, 0.098, new Builder()).rotateX(Math.PI / 2).prism(0.022, 0.019, 0.009, 9, { color: ivory, capTop: true });
      const pilot = new Mesh(lens.build(), lamp);
      this.pilots.push(pilot);
      group.add(grip, pilot);
    });
    font.dispose();
    this.card = makeTexture(w, h, (x, y) => {
      if (x % 36 <= 1 || x % 36 >= 35 || labels[(h - 1 - y) * w + x]) return [0.11, 0.137, 0.136];
      const age = 0.59 + hash2(x, y, 51) * 0.14;
      return [age, age * 0.95, age * 0.78];
    }, false);
    const label = at(0, -0.279, 0.08, new Builder());
    label.quad([-0.4, 0, 0], [0.4, 0, 0], [0.4, 0.1, 0], [-0.4, 0.1, 0], [0, 0, 1, 1]);
    group.add(new Mesh(label.build(), psxMaterial(e.shared, { map: this.card })));
  }

  update(dt: number, power: Circuit) {
    this.levers.forEach((grip, i) => {
      const on = power[circuits[i][0]];
      const k = 1 - Math.exp(-dt * 48);
      grip.rotation.x += k * ((on ? -0.68 : 0.68) - grip.rotation.x);
      this.pilots[i].visible = on;
    });
  }

  dispose() { this.card.dispose(); }
}
