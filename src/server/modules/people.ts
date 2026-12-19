// وحدة الأشخاص: الطلاب والمعلمون
import { db } from '@/lib/db';
import { badRequest, conflict, forbidden, notFound } from '@/server/errors';
import { AuthContext, assertInScope, requireTeacherProfile, scopeFilter, scopedMosqueId } from '@/server/rbac';
import { hashPassword } from '@/server/passwords';
import { validateCustomFields } from './custom-fields';
import { Prisma, Gender } from '@prisma/client';

export interface ListArgs {
  q?: string;
  page: number; pageSize: number; skip: number; take: number;
  sort?: string; order?: 'asc' | 'desc'; includeArchived?: boolean;
}

// ============ الطلاب ============

export async function listStudents(ctx: AuthContext, args: ListArgs & { mosqueId?: string; halaqahId?: string; levelId?: string; gender?: Gender }) {
  const where: Prisma.StudentWhereInput = {
    OR: args.q
      ? [{ name: { contains: args.q, mode: 'insensitive' } }, { studentCode: { contains: args.q, mode: 'insensitive' } }]
      : undefined,
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...scopeFilter(ctx),
    // المعلم: قائمة الطلاب محصورة بطلاب حلقته الحالية — توحيد سياسة F-13 بين القائمة والملف
    ...(ctx.role === 'TEACHER' ? { halaqah: { teacherId: requireTeacherProfile(ctx) } } : {}),
    // فلتر المسجد المطلوب مدمج مع النطاق لا يُلغيه (كان يستبدل قيد مسجد المستخدم)
    mosqueId: scopedMosqueId(ctx, args.mosqueId),
    halaqahId: args.halaqahId,
    levelId: args.levelId,
    gender: args.gender,
  };
  const orderByField = (args.sort ?? 'name') as keyof Prisma.StudentOrderByWithRelationInput;
  const [items, total] = await Promise.all([
    db.student.findMany({
      where,
      orderBy: { [orderByField]: args.order ?? 'asc' } as Prisma.StudentOrderByWithRelationInput,
      skip: args.skip, take: args.take,
      include: {
        mosque: { select: { name: true } }, halaqah: { select: { name: true, color: true } }, level: { select: { name: true } },
        guardianLinks: { include: { guardian: { include: { user: { select: { name: true } } } } } },
      },
    }),
    db.student.count({ where }),
  ]);
  return {
    items: items.map(({ guardianLinks, ...s }) => ({
      ...s,
      mosqueName: s.mosque.name, halaqahName: s.halaqah?.name ?? null, halaqahColor: s.halaqah?.color ?? null, levelName: s.level?.name ?? null,
      guardians: guardianLinks.map((g) => ({ id: g.id, name: g.guardian.user.name, relation: g.relation })),
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export async function getStudentOrThrow(ctx: AuthContext, id: string) {
  const student = await db.student.findUnique({
    where: { id },
    include: { mosque: true, halaqah: true, level: true },
  });
  if (!student) throw notFound('الطالب غير موجود');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  // المكتشف F-13: ملف الطالب الكامل (بصمات أولياء الأمور وبهواتفهم) للمعلم محصور بطلاب حلقته الحالية
  if (ctx.role === 'TEACHER') {
    // المكتشف F-13: ملف الطالب الكامل (بصمات أولياء الأمور وبهواتفهم) للمعلم محصور بطلاب حلقته الحالية
    const tid = requireTeacherProfile(ctx);
    if (student.halaqah?.teacherId !== tid) throw forbidden('ملف الطالب الكامل متاح لمعلم حلقته الحالية فقط');
  }
  return student;
}

/** ملف الطالب الكامل: البيانات + أولياء الأمور + ملخصات الجلسات والحضور والخطط والأنشطة */
export async function getStudentDetail(ctx: AuthContext, id: string) {
  const s = await getStudentOrThrow(ctx, id);
  const [guardianLinks, sessionCount, attendanceGroups, planGroups, participationCount] = await Promise.all([
    db.guardianStudent.findMany({
      where: { studentId: id },
      include: { guardian: { include: { user: { select: { name: true, phone: true } } } } },
    }),
    db.recitationSession.count({ where: { studentId: id } }),
    db.attendanceRecord.groupBy({ by: ['status'], _count: { _all: true }, where: { studentId: id } }),
    db.planItem.groupBy({ by: ['status'], _count: { _all: true }, where: { studentId: id } }),
    db.activityParticipant.count({ where: { studentId: id } }),
  ]);
  return {
    id: s.id,
    name: s.name,
    studentCode: s.studentCode,
    gender: s.gender,
    birthDate: s.birthDate,
    notes: s.notes,
    customFields: s.customFields,
    archivedAt: s.archivedAt,
    createdAt: s.createdAt,
    mosqueId: s.mosqueId,
    mosqueName: s.mosque.name,
    complexId: s.complexId,
    halaqahId: s.halaqahId,
    halaqahName: s.halaqah?.name ?? null,
    halaqahColor: s.halaqah?.color ?? null,
    levelId: s.levelId,
    levelName: s.level?.name ?? null,
    accountUsername: s.userId ? (await db.user.findUnique({ where: { id: s.userId }, select: { username: true } }))?.username ?? null : null,
    // هواتف أولياء الأمور للإدارة والمشرفين فقط — المعلم يرى الأسماء والعلاقة دون بيانات الاتصال
    guardians: guardianLinks.map((g) => ({
      name: g.guardian.user.name,
      phone: ctx.role === 'TEACHER' ? null : g.guardian.user.phone,
      relation: g.relation,
    })),
    counts: {
      sessions: sessionCount,
      attendance: Object.fromEntries(attendanceGroups.map((g) => [g.status, g._count._all])),
      plans: Object.fromEntries(planGroups.map((g) => [g.status, g._count._all])),
      activityParticipations: participationCount,
    },
  };
}

function generateStudentCode(): string {
  return `S${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;
}

export interface StudentInput {
  name: string;
  studentCode?: string | null;
  mosqueId: string;
  halaqahId?: string | null;
  levelId?: string | null;
  birthDate?: string | null;
  gender?: Gender | null;
  notes?: string | null;
  customFields?: Record<string, unknown>;
  account?: { username: string; password: string } | null;
}

export async function resolveStudentScope(ctx: AuthContext, mosqueId: string) {
  const mosque = await db.mosque.findUnique({ where: { id: mosqueId } });
  if (!mosque || mosque.archivedAt || !mosque.isActive) throw badRequest('المسجد غير موجود أو غير نشط');
  assertInScope(ctx, { complexId: mosque.complexId, mosqueId });
  return mosque;
}

export async function createStudent(ctx: AuthContext, input: StudentInput) {
  const mosque = await resolveStudentScope(ctx, input.mosqueId);
  const code = input.studentCode?.trim() || generateStudentCode();
  const dupe = await db.student.findUnique({ where: { studentCode: code } });
  if (dupe) throw conflict('رقم الطالب مستخدم مسبقاً');
  if (input.halaqahId) {
    const h = await db.halaqah.findUnique({ where: { id: input.halaqahId } });
    if (!h || h.archivedAt || h.mosqueId !== mosque.id) throw badRequest('الحلقة المحددة غير موجودة في هذا المسجد');
  }
  if (input.levelId) {
    const level = await db.level.findUnique({ where: { id: input.levelId } });
    if (!level || !level.isActive) throw badRequest('المستوى غير موجود');
    if (level.complexId && level.complexId !== mosque.complexId) throw badRequest('المستوى لا يتبع مجمع المسجد');
  }
  const customFields = await validateCustomFields('STUDENT', mosque.complexId, input.customFields ?? {});
  const birthDate = input.birthDate ? new Date(input.birthDate) : null;
  if (birthDate && Number.isNaN(birthDate.getTime())) throw badRequest('تاريخ الميلاد غير صالح');

  const created = await db.$transaction(async (tx) => {
    // فحص السعة داخل المعاملة تحت قفل الحلقة: تسجيلان متزامنان لا يتجاوزان السعة
    if (input.halaqahId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('halaqah-capacity'), hashtext(${input.halaqahId}))`;
      const h = await tx.halaqah.findUnique({ where: { id: input.halaqahId }, select: { capacity: true, archivedAt: true, mosqueId: true } });
      if (!h || h.archivedAt || h.mosqueId !== mosque.id) throw badRequest('الحلقة المحددة غير موجودة في هذا المسجد');
      if (h.capacity) {
        const count = await tx.student.count({ where: { halaqahId: input.halaqahId, archivedAt: null } });
        if (count >= h.capacity) throw badRequest(`الحلقة ممتلئة (السعة ${h.capacity})`);
      }
    }
    let userId: string | null = null;
    if (input.account) {
      const username = input.account.username.trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,64}$/.test(username)) throw badRequest('اسم المستخدم يجب أن يكون حروفاً إنجليزية وأرقاماً');
      const exists = await tx.user.findUnique({ where: { username } });
      if (exists) throw conflict('اسم المستخدم مستخدم مسبقاً');
      const user = await tx.user.create({
        data: {
          username, name: input.name,
          passwordHash: await hashPassword(input.account.password),
          assignments: { create: { role: 'STUDENT', mosqueId: mosque.id } },
        },
      });
      userId = user.id;
    }
    const student = await tx.student.create({
      data: {
        name: input.name,
        studentCode: code,
        mosqueId: mosque.id,
        complexId: mosque.complexId,
        halaqahId: input.halaqahId ?? null,
        levelId: input.levelId ?? null,
        birthDate,
        gender: input.gender ?? null,
        notes: input.notes,
        customFields: customFields as never,
        userId,
      },
    });
    if (input.halaqahId) {
      await tx.enrollment.create({ data: { studentId: student.id, halaqahId: input.halaqahId } });
    }
    return student;
  });
  return created;
}

