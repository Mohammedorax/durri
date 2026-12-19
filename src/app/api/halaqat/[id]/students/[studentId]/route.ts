import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { unenrollStudent } from '@/server/modules/halaqat';
import { logAudit } from '@/server/audit';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; studentId: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'halaqat:manage');
    const { id, studentId } = await params;
    await unenrollStudent(ctx, id, studentId);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'halaqah.unenroll', entity: 'halaqah', entityId: id, summary: `إخراج طالب من الحلقة (${studentId})` });
    return json({ ok: true });
  });
}
