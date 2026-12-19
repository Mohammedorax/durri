// اعتماد صرف راتب: يثبّت الحالة PAID بتاريخ الصرف ووسيلة الدفع
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { markPaid } from '@/server/modules/payroll';
import { payrollPaySchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'payroll:manage');
    const { id } = await params;
    const { paidMethod } = await parseJson(req, payrollPaySchema);
    const row = await markPaid(ctx, id, paidMethod ?? null);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'payroll.pay', entity: 'teacher_salary', entityId: id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `اعتماد صرف راتب (${id})${paidMethod ? ` — ${paidMethod}` : ''}`,
    });
    return json(row);
  });
}
