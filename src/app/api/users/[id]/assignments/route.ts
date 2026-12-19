import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { createAssignment } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

const schema = z.object({
  role: z.enum(['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN']),
  complexId: z.string().optional().nullable(),
  mosqueId: z.string().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'assignments:manage');
    const { id } = await params;
    const input = await parseJson(req, schema);
    const created = await createAssignment(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'assignment.create', entity: 'roleAssignment', entityId: created.id,
      complexId: created.complexId, mosqueId: created.mosqueId,
      summary: `تعيين دور ${input.role} للمستخدم ${id}`,
    });
    return json(created, { status: 201 });
  });
}
