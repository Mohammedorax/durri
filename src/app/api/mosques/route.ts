import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listMosques, createMosque } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const createSchema = z.object({
  complexId: z.string().min(1, 'المجمع مطلوب'),
  name: z.string().min(2, 'اسم المسجد مطلوب').max(120),
  address: z.string().max(300).optional().nullable(),
});

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'mosques:read');
    const url = req.nextUrl;
    return json(await listMosques(ctx, { ...parseListArgs(url, ['name', 'createdAt']), complexId: url.searchParams.get('complexId') ?? undefined }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'mosques:manage');
    const input = await parseJson(req, createSchema);
    const created = await createMosque(ctx, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'mosque.create', entity: 'mosque', entityId: created.id, complexId: created.complexId, summary: `إنشاء مسجد: ${created.name}` });
    return json(created, { status: 201 });
  });
}
