import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth } from '@/server/rbac';
import { notFound, forbidden } from '@/server/errors';
import { logAudit } from '@/server/audit';

const schema = z.object({ assignmentId: z.string().min(1) });

/** تبديل النطاق النشط بعد تسجيل الدخول — لا يُثق ب أي نطاق يأتي من العميل */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    const { assignmentId } = await parseJson(req, schema);

    const assignment = await db.roleAssignment.findUnique({
      where: { id: assignmentId },
      include: { complex: true, mosque: true },
    });
    if (!assignment || assignment.userId !== ctx.userId || !assignment.isActive || assignment.role === 'GUARDIAN') {
      throw notFound('تعيين الدور المطلوب غير متاح لحسابك');
    }

    await db.staffSession.update({ where: { id: ctx.sessionId }, data: { activeAssignmentId: assignment.id } });
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'auth.switch_scope', entity: 'roleAssignment', entityId: assignment.id,
      complexId: assignment.complexId, mosqueId: assignment.mosqueId,
      summary: `تبديل النطاق النشط إلى ${assignment.role}`,
    });

    return json({
      activeAssignmentId: assignment.id,
      role: assignment.role,
      scope: {
        scopeType: assignment.role === 'ADMIN' ? 'global' : assignment.mosqueId ? 'mosque' : 'complex',
        complexId: assignment.complexId, mosqueId: assignment.mosqueId,
        complexName: assignment.complex?.name ?? null, mosqueName: assignment.mosque?.name ?? null,
      },
    });
  });
}
