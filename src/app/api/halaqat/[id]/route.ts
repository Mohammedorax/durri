import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateHalaqah } from '@/server/modules/halaqat';
import { halaqahSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'halaqat:manage');
    const { id } = await params;
    const input = await parseJson(req, halaqahSchema);
    const updated = await updateHalaqah(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'halaqah.update', entity: 'halaqah', entityId: id, mosqueId: updated.mosqueId, summary: `تعديل حلقة: ${updated.name}` });
    return json(updated);
  });
}
