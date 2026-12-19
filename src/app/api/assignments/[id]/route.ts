import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { deactivateAssignment } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

/** إلغاء تعيين (إيقاف تفعيله دون حذف نهائي) */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'assignments:manage');
    const { id } = await params;
    await deactivateAssignment(ctx, id);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'assignment.deactivate', entity: 'roleAssignment', entityId: id, summary: 'إلغاء تعيين دور' });
    return json({ ok: true });
  });
}
