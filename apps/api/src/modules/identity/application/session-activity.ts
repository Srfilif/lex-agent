// Actividad de sesión: tocar last_seen_at como mucho 1 vez cada 5 min.
// Sin toques, los usuarios activos caducan por inactividad aunque usen la app;
// sin freno, cada request costaría una escritura.
import { AuthSession } from '../domain/session';
import { SessionRepository } from '../domain/repositories';

export const TOUCH_EVERY_MS = 5 * 60 * 1000;

export async function touchSessionIfStale(
  sessions: SessionRepository,
  s: AuthSession,
  now: Date,
): Promise<boolean> {
  if (now.getTime() - s.snapshot.lastSeenAt.getTime() <= TOUCH_EVERY_MS) return false;
  s.touch(now);
  await sessions.save(s);
  return true;
}
