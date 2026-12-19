import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateSession } from '@/server/modules/learning';
import { sessionUpdateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'sessions:manage');
    const { id } = await params;
    const input = await parseJson(req, sessionUpdateSchema);
    const updated = await updateSession(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'session.update', entity: 'recitationSession', entityId: id, summary: 'تعديل جلسة تسميع' });
    return json(updated);
  });
}
