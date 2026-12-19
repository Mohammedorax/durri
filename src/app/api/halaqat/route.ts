import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listHalaqat, createHalaqah } from '@/server/modules/halaqat';
import { halaqahSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'halaqat:read');
    const url = req.nextUrl;
    return json(await listHalaqat(ctx, {
      ...parseListArgs(url, ['name', 'createdAt']),
      mosqueId: url.searchParams.get('mosqueId') ?? undefined,
      teacherId: url.searchParams.get('teacherId') ?? undefined,
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'halaqat:manage');
    const input = await parseJson(req, halaqahSchema);
    const created = await createHalaqah(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'halaqah.create', entity: 'halaqah', entityId: created.id, mosqueId: created.mosqueId,
      summary: `إنشاء حلقة: ${created.name}`,
    });
    return json(created, { status: 201 });
  });
}
