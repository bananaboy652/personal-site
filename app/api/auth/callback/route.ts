import { clearOAuthCookie, clearOwnerCookie, googleAuthConfigured, makeOwnerCookie, readOAuthChallenge } from '@/utils/owner-auth';

export const dynamic = 'force-dynamic';

function finish(origin: string, path: string, cookies: string[]): Response {
  const headers = new Headers({
    location: new URL(path, origin).toString(),
    'cache-control': 'no-store',
  });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(null, { status: 302, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!googleAuthConfigured()) return new Response(null, { status: 404 });

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const flow = readOAuthChallenge(request);
  const clearFlow = clearOAuthCookie();

  if (!code || !state || !flow || state !== flow.state) {
    return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
  }

  try {
    const redirectUri = new URL('/api/auth/callback', url.origin).toString();
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: flow.verifier,
      }),
      cache: 'no-store',
    });
    if (!tokenRes.ok) return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);

    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
      cache: 'no-store',
    });
    if (!userRes.ok) return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
    const user = (await userRes.json()) as { email?: string; email_verified?: boolean };

    const allowed = process.env.OWNER_EMAIL!.trim().toLowerCase();
    const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!user.email_verified || email !== allowed) {
      return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
    }

    const ownerCookie = makeOwnerCookie();
    if (!ownerCookie) return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
    return finish(url.origin, flow.next, [clearFlow, ownerCookie]);
  } catch {
    return finish(url.origin, '/', [clearFlow, clearOwnerCookie()]);
  }
}
