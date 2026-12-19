// تسجيل تنفيذ بند في خطة طالب: تاريخ + قيم أعمدة المتابعة + ملاحظة
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { addEntry, deleteEntry } from '@/server/modules/student-plans';
import { isoDay } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

const entrySchema = z.object({
  rowId: z.string().min(1),
  date: isoDay('تاريخ التنفيذ يجب أن يكون بصيغة YYYY-MM-DD'),
  note: z.string().max(300).optional().nullable(),
  fields: z.array(z.object({
    columnId: z.string().min(1),
    value: z.string().max(200),
  })).max(20).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const { id } = await params;
    const input = await parseJson(req, entrySchema);
    // بند التسجيل يجب أن يتبع الخطة في المسار نفسه — تحقق مزدوج مسار/جسم
    if (input.rowId && id) {
      const { db } = await import('@/lib/db');
      const row = await db.studentPlanRow.findUnique({ where: { id: input.rowId }, select: { planId: true } });
      if (row && row.planId !== id) return json({ error: { code: 'BAD_REQUEST', message: 'بند التسجيل لا يتبع هذه الخطة' } }, { status: 400 });
    }
    const created = await addEntry(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'planEntry.create', entity: 'planEntry', entityId: created.id,
      summary: `تسجيل تنفيذ بند خطة بتاريخ ${input.date}`,
    });
    return json(created, { status: 201 });
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const entryId = req.nextUrl.searchParams.get('entryId');
    if (!entryId) return json({ error: { code: 'BAD_REQUEST', message: 'entryId مطلوب' } }, { status: 400 });
    await deleteEntry(ctx, entryId);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'planEntry.delete', entity: 'planEntry', entityId: entryId,
      summary: 'حذف تسجيل تنفيذ بند خطة',
    });
    return json({ ok: true });
  });
}
