import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listPlanItems, createPlanItem, updatePlanItem, deletePlanItem } from '@/server/modules/learning';
import { isoDay } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { PlanKind, PlanStatus } from '@prisma/client';

const PLAN_STATUSES = ['PENDING', 'IN_PROGRESS', 'DONE'] as const satisfies readonly PlanStatus[];
const PLAN_KINDS = ['MEMORIZE', 'REVIEW'] as const satisfies readonly PlanKind[];

const planSchema = z.object({
  studentId: z.string().min(1),
  kind: z.enum(['MEMORIZE', 'REVIEW']),
  surahNumber: z.number().int().min(1).max(114),
  fromAyah: z.number().int().min(1).max(286).optional().nullable(),
  toAyah: z.number().int().min(1).max(286).optional().nullable(),
  targetDate: isoDay('التاريخ المستهدف يجب أن يكون بصيغة YYYY-MM-DD').optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
});

const planUpdateSchema = planSchema.omit({ studentId: true }).partial().extend({
  status: z.enum(['PENDING', 'IN_PROGRESS', 'DONE']).optional(),
});

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:read');
    const url = req.nextUrl;
    return json(await listPlanItems(ctx, {
      ...parseListArgs(url, ['targetDate']),
      studentId: url.searchParams.get('studentId') ?? undefined,
      status: enumParam(url, 'status', PLAN_STATUSES),
      kind: enumParam(url, 'kind', PLAN_KINDS),
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const input = await parseJson(req, planSchema);
    const created = await createPlanItem(ctx, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'plan.create', entity: 'planItem', entityId: created.id, summary: `إضافة بند خطة للطالب (${input.studentId})` });
    return json(created, { status: 201 });
  });
}

export async function PATCH(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const url = req.nextUrl;
    const id = url.searchParams.get('id');
    if (!id) return json({ error: { code: 'BAD_REQUEST', message: 'id مطلوب' } }, { status: 400 });
    const input = await parseJson(req, planUpdateSchema);
    const updated = await updatePlanItem(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'plan.update', entity: 'planItem', entityId: id, summary: 'تعديل بند خطة' });
    return json(updated);
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plans:manage');
    const url = req.nextUrl;
    const id = url.searchParams.get('id');
    if (!id) return json({ error: { code: 'BAD_REQUEST', message: 'id مطلوب' } }, { status: 400 });
    await deletePlanItem(ctx, id);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'plan.delete', entity: 'planItem', entityId: id, summary: 'حذف بند خطة' });
    return json({ ok: true });
  });
}
