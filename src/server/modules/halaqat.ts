// وحدة الحلقات والمستويات والتسجيل
import { db } from '@/lib/db';
import { badRequest, conflict, forbidden, notFound } from '@/server/errors';
import { AuthContext, assertInScope, requireTeacherProfile, halaqahScopeFilter, scopedMosqueId } from '@/server/rbac';
import { Prisma, Gender } from '@prisma/client';
import { ListArgs } from './list';

// ============ حلقات التحفيظ ============

export async function listHalaqat(ctx: AuthContext, args: ListArgs & { mosqueId?: string; teacherId?: string }) {
  // المعلم يرى حلقاته فقط — وفلتر teacherId من الطلب لا يتجاوز هذا القيد
  const ownTeacherOnly = ctx.role === 'TEACHER' ? requireTeacherProfile(ctx) : null;
  const where: Prisma.HalaqahWhereInput = {
    name: args.q ? { contains: args.q, mode: 'insensitive' } : undefined,
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...halaqahScopeFilter(ctx),
    mosqueId: scopedMosqueId(ctx, args.mosqueId),
    teacherId: ownTeacherOnly ?? args.teacherId,
  };
  const [items, total] = await Promise.all([
    db.halaqah.findMany({
      where,
      orderBy: { name: args.order ?? 'asc' },
      skip: args.skip, take: args.take,
      include: {
        mosque: { select: { name: true, complexId: true } },
        teacher: { include: { user: { select: { name: true } } } },
        level: { select: { name: true } },
        _count: { select: { students: { where: { archivedAt: null } } } },
      },
    }),
    db.halaqah.count({ where }),
  ]);
  return {
    items: items.map(({ _count, ...h }) => ({
      ...h,
      mosqueName: h.mosque.name,
      teacherName: h.teacher?.user.name ?? null,
      levelName: h.level?.name ?? null,
      studentsCount: _count.students,
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface HalaqahInput {
  mosqueId: string;
  name: string;
  capacity?: number | null;
  teacherId?: string | null;
  levelId?: string | null;
  schedule?: { days: number[]; time: string } | null;
  gender?: Gender | null;
  color?: string | null;
  notes?: string | null;
}

export async function resolveHalaqahInput(ctx: AuthContext, input: HalaqahInput) {
  const mosque = await db.mosque.findUnique({ where: { id: input.mosqueId } });
  if (!mosque || mosque.archivedAt || !mosque.isActive) throw badRequest('المسجد غير موجود أو غير نشط');
  assertInScope(ctx, { complexId: mosque.complexId, mosqueId: input.mosqueId });
  if (input.teacherId) {
    const teacher = await db.teacher.findUnique({
      where: { id: input.teacherId },
      include: { user: { include: { assignments: { where: { isActive: true }, include: { mosque: true } } } } },
    });
    if (!teacher || teacher.archivedAt) throw badRequest('المعلم المحدد غير موجود أو مؤرشف');
    const covers = teacher.user.assignments.some((a) =>
      a.mosqueId === input.mosqueId ||
      (a.complexId && a.complexId === mosque.complexId) ||
      (a.mosque && a.mosque.complexId === mosque.complexId),
    );
    if (!covers) throw badRequest('المعلم ليس ضمن نطاق هذا المسجد');
  }
  if (input.levelId) {
    const level = await db.level.findUnique({ where: { id: input.levelId } });
    if (!level || !level.isActive) throw badRequest('المستوى غير موجود');
    if (level.complexId && level.complexId !== mosque.complexId) throw badRequest('المستوى لا يتبع مجمع المسجد');
  }
  if (input.capacity !== undefined && input.capacity !== null && input.capacity < 1) throw badRequest('سعة الحلقة يجب أن تكون رقماً موجباً');
  if (input.schedule) {
    const days = input.schedule.days ?? [];
    if (!Array.isArray(days) || days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw badRequest('أيام الجدول غير صحيحة');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.schedule.time ?? '')) throw badRequest('وقت الحلقة يجب أن يكون بصيغة HH:MM');
  }
  return mosque;
}

export async function createHalaqah(ctx: AuthContext, input: HalaqahInput) {
  const mosque = await resolveHalaqahInput(ctx, input);
  return db.halaqah.create({
    data: {
      mosqueId: mosque.id,
      name: input.name,
      capacity: input.capacity,
      teacherId: input.teacherId,
      levelId: input.levelId,
      schedule: (input.schedule ?? undefined) as never,
      gender: input.gender,
      color: input.color ?? null,
      notes: input.notes,
    },
  });
}

export async function updateHalaqah(ctx: AuthContext, id: string, input: HalaqahInput) {
  const current = await db.halaqah.findUnique({ where: { id } });
  if (!current) throw notFound('الحلقة غير موجودة');
  const mosque = await resolveHalaqahInput(ctx, input);
  if (current.mosqueId !== mosque.id) throw badRequest('لا يمكن تغيير مسجد الحلقة؛ أنشئ حلقة جديدة في المسجد الآخر');
  // فحص السعة الجديدة + التحديث داخل معاملة تحت قفل الحلقة (يتسلسل مع التسجيل/النقل/الإنشاء المتزامن)
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('halaqah-capacity'), hashtext(${id}))`;
    const fresh = await tx.halaqah.findUnique({ where: { id }, select: { archivedAt: true } });
    if (!fresh) throw notFound('الحلقة غير موجودة');
    if (input.capacity !== undefined && input.capacity !== null) {
      const count = await tx.student.count({ where: { halaqahId: id, archivedAt: null } });
      if (count > input.capacity) throw badRequest(`عدد الطلاب الحالي (${count}) يتجاوز السعة الجديدة`);
    }
    return tx.halaqah.update({
      where: { id },
      data: {
        name: input.name,
        capacity: input.capacity,
        teacherId: input.teacherId,
        levelId: input.levelId,
        schedule: (input.schedule ?? undefined) as never,
        gender: input.gender,
        color: input.color === undefined ? undefined : (input.color ?? null),
        notes: input.notes,
      },
    });
  });
}

export async function archiveHalaqah(ctx: AuthContext, id: string, archive: boolean) {
  const current = await db.halaqah.findUnique({
    where: { id },
    include: { students: { where: { archivedAt: null } } },
  });
  if (!current) throw notFound('الحلقة غير موجودة');
  const mosque = await db.mosque.findUnique({ where: { id: current.mosqueId } });
  assertInScope(ctx, { complexId: mosque?.complexId, mosqueId: current.mosqueId });
  if (archive) {
    if (current.students.length > 0) throw badRequest(`لا يمكن أرشفة الحلقة؛ بها ${current.students.length} طالب نشط، انقلهم أولاً`);
    return db.halaqah.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  return db.halaqah.update({ where: { id }, data: { archivedAt: null } });
}

export async function enrollStudents(ctx: AuthContext, halaqahId: string, studentIds: string[]) {
  const halaqah = await db.halaqah.findUnique({ where: { id: halaqahId }, include: { mosque: true } });
  if (!halaqah || halaqah.archivedAt) throw notFound('الحلقة غير موجودة');
  assertInScope(ctx, { complexId: halaqah.mosque.complexId, mosqueId: halaqah.mosqueId });
  if (studentIds.length === 0) throw badRequest('لم يتم تحديد أي طالب');
  return db.$transaction(async (tx) => {
    // قفل سعة الحلقة: الفحص والإضافة ذرّيان أمام التسجيلات/النقل المتزامنة
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('halaqah-capacity'), hashtext(${halaqahId}))`;
    const fresh = await tx.halaqah.findUnique({ where: { id: halaqahId }, select: { capacity: true, archivedAt: true } });
    if (!fresh || fresh.archivedAt) throw notFound('الحلقة غير موجودة');
    if (fresh.capacity) {
      const current = await tx.student.count({ where: { halaqahId, archivedAt: null } });
      if (current + studentIds.length > fresh.capacity) {
        throw badRequest(`سعة الحلقة ${fresh.capacity} والمسجَّلون حالياً ${current}؛ لا يمكن إضافة ${studentIds.length}`);
      }
    }
    const students = await tx.student.findMany({ where: { id: { in: studentIds }, archivedAt: null } });
    if (students.length !== studentIds.length) throw badRequest('بعض الطلاب المحددين غير موجودين أو مؤرشفين');
    const results: { enrolled: string[]; rejected: { id: string; reason: string }[] } = { enrolled: [], rejected: [] };
    for (const s of students) {
      if (s.mosqueId !== halaqah.mosqueId) {
        results.rejected.push({ id: s.id, reason: 'الطالب يتبع مسجداً آخر؛ استخدم إجراء النقل' });
        continue;
      }
      if (s.halaqahId === halaqahId) {
        results.rejected.push({ id: s.id, reason: 'مسجل في هذه الحلقة بالفعل' });
        continue;
      }
      if (s.halaqahId) {
        await tx.enrollment.updateMany({ where: { studentId: s.id, halaqahId: s.halaqahId, leftAt: null }, data: { leftAt: new Date() } });
      }
      await tx.enrollment.create({ data: { studentId: s.id, halaqahId } });
      await tx.student.update({ where: { id: s.id }, data: { halaqahId } });
      results.enrolled.push(s.id);
    }
    return results;
  });
}

export async function unenrollStudent(ctx: AuthContext, halaqahId: string, studentId: string) {
  const halaqah = await db.halaqah.findUnique({ where: { id: halaqahId }, include: { mosque: true } });
  if (!halaqah) throw notFound('الحلقة غير موجودة');
  assertInScope(ctx, { complexId: halaqah.mosque.complexId, mosqueId: halaqah.mosqueId });
  const student = await db.student.findUnique({ where: { id: studentId } });
  if (!student || student.halaqahId !== halaqahId) throw badRequest('الطالب غير مسجل في هذه الحلقة');
  return db.$transaction(async (tx) => {
    await tx.enrollment.updateMany({ where: { studentId, halaqahId, leftAt: null }, data: { leftAt: new Date() } });
    await tx.student.update({ where: { id: studentId }, data: { halaqahId: null } });
    return { ok: true };
  });
}

export async function listHalaqahStudents(ctx: AuthContext, halaqahId: string, args: ListArgs) {
  const halaqah = await db.halaqah.findUnique({ where: { id: halaqahId }, include: { mosque: true } });
  if (!halaqah) throw notFound('الحلقة غير موجودة');
  assertInScope(ctx, { complexId: halaqah.mosque.complexId, mosqueId: halaqah.mosqueId });
  // كشف طلاب الحلقة للمعلم محصور بحلقاته المسندة — توحيد سياسة F-13 عبر كل مسارات القراءة
  if (ctx.role === 'TEACHER' && halaqah.teacherId !== requireTeacherProfile(ctx)) {
    throw forbidden('كشف طلاب الحلقة متاح لمعلمها المسند فقط');
  }
  const where: Prisma.StudentWhereInput = {
    halaqahId,
    archivedAt: null,
    OR: args.q ? [{ name: { contains: args.q, mode: 'insensitive' } }, { studentCode: { contains: args.q, mode: 'insensitive' } }] : undefined,
  };
  const [items, total] = await Promise.all([
    db.student.findMany({ where, skip: args.skip, take: args.take, orderBy: { name: 'asc' } }),
    db.student.count({ where }),
  ]);
  return { items, total, page: args.page, pageSize: args.pageSize };
}

// ============ المستويات ============

export async function listLevels(ctx: AuthContext) {
  // المستويات العامة + مستويات مجمع المستخدم (نطاق المسجد يرث مجمع مسجده)
  const scope = ctx.scopeType === 'global' ? null : ctx.complexId;
  const where: Prisma.LevelWhereInput = { isActive: true, OR: [{ complexId: null }, ...(scope ? [{ complexId: scope }] : [])] };
  const items = await db.level.findMany({
    where,
    orderBy: [{ orderIndex: 'asc' }, { name: 'asc' }],
    include: { complex: { select: { name: true } }, _count: { select: { students: true } } },
  });
  return items.map(({ _count, ...l }) => ({ ...l, complexName: l.complex?.name ?? null, studentsCount: _count.students }));
}

export interface LevelInput {
  name: string;
  orderIndex?: number;
  description?: string | null;
  complexId?: string | null; // فارغ = مستوى عام (مدير النظام فقط)
}

export async function createLevel(ctx: AuthContext, input: LevelInput) {
  let complexId = input.complexId ?? null;
  if (ctx.scopeType !== 'global') complexId = ctx.complexId!;
  if (!complexId && !ctx.permissions.includes('*')) throw badRequest('المستويات العامة تُنشأها إدارة النظام فقط');
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex || complex.archivedAt) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  }
  const dupe = await db.level.findFirst({ where: { name: input.name, complexId: complexId ?? null, isActive: true } });
  if (dupe) throw conflict('يوجد مستوى بهذا الاسم');
  return db.level.create({ data: { name: input.name, orderIndex: input.orderIndex ?? 0, description: input.description, complexId } });
}

