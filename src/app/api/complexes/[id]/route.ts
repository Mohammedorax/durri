import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateComplex } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const updateSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(24),
  address: z.string().max(300).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'complexes:manage');
    const { id } = await params;
    const input = await parseJson(req, updateSchema);
    const updated = await updateComplex(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'complex.update', entity: 'complex', entityId: id, summary: `تعديل مجمع: ${updated.name}` });
    return json(updated);
  });
}
