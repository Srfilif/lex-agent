// Mutex por clave (promesas encadenadas): serializa secciones críticas por
// usuario/conversación en una réplica. Multirréplica: cada una serializa lo
// suyo (misma limitación documentada que MemoryRateLimiter).
export class UserMutex {
  private gates = new Map<string, Promise<void>>();

  async run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.gates.get(key) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => {
      release = r;
    });
    this.gates.set(key, mine);
    await prev;
    try {
      return await fn();
    } finally {
      if (this.gates.get(key) === mine) this.gates.delete(key);
      release();
    }
  }
}
