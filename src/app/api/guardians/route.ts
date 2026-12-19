import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listGuardians, createGuardian } from '@/server/modules/people';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    return json(await listGuardians(ctx, parseListArgs(req.nextUrl, ['name', 'createdAt'])));
  });
}

const createSchema = z.object({
  name: z.string().min(2, 'اسم ولي الأمر مطلوب').max(120),
  username: z.string().min(3).max(64),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128),
  phone: z.string().max(20).optional().nullable(),
  studentId: z.string().optional().nullable(),
  relation: z.string().max(40).optional().nullable(),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const input = await parseJson(req, createSchema);
    const created = await createGuardian(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'guardian.create', entity: 'guardian', entityId: created.guardianId,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `إنشاء حساب ولي أمر: ${created.username}${input.studentId ? ' مع ربط بطالب' : ''}`,
    });
    return json(created, { status: 201 });
  });
}
