// وحدة المستخدمين والتعيينات — إدارة مركزية بمدير النظام
import { db } from '@/lib/db';
import { badRequest, conflict, forbidden, notFound } from '@/server/errors';
import { AuthContext, permissionsFor } from '@/server/rbac';
import { hashPassword } from '@/server/passwords';
import { randomBytes } from 'node:crypto';
import { Prisma, Role } from '@prisma/client';

/** أبجدية بلا أحرف ملتبسة لكلمة المرور المؤقتة — تُعرض مرة واحدة ثم يُطلب تغييرها */
const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function generateTempPassword(): string {
  const bytes = randomBytes(12);
  const core = [...bytes].map((b) => TEMP_ALPHABET[b % TEMP_ALPHABET.length]).join('');
  return `${core}9x`; // ضمان رقم ومحرف إضافي
}

export interface ListArgs {
  q?: string;
  page: number; pageSize: number; skip: number; take: number;
  sort?: string; order?: 'asc' | 'desc'; includeArchived?: boolean;
  role?: Role; status?: 'active' | 'inactive' | 'archived';
}

export async function listUsers(ctx: AuthContext, args: ListArgs) {
  // تصفية النطاق: المستخدمون المرتبطون بتعيينات داخل نطاق المدير فقط
  let scopeWhere: Prisma.RoleAssignmentWhereInput = {};
  if (ctx.scopeType === 'complex') scopeWhere = { OR: [{ complexId: ctx.complexId! }, { mosque: { complexId: ctx.complexId! } }] };
  if (ctx.scopeType === 'mosque') scopeWhere = { mosqueId: ctx.mosqueId! };

  const where: Prisma.UserWhereInput = {
    AND: [
      args.q ? {
        OR: [
          { name: { contains: args.q, mode: 'insensitive' } },
          { username: { contains: args.q, mode: 'insensitive' } },
          { phone: { contains: args.q } },
        ],
      } : {},
      args.includeArchived ? {} : { archivedAt: null },
      args.status === 'active' ? { isActive: true } : {},
      args.status === 'inactive' ? { isActive: false } : {},
      args.role ? { assignments: { some: { role: args.role, isActive: true } } } : {},
      ctx.scopeType === 'global' ? {} : { assignments: { some: scopeWhere } },
    ],
  };
  const orderByField = (args.sort ?? 'name') as keyof Prisma.UserOrderByWithRelationInput;
  const order = args.order ?? 'asc';
  const [items, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { [orderByField]: order } as Prisma.UserOrderByWithRelationInput,
      skip: args.skip, take: args.take,
      include: {
        assignments: { where: { isActive: true }, include: { complex: { select: { name: true } }, mosque: { select: { name: true } } } },
      },
    }),
    db.user.count({ where }),
  ]);
  return {
    items: items.map((u) => ({
      id: u.id, username: u.username, name: u.name, phone: u.phone, email: u.email,
      isActive: u.isActive, archivedAt: u.archivedAt, lastActiveAt: u.lastActiveAt, createdAt: u.createdAt,
      assignments: u.assignments.map((a) => ({
        id: a.id, role: a.role, complexId: a.complexId, complexName: a.complex?.name ?? null,
        mosqueId: a.mosqueId, mosqueName: a.mosque?.name ?? null,
      })),
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export function validateAssignmentScope(role: Role, complexId?: string | null, mosqueId?: string | null) {
  if (role === 'ADMIN') {
    if (mosqueId || complexId) throw badRequest('دور مدير النظام عام ولا يُقيّد بمجمع أو مسجد');
    return {};
  }
  if (role === 'COMPLEX_MANAGER') {
    if (!complexId) throw badRequest('دور مدير المجمع يتطلب تحديد مجمع');
    if (mosqueId) throw badRequest('دور مدير المجمع يُعيَّن على مستوى المجمع فقط');
    return { complexId };
  }
  // MOSQUE_SUPERVISOR / TEACHER / STUDENT / GUARDIAN
  if (!mosqueId) throw badRequest('هذا الدور يتطلب تحديد مسجد');
  return { mosqueId };
}

/** التحقق من صحة المعرّفات والعلاقات قبل الحفظ وإرجاع complexId عند وجوده */
export async function assertScopeIdsValid(role: Role, complexId?: string | null, mosqueId?: string | null): Promise<{ complexId?: string }> {
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex || complex.archivedAt) throw badRequest('المجمع المحدد غير موجود أو مؤرشف');
  }
  let resolvedComplex: string | undefined;
  if (mosqueId) {
    const mosque = await db.mosque.findUnique({ where: { id: mosqueId } });
    if (!mosque || mosque.archivedAt) throw badRequest('المسجد المحدد غير موجود أو مؤرشف');
    if (complexId && mosque.complexId !== complexId) throw badRequest('المسجد لا يتبع المجمع المحدد');
    resolvedComplex = mosque.complexId;
  }
  return { complexId: resolvedComplex };
}

export interface CreateUserInput {
  username: string; name: string; password: string;
  phone?: string | null; email?: string | null;
  role: Role; complexId?: string | null; mosqueId?: string | null;
  employeeNo?: string | null; specialization?: string | null;
}

export async function createUser(ctx: AuthContext, input: CreateUserInput) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  if (input.role === 'STUDENT') throw badRequest('حسابات الطلاب تُنشأ من وحدة الطلاب لضمان ربطها بالمسجد والحلقة');
  if (input.role === 'GUARDIAN') throw badRequest('حسابات أولياء الأمور تُنشأ من وحدة الطلاب (ربط ولي أمر) أو بوابة ولي الأمر');
  const scope = validateAssignmentScope(input.role, input.complexId, input.mosqueId);
  await assertScopeIdsValid(input.role, input.complexId, input.mosqueId);
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,64}$/.test(username)) throw badRequest('اسم المستخدم يجب أن يكون حروفاً إنجليزية وأرقاماً (3-64)');
  const exists = await db.user.findUnique({ where: { username } });
  if (exists) throw conflict('اسم المستخدم مستخدم مسبقاً');
  if (input.email) {
    const emailTaken = await db.user.findUnique({ where: { email: input.email } });
    if (emailTaken) throw conflict('البريد الإلكتروني مستخدم مسبقاً');
  }
  const passwordHash = await hashPassword(input.password);
  const user = await db.user.create({
    data: {
      username, name: input.name, phone: input.phone, email: input.email,
      passwordHash,
      assignments: { create: { role: input.role, ...scope } },
      ...(input.role === 'TEACHER' ? { teacherProfile: { create: { employeeNo: input.employeeNo, specialization: input.specialization } } } : {}),
    },
  });
  return { id: user.id, username: user.username, name: user.name };
}

