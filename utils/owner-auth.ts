import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const OWNER_COOKIE = 'world_owner';
export const OAUTH_COOKIE = 'world_oauth';

const OWNER_TTL_SEC = 60 * 60 * 24 * 30;
const OAUTH_TTL_SEC = 60 * 10;

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');

function secret(): string | null {
  const s = process.env.AUTH_SECRET?.trim();
  return s && s.length >= 16 ? s : null;
}

export function googleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim()
      && process.env.GOOGLE_CLIENT_SECRET?.trim()
      && process.env.OWNER_EMAIL?.trim()
      && secret(),
  );
}

function sign(payload: object, key: string): string {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verify<T extends { exp?: number }>(token: string | undefined, key: string): T | null {
  if (!token) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac('sha256', key).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

function cookieFlags(path: string, maxAge: number): string {
  const secure = process.env.NODE_ENV !== 'development' ? '; Secure' : '';
  return `Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function isOwnerRequest(request: Request): boolean {
  // Local dev works without Google OAuth unless Google auth is explicitly configured.
  if (process.env.NODE_ENV === 'development' && !googleAuthConfigured()) return true;
  const key = secret();
  if (!key) return false;
  const payload = verify<{ sub?: string; exp?: number }>(readCookie(request, OWNER_COOKIE), key);
  return payload?.sub === 'owner';
}

export function makeOwnerCookie(): string | null {
  const key = secret();
  if (!key) return null;
  const token = sign({ sub: 'owner', exp: Date.now() + OWNER_TTL_SEC * 1000 }, key);
  return `${OWNER_COOKIE}=${token}; ${cookieFlags('/', OWNER_TTL_SEC)}`;
}

export function clearOwnerCookie(): string {
  return `${OWNER_COOKIE}=; ${cookieFlags('/', 0)}`;
}

export function makeOAuthChallenge(nextPath: string): { state: string; challenge: string; cookie: string } | null {
  const key = secret();
  if (!key) return null;
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
  const token = sign({ state, verifier, next: safeNext, exp: Date.now() + OAUTH_TTL_SEC * 1000 }, key);
  return { state, challenge, cookie: `${OAUTH_COOKIE}=${token}; ${cookieFlags('/api/auth', OAUTH_TTL_SEC)}` };
}

export function readOAuthChallenge(request: Request): { state: string; verifier: string; next: string } | null {
  const key = secret();
  if (!key) return null;
  const data = verify<{ state?: string; verifier?: string; next?: string; exp?: number }>(readCookie(request, OAUTH_COOKIE), key);
  if (!data?.state || !data?.verifier) return null;
  return { state: data.state, verifier: data.verifier, next: data.next || '/' };
}

export function clearOAuthCookie(): string {
  return `${OAUTH_COOKIE}=; ${cookieFlags('/api/auth', 0)}`;
}
