// Caché en memoria con TTL y cupo (FIFO). Pura: sin DB ni red.
// Una réplica: basta. Multirréplica: cada una cachea por su cuenta.
export class TtlCache<T> {
  private items = new Map<string, { v: T; at: number }>();

  constructor(
    private readonly maxEntries = 200,
    private readonly ttlMs = 3600_000,
    private readonly nowMs: () => number = Date.now,
  ) {}

  /** null si ausente o vencido (el vencido se purga). */
  get(id: string): T | null {
    const e = this.items.get(id);
    if (!e) return null;
    if (this.nowMs() - e.at >= this.ttlMs) {
      this.items.delete(id);
      return null;
    }
    return e.v;
  }

  set(id: string, value: T): void {
    if (!this.items.has(id) && this.items.size >= this.maxEntries) {
      const first = this.items.keys().next();
      if (!first.done) this.items.delete(first.value);
    }
    this.items.set(id, { v: value, at: this.nowMs() });
  }

  get size(): number {
    return this.items.size;
  }
}
