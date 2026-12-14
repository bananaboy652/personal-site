// The whole hillside can share one material and one draw call. Keep
// the vertex buffers intact and send only the runs of faces in view.
// The main camera and the traffic mirror each have their own short
// list, so updating a mirror never invalidates the player's list.
import {
  Box3, BufferAttribute, BufferGeometry, Color, type Camera, DynamicDrawUsage,
  Frustum, InstancedMesh, type Intersection, Matrix4, Mesh, Ray, type Raycaster, type Scene, Sphere,
} from 'three';

// A pair of boxes or twelve sectors of a terrain ring. Adjacent faces
// in the builders are neighbours in space. Keep the painter's order
// even for coplanar faces and for the two sides of a road cutting.
const RUN = 24 * 3;
const frustum = new Frustum();
const clip = new Matrix4();
const ray = new Ray();
const color = new Color();
// Also used by the line when there's no drawn view yet.
const bank = new WeakMap<Mesh, Sectors>();

export class Sectors {
  private bounds: Box3[] = [];
  private views = new Map<Camera, View>();
  private size: number;

  constructor(readonly full: BufferGeometry) {
    const p = full.getAttribute('position');
    this.size = p.count;
    for (let start = 0; start < this.size; start += RUN) {
      const xyz = p.array.subarray(3 * start, 3 * (start + RUN));
      this.bounds.push(new Box3().setFromArray(xyz).expandByScalar(0.045));
    }
    full.addEventListener('dispose', () => {
      this.views.forEach(v => v.slice.dispose());
      this.views.clear();
    });
  }

  /** A hook can fire before a turn has made it to the screen. Test
   *  the live sight line against every box, including those behind
   *  the previous camera, then the real faces of just those it hit. */
  cast(m: Mesh, pick: Raycaster, hits: Intersection[]) {
    clip.copy(m.matrixWorld).invert();
    ray.copy(pick.ray).applyMatrix4(clip);
    const far = pick.far * clip.getMaxScaleOnAxis();
    let start = -1;
    try {
      for (let i = 0; i <= this.bounds.length; i++) {
        const box = this.bounds[i];
        if (box && ray.intersectsBox(box) && box.distanceToPoint(ray.origin) <= far) {
          if (start < 0) start = i * RUN;
        } else if (start >= 0) {
          this.full.setDrawRange(start, Math.min(i * RUN, this.size) - start);
          m.raycast(pick, hits);
          start = -1;
        }
      }
    } finally {
      this.full.setDrawRange(0, Infinity);
    }
  }

  select(cam: Camera, view: Matrix4, model: Matrix4): BufferGeometry {
    let v = this.views.get(cam);
    if (!v) {
      v = new View(this.full, this.size, this.bounds.length);
      this.views.set(cam, v);
    }
    clip.multiplyMatrices(view, model);
    if (clip.equals(v.previous)) return v.slice;
    v.previous.copy(clip);
    frustum.setFromProjectionMatrix(clip);
    let changed = false;
    for (let i = 0; i < this.bounds.length; i++) {
      const on = frustum.intersectsBox(this.bounds[i]) ? 1 : 0;
      if (v.seen[i] === on) continue;
      v.seen[i] = on;
      changed = true;
    }
    // Even while the camera is moving, leave the index on the GPU
    // until something crosses a sector boundary.
    if (changed) v.write(this.size);
    return v.slice;
  }
}

class View {
  readonly previous = new Matrix4();
  readonly slice = new BufferGeometry();
  readonly seen: Uint8Array;
  private index: BufferAttribute;

  constructor(full: BufferGeometry, size: number, runs: number) {
    this.seen = new Uint8Array(runs);
    this.seen.fill(2);
    this.previous.elements[0] = NaN;
    // Share the attributes with the source. Never copy a position,
    // normal, UV, or the night lighting a level has baked into it.
    for (const [key, value] of Object.entries(full.attributes)) this.slice.setAttribute(key, value);
    this.slice.boundingSphere = full.boundingSphere;
    this.index = new BufferAttribute(size <= 65535 ? new Uint16Array(size) : new Uint32Array(size), 1).setUsage(DynamicDrawUsage);
    this.slice.setIndex(this.index);
  }

  write(size: number) {
    const ids = this.index.array;
    let n = 0;
    for (let i = 0; i < this.seen.length; i++) {
      if (!this.seen[i]) continue;
      const end = Math.min(size, (i + 1) * RUN);
      for (let j = i * RUN; j < end; j++) ids[n++] = j;
    }
    this.slice.setDrawRange(0, n);
    if (!n) return;
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
  }
}

function batches(m: Mesh) {
  if (Array.isArray(m.material) || !m.material.userData?.fixedFaces || m instanceof InstancedMesh) return;
  const g: BufferGeometry = m.geometry;
  const p = g.attributes.position;
  if (g.index || g.drawRange.start || g.drawRange.count !== Infinity || p.count < 2400 || p.itemSize !== 3 || !(p instanceof BufferAttribute) || p.version) return;
  let sectors = bank.get(m);
  if (!sectors || sectors.full !== g) {
    sectors = new Sectors(g);
    bank.set(m, sectors);
  }
  return sectors;
}

