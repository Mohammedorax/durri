// خطط الطلاب: القائمة والإنشاء من قالب — لطالب واحد أو لكل طلاب حلقة داخل النطاق
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listPlans, createPlansFromTemplate } from '@/server/modules/student-plans';
import { isoDay } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

const PLAN_STATUSES = ['ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;

const createSchema = z.object({
  templateId: z.string().min(1),
  studentId: z.string().optional(),
  halaqahId: z.string().optional(),
  startDate: isoDay('تاريخ البدء يجب أن يكون بصيغة YYYY-MM-DD'),
  endDate: isoDay('تاريخ الانتهاء يجب أن يكون بصيغة YYYY-MM-DD').optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
}).superRefine((v, ctx) => {
  if (!v.studentId && !v.halaqahId) ctx.addIssue({ code: 'custom', message: 'حدد طالباً أو حلقة لصدور الخطة' });
  if (v.studentId && v.halaqahId) ctx.addIssue({ code: 'custom', message: 'حدد طالباً أو حلقة — ليس كليهما' });
});

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:read');
    const url = req.nextUrl;
    return json(await listPlans(ctx, {
      ...parseListArgs(url, ['startDate', 'createdAt']),
      studentId: url.searchParams.get('studentId') ?? undefined,
      halaqahId: url.searchParams.get('halaqahId') ?? undefined,
      status: enumParam(url, 'status', PLAN_STATUSES),
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const input = await parseJson(req, createSchema);
    const result = await createPlansFromTemplate(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'studentPlan.create', entity: 'studentPlan', entityId: result.planIds[0] ?? 'none',
      summary: `إصدار خطط من قالب: ${result.createdCount} خطة${result.skippedCount ? ` وتخطي ${result.skippedCount} لهم خطة نشطة` : ''}`,
    });
    return json(result, { status: 201 });
  });
}
