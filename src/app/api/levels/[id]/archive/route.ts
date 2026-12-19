import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveLevel } from '@/server/modules/halaqat';
import { logAudit } from '@/server/audit';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'levels:manage');
    const { id } = await params;
    const updated = await archiveLevel(ctx, id);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'level.archive', entity: 'level', entityId: id, summary: `إيقاف مستوى: ${updated.name}` });
    return json(updated);
  });
}
