// A reflection in still water. Only objects supplied to the little
// reverse scene are drawn. Static meshes borrow the original buffers,
// moving ones also pick up their current world transform on each pass.
import {
  Matrix4, Mesh, type Object3D, NearestFilter, PerspectiveCamera, Plane, Scene, Vector3, Vector4,
  type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { Engine } from './engine';

export class Reflection {
  readonly target: WebGLRenderTarget;
  readonly strength = { value: 0 };
  private followers: [Mesh, Mesh][] = [];
  protected reverse = new Scene();
  private camera = new PerspectiveCamera();
  protected project = new Matrix4();
  private normal = new Vector3(0, 1, 0);
  private plane = new Plane();
  private look = new Vector3();
  private clip = new Vector4();
  private corner = new Vector4();
  private due = 0;

  constructor(private engine: Engine, private height: number, width: number, rows: number,
    private fps: number, private light: (eye: Vector3, look: Vector3) => number) {
    this.target = new WebGLRenderTarget(width, rows, {
      minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, stencilBuffer: false,
    });
    engine.mirrors.add(this);
  }

  get uniforms() {
    return {
      uBank: { value: this.target.texture },
      uProject: { value: this.project },
      uShine: this.strength,
    };
  }

  reflect(meshes: Mesh[], moving = false) {
    for (const m of meshes) {
      if (Array.isArray(m.material) || m.material.transparent || !m.material.colorWrite) continue;
      const copy = new Mesh(m.geometry, m.material);
      copy.matrixAutoUpdate = false;
      m.updateWorldMatrix(true, false);
      copy.matrix.copy(m.matrixWorld);
      this.reverse.add(copy);
      if (moving) this.followers.push([m, copy]);
    }
  }

  follow(group: Object3D) {
    group.traverse((m) => {
      if (m instanceof Mesh && m.visible && !Array.isArray(m.material) && m.material.depthWrite) this.reflect([m], true);
    });
  }

  render(renderer: WebGLRenderer, _scene: Scene, viewer: PerspectiveCamera, now: number) {
    const eye = viewer.position, height = this.height;
    viewer.getWorldDirection(this.look);
    this.strength.value = eye.y <= height ? 0 : this.light(eye, this.look);
    if (this.strength.value <= 0) return;
    if (now > 0 && now < this.due) return;
    for (const [m, copy] of this.followers) {
      let on = true;
      for (let p: Object3D | null = m; p; p = p.parent) if (!p.visible) on = false;
      copy.visible = on;
      if (!on) continue;
      m.updateWorldMatrix(true, false);
      copy.matrix.copy(m.matrixWorld);
      copy.matrixWorldNeedsUpdate = true;
    }
    const c = this.camera;
    c.position.set(eye.x, 2 * height - eye.y, eye.z);
    c.up.set(0, 1, 0).applyQuaternion(viewer.quaternion);
    c.up.y *= -1;
    this.look.y *= -1;
    c.lookAt(this.look.add(c.position));
    c.updateMatrixWorld();
    c.projectionMatrix.copy(viewer.projectionMatrix);
    this.project.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);

    // Tilt the near clipping plane to lie along the water. A stone
    // between the reflected eye and the pond cannot hide the far bank.
    this.plane.set(this.normal, -height).applyMatrix4(c.matrixWorldInverse);
    const { normal: n, constant } = this.plane;
    const row = this.clip.set(n.x, n.y, n.z, constant);
    const q = this.corner.set(Math.sign(n.x), Math.sign(n.y), 1, 1).applyMatrix4(viewer.projectionMatrixInverse);
    row.multiplyScalar(2 / row.dot(q));
    const p = c.projectionMatrix.elements;
    p[2] = row.x;
    p[6] = row.y;
    p[10] = row.z + 1;
    p[14] = row.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const dest = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearAlpha(0);
    renderer.render(this.reverse, c);
    renderer.setClearAlpha(alpha);
    renderer.setRenderTarget(dest);
    this.due = now + 1 / this.fps;
  }

  dispose() {
    this.engine.mirrors.delete(this);
    this.target.dispose();
    this.reverse.clear();
    this.followers.length = 0;
  }
}