export async function updateUser(ctx: AuthContext, id: string, input: { name?: string; phone?: string | null; email?: string | null }) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.archivedAt) throw notFound('المستخدم غير موجود');
  if (input.email) {
    const emailTaken = await db.user.findUnique({ where: { email: input.email } });
    if (emailTaken && emailTaken.id !== id) throw conflict('البريد الإلكتروني مستخدم مسبقاً');
  }
  return db.user.update({ where: { id }, data: { name: input.name, phone: input.phone, email: input.email } });
}

const ADMIN_GUARD_LOCK_ID = 9_182_734;

/**
 * عمليات تغيّر صلاحيات المديرين تُنفَّذ داخل معاملة واحدة تحت قفل استشاري:
 * فحص «آخر مدير نشط» وعدّه يريان الحالة المثبَّتة بعد انتظار القفل، فلا يعبر مديران متزامنان.
 */
async function withAdminGuard<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMIN_GUARD_LOCK_ID}::bigint)`;
    return fn(tx);
  });
}

async function activeAdminCount(tx: Prisma.TransactionClient, excludeUserId?: string): Promise<number> {
  return tx.roleAssignment.count({
    where: {
      role: 'ADMIN', isActive: true,
      ...(excludeUserId ? { user: { id: { not: excludeUserId } } } : {}),
    },
  });
}

export async function setUserStatus(ctx: AuthContext, id: string, isActive: boolean) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  return withAdminGuard(async (tx) => {
    const user = await tx.user.findUnique({ where: { id }, include: { assignments: { where: { isActive: true } } } });
    if (!user || user.archivedAt) throw notFound('المستخدم غير موجود');
    if (user.id === ctx.userId && !isActive) throw badRequest('لا يمكنك إيقاف حسابك الخاص');
    const isAdmin = user.assignments.some((a) => a.role === 'ADMIN');
    if (isAdmin && !isActive && (await activeAdminCount(tx, user.id)) === 0) {
      throw badRequest('لا يمكن إيقاف آخر مدير نظام نشط');
    }
    // الإيقاف وإبطال الجلسات في المعاملة نفسها: لا حالة أمنية وسطية (حساب موقوف وجلساته حية)
    await tx.user.update({ where: { id }, data: { isActive } });
    if (!isActive) {
      await tx.staffSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return { ok: true };
  });
}

export async function archiveUser(ctx: AuthContext, id: string) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  return withAdminGuard(async (tx) => {
    const user = await tx.user.findUnique({ where: { id }, include: { assignments: { where: { isActive: true } } } });
    if (!user) throw notFound('المستخدم غير موجود');
    if (user.archivedAt) throw badRequest('المستخدم مؤرشف بالفعل');
    if (user.id === ctx.userId) throw badRequest('لا يمكنك أرشفة حسابك الخاص');
    const isAdmin = user.assignments.some((a) => a.role === 'ADMIN');
    if (isAdmin && (await activeAdminCount(tx, user.id)) === 0) {
      throw badRequest('لا يمكن أرشفة آخر مدير نظام نشط');
    }
    // الأرشفة وإبطال الجلسات في المعاملة نفسها
    await tx.user.update({ where: { id }, data: { archivedAt: new Date(), isActive: false } });
    await tx.staffSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  });
}

export async function restoreUser(ctx: AuthContext, id: string) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  const user = await db.user.findUnique({ where: { id } });
  if (!user) throw notFound('المستخدم غير موجود');
  if (!user.archivedAt) throw badRequest('المستخدم غير مؤرشف');
  return db.user.update({ where: { id }, data: { archivedAt: null, isActive: true } });
}

/** إعادة تعيين كلمة المرور: بلا قيمة تولَّد مؤقتة تُعرض مرة واحدة، والجلسات الحية تُبطل في المعاملة نفسها */
export async function resetUserPassword(ctx: AuthContext, id: string, newPassword?: string) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة المستخدمين متاحة لمدير النظام فقط');
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.archivedAt) throw notFound('المستخدم غير موجود');
  const password = newPassword ?? generateTempPassword();
  if (password.length < 8 || password.length > 128) throw badRequest('كلمة المرور من 8 إلى 128 محرفاً');
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id }, data: { passwordHash } }),
    db.staffSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return { temporary: !newPassword, password };
}

export async function createAssignment(ctx: AuthContext, userId: string, input: { role: Role; complexId?: string | null; mosqueId?: string | null }) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة التعيينات متاحة لمدير النظام فقط');
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.archivedAt || !user.isActive) throw badRequest('المستخدم غير موجود أو غير نشط');
  const scope = validateAssignmentScope(input.role, input.complexId, input.mosqueId);
  await assertScopeIdsValid(input.role, input.complexId, input.mosqueId);
  const dupe = await db.roleAssignment.findFirst({
    where: {
      userId, role: input.role, isActive: true,
      complexId: scope.complexId ?? null, mosqueId: scope.mosqueId ?? null,
    },
  });
  if (dupe) throw conflict('هذا التعيين موجود مسبقاً للمستخدم');
  return db.roleAssignment.create({ data: { userId, role: input.role, ...scope } });
}

export async function deactivateAssignment(ctx: AuthContext, assignmentId: string) {
  if (!ctx.permissions.includes('*')) throw forbidden('إدارة التعيينات متاحة لمدير النظام فقط');
  return withAdminGuard(async (tx) => {
    const assignment = await tx.roleAssignment.findUnique({ where: { id: assignmentId } });
    if (!assignment || !assignment.isActive) throw notFound('التعيين غير موجود');
    // «آخر مدير» = لا يوجد أي تعيين ADMIN نشط لمستخدم آخر؛ وجود تعيين واحد لغيرك كافٍ للإلغاء
    if (assignment.role === 'ADMIN' && (await activeAdminCount(tx, assignment.userId)) === 0) {
      throw badRequest('لا يمكن إلغاء تعيين آخر مدير نظام نشط');
    }
    // إلغاء التعيين وإبطال جلساته في المعاملة نفسها (الخادم لا يثق بنطاق قديم)
    await tx.roleAssignment.update({ where: { id: assignmentId }, data: { isActive: false } });
    await tx.staffSession.updateMany({ where: { activeAssignmentId: assignmentId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  });
}

export function roleLabel(role: Role): string {
  const labels: Record<Role, string> = {
    ADMIN: 'مدير النظام', COMPLEX_MANAGER: 'مدير مجمع', MOSQUE_SUPERVISOR: 'مشرف مسجد',
    TEACHER: 'معلم', STUDENT: 'طالب', GUARDIAN: 'ولي أمر',
  };
  return labels[role];
}

export function rolePermissions(role: Role): string[] {
  const p = permissionsFor(role);
  if (p.includes('*')) {
    return ['users:read', 'users:manage', 'assignments:manage', 'complexes:read', 'complexes:manage', 'mosques:read', 'mosques:manage',
      'teachers:read', 'teachers:manage', 'students:read', 'students:manage', 'halaqat:read', 'halaqat:manage',
      'levels:read', 'levels:manage', 'sessions:read', 'sessions:manage', 'attendance:read', 'attendance:manage',
      'plans:read', 'plans:manage', 'activities:read', 'activities:manage', 'settings:read', 'settings:manage',
      'reports:read', 'audit:read', 'imports:manage', 'tokens:manage'];
  }
  return p;
}
