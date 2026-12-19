// خطة طالب: التفاصيل الكاملة (الصفوف والأعمدة والتنفيذ) والتحديث والحذف
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { getPlan, updatePlan, deletePlan } from '@/server/modules/student-plans';
import { isoDay } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

const updateSchema = z.object({
  status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
  endDate: isoDay('تاريخ الانتهاء يجب أن يكون بصيغة YYYY-MM-DD').optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:read');
    const { id } = await params;
    return json(await getPlan(ctx, id));
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const { id } = await params;
    const input = await parseJson(req, updateSchema);
    const updated = await updatePlan(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'studentPlan.update', entity: 'studentPlan', entityId: id,
      summary: input.status ? `تحديث حالة خطة الطالب إلى ${input.status}` : 'تعديل خطة الطالب',
    });
    return json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const { id } = await params;
    await deletePlan(ctx, id);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'studentPlan.delete', entity: 'studentPlan', entityId: id,
      summary: 'حذف خطة الطالب مع تسجيلاتها',
    });
    return json({ ok: true });
  });
}