export async function updateLevel(ctx: AuthContext, id: string, input: LevelInput) {
  const level = await db.level.findUnique({ where: { id } });
  if (!level || !level.isActive) throw notFound('المستوى غير موجود');
  if (level.complexId) assertInScope(ctx, { complexId: level.complexId });
  else if (!ctx.permissions.includes('*')) throw badRequest('المستويات العامة تديرها إدارة النظام فقط');
  if (input.complexId !== undefined && input.complexId !== null && input.complexId !== level.complexId) {
    throw badRequest('لا يمكن نقل مستوى بين المجمعات؛ أنشئ مستوى جديداً');
  }
  return db.level.update({
    where: { id },
    data: { name: input.name, orderIndex: input.orderIndex, description: input.description },
  });
}

export async function archiveLevel(ctx: AuthContext, id: string) {
  const level = await db.level.findUnique({ where: { id }, include: { students: { where: { archivedAt: null } } } });
  if (!level || !level.isActive) throw notFound('المستوى غير موجود');
  if (level.complexId) assertInScope(ctx, { complexId: level.complexId });
  else if (!ctx.permissions.includes('*')) throw badRequest('المستويات العامة تديرها إدارة النظام فقط');
  if (level.students.length > 0) {
    throw badRequest(`لا يمكن إيقاف المستوى؛ ${level.students.length} طالب مرتبطون به`);
  }
  return db.level.update({ where: { id }, data: { isActive: false } });
}
