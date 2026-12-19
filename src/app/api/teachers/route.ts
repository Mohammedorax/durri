import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listTeachers, createTeacher } from '@/server/modules/people';
import { teacherSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'teachers:read');
    const url = req.nextUrl;
    // ?mosqueId= معلمو مسجد محدد (أو بلا حلقات نشطة) — يستهلكه حوار إسناد الحلقات
    return json(await listTeachers(ctx, {
      ...parseListArgs(url, ['name', 'createdAt']),
      mosqueId: url.searchParams.get('mosqueId') ?? undefined,
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'teachers:manage');
    const input = await parseJson(req, teacherSchema);
    const created = await createTeacher(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'teacher.create', entity: 'teacher', entityId: created.teacherId,
      mosqueId: input.mosqueId,
      summary: `إضافة معلم: ${input.name}`,
    });
    return json(created, { status: 201 });
  });
}
