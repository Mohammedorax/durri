import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveSession } from '@/server/modules/learning';
import { logAudit } from '@/server/audit';

const schema = z.object({ archive: z.boolean().optional() });

/** POST: أرشفة جلسة (افتراضي) أو استرجاعها مع archive=false */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'sessions:manage');
    const { id } = await params;
    const { archive = true } = await parseJson(req, schema);
    await archiveSession(ctx, id, archive);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: archive ? 'session.archive' : 'session.restore', entity: 'recitationSession', entityId: id,
      summary: archive ? 'أرشفة جلسة تسميع' : 'استرجاع جلسة تسميع مؤرشفة',
    });
    return json({ ok: true });
  });
}
