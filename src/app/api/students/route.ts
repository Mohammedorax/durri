import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listStudents, createStudent } from '@/server/modules/people';
import { studentSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { Gender } from '@prisma/client';

const GENDERS = ['MALE', 'FEMALE'] as const satisfies readonly Gender[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:read');
    const url = req.nextUrl;
    return json(await listStudents(ctx, {
      ...parseListArgs(url, ['name', 'studentCode', 'createdAt']),
      mosqueId: url.searchParams.get('mosqueId') ?? undefined,
      halaqahId: url.searchParams.get('halaqahId') ?? undefined,
      levelId: url.searchParams.get('levelId') ?? undefined,
      gender: enumParam(url, 'gender', GENDERS),
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:manage');
    const input = await parseJson(req, studentSchema);
    const created = await createStudent(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'student.create', entity: 'student', entityId: created.id,
      complexId: created.complexId, mosqueId: created.mosqueId,
      summary: `تسجيل طالب جديد: ${created.name} (${created.studentCode})`,
    });
    return json(created, { status: 201 });
  });
}
