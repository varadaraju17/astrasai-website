import { NextResponse } from 'next/server';
import { getOptionalAuthUser } from '@/lib/auth/session';

export async function requireActiveUser(req: Request, role?: 'admin') {
  const user = await getOptionalAuthUser(req);
  if (!user) {
    return { response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) };
  }
  if (user.disabled) {
    return { response: NextResponse.json({ error: 'Account suspended.' }, { status: 403 }) };
  }
  if (role && user.role !== role) {
    return { response: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) };
  }
  return { user };
}
