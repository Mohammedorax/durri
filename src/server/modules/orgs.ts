// وحدة الهيكل التنظيمي: المجمعات والمساجد
import { db } from '@/lib/db';
import { ApiError, badRequest, conflict, notFound } from '@/server/errors';
import { AuthContext, assertInScope, mosqueScopeFilter } from '@/server/rbac';
import { Prisma } from '@prisma/client';

export interface ListArgs {
  q?: string;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sort?: string;
  order?: 'asc' | 'desc';
  includeArchived?: boolean;
}

export async function listComplexes(ctx: AuthContext, args: ListArgs) {
  const where: Prisma.ComplexWhereInput = {
    OR: args.q ? [{ name: { contains: args.q, mode: 'insensitive' } }, { code: { contains: args.q, mode: 'insensitive' } }] : undefined,
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...(ctx.scopeType !== 'global' ? { id: ctx.complexId! } : {}),
  };
  const [items, total] = await Promise.all([
    db.complex.findMany({
      where,
      orderBy: { name: args.order ?? 'asc' },
      skip: args.skip, take: args.take,
      include: { _count: { select: { mosques: true } } },
    }),
    db.complex.count({ where }),
  ]);
  return { items: items.map(({ _count, ...c }) => ({ ...c, mosquesCount: _count.mosques })), total, page: args.page, pageSize: args.pageSize };
}

const complexInput = (v: { name: string; code: string; address?: string | null; phone?: string | null }) => v;

export async function createComplex(ctx: AuthContext, input: unknown) {
  if (!ctx.permissions.includes('*')) throw new ApiError(403, 'FORBIDDEN', 'إدارة المجمعات متاحة لمدير النظام فقط');
  const { name, code, address, phone } = complexInput(input as never);
  const exists = await db.complex.findUnique({ where: { code } });
  if (exists) throw conflict('رمز المجمع مستخدم مسبقاً');
  const created = await db.complex.create({ data: { name, code, address, phone } });
  return created;
}

export async function updateComplex(ctx: AuthContext, id: string, input: unknown) {
  if (!ctx.permissions.includes('*')) throw new ApiError(403, 'FORBIDDEN', 'إدارة المجمعات متاحة لمدير النظام فقط');
  const { name, code, address, phone } = complexInput(input as never);
  const current = await db.complex.findUnique({ where: { id } });
  if (!current) throw notFound('المجمع غير موجود');
  if (code !== current.code) {
    const exists = await db.complex.findUnique({ where: { code } });
    if (exists) throw conflict('رمز المجمع مستخدم مسبقاً');
  }
  return db.complex.update({ where: { id }, data: { name, code, address, phone } });
}

export async function archiveComplex(ctx: AuthContext, id: string, archive: boolean) {
  if (!ctx.permissions.includes('*')) throw new ApiError(403, 'FORBIDDEN', 'إدارة المجمعات متاحة لمدير النظام فقط');
  const current = await db.complex.findUnique({
    where: { id },
    include: { mosques: { where: { archivedAt: null } } },
  });
  if (!current) throw notFound('المجمع غير موجود');
  if (archive) {
    if (!current.isActive) throw badRequest('المجمع موقوف بالفعل، أرشفه بعد إيقافه');
    if (current.mosques.length > 0) {
      throw badRequest(`لا يمكن أرشفة المجمع قبل أرشفة مساجده (${current.mosques.length} مسجد نشط)`);
    }
    return db.complex.update({ where: { id }, data: { archivedAt: new Date(), isActive: false } });
  }
  return db.complex.update({ where: { id }, data: { archivedAt: null, isActive: true } });
}

// ===== المساجد =====

