import { API } from './api';

const EMAIL_KEY = 'lex_user_email';
// Claves legacy (versiones que guardaban tokens en disco): se purgan siempre.
const LEGACY_KEYS = ['lex_access_token', 'lex_refresh_token'];

// Access token SOLO en memoria: nunca toca localStorage, así un XSS no lo
// roba de disco. Refresh: jamás toca JS — vive en la cookie httpOnly
// lex_refresh (la fija/rota el servidor; SameSite=Lax la protege de CSRF).
// El JSON del login sigue trayendo refresh_token para clientes programáticos;
// la web lo ignora a propósito.
let accessMemory: string | null = null;

function purgeLegacy(): void {
  for (const k of LEGACY_KEYS) localStorage.removeItem(k);
}

export function getAccess(): string | null {
  return accessMemory;
}

export function getEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

export function saveSession(access: string, email: string): void {
  accessMemory = access;
  localStorage.setItem(EMAIL_KEY, email);
  purgeLegacy();
}

export function clearSession(): void {
  accessMemory = null;
  localStorage.removeItem(EMAIL_KEY);
  purgeLegacy();
}

export function isLoggedIn(): boolean {
  return accessMemory !== null;
}

function pickAccess(body: Record<string, unknown>): string | null {
  const a = body['access_token'];
  return typeof a === 'string' ? a : null;
}

async function readError(r: Response): Promise<{ status: number; message: string }> {
  const t = await r.text().catch(() => '');
  let message = t.slice(0, 300) || r.statusText;
  try {
    const b = JSON.parse(t) as Record<string, unknown>;
    if (typeof b['message'] === 'string') message = b['message'] as string;
  } catch {
    // cuerpo no JSON: se usa el texto tal cual
  }
  return { status: r.status, message };
}

export async function login(email: string, password: string): Promise<void> {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, device_label: 'web' }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as Record<string, unknown>;
  const a = pickAccess(body);
  if (!a) throw new Error('Respuesta de login sin tokens.');
  saveSession(a, email);
}

export interface AccessModeState {
  mode: 'public' | 'maintenance' | 'closed' | 'whitelist' | 'code';
  code_required: boolean;
  whitelist_required: boolean;
}

const ACCESS_ABIERTO: AccessModeState = {
  mode: 'public',
  code_required: false,
  whitelist_required: false,
};

const MODOS: AccessModeState['mode'][] = ['public', 'maintenance', 'closed', 'whitelist', 'code'];

/**
 * Modo de acceso público. Si falla (API caída), asume abierto: el servidor
 * es la fuente de verdad y rechazará lo que no cumpla.
 */
export async function fetchAccessMode(): Promise<AccessModeState> {
  try {
    const r = await fetch(`${API}/auth/access-mode`);
    if (!r.ok) return ACCESS_ABIERTO;
    const b = (await r.json()) as Record<string, unknown>;
    const raw = b['mode'] === 'open' ? 'public' : b['mode'];
    if (!MODOS.includes(raw as AccessModeState['mode'])) return ACCESS_ABIERTO;
    return {
      mode: raw as AccessModeState['mode'],
      code_required: b['code_required'] === true,
      whitelist_required: b['whitelist_required'] === true,
    };
  } catch {
    return ACCESS_ABIERTO;
  }
}

export async function register(
  email: string,
  password: string,
  consent: { termsAccepted: boolean; privacyAccepted: boolean },
  accessCode?: string,
): Promise<string> {
  const r = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      terms_accepted: consent.termsAccepted,
      privacy_accepted: consent.privacyAccepted,
      ...(accessCode?.trim() ? { access_code: accessCode.trim() } : {}),
    }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as { message: string };
  return body.message;
}

export type LoginResultado =
  | { mfa: false }
  | { mfa: true; mfaToken: string; expiraEn: number };

/** Login que distingue segundo factor: devuelve mfa:true con pre-token (no es sesión). */
export async function loginConMfa(email: string, password: string): Promise<LoginResultado> {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, device_label: 'web' }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as Record<string, unknown>;
  if (body['mfa_required'] === true && typeof body['mfa_token'] === 'string') {
    const exp = body['expires_in'];
    return { mfa: true, mfaToken: body['mfa_token'] as string, expiraEn: typeof exp === 'number' ? exp : 0 };
  }
  const a = pickAccess(body);
  if (!a) throw new Error('Respuesta de login sin tokens.');
  saveSession(a, email);
  return { mfa: false };
}

/** Segunda fase del login: TOTP de 6-8 dígitos o código de recuperación. */
export async function verificarMfa(mfaToken: string, code: string, email: string): Promise<void> {
  const r = await fetch(`${API}/auth/mfa/verify`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mfa_token: mfaToken, code, device_label: 'web' }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as Record<string, unknown>;
  const a = pickAccess(body);
  if (!a) throw new Error('Respuesta MFA sin tokens.');
  saveSession(a, email);
}

export async function solicitarReset(email: string): Promise<string> {
  const r = await fetch(`${API}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as { message: string };
  return body.message;
}

export async function confirmarReset(token: string, password: string): Promise<string> {
  const r = await fetch(`${API}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  const body = (await r.json()) as { message: string };
  return body.message;
}

export async function cambiarPassword(actual: string, nueva: string): Promise<string> {
  const b = await authJson<{ message: string }>('/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current: actual, next: nueva }),
  });
  return b.message;
}

export async function logout(): Promise<void> {
  try {
    // La cookie identifica la sesión; el servidor la revoca y la limpia.
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
  } catch {
    // salir local aunque falle la red
  }
  clearSession();
}

async function doRefresh(): Promise<boolean> {
  try {
    const r = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) return false;
    const body = (await r.json()) as Record<string, unknown>;
    const a = pickAccess(body);
    if (!a) return false;
    accessMemory = a;
    return true;
  } catch {
    return false;
  }
}

/** Restaura sesión al arrancar (cookie→access). true si quedó válida. */
export async function restoreSession(): Promise<boolean> {
  purgeLegacy();
  if (accessMemory) return true;
  return doRefresh();
}

/** Refresh para consumidores con reintento propio (streaming): nuevo access o null. */
export async function tryRefresh(): Promise<string | null> {
  return (await doRefresh()) ? accessMemory : null;
}

export class AuthHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** fetch con Bearer [REDACTED] un reintento silencioso de refresh ante 401. */
export async function authFetch(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  const access = getAccess();
  if (access) headers['Authorization'] = `Bearer ${access}`;
  const r = await fetch(`${API}${path}`, { ...init, headers, credentials: 'include' });
  if (r.status === 401 && retry) {
    const ok = await doRefresh();
    if (ok) return authFetch(path, init, false);
    clearSession();
    window.dispatchEvent(new CustomEvent('lex:session-expired'));
  }
  return r;
}

export async function authJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await authFetch(path, init);
  if (!r.ok) {
    const e = await readError(r);
    throw new AuthHttpError(e.status, e.message);
  }
  return (await r.json()) as T;
}

/** Mensaje honesto según estado HTTP, sin inventar contenido. */
export function mensajeError(status: number, fallback: string): string {
  if (status === 401) return 'Sesión expirada. Inicia sesión de nuevo.';
  if (status === 429) return 'Límite de uso alcanzado (cuota). Espera un momento e inténtalo de nuevo.';
  if (status >= 500) return 'El servidor falló al procesar la solicitud. Inténtalo de nuevo.';
  return fallback;
}