export async function updateStudent(ctx: AuthContext, id: string, input: Partial<StudentInput>) {
  const current = await getStudentOrThrow(ctx, id);
  if (input.mosqueId && input.mosqueId !== current.mosqueId) {
    throw badRequest('نقل الطالب بين المساجد يتم عبر إجراء النقل في شاشة الطالب');
  }
  if (input.halaqahId !== undefined && input.halaqahId !== current.halaqahId) {
    throw badRequest('تغيير الحلقة يتم عبر إجراء التسجيل/النقل');
  }
  const complexId = current.complexId;
  // نفس فحص الإنشاء: المستوى يجب أن يتبع مجمع مسجد الطالب
  if (input.levelId !== undefined && input.levelId !== current.levelId && input.levelId) {
    const level = await db.level.findUnique({ where: { id: input.levelId } });
    if (!level || !level.isActive) throw badRequest('المستوى غير موجود');
    if (level.complexId && level.complexId !== complexId) throw badRequest('المستوى لا يتبع مجمع المسجد');
  }
  const customFields = input.customFields !== undefined
    ? await validateCustomFields('STUDENT', complexId, input.customFields)
    : undefined;
  const birthDate = input.birthDate !== undefined ? (input.birthDate ? new Date(input.birthDate) : null) : undefined;
  if (birthDate && Number.isNaN(birthDate.getTime())) throw badRequest('تاريخ الميلاد غير صالح');
  return db.student.update({
    where: { id },
    data: {
      name: input.name,
      levelId: input.levelId,
      birthDate,
      gender: input.gender,
      notes: input.notes,
      ...(customFields !== undefined ? { customFields: customFields as never } : {}),
    },
  });
}

