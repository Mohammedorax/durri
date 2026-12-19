import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateGuardian } from '@/server/modules/people';
import { logAudit } from '@/server/audit';

const updateSchema = z.object({
  name: z.string().min(2, 'الاسم مطلوب').max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
});

/** PATCH: تعديل بيانات ولي أمر (الاسم والجوال) — كان التعديل من الواجهة يرسل إلى مسار غير موجود فيفشل دائماً */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const { id } = await params;
    const input = await parseJson(req, updateSchema);
    const updated = await updateGuardian(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'guardian.update', entity: 'guardian', entityId: id,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `تعديل بيانات ولي أمر: ${updated.name}`,
    });
    return json({ id, name: updated.name, phone: updated.phone });
  });
}
