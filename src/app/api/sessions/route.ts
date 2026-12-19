import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, dateParam, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listSessions, createSession } from '@/server/modules/learning';
import { sessionSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { SessionType } from '@prisma/client';

const SESSION_TYPES = ['MEMORIZE', 'REVIEW', 'TALQEEN'] as const satisfies readonly SessionType[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'sessions:read');
    const url = req.nextUrl;
    return json(await listSessions(ctx, {
      ...parseListArgs(url, ['date']),
      halaqahId: url.searchParams.get('halaqahId') ?? undefined,
      studentId: url.searchParams.get('studentId') ?? undefined,
      type: enumParam(url, 'type', SESSION_TYPES),
      from: dateParam(url, 'from'),
      to: dateParam(url, 'to'),
      // المؤرشفة تُراجع وتُسترجع بطلب صريح فقط
      includeArchived: url.searchParams.get('archived') === '1',
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'sessions:manage');
    const input = await parseJson(req, sessionSchema);
    const created = await createSession(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'session.create', entity: 'recitationSession', entityId: created.id,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `تسجيل جلسة ${input.type === 'MEMORIZE' ? 'حفظ' : input.type === 'REVIEW' ? 'مراجعة' : 'تلقين'} للطالب`,
    });
    return json(created, { status: 201 });
  });
}