export function cast(mesh: Mesh, ray: Raycaster, hits: Intersection[]) {
  const sectors = batches(mesh);
  if (sectors) sectors.cast(mesh, ray, hits);
  else mesh.raycast(ray, hits);
}

/** The source holds the whole planting and does the picking. The one
 *  on stage has room for all of it, but draws only the trees in view. */
export class Stand extends InstancedMesh {
  private boxes: Box3[] = [];
  private slots: Int32Array;
  private planted = -1;
  private projection = new Matrix4();

  constructor(readonly source: InstancedMesh) {
    super(source.geometry, source.material, source.instanceMatrix.count);
    this.slots = new Int32Array(source.instanceMatrix.count);
    this.frustumCulled = false;
    this.raycast = (pick, hits) => {
      const start = hits.length;
      source.matrixWorld.copy(this.matrixWorld);
      source.raycast(pick, hits);
      for (let i = start; i < hits.length; i++) hits[i].object = this;
    };
  }

  select(view: Matrix4) {
    const src = this.source;
    const changed = this.planted !== src.instanceMatrix.version;
    const transform = clip.multiplyMatrices(view, this.matrixWorld);
    if (!changed && transform.equals(this.projection)) return;
    this.projection.copy(transform);
    frustum.setFromProjectionMatrix(transform);
    if (changed) {
      this.planted = src.instanceMatrix.version;
      this.slots.fill(-1);
      if (!src.geometry.boundingBox) src.geometry.computeBoundingBox();
      for (let i = 0; i < src.count; i++) {
        src.getMatrixAt(i, clip);
        const box = this.boxes[i] ??= new Box3();
        if (clip.elements[5] === 0) box.makeEmpty();
        else box.copy(src.geometry.boundingBox!).applyMatrix4(clip).expandByScalar(0.23);
      }
    }
    let n = 0, write = false;
    for (let i = 0; i < src.count; i++) {
      const b = this.boxes[i];
      if (b.isEmpty() || !frustum.intersectsBox(b)) continue;
      if (changed || this.slots[n] !== i) {
        this.slots[n] = i;
        src.getMatrixAt(i, clip);
        this.setMatrixAt(n, clip);
        if (src.instanceColor) {
          src.getColorAt(i, color);
          this.setColorAt(n, color);
        }
        write = true;
      }
      n++;
    }
    this.count = n;
    if (write) {
      for (const attr of [this.instanceMatrix, this.instanceColor]) {
        if (!attr) continue;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, n * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}

/** Only the render pass sees the cut. Outside it the hook, collisions,
 *  the water chart and the owner tools see the original whole mesh. */
export function limitToView(scene: Scene) {
  const view = new Matrix4();
  const meshes: Mesh[] = [];
  const original: BufferGeometry[] = [];
  const world = new Frustum(), sphere = new Sphere();
  const hidden: Mesh[] = [];
  const layers: number[] = [];
  const skip = (mesh: Mesh) => {
    hidden.push(mesh);
    layers.push(mesh.layers.mask);
    mesh.layers.mask = 0;
  };
  scene.onBeforeRender = (_r, _s, camera) => {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // The console grid can snap a vertex back into the picture.
    for (let i = 0; i < 16; i += 4) {
      view.elements[i] *= 0.98;
      view.elements[i + 1] *= 0.98;
    }
    world.setFromProjectionMatrix(view);
    scene.traverseVisible(m => {
      if (!(m instanceof Mesh) || !m.layers.test(camera.layers)) return;
      if (m instanceof Stand) {
        m.select(view);
        if (!m.count) skip(m);
        return;
      }
      if (m instanceof InstancedMesh || !m.material.userData?.fixedFaces) return;
      const geo: BufferGeometry = m.geometry;
      if (!m.frustumCulled && geo.attributes.position instanceof BufferAttribute && !geo.attributes.position.version) {
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        sphere.copy(geo.boundingSphere!).applyMatrix4(m.matrixWorld);
        sphere.radius += 0.045;
        if (!world.intersectsSphere(sphere)) return skip(m);
      }
      const sectors = batches(m);
      if (!sectors) return;
      const cut = sectors.select(camera, view, m.matrixWorld);
      if (!cut.drawRange.count) return skip(m);
      meshes.push(m);
      original.push(geo);
      m.geometry = cut;
    });
  };
  scene.onAfterRender = () => {
    for (let i = 0; i < meshes.length; i++) meshes[i].geometry = original[i];
    meshes.length = original.length = 0;
    for (let i = 0; i < hidden.length; i++) hidden[i].layers.mask = layers[i];
    hidden.length = layers.length = 0;
  };
}
