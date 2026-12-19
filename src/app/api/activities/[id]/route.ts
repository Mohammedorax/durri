import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateActivity } from '@/server/modules/activities';
import { activitySchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:manage');
    const { id } = await params;
    const input = await parseJson(req, activitySchema);
    const updated = await updateActivity(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'activity.update', entity: 'activity', entityId: id, summary: `تعديل نشاط: ${updated.title}` });
    return json(updated);
  });
}
