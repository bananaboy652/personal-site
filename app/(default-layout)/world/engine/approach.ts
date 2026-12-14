// Lay out the far bank on the way to a crossing. The same builders
// run to completion on an ordinary page load. In motion, let them give
// the frame back between groups of buildings or strips of terrain.
import { Scene } from 'three';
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

/** One unpublished scene. No paint, audio, ticking or input. Mirrors
 * and the light of the sky join the engine only once we arrive. */
export class Approach implements Parts {
  work?: Generator<void>;
  private level?: Level;
  readonly scene = new Scene();
  readonly mirrors = new Set<Pick<Mirror, 'render'>>();
  applyLight?: () => void;
  private mod?: LevelModule;
  private failed = false;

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

  enter(e: Engine, mod: LevelModule) {
    if (this.failed) return new mod.default(e);
    this.advance(e, mod, true);
    for (const root of this.scene.children.slice()) e.scene.add(root);
    for (const m of this.mirrors) e.mirrors.add(m);
    this.applyLight?.();
    return this.level!;
  }
}
