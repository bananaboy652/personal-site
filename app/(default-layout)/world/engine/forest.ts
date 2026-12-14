// Keep the characteristic gaps between the boughs out to the snowline.
// Far trees cost twelve triangles apiece. Only the few nearest the eye
// are drawn limb by limb. Where they were planted never changes.
import { Color, type Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { type RGB, clamp } from './math';
import { type Uniforms, psxMaterial } from './shaders';
import { type Charts, skyline, spruce } from './spruce';
import { Stand } from './visibility';
import type { Textures } from './textures';

interface Tree {
  x: number;
  y: number;
  z: number;
  h: number;
  w: number;
  rot: number;
  tint: RGB;
}

const CAP = 42;
const up = new Vector3(0, 1, 0);
const blank = new Matrix4().makeScale(0, 0, 0);

export class Forest {
  private far: InstancedMesh;
  private wood: InstancedMesh;
  private needles: InstancedMesh;
  private bases: Matrix4[];
  private sizes: number[];
  private near = new Set<number>();
  private last = new Vector3(-1e6, -1e6, -1e6);
  private tint = new Color();

  constructor(root: Group, shared: Uniforms, tex: Textures, ink: Charts, private trees: Tree[]) {
    const twig = spruce();
    const wind: RGB = [0.14, 0.92, 1];
    const leaf = (map: Charts['tree']) => psxMaterial(shared, {
      map, vertexColors: true, cut: true, twoSided: true, wind, texFade: [456, 1260],
    });
    this.far = new InstancedMesh(skyline(), leaf(ink.tree), trees.length);
    this.wood = new InstancedMesh(twig.trunk, psxMaterial(shared, { map: tex.bark, vertexColors: true, wind }), CAP);
    this.needles = new InstancedMesh(twig.limbs, leaf(ink.twig), CAP);
    this.wood.count = this.needles.count = 0;
    const p = new Vector3(), q = new Quaternion(), s = new Vector3();
    this.bases = trees.map((t, i) => {
      const w = t.h * t.w;
      const m = new Matrix4().compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.rot), s.set(w, t.h, w));
      this.far.setMatrixAt(i, m);
      this.far.setColorAt(i, this.tint.setRGB(...t.tint));
      return m;
    });
    this.sizes = trees.map((t) => clamp(0.53 + t.h * 0.035, 0.84, 1.35) ** 2);
    for (const mesh of [this.far, this.wood, this.needles]) {
      root.add(new Stand(mesh));
    }
  }

  update(eye: Vector3) {
    if (this.last.distanceToSquared(eye) < 6.25) return;
    this.last.copy(eye);
    const list: { i: number; d: number }[] = [];
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      const x = t.x - eye.x, z = t.z - eye.z;
      if (Math.abs(x) > 91 || Math.abs(z) > 91) continue;
      const y = t.y + 0.45 * t.h - eye.y;
      // A small overlap on the way back out avoids switching ripples
      // from footsteps right on the boundary.
      const d = (x * x + y * y + z * z) / this.sizes[i] * (this.near.has(i) ? 0.84 : 1);
      if (d < 55 * 55) list.push({ i, d });
    }
    list.sort((a, b) => a.d - b.d);
    list.length = Math.min(CAP, list.length);
    if (list.length === this.near.size && list.every(({ i }) => this.near.has(i))) return;
    this.near.forEach((i) => this.far.setMatrixAt(i, this.bases[i]));
    this.near.clear();
    list.forEach(({ i }, slot) => {
      this.near.add(i);
      this.far.setMatrixAt(i, blank);
      this.wood.setMatrixAt(slot, this.bases[i]);
      this.needles.setMatrixAt(slot, this.bases[i]);
      this.needles.setColorAt(slot, this.tint.setRGB(...this.trees[i].tint));
    });
    this.wood.count = this.needles.count = list.length;
    for (const mesh of [this.far, this.wood, this.needles]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (mesh !== this.far) mesh.boundingSphere = null;
    }
  }
}
