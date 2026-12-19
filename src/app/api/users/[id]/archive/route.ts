import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveUser } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const { id } = await params;
    await archiveUser(ctx, id);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'user.archive', entity: 'user', entityId: id, summary: 'أرشفة مستخدم' });
    return json({ ok: true });
  });
}