export async function listMosques(ctx: AuthContext, args: ListArgs & { complexId?: string }) {
  const where: Prisma.MosqueWhereInput = {
    name: args.q ? { contains: args.q, mode: 'insensitive' } : undefined,
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...mosqueScopeFilter(ctx),
    ...(ctx.scopeType === 'global' && args.complexId ? { complexId: args.complexId } : {}),
  };
  const [items, total] = await Promise.all([
    db.mosque.findMany({
      where,
      orderBy: { name: args.order ?? 'asc' },
      skip: args.skip, take: args.take,
      include: { complex: { select: { name: true } }, _count: { select: { halaqat: true, students: true } } },
    }),
    db.mosque.count({ where }),
  ]);
  return {
    items: items.map(({ _count, ...m }) => ({
      ...m, complexName: m.complex.name, halaqatCount: _count.halaqat, studentsCount: _count.students,
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface MosqueInput { complexId: string; name: string; address?: string | null }

export async function resolveMosqueInput(ctx: AuthContext, input: MosqueInput): Promise<MosqueInput> {
  // التحقق من وجود المجمع وصحة العلاقة قبل الحفظ
  const complex = await db.complex.findUnique({ where: { id: input.complexId } });
  if (!complex || complex.archivedAt || !complex.isActive) throw badRequest('المجمع المحدد غير موجود أو غير نشط');
  assertInScope(ctx, { complexId: input.complexId });
  return input;
}

export async function createMosque(ctx: AuthContext, input: unknown) {
  const { complexId, name, address } = await resolveMosqueInput(ctx, input as MosqueInput);
  return db.mosque.create({ data: { complexId, name, address } });
}

export async function updateMosque(ctx: AuthContext, id: string, input: unknown) {
  const current = await db.mosque.findUnique({ where: { id } });
  if (!current) throw notFound('المسجد غير موجود');
  assertInScope(ctx, { complexId: current.complexId, mosqueId: current.id });
  const { complexId, name, address } = await resolveMosqueInput(ctx, input as MosqueInput);
  if (complexId !== current.complexId) {
    // تغيير مجمع مسجد به بيانات يترك الطلاب والأنشطة على مجمعهم القديم بلازام مع مسجدهم
    const used = await db.$transaction([
      db.student.count({ where: { mosqueId: id } }),
      db.halaqah.count({ where: { mosqueId: id } }),
      db.activity.count({ where: { mosqueId: id } }),
    ]);
    if (used.some((n) => n > 0)) {
      throw badRequest('لا يمكن تغيير مجمع مسجد به طلاب أو حلقات أو أنشطة؛ أنشئ مسجداً جديداً في المجمع الآخر');
    }
  }
  return db.mosque.update({ where: { id }, data: { complexId, name, address } });
}

export async function archiveMosque(ctx: AuthContext, id: string, archive: boolean) {
  const current = await db.mosque.findUnique({
    where: { id },
    include: { halaqat: { where: { archivedAt: null } }, students: { where: { archivedAt: null } } },
  });
  if (!current) throw notFound('المسجد غير موجود');
  assertInScope(ctx, { complexId: current.complexId, mosqueId: current.id });
  if (archive) {
    if (current.halaqat.length > 0 || current.students.length > 0) {
      throw badRequest(`لا يمكن أرشفة المسجد؛ يحتوي ${current.halaqat.length} حلقة و${current.students.length} طالب نشط`);
    }
    return db.mosque.update({ where: { id }, data: { archivedAt: new Date(), isActive: false } });
  }
  return db.mosque.update({ where: { id }, data: { archivedAt: null, isActive: true } });
}

/** قائمة المساجد المتاحة للمستخدم (للقوائم المنسدلة) */
export async function allowedMosques(ctx: AuthContext) {
  const where: Prisma.MosqueWhereInput = { isActive: true, archivedAt: null, ...mosqueScopeFilter(ctx) };
  return db.mosque.findMany({ where, orderBy: { name: 'asc' }, select: { id: true, name: true, complexId: true, complex: { select: { name: true } } } });
}

export async function allowedComplexes(ctx: AuthContext) {
  const where: Prisma.ComplexWhereInput = { isActive: true, archivedAt: null, ...(ctx.scopeType !== 'global' ? { id: ctx.complexId! } : {}) };
  return db.complex.findMany({ where, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true } });
}
