import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateTeacher } from '@/server/modules/people';
import { teacherUpdateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'teachers:manage');
    const { id } = await params;
    const input = await parseJson(req, teacherUpdateSchema);
    const updated = await updateTeacher(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'teacher.update', entity: 'teacher', entityId: id, summary: `تعديل بيانات معلم (${id})` });
    return json(updated);
  });
}
