import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateMosque } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const updateSchema = z.object({
  complexId: z.string().min(1),
  name: z.string().min(2).max(120),
  address: z.string().max(300).optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'mosques:manage');
    const { id } = await params;
    const input = await parseJson(req, updateSchema);
    const updated = await updateMosque(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'mosque.update', entity: 'mosque', entityId: id, complexId: updated.complexId, mosqueId: updated.id, summary: `تعديل مسجد: ${updated.name}` });
    return json(updated);
  });
}
