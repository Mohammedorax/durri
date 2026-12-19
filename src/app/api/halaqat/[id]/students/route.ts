import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listHalaqahStudents, enrollStudents } from '@/server/modules/halaqat';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:read');
    const { id } = await params;
    return json(await listHalaqahStudents(ctx, id, parseListArgs(req.nextUrl, ['name'])));
  });
}

const enrollSchema = z.object({ studentIds: z.array(z.string()).min(1).max(100) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'halaqat:manage');
    const { id } = await params;
    const { studentIds } = await parseJson(req, enrollSchema);
    const result = await enrollStudents(ctx, id, studentIds);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'halaqah.enroll', entity: 'halaqah', entityId: id,
      summary: `تسجيل ${result.enrolled.length} طالباً في الحلقة`,
      meta: { enrolled: result.enrolled.length, rejected: result.rejected },
    });
    return json(result);
  });
}
