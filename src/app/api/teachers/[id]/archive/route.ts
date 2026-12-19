import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveTeacher } from '@/server/modules/people';
import { logAudit } from '@/server/audit';

const schema = z.object({ archive: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'teachers:manage');
    const { id } = await params;
    const { archive } = await parseJson(req, schema);
    await archiveTeacher(ctx, id, archive);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: archive ? 'teacher.archive' : 'teacher.restore', entity: 'teacher', entityId: id,
      summary: archive ? 'أرشفة معلم' : 'استرجاع معلم',
    });
    return json({ ok: true });
  });
}
