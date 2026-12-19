// مسار اختبار: تعديل الرصد أو حذف الاختبار
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateExam, deleteExam } from '@/server/modules/exams';
import { examUpdateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'exams:manage');
    const { id } = await params;
    const input = await parseJson(req, examUpdateSchema);
    const row = await updateExam(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'exam.update', entity: 'exam', entityId: id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `تعديل اختبار (${id})`,
    });
    return json(row);
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'exams:manage');
    const { id } = await params;
    await deleteExam(ctx, id);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'exam.delete', entity: 'exam', entityId: id,
      summary: `حذف اختبار (${id})`,
    });
    return json({ ok: true });
  });
}