/** نقل طالب إلى مسجد/حلقة أخرى داخل النطاق المسموح */
export async function transferStudent(ctx: AuthContext, id: string, input: { mosqueId?: string; halaqahId?: string | null }) {
  const current = await getStudentOrThrow(ctx, id);
  const newMosqueId = input.mosqueId ?? current.mosqueId;
  const newHalaqahId = input.halaqahId === undefined ? current.halaqahId : input.halaqahId;
  if (newMosqueId === current.mosqueId && newHalaqahId === current.halaqahId) {
    throw badRequest('لا يوجد تغيير في المسجد أو الحلقة');
  }
  const mosque = await resolveStudentScope(ctx, newMosqueId);
  if (newHalaqahId) {
    const h = await db.halaqah.findUnique({ where: { id: newHalaqahId } });
    if (!h || h.archivedAt || h.mosqueId !== newMosqueId) throw badRequest('الحلقة المحددة غير موجودة في المسجد الجديد');
  }
  return db.$transaction(async (tx) => {
    // سعة الحلقة الهدف تُفحص داخل المعاملة تحت قفلها (لا تتجاوزها تحويلات متزامنة)
    if (newHalaqahId) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('halaqah-capacity'), hashtext(${newHalaqahId}))`;
      const h = await tx.halaqah.findUnique({ where: { id: newHalaqahId }, select: { capacity: true, archivedAt: true, mosqueId: true } });
      if (!h || h.archivedAt || h.mosqueId !== newMosqueId) throw badRequest('الحلقة المحددة غير موجودة في المسجد الجديد');
      if (h.capacity) {
        const count = await tx.student.count({ where: { halaqahId: newHalaqahId, archivedAt: null, id: { not: id } } });
        if (count >= h.capacity) throw badRequest(`الحلقة ممتلئة (السعة ${h.capacity})`);
      }
    }
    if (current.halaqahId && (newMosqueId !== current.mosqueId || newHalaqahId !== current.halaqahId)) {
      await tx.enrollment.updateMany({ where: { studentId: id, halaqahId: current.halaqahId, leftAt: null }, data: { leftAt: new Date() } });
    }
    if (newHalaqahId) {
      await tx.enrollment.create({ data: { studentId: id, halaqahId: newHalaqahId } });
    }
    // النقل يبطل جلسات بوابة ولي الأمر الحية: سياق الطالب (مسجد/معلم) تغيّر فلا يستمر عرض جلسة قديمة
    await tx.guardianSession.updateMany({ where: { studentId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    return tx.student.update({
      where: { id },
      data: { mosqueId: newMosqueId, complexId: mosque.complexId, halaqahId: newHalaqahId },
    });
  });
}

export async function archiveStudent(ctx: AuthContext, id: string, archive: boolean) {
  const current = await getStudentOrThrow(ctx, id);
  if (archive) {
    if (current.archivedAt) throw badRequest('الطالب مؤرشف بالفعل');
    return db.$transaction(async (tx) => {
      if (current.halaqahId) {
        await tx.enrollment.updateMany({ where: { studentId: id, halaqahId: current.halaqahId, leftAt: null }, data: { leftAt: new Date() } });
      }
      // الأرشفة تبطل جلسات البوابة ورموز أولياء الأمور كلها: لا دخول ببيانات طالب مؤرشف
      // (الرموز الملغاة لا تُستعاد عند الاسترجاع — يصدر مدير النظام رمزاً جديداً بعد التحقق)
      await tx.guardianSession.updateMany({ where: { studentId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.guardianToken.updateMany({ where: { studentId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      return tx.student.update({ where: { id }, data: { archivedAt: new Date(), halaqahId: null } });
    });
  }
  return db.student.update({ where: { id }, data: { archivedAt: null } });
}

// ============ المعلمون ============

export async function listTeachers(ctx: AuthContext, args: ListArgs & { mosqueId?: string }) {
  let scopeWhere: Prisma.RoleAssignmentWhereInput = {};
  if (ctx.scopeType === 'complex') scopeWhere = { OR: [{ complexId: ctx.complexId! }, { mosque: { complexId: ctx.complexId! } }] };
  if (ctx.scopeType === 'mosque') scopeWhere = { mosqueId: ctx.mosqueId! };
  const where: Prisma.TeacherWhereInput = {
    ...(args.includeArchived ? {} : { archivedAt: null }),
    // فلتر المسجد المطلوب: معلم له حلقة نشطة في هذا المسجد، أو معلم بلا أي حلقة نشطة
    // (يستهلكه حوار إسناد الحلقات ليقترح معلمي المسجد دون استبعاد الجدد بلا حلقات)
    ...(args.mosqueId ? { OR: [{ halaqat: { some: { mosqueId: args.mosqueId, archivedAt: null } } }, { halaqat: { none: { archivedAt: null } } }] } : {}),
    user: {
      AND: [
        args.q ? { OR: [{ name: { contains: args.q, mode: 'insensitive' } }, { phone: { contains: args.q } }] } : {},
        ctx.scopeType === 'global' ? {} : { assignments: { some: scopeWhere } },
      ],
    },
  };
  const [items, total] = await Promise.all([
    db.teacher.findMany({
      where,
      skip: args.skip, take: args.take,
      orderBy: { user: { name: args.order ?? 'asc' } },
      include: {
        user: { select: { name: true, phone: true, isActive: true, lastActiveAt: true } },
        halaqat: { where: { archivedAt: null }, select: { id: true, name: true } },
      },
    }),
    db.teacher.count({ where }),
  ]);
  return {
    items: items.map((t) => ({
      id: t.id, userId: t.userId, employeeNo: t.employeeNo, specialization: t.specialization, archivedAt: t.archivedAt,
      name: t.user.name, phone: t.user.phone, isActive: t.user.isActive, lastActiveAt: t.user.lastActiveAt,
      halaqat: t.halaqat,
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface TeacherInput {
  name: string; username: string; password: string;
  phone?: string | null; employeeNo?: string | null; specialization?: string | null;
  mosqueId: string;
}

export async function createTeacher(ctx: AuthContext, input: TeacherInput) {
  const mosque = await resolveStudentScope(ctx, input.mosqueId); // نفس منطق التحقق من النطاق
  if (input.employeeNo) {
    const dupe = await db.teacher.findUnique({ where: { employeeNo: input.employeeNo } });
    if (dupe) throw conflict('الرقم الوظيفي مستخدم مسبقاً');
  }
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,64}$/.test(username)) throw badRequest('اسم المستخدم يجب أن يكون حروفاً إنجليزية وأرقاماً');
  const exists = await db.user.findUnique({ where: { username } });
  if (exists) throw conflict('اسم المستخدم مستخدم مسبقاً');
  const user = await db.user.create({
    data: {
      username, name: input.name, phone: input.phone,
      passwordHash: await hashPassword(input.password),
      assignments: { create: { role: 'TEACHER', mosqueId: mosque.id } },
      teacherProfile: { create: { employeeNo: input.employeeNo, specialization: input.specialization } },
    },
    include: { teacherProfile: true },
  });
  return { id: user.id, teacherId: user.teacherProfile!.id, username };
}

export async function updateTeacher(ctx: AuthContext, teacherId: string, input: { name?: string; phone?: string | null; employeeNo?: string | null; specialization?: string | null }) {
  const teacher = await db.teacher.findUnique({ where: { id: teacherId }, include: { user: { include: { assignments: { where: { isActive: true }, include: { mosque: true } } } } } });
  if (!teacher) throw notFound('المعلم غير موجود');
  const inScope = teacher.user.assignments.some((a) =>
    ctx.scopeType === 'global' ||
    (ctx.scopeType === 'complex' && (a.complexId === ctx.complexId || a.mosque?.complexId === ctx.complexId)) ||
    (ctx.scopeType === 'mosque' && a.mosqueId === ctx.mosqueId),
  );
  if (!inScope) throw notFound('المعلم غير موجود');
  if (input.employeeNo) {
    const dupe = await db.teacher.findUnique({ where: { employeeNo: input.employeeNo } });
    if (dupe && dupe.id !== teacherId) throw conflict('الرقم الوظيفي مستخدم مسبقاً');
  }
  await db.user.update({ where: { id: teacher.userId }, data: { name: input.name, phone: input.phone } });
  return db.teacher.update({ where: { id: teacherId }, data: { employeeNo: input.employeeNo, specialization: input.specialization } });
}

export async function archiveTeacher(ctx: AuthContext, teacherId: string, archive: boolean) {
  const teacher = await db.teacher.findUnique({
    where: { id: teacherId },
    include: { user: { include: { assignments: { where: { isActive: true }, include: { mosque: true } } } }, halaqat: { where: { archivedAt: null } } },
  });
  if (!teacher) throw notFound('المعلم غير موجود');
  const inScope = teacher.user.assignments.some((a) =>
    ctx.scopeType === 'global' ||
    (ctx.scopeType === 'complex' && (a.complexId === ctx.complexId || a.mosque?.complexId === ctx.complexId)) ||
    (ctx.scopeType === 'mosque' && a.mosqueId === ctx.mosqueId),
  );
  if (!inScope) throw notFound('المعلم غير موجود');
  if (archive) {
    if (teacher.halaqat.length > 0) throw badRequest(`المعلم مسند إليه ${teacher.halaqat.length} حلقة نشطة؛ أعد إسنادها أولاً`);
    // الأرشفة وإيقاف الحساب وإبطال الجلسات في معاملة واحدة
    await db.$transaction([
      db.teacher.update({ where: { id: teacherId }, data: { archivedAt: new Date() } }),
      db.user.update({ where: { id: teacher.userId }, data: { isActive: false } }),
      db.staffSession.updateMany({ where: { userId: teacher.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    return { ok: true };
  }
  // الاستعادة وتنشيط الحساب في معاملة واحدة
  await db.$transaction([
    db.teacher.update({ where: { id: teacherId }, data: { archivedAt: null } }),
    db.user.update({ where: { id: teacher.userId }, data: { isActive: true } }),
  ]);
  return { ok: true };
}

// ============ أولياء الأمور ============

export async function listGuardians(ctx: AuthContext, args: ListArgs) {
  let scopeWhere: Prisma.RoleAssignmentWhereInput = {};
  if (ctx.scopeType === 'complex') scopeWhere = { OR: [{ complexId: ctx.complexId! }, { mosque: { complexId: ctx.complexId! } }] };
  if (ctx.scopeType === 'mosque') scopeWhere = { mosqueId: ctx.mosqueId! };
  const where: Prisma.GuardianWhereInput = {
    ...(args.includeArchived ? {} : { archivedAt: null }),
    user: {
      AND: [
        args.q ? { OR: [{ name: { contains: args.q, mode: 'insensitive' } }, { phone: { contains: args.q } }] } : {},
        ctx.scopeType === 'global' ? {} : { assignments: { some: { role: 'GUARDIAN', ...scopeWhere } } },
      ],
    },
  };
  const [items, total] = await Promise.all([
    db.guardian.findMany({
      where,
      skip: args.skip, take: args.take,
      // الفرز الخادمي: بالاسم عبر المستخدم (افتراضي) أو بتاريخ الإنشاء
      orderBy: args.sort === 'createdAt' ? ({ createdAt: args.order ?? 'desc' } as Prisma.GuardianOrderByWithRelationInput) : { user: { name: args.order ?? 'asc' } },
      include: {
        user: { select: { name: true, username: true, phone: true, isActive: true, lastActiveAt: true } },
        studentLinks: { include: { student: { select: { id: true, name: true, studentCode: true, archivedAt: true } } } },
      },
    }),
    db.guardian.count({ where }),
  ]);
  return {
    items: items.map((g) => ({
      id: g.id,
      name: g.user.name,
      username: g.user.username,
      phone: g.user.phone,
      isActive: g.user.isActive,
      lastActiveAt: g.user.lastActiveAt,
      students: g.studentLinks
        .filter((l) => !l.student.archivedAt)
        .map((l) => ({ studentId: l.student.id, name: l.student.name, studentCode: l.student.studentCode, relation: l.relation })),
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface GuardianInput {
  name: string;
  username: string;
  password: string;
  phone?: string | null;
  studentId?: string | null;
  relation?: string | null;
}

/** إنشاء حساب ولي أمر مع ربط اختياري بطالب واحد داخل النطاق */
export async function createGuardian(ctx: AuthContext, input: GuardianInput) {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,64}$/.test(username)) throw badRequest('اسم المستخدم يجب أن يكون حروفاً إنجليزية وأرقاماً (3-64)');
  const exists = await db.user.findUnique({ where: { username } });
  if (exists) throw conflict('اسم المستخدم مستخدم مسبقاً');

  let studentMosqueId: string | null = null;
  if (input.studentId) {
    const student = await db.student.findUnique({ where: { id: input.studentId } });
    if (!student || student.archivedAt) throw badRequest('الطالب المحدد غير موجود أو مؤرشف');
    assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
    studentMosqueId = student.mosqueId;
  }

  // ذرّية: إنشاء المستخدم + الربط في معاملة واحدة حتى لا يبقى حساب يتيم عند فشل الربط
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        username, name: input.name, phone: input.phone,
        passwordHash: await hashPassword(input.password),
        // نطاق حساب ولي الأمر = مسجد الطالب المرتبط (أو بدون تعيين حتى أول ربط)
        assignments: { create: { role: 'GUARDIAN', ...(studentMosqueId ? { mosqueId: studentMosqueId } : {}) } },
        guardianProfile: { create: { phone: input.phone } },
      },
      include: { guardianProfile: true },
    });
    if (input.studentId) {
      await tx.guardianStudent.create({
        data: { guardianId: created.guardianProfile!.id, studentId: input.studentId, relation: input.relation ?? null },
      });
    }
    return created;
  });
  return { id: user.id, guardianId: user.guardianProfile!.id, username };
}

/** التحقق من أن ولي الأمر يقع داخل نطاق المستخدم */
async function getGuardianInScope(ctx: AuthContext, guardianId: string) {
  const guardian = await db.guardian.findUnique({
    where: { id: guardianId },
    include: { user: { include: { assignments: { where: { isActive: true, role: 'GUARDIAN' }, include: { mosque: true } } } } },
  });
  if (!guardian || guardian.archivedAt) throw notFound('ولي الأمر غير موجود');
  const inScope = guardian.user.assignments.some((a) =>
    ctx.scopeType === 'global' ||
    (ctx.scopeType === 'complex' && (a.complexId === ctx.complexId || a.mosque?.complexId === ctx.complexId)) ||
    (ctx.scopeType === 'mosque' && a.mosqueId === ctx.mosqueId),
  );
  if (!inScope) throw notFound('ولي الأمر غير موجود');
  return guardian;
}

export async function linkGuardian(ctx: AuthContext, guardianId: string, studentId: string, relation?: string | null) {
  const guardian = await getGuardianInScope(ctx, guardianId);
  const student = await db.student.findUnique({ where: { id: studentId } });
  if (!student || student.archivedAt) throw badRequest('الطالب غير موجود أو مؤرشف');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  const dupe = await db.guardianStudent.findUnique({
    where: { guardianId_studentId: { guardianId: guardian.id, studentId } },
  });
  if (dupe) throw conflict('الربط بين ولي الأمر والطالب موجود مسبقاً');
  // توسيع نطاق حساب ولي الأمر إلى مسجد الطالب إن لم يكن له تعيين يغطيه
  const covers = guardian.user.assignments.some((a) =>
    a.mosqueId === student.mosqueId ||
    (a.mosque && a.mosque.complexId === student.complexId) ||
    a.complexId === student.complexId,
  );
  // الربط وتوسيع النطاق في معاملة واحدة: لا رابط بلا صلاحية بوابة مكافئة
  return db.$transaction(async (tx) => {
    const link = await tx.guardianStudent.create({ data: { guardianId: guardian.id, studentId, relation: relation ?? null } });
    if (!covers) {
      await tx.roleAssignment.create({ data: { userId: guardian.userId, role: 'GUARDIAN', mosqueId: student.mosqueId } });
    }
    return link;
  });
}

export async function unlinkGuardian(ctx: AuthContext, guardianId: string, studentId: string) {
  const guardian = await getGuardianInScope(ctx, guardianId);
  const link = await db.guardianStudent.findUnique({
    where: { guardianId_studentId: { guardianId: guardian.id, studentId } },
    include: { student: true },
  });
  if (!link) throw notFound('الربط غير موجود');
  assertInScope(ctx, { complexId: link.student.complexId, mosqueId: link.student.mosqueId });
  await db.guardianStudent.delete({ where: { id: link.id } });
  return { ok: true };
}

/** تعديل بيانات ولي أمر (الاسم والجوال) — يستهلكه مسار PATCH /api/guardians/[id] وكان التعديل من الواجهة يفشل دائماً */
export async function updateGuardian(ctx: AuthContext, guardianId: string, input: { name?: string; phone?: string | null }) {
  const guardian = await getGuardianInScope(ctx, guardianId);
  return db.user.update({
    where: { id: guardian.userId },
    data: { name: input.name, phone: input.phone },
  });
}
