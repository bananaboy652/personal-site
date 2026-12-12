// Short, soft footprints under moving machines. The grid follows the road,
// so a shadow can roll over a crest but can't bridge a gap or climb a wall.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three';
import type { Engine } from './engine';
import { clamp, rad, smooth } from './math';

const SIDE = 5;
const COUNT = SIDE * SIDE;

export class Contact {
  private pos = new BufferAttribute(new Float32Array(COUNT * 3 * 3), 3).setUsage(DynamicDrawUsage);
  private col = new BufferAttribute(new Uint8Array(COUNT * 3 * 4), 4, true).setUsage(DynamicDrawUsage);
  private mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  }));

  constructor(private e: Engine) {
    const indices: number[] = [];
    for (let i = 0; i < 3; i++) for (let z = 0; z < SIDE - 1; z++) for (let x = 0; x < SIDE - 1; x++) {
      const a = i * COUNT + z * SIDE + x;
      indices.push(a, a + SIDE, a + 1, a + 1, a + SIDE, a + SIDE + 1);
    }
    const g = this.mesh.geometry;
    g.setIndex(indices);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = this.mesh.visible = false;
    e.scene.add(this.mesh);
  }

  update() {
    const { level, camera, exploring } = this.e;
    const walk = level?.walk;
    this.mesh.visible = false;
    if (!exploring || !walk?.vehicles) return;
    let count = 0;
    for (const v of walk.vehicles) {
      if (count >= 3 || v.o.kind === 'boat' || !v.o.object.visible || v.over) continue;
      const d = Math.hypot(camera.position.x - v.x, camera.position.y - v.y, camera.position.z - v.z);
      if (d > 52) continue;
      const plane = v.o.kind === 'plane';
      const base = walk.solid.floor(v.x, v.z, v.y + 0.4);
      const drop = v.y - base;
      if (drop > (plane ? 7 : 2.4) || base < (walk.water ?? -Infinity)) continue;
      const density = smooth(52, 28, d) * smooth(plane ? 7 : 2.4, plane ? 1 : 0, drop);
      const cs = Math.cos(rad(v.heading)), sn = Math.sin(rad(v.heading));
      const width = plane ? 3.2 : v.o.half[0] * 1.56;
      const length = plane ? 3.5 : v.o.half[1] * 1.37;
      for (let j = 0; j < COUNT; j++) {
        const a = (j % SIDE) / 2 - 1, b = Math.floor(j / SIDE) / 2 - 1;
        const x = v.x + a * width * cs - b * length * sn;
        const z = v.z + a * width * sn + b * length * cs;
        const y = walk.solid.floor(x, z, base + 1.1);
        const m = count * COUNT + j;
        const stable = Math.abs(y - base) < 1;
        this.pos.setXYZ(m, x, (stable ? y : base - 0.5) + 0.033, z);
        const alpha = clamp(1 - Math.hypot(a, b) ** 2) * (plane ? 0.5 : 0.78);
        this.col.setXYZW(m, 0.035, 0.04, 0.08, stable ? alpha * density : 0);
      }
      count++;
    }
    if (count === 0) return;
    this.mesh.geometry.setDrawRange(0, count * (SIDE - 1) ** 2 * 6);
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
