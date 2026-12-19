import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { setUserStatus } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

const schema = z.object({ isActive: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const { id } = await params;
    const { isActive } = await parseJson(req, schema);
    await setUserStatus(ctx, id, isActive);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: isActive ? 'user.activate' : 'user.deactivate', entity: 'user', entityId: id, summary: isActive ? 'إعادة تفعيل مستخدم' : 'إيقاف وصول مستخدم' });
    return json({ ok: true });
  });
}
