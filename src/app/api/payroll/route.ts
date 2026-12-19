// مسارات الرواتب: عرض ملخص شهري + تسجيل/تحديث سطر راتب
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listPayroll, upsertPayroll } from '@/server/modules/payroll';
import { payrollSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { badRequest } from '@/server/errors';
import { PayrollStatus } from '@prisma/client';

const PAYROLL_STATUSES = ['PENDING', 'PAID'] as const satisfies readonly PayrollStatus[];

function monthArgs(url: URL): { year: number; month: number } {
  const year = Number(url.searchParams.get('year') || new Date().getFullYear());
  const month = Number(url.searchParams.get('month') || new Date().getMonth() + 1);
  if (!Number.isInteger(year) || year < 2020 || year > 2100) throw badRequest('سنة غير صالحة');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw badRequest('شهر غير صالح');
  return { year, month };
}

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'payroll:read');
    const base = parseListArgs(req.nextUrl, ['createdAt']);
    return json(await listPayroll(ctx, { ...base, ...monthArgs(req.nextUrl), status: enumParam(req.nextUrl, 'status', PAYROLL_STATUSES) }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'payroll:manage');
    const input = await parseJson(req, payrollSchema);
    const row = await upsertPayroll(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'payroll.upsert', entity: 'teacher_salary', entityId: row.id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `تسجيل راتب شهر ${input.month}/${input.year} — صافي ${row.baseAmount + row.bonus - row.deduction} ريال`,
    });
    return json(row, { status: 201 });
  });
}
