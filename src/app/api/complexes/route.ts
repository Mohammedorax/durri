import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listComplexes, createComplex } from '@/server/modules/orgs';
import { logAudit } from '@/server/audit';

const createSchema = z.object({
  name: z.string().min(2, 'اسم المجمع مطلوب').max(120),
  code: z.string().min(2).max(24),
  address: z.string().max(300).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
});

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'complexes:read');
    return json(await listComplexes(ctx, parseListArgs(req.nextUrl, ['name', 'code', 'createdAt'])));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'complexes:manage');
    const input = await parseJson(req, createSchema);
    const created = await createComplex(ctx, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'complex.create', entity: 'complex', entityId: created.id, summary: `إنشاء مجمع: ${created.name}`, ip: req.headers.get('x-forwarded-for') });
    return json(created, { status: 201 });
  });
}
