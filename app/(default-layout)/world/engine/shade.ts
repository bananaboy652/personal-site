// A single channel of shade on the ground, in world metres. Broad
// underneath a tree, dense immediately around the trunk. Buildings,
// isolated rocks and bridge footings can print into the same sheet.
// One lookup on the land, irrespective of how many things stand on it.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, UnsignedByteType, Vector4 } from 'three';
import { clamp } from './math';

export class Shade {
  readonly tex: DataTexture;
  readonly uv: Vector4;
  private data: Uint8Array;
  constructor(private left: number, private back: number, private width: number, private height: number, private scale = 2) {
    this.width *= scale;
    this.height *= scale;
    this.uv = new Vector4(scale / this.width, scale / this.height, -left * scale / this.width, -back * scale / this.height);
    this.data = new Uint8Array(this.width * this.height);
    this.tex = new DataTexture(this.data, this.width, this.height, RedFormat, UnsignedByteType);
    this.tex.magFilter = LinearFilter;
    this.tex.minFilter = LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true;
    this.tex.needsUpdate = true;
  }
  press(x: number, z: number, rx: number, rz: number, strength: number, turn = 0) {
    x = (x - this.left) * this.scale - 0.5;
    z = (z - this.back) * this.scale - 0.5;
    rx *= this.scale;
    rz *= this.scale;
    const reach = Math.max(rx, rz);
    const c = Math.cos(turn), s = Math.sin(turn);
    const lastX = Math.min(Math.floor(x + reach), this.width - 2);
    const lastZ = Math.min(Math.floor(z + reach), this.height - 2);
    for (let j = Math.max(1, Math.ceil(z - reach)); j <= lastZ; j++) {
      for (let i = Math.max(1, Math.ceil(x - reach)); i <= lastX; i++) {
        const dx = i - x, dz = j - z;
        const u = (dx * c - dz * s) / rx;
        const v = (dz * c + dx * s) / rz;
        const d = 1 - u * u - v * v;
        if (d <= 0) continue;
        const index = j * this.width + i;
        const was = this.data[index];
        this.data[index] = Math.min(210, was + (255 - was) * d * d * strength);
      }
    }
  }
  tree(x: number, z: number, w: number) {
    this.press(x - w * 0.08, z + w * 0.046, 0.31 * w, 0.443 * w, 0.38, -0.49);
    const foot = clamp(0.102 * w, 0.74, 2.03);
    this.press(x, z, foot, foot, 0.65);
  }
  dispose() {
    this.tex.dispose();
  }
}
