import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { restoreUser } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

/** POST: استرجاع مستخدم مؤرشف — يعود نشطاً وتُنشأ جلساته من جديد عند الدخول */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const { id } = await params;
    const restored = await restoreUser(ctx, id);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'user.restore', entity: 'user', entityId: id,
      summary: `استرجاع مستخدم مؤرشف: ${restored.username}`,
    });
    return json({ ok: true });
  });
}
