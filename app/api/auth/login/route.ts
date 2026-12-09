import { googleAuthConfigured, makeOAuthChallenge } from '@/utils/owner-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!googleAuthConfigured()) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const next = url.searchParams.get('next') ?? '/';
  const flow = makeOAuthChallenge(next);
  if (!flow) return new Response(null, { status: 404 });

  const redirectUri = new URL('/api/auth/callback', url.origin).toString();
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state: flow.state,
    code_challenge: flow.challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  const headers = new Headers({
    location: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    'cache-control': 'no-store',
  });
  headers.append('set-cookie', flow.cookie);
  return new Response(null, { status: 302, headers });
}
