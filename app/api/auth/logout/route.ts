import { clearOwnerCookie } from '@/utils/owner-auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  return Response.json(
    { ok: true },
    {
      headers: {
        'cache-control': 'no-store',
        'set-cookie': clearOwnerCookie(),
      },
    },
  );
}
