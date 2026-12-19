import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateUser } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

const updateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const { id } = await params;
    const input = await parseJson(req, updateSchema);
    const updated = await updateUser(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'user.update', entity: 'user', entityId: id, summary: `تعديل بيانات المستخدم: ${updated.username}` });
    return json({ id: updated.id, name: updated.name, phone: updated.phone, email: updated.email });
  });
}
