import { isOwnerRequest } from '@/utils/owner-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return Response.json(
    { owner: isOwnerRequest(request) },
    { headers: { 'cache-control': 'no-store' } },
  );
}
