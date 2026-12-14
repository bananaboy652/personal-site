// The light has a characteristic of its own, two short flashes and
// a third after a pause, every fifteen seconds. It keeps it on a
// separate clock so you can time it from anywhere on the water.
export function characteristic(t: number) {
  const s = t % 15;
  return s < 0.43 || (s >= 1.81 && s < 2.24) || (s >= 5.69 && s < 6.12);
}

// When someone signals from land or water, let them finish. The
// keeper sends exactly that rhythm back. They can answer him, too.
export class Watch {
  private clock = 0;
  private calls: number[] = [];
  private returns: number[] = [];
  private window = -1;
  private last = -1;

  signal() {
    const now = this.clock;
    if (this.window >= now) {
      this.window = -1;
      return true;
    }
    // Finish a phrase before starting another. Don't turn a key
    // repeat or a stuck button into a queue of sounds or flashes.
    const last = this.calls[this.calls.length - 1];
    if (!this.returns.length && this.calls.length < 8 && (last === undefined || now - last >= 0.29)) this.calls.push(now);
    return false;
  }

  tick(dt: number) {
    this.clock += dt;
    const c = this.calls;
    if (c.length && this.clock - c[c.length - 1] >= 1.32) {
      const travel = c[c.length - 1] + 1.32 - c[0];
      for (const t of c) this.returns.push(t + travel);
      c.length = 0;
    }
    if (!this.returns.length || this.clock < this.returns[0]) return false;
    this.last = this.returns.shift()!;
    this.window = this.last + 2.45;
    return true;
  }

  get lamp() {
    // Keep the ordinary flash out of the answering light.
    return !this.calls.length && !this.returns.length && this.clock - this.last > 0.85 && characteristic(this.clock);
  }
}
