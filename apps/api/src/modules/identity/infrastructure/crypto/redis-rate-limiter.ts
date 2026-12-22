// Rate-limit distribuido en Redis, ventana fija atómica (Lua).
// I1: se activa con REDIS_URL. Ante fallo de Redis: el llamador decide con
// onError ('open' deja pasar, 'closed' niega con 429). Lecturas: open;
// credenciales/MFA/reset/gasto: closed (la disponibilidad no manda ahí).
import { RateLimiter, RateLimitOnError, RateLimitResult } from '../../application/ports';

/** Superficie mínima de ioredis que usamos (inyectable para pruebas). */
export interface RedisEval {
  eval(script: string, numkeys: number, ...args: Array<string | number>): Promise<unknown>;
  ttl(key: string): Promise<number>;
}

const WINDOW_LUA = `local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return c`;

export class RedisRateLimiter implements RateLimiter {
  private lastWarn = 0;

  constructor(
    private readonly redis: RedisEval,
    private readonly prefix = 'lex:rl:',
  ) {}

  async consume(
    key: string,
    limit: number,
    windowSec: number,
    onError: RateLimitOnError = 'open',
  ): Promise<RateLimitResult> {
    const k = `${this.prefix}${key}`;
    try {
      const count = Number(await this.redis.eval(WINDOW_LUA, 1, k, windowSec));
      if (count <= limit) return { allowed: true, retryAfterSec: 0 };
      const ttl = await this.redis.ttl(k);
      return { allowed: false, retryAfterSec: ttl > 0 ? ttl : windowSec };
    } catch {
      this.warn(onError);
      if (onError === 'closed') return { allowed: false, retryAfterSec: 60 };
      return { allowed: true, retryAfterSec: 0 };
    }
  }

  private warn(mode: RateLimitOnError): void {
    const now = Date.now();
    if (now - this.lastWarn < 60000) return;
    this.lastWarn = now;
    // eslint-disable-next-line no-console
    console.warn(`[ratelimit] Redis no disponible: fail-${mode} temporal`);
  }
}
