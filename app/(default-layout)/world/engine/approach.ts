// Lay out the far bank on the way to a crossing. The same builders
// run to completion on an ordinary page load. In motion, let them give
// the frame back between groups of buildings or strips of terrain.
import { NearestFilter, type PerspectiveCamera, Scene, WebGLRenderTarget } from 'three';
import { createShared } from './shaders';
import { limitToView } from './visibility';
import type { Engine, Level } from './engine';
import type { Mirror } from './mirror';
import type { WorldDef } from './worlds';

export interface Parts {
  work?: Generator<void>;
}

export function finish<T>(job: Generator<void, T>): T {
  let step = job.next();
  while (!step.done) step = job.next();
  return step.value;
}

export function assemble(parts: Parts | undefined, job: Generator<void>) {
  if (parts) parts.work = job;
  else finish(job);
}

export function* build<T>(create: (parts: Parts) => T): Generator<void, T> {
  const parts: Parts = {};
  const product = create(parts);
  if (parts.work) yield* parts.work;
  return product;
}

export type LevelModule = Awaited<ReturnType<WorldDef['load']>>;

/** One unpublished scene. No audio, ticking or input. Mirrors
 * and the light of the sky join the engine only once we arrive. */
export class Approach implements Parts {
  work?: Generator<void>;
  private level?: Level;
  readonly scene = new Scene();
  readonly mirrors = new Set<Pick<Mirror, 'render'>>();
  applyLight?: () => void;
  private mod?: LevelModule;
  private failed = false;
  picture?: WebGLRenderTarget;
  private seen = false;

  get ready() { return this.work || this.failed ? undefined : this.level; }

  constructor(readonly destination: WorldDef) {
    void destination.load().then(mod => { this.mod = mod; }, () => { this.failed = true; });
  }

  private advance(e: Engine, mod: LevelModule, all: boolean) {
    const start = performance.now();
    e.preparing = this;
    try {
      this.level ??= new mod.default(e, this);
      while (this.work && (all || performance.now() - start < 4)) {
        if (this.work.next().done) this.work = undefined;
      }
    } finally {
      e.preparing = undefined;
    }
  }

  tick(e: Engine) {
    if (this.mod && !this.failed && (!this.level || this.work)) {
      try {
        this.advance(e, this.mod, false);
      } catch (reason) {
        // A failed warm-up must leave the active world alone. A visit
        // still gets a normal load attempt and its usual error handling.
        this.failed = true;
        console.warn('Could not prepare ' + this.destination.title, reason);
      }
    }
  }

  /** A single exposure from the exit of a gate. Use the far side's
   * lighting, then give every shared uniform back to this side before
   * painting the frame. Nothing on the other side ticks yet. */
  draw(e: Engine, camera: PerspectiveCamera) {
    const level = this.ready;
    if (!level || this.seen) return;
    this.seen = true;
    const r = e.renderer, before = r.getRenderTarget();
    const size = e.touch ? 560 : 800;
    const plate = new WebGLRenderTarget(size, size, { minFilter: NearestFilter, magFilter: NearestFilter });
    const restore = createShared();
    const { shared } = e;
    for (const key of Object.keys(restore)) {
      [shared[key].value, restore[key].value] = [restore[key].value, shared[key].value];
    }
    try {
      shared.uSnap.value.set(size / 2, size / 2);
      shared.uTime.value = e.time;
      shared.uPx.value = size / (2 * Math.tan(camera.fov * Math.PI / 360));
      this.applyLight?.();
      level.glimpse?.(camera.position);
      limitToView(this.scene);
      r.setRenderTarget(plate);
      r.render(this.scene, camera);
      this.picture = plate;
    } catch (reason) {
      plate.dispose();
      console.warn('Could not see through the gate', reason);
    } finally {
      r.setRenderTarget(before);
      for (const key of Object.keys(restore)) shared[key].value = restore[key].value;
    }
  }

  discard(e: Engine) {
    // Until the window has been drawn the staging scene has never
    // touched the GPU, and can just be dropped, even part-built.
    if (!this.seen || !this.level) return;
    this.picture?.dispose();
    e.preparing = this;
    try {
      for (const v of this.level.walk?.vehicles ?? []) v.dispose();
      this.level.dispose();
    } finally {
      e.preparing = undefined;
    }
  }

  enter(e: Engine, mod: LevelModule) {
    this.picture?.dispose();
    if (this.failed) return new mod.default(e);
    this.advance(e, mod, true);
    for (const root of this.scene.children.slice()) e.scene.add(root);
    for (const m of this.mirrors) e.mirrors.add(m);
    this.applyLight?.();
    return this.level!;
  }
}
