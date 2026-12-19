import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listUsers, createUser } from '@/server/modules/users';
import { logAudit } from '@/server/audit';
import { Role } from '@prisma/client';

const roleEnum = z.enum(['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN']);
const ROLES = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN'] as const satisfies readonly Role[];
const USER_STATUSES = ['active', 'inactive', 'archived'] as const;

const listQuery = roleEnum.optional();
export type ListQuery = typeof listQuery;

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:read');
    const url = req.nextUrl;
    const args = parseListArgs(url, ['name', 'username', 'createdAt', 'lastActiveAt']);
    return json(await listUsers(ctx, {
      ...args,
      role: enumParam(url, 'role', ROLES),
      status: enumParam(url, 'status', USER_STATUSES),
    }));
  });
}

const createSchema = z.object({
  username: z.string().min(3).max(64),
  name: z.string().min(2, 'الاسم مطلوب').max(120),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128),
  phone: z.string().max(20).optional().nullable(),
  email: z.string().email('بريد إلكتروني غير صالح').optional().nullable().or(z.literal('')),
  role: roleEnum,
  complexId: z.string().optional().nullable(),
  mosqueId: z.string().optional().nullable(),
  employeeNo: z.string().max(24).optional().nullable(),
  specialization: z.string().max(120).optional().nullable(),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const input = await parseJson(req, createSchema);
    const created = await createUser(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'user.create', entity: 'user', entityId: created.id,
      summary: `إنشاء مستخدم: ${created.username} (${input.role})`,
      meta: { role: input.role, complexId: input.complexId, mosqueId: input.mosqueId },
    });
    return json(created, { status: 201 });
  });
}
