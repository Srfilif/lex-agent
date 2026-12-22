// Rate-limit en memoria (ventana deslizante por clave).
// Válido para despliegue de una réplica; multirréplica exige Redis (ver docs).
// `nowMs` inyectable para pruebas. Al llenar: purga vencidas y evicta LRU
// (sin barrido, un atacante llena las 10k claves y expulsa las víctimas).
import { RateLimiter, RateLimitOnError, RateLimitResult } from '../../application/ports';

const MAX_KEYS = 10000;

export class MemoryRateLimiter implements RateLimiter {
  private hits = new Map<string, { arr: number[]; windowMs: number }>();

  async consume(
    key: string,
    limit: number,
    windowSec: number,
    _onError: RateLimitOnError = 'open',
    nowMs = Date.now(),
  ): Promise<RateLimitResult> {
    void _onError; // memoria nunca falla: sin fail-open/closed
    const windowMs = windowSec * 1000;
    let e = this.hits.get(key);
    if (!e) {
      if (this.hits.size >= MAX_KEYS) this.evict(nowMs);
      e = { arr: [], windowMs };
      this.hits.set(key, e);
    } else {
      e.windowMs = windowMs;
      this.hits.delete(key); // LRU: reinsertar al final
      this.hits.set(key, e);
    }
    const cutoff = nowMs - windowMs;
    while (e.arr.length && (e.arr[0] as number) <= cutoff) e.arr.shift();
    if (e.arr.length >= limit) {
      const retryAfterSec = Math.max(1, Math.ceil(((e.arr[0] as number) + windowMs - nowMs) / 1000));
      return { allowed: false, retryAfterSec };
    }
    e.arr.push(nowMs);
    return { allowed: true, retryAfterSec: 0 };
  }

  private evict(nowMs: number): void {
    for (const [k, e] of this.hits) {
      const cutoff = nowMs - e.windowMs;
      while (e.arr.length && (e.arr[0] as number) <= cutoff) e.arr.shift();
      if (!e.arr.length) this.hits.delete(k);
      if (this.hits.size < MAX_KEYS) return;
    }
    const first = this.hits.keys().next();
    if (!first.done) this.hits.delete(first.value);
  }
}
