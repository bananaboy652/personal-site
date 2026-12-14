// One soft contact under the airframe. Fit the receiving plane at the
// two main wheels and the tail skid. The sea has its own reflection.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { TAU, rad, smooth } from './math';
import type { Solid } from './solid';

export class Shadow {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(parent: Object3D, skis: boolean) {
    const geo = new BufferGeometry(), pos: number[] = [], rgba: number[] = [];
    const oval = (x: number, z: number, w: number, l: number, density: number) => {
      for (let j = 0; j < 16; j++) {
        const a = j * TAU / 16, b = (j + 1) * TAU / 16;
        pos.push(x, 0, z, x + Math.cos(b) * w, 0, z + Math.sin(b) * l, x + Math.cos(a) * w, 0, z + Math.sin(a) * l);
        rgba.push(0.009, 0.013, 0.038, density, 0, 0, 0, 0, 0, 0, 0, 0);
      }
    };
    oval(0, 0, 2.01, 4.35, 0.591);
    oval(0, 0.106, 6.45, 1.76, 0.427);
    oval(0, 3.061, 2.327, 0.992, 0.557);
    oval(0, 3.26, 0.271, 0.346, 0.893);
    for (const side of [-1, 1]) {
      oval(1.1 * side, -1.089, 0.562, skis ? 1.68 : 0.731, 0.895);
      oval(1.1 * side, -1.125, 0.263, skis ? 1.249 : 0.396, 0.975);
    }
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new Float32BufferAttribute(rgba, 4));
    const mesh = this.mesh = new Mesh(geo, new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    }));
    mesh.userData.noHook = true;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    parent.add(mesh);
  }

  fit(solid: Solid | null, x: number, y: number, z: number, heading: number, agl: number) {
    const mesh = this.mesh;
    mesh.visible = false;
    if (!solid || agl > 4.87) return;
    const a = -rad(heading), c = Math.cos(a), s = Math.sin(a);
    const floor = (w: number, u: number) => solid.floor(x + w * c + u * s, z - w * s + u * c, y + 0.131);
    const l = floor(-1.1, -1.1), r = floor(1.1, -1.1), t = floor(0, 3.26);
    const base = (l + r) / 2, u = (t - base) / 4.36, w = (r - l) / 2.2;
    if (Math.abs(u) + Math.abs(w) > 0.44 || base < y - 8) return;
    mesh.matrix.set(c, 0, s, x, w, 1, u, base + 1.1 * u + 0.014, -s, 0, c, z, 0, 0, 0, 1);
    mesh.matrixWorldNeedsUpdate = true;
    mesh.material.opacity = 1 - smooth(0.08, 4.87, agl);
    mesh.visible = true;
  }
}
