// مسار سطر راتب: تعديل مبالغ/ملاحظة أو إرجاع سطر معتمد إلى «مستحق»
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updatePayroll } from '@/server/modules/payroll';
import { payrollUpdateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'payroll:manage');
    const { id } = await params;
    const input = await parseJson(req, payrollUpdateSchema);
    const row = await updatePayroll(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'payroll.update', entity: 'teacher_salary', entityId: id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `تعديل سطر راتب (${id})${input.status === 'PENDING' ? ' وإرجاعه إلى مستحق' : ''}`,
    });
    return json(row);
  });
}
