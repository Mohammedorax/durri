import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { transferStudent } from '@/server/modules/people';
import { logAudit } from '@/server/audit';

const schema = z.object({
  mosqueId: z.string().optional(),
  halaqahId: z.string().optional().nullable(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:manage');
    const { id } = await params;
    const input = await parseJson(req, schema);
    const updated = await transferStudent(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'student.transfer', entity: 'student', entityId: id,
      mosqueId: updated.mosqueId,
      summary: `نقل الطالب ${updated.name} إلى ${updated.mosqueId === input.mosqueId ? 'حلقة أخرى' : 'مسجد/حلقة آخر'}`,
      meta: { mosqueId: updated.mosqueId, halaqahId: updated.halaqahId },
    });
    return json(updated);
  });
}
