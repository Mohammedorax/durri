import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateLevel } from '@/server/modules/halaqat';
import { levelSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'levels:manage');
    const { id } = await params;
    const input = await parseJson(req, levelSchema);
    const updated = await updateLevel(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'level.update', entity: 'level', entityId: id, summary: `تعديل مستوى: ${updated.name}` });
    return json(updated);
  });
}
