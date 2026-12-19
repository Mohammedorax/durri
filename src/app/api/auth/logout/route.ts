import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { handle, json, clearSessionCookie, assertMutationAllowed } from '@/server/api';
import { getSessionContext } from '@/server/rbac';
import { logAudit } from '@/server/audit';
import { STAFF_COOKIE } from '@/server/config';

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await getSessionContext(req);
    if (ctx) {
      await db.staffSession.update({ where: { id: ctx.sessionId }, data: { revokedAt: new Date() } });
      await logAudit({ kind: 'SECURITY', actorId: ctx.userId, actorName: ctx.name, action: 'staff.logout', summary: 'تسجيل خروج من لوحة الإدارة', ip: req.headers.get('x-forwarded-for') });
    }
    const res = json({ ok: true });
    clearSessionCookie(res, STAFF_COOKIE);
    return res;
  });
}
