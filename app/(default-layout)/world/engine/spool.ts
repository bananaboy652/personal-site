// Wrist reel: the drum winds up as the line shortens. The eye on top
// gives the cord a home when the view turns away from the anchor.
import { Group, Mesh, PerspectiveCamera, type ShaderMaterial, Vector3 } from 'three';
import { Builder } from './builder';
import type { Engine } from './engine';
import { type RGB, TAU, clamp, rad, smooth } from './math';
import { psxMaterial } from './shaders';
import { makeTexture } from './textures';

const COAT: RGB = [0.23, 0.31, 0.27];
const RUBBER: RGB = [0.105, 0.12, 0.16];
const METAL: RGB = [0.53, 0.69, 0.71];
const GOLD: RGB = [1.18, 0.68, 0.25];
const PALE: RGB = [1.18, 1.07, 0.69];

export class Spool {
  private readonly root = new Group();
  private readonly body = new Group();
  private readonly texture = makeTexture(4, 4, (x, y) => {
    const k = 0.88 + ((x + y * 3) % 4) * 0.038;
    return [k, k, k];
  });
  private mat: ShaderMaterial;
  private drum: Mesh;
  private raise = 0;
  private turn = 0;
  private last = 0;
  private point = new Vector3();

  constructor(private e: Engine) {
    const b = new Builder(), reel = new Builder();
    // The cuff, two leather straps, and the brass saddles either side of the reel.
    b.reset().translate(0, -0.052, 0.01).rotateX(1.21).prism(0.061, 0.088, 0.34, 8, { color: COAT, colorTop: COAT, capBottom: true });
    for (const h of [0.044, 0.137]) b.reset().translate(0, -0.052, 0.01).rotateX(1.21).translate(0, h, 0).prism(0.07 + h * 0.1, 0.071 + h * 0.1, 0.026, 8, { color: RUBBER, capTop: true });
    b.reset().translate(0, -0.019, -0.016).box(0.15, 0.036, 0.164, RUBBER, METAL);
    for (const sign of [-1, 1]) {
      b.reset().translate(sign * 0.063, 0, 0).rotateX(-0.24).box(0.016, 0.098, 0.047, GOLD);
      b.reset().translate(sign * 0.064, 0.075, -0.017).rotateZ(-sign * Math.PI / 2)
        .prism(0.029, 0.025, 0.019, 9, { color: RUBBER, colorTop: GOLD, capTop: true });
      b.reset().translate(sign * 0.064, 0, -0.069).box(0.018, 0.024, 0.029, METAL);
      reel.reset().translate(sign * 0.046, 0, 0).rotateZ(-sign * Math.PI / 2)
        .prism(0.064, 0.065, 0.009, 12, { color: PALE, colorTop: GOLD, capTop: true, capBottom: true });
    }
    reel.reset().translate(-0.046, 0, 0).rotateZ(-Math.PI / 2).prism(0.047, 0.047, 0.092, 12, { color: RUBBER });
    for (let i = 0; i < 8; i++) {
      reel.reset().translate(0, 0, 0).rotateX(TAU * i / 8).translate(0, 0.045, 0).box(0.09, 0.004, 0.022, i % 4 ? GOLD : PALE);
    }
    for (const sign of [-1, 1]) b.reset().translate(sign * 0.036, 0, -0.087).rotateX(-0.25).box(0.011, 0.104, 0.014, METAL);
    b.reset().translate(0, 0.105, -0.114).box(0.084, 0.01, 0.016, PALE);
    b.reset().translate(0, 0.08, -0.109).box(0.084, 0.01, 0.016, RUBBER);
    b.reset().translate(0, 0.02, 0.044).box(0.065, 0.032, 0.018, RUBBER);
    for (let i = -1; i < 2; i++) b.reset().translate(i * 0.016, 0.027, 0.055).box(0.008, 0.014, 0.002, [0.65, 1.48, 1.6]);
    const bake = (g: Builder) => g.bake([{ pos: [0, 0.35, 0.2], color: [0.94, 0.77, 0.58], range: 1.25 }]).build();
    this.mat = psxMaterial(e.shared, { map: this.texture, vertexColors: true, baked: true });
    this.drum = new Mesh(bake(reel), this.mat);
    this.drum.position.set(0, 0.075, -0.017);
    this.body.add(new Mesh(bake(b), this.mat), this.drum);
    this.root.add(this.body);
    this.root.visible = false;
    e.scene.add(this.root);
  }

  update(camera: PerspectiveCamera, dt: number, active: boolean, length: number, tension: number) {
    this.raise = this.e.settings.motion ? clamp(this.raise + dt * (active ? 13 : -7)) : active ? 1 : 0;
    this.root.visible = this.raise > 0;
    if (!this.root.visible) {
      this.last = 0;
      return this.point;
    }
    const v = smooth(0, 1, this.raise);
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);
    const span = 0.48 * Math.tan(rad(camera.fov / 2));
    const scale = Math.min(1, camera.aspect * 1.35);
    this.body.scale.setScalar(scale);
    this.body.position.set(Math.min(0.36, span * camera.aspect * 0.6), -span * (0.97 + (1 - v) * 0.58) + 0.014 * tension, -0.48);
    this.body.rotation.set(0.12 + 0.15 * (1 - v), 0.29, 0.12 + 0.06 * tension);
    if (this.e.settings.motion) this.turn += clamp((length - this.last) * 0.8, -dt * 17, dt * 17);
    this.last = length;
    this.drum.rotation.x = this.turn;
    this.body.updateWorldMatrix(true, false);
    return this.point.set(0, 0.097, -0.113).applyMatrix4(this.body.matrixWorld);
  }

  clear() {
    this.root.visible = false;
    this.raise = this.last = 0;
  }

  dispose() {
    this.root.removeFromParent();
    this.body.children.forEach((m) => (m as Mesh).geometry.dispose());
    this.mat.dispose();
    this.texture.dispose();
  }
}
