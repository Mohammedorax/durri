import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveComplex } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const schema = z.object({ archive: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'complexes:manage');
    const { id } = await params;
    const { archive } = await parseJson(req, schema);
    const updated = await archiveComplex(ctx, id, archive);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: archive ? 'complex.archive' : 'complex.restore', entity: 'complex', entityId: id, summary: `${archive ? 'أرشفة' : 'استرجاع'} مجمع: ${updated.name}` });
    return json(updated);
  });
}
