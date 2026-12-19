import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveMosque } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const schema = z.object({ archive: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'mosques:manage');
    const { id } = await params;
    const { archive } = await parseJson(req, schema);
    const updated = await archiveMosque(ctx, id, archive);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: archive ? 'mosque.archive' : 'mosque.restore', entity: 'mosque', entityId: id, complexId: updated.complexId, mosqueId: updated.id, summary: `${archive ? 'أرشفة' : 'استرجاع'} مسجد: ${updated.name}` });
    return json(updated);
  });
}
