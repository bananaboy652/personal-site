// A roof takes a bite out of the snow. Flakes still come down outside
// the open side of a shelter, even when the eye is just under the eave.
import { Matrix4, type Object3D, Vector3 } from 'three';
import type { V3 } from './builder';

const LIMIT = 6;
type Bay = {
  box: Matrix4;
  parent?: Object3D;
  reach: number;
};

export class Roofs {
  readonly near = Array.from({ length: LIMIT }, () => new Matrix4());
  readonly count = { value: 0 };
  private bays: Bay[] = [];
  private world = new Matrix4();
  private center = new Vector3();

  /** Middle and full dimensions of the space swept clear, in metres.
   *  A moving roof uses its car's coordinates, including pitch and roll. */
  add(center: V3, [w, h, d]: V3, yaw = 0, parent?: Object3D) {
    const box = new Matrix4().makeRotationY(yaw).scale(new Vector3(w / 2, h / 2, d / 2)).setPosition(...center);
    // The larger of the two snow volumes reaches 33.4 m from the eye.
    this.bays.push({ box, parent, reach: Math.hypot(w, h, d) / 2 + 35 });
  }

  update(eye: Vector3) {
    let n = 0;
    for (const { box, parent, reach } of this.bays) {
      if (parent) {
        parent.updateWorldMatrix(true, false);
        this.world.multiplyMatrices(parent.matrixWorld, box);
      } else this.world.copy(box);
      if (this.center.setFromMatrixPosition(this.world).distanceToSquared(eye) > reach * reach) continue;
      this.near[n++].copy(this.world).invert();
      if (n === LIMIT) break;
    }
    this.count.value = n;
  }
}
