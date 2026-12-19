import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { listLevels, createLevel } from '@/server/modules/halaqat';
import { levelSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'levels:read');
    return json(await listLevels(ctx));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'levels:manage');
    const input = await parseJson(req, levelSchema);
    const created = await createLevel(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'level.create', entity: 'level', entityId: created.id, complexId: created.complexId,
      summary: `إنشاء مستوى: ${created.name}${created.complexId ? '' : ' (عام)'}`,
    });
    return json(created, { status: 201 });
  });
}
