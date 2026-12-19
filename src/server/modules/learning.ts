// وحدة التحفيظ: جلسات التسميع والحفظ والمراجعة، الحضور، الخطط الفردية
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope, requireTeacherProfile } from '@/server/rbac';
import { Prisma, AttendanceStatus, Grade, PlanKind, PlanStatus, SessionStatus, SessionType } from '@prisma/client';
import { ListArgs } from './list';

/** التحقق من وصول المعلم لحلقة معينة (المعلم يدير حلقاته فقط) */
async function assertHalaqahAccess(ctx: AuthContext, halaqahId: string) {
  const halaqah = await db.halaqah.findUnique({ where: { id: halaqahId }, include: { mosque: true } });
  if (!halaqah || halaqah.archivedAt) throw notFound('الحلقة غير موجودة');
  assertInScope(ctx, { complexId: halaqah.mosque.complexId, mosqueId: halaqah.mosqueId });
  if (ctx.role === 'TEACHER') {
    // فشل مغلق: الدور بلا ملف معلم لا يتسرب إلى كل الحلقات (كان null !== null يمر بلا قصد)
    if (halaqah.teacherId !== requireTeacherProfile(ctx)) throw badRequest('لا تدير هذه الحلقة؛ جلسات وحضور الحلقة للمعلم المسند إليها');
  }
  return halaqah;
}

// ============ جلسات التسميع ============

export async function listSessions(ctx: AuthContext, args: ListArgs & {
  halaqahId?: string; studentId?: string; type?: SessionType; from?: string; to?: string;
  includeArchived?: boolean;
}) {
  const where: Prisma.RecitationSessionWhereInput = {
    // المؤرشفة تظهر فقط بطلب صريح (archived=1) لغرض مراجعتها واسترجاعها
    ...(args.includeArchived ? {} : { archivedAt: null }),
    type: args.type,
    studentId: args.studentId,
    halaqahId: args.halaqahId,
    date: args.from || args.to
      ? { gte: args.from ? new Date(args.from) : undefined, lte: args.to ? new Date(args.to) : undefined }
      : undefined,
    halaqah: {
      ...(ctx.role !== 'TEACHER' ? { mosque: ctx.scopeType === 'mosque' ? { id: ctx.mosqueId! } : ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {} } : {}),
      ...(ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {}),
    },
    // الطالب يرى جلساته فقط
    ...(ctx.role === 'STUDENT' && ctx.studentId ? { studentId: ctx.studentId } : {}),
  };
  const [items, total] = await Promise.all([
    db.recitationSession.findMany({
      where,
      orderBy: { date: args.order ?? 'desc' },
      skip: args.skip, take: args.take,
      include: {
        student: { select: { name: true, studentCode: true } },
        halaqah: { select: { name: true } },
        teacher: { include: { user: { select: { name: true } } } },
      },
    }),
    db.recitationSession.count({ where }),
  ]);
  return {
    items: items.map((s) => ({
      ...s,
      studentName: s.student.name, studentCode: s.student.studentCode,
      halaqahName: s.halaqah.name, teacherName: s.teacher?.user.name ?? null,
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface SessionInput {
  studentId: string;
  halaqahId: string;
  date: string;
  type: SessionType;
  status?: SessionStatus;
  surahNumber?: number | null;
  fromAyah?: number | null;
  toAyah?: number | null;
  grade?: Grade | null;
  mistakesCount?: number | null;
  notes?: string | null;
}

export async function createSession(ctx: AuthContext, input: SessionInput) {
  const halaqah = await assertHalaqahAccess(ctx, input.halaqahId);
  const student = await db.student.findUnique({ where: { id: input.studentId } });
  if (!student || student.archivedAt) throw notFound('الطالب غير موجود');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  if (student.halaqahId !== input.halaqahId) throw badRequest('الطالب غير مسجل في هذه الحلقة');
  const date = new Date(input.date);
  if (Number.isNaN(date.getTime())) throw badRequest('تاريخ الجلسة غير صالح');
  const ayahCount = input.fromAyah != null && input.toAyah != null
    ? input.toAyah - input.fromAyah + 1
    : null;
  if (ayahCount !== null && ayahCount <= 0) throw badRequest('نطاق الآيات غير صحيح');
  return db.recitationSession.create({
    data: {
      studentId: input.studentId,
      halaqahId: input.halaqahId,
      teacherId: halaqah.teacherId,
      date,
      type: input.type,
      status: input.status ?? 'COMPLETED',
      surahNumber: input.surahNumber,
      fromAyah: input.fromAyah,
      toAyah: input.toAyah,
      ayahCount,
      grade: input.grade,
      mistakesCount: input.mistakesCount,
      notes: input.notes,
      createdBy: ctx.userId,
    },
  });
}

export async function updateSession(ctx: AuthContext, id: string, input: Partial<SessionInput>) {
  const session = await db.recitationSession.findUnique({
    where: { id },
    include: { student: true, halaqah: { include: { mosque: true } } },
  });
  if (!session || session.archivedAt) throw notFound('الجلسة غير موجودة');
  assertInScope(ctx, { complexId: session.halaqah.mosque.complexId, mosqueId: session.halaqah.mosqueId });
  // فشل مغلق للمعلم: الملف مطلوب حتى لا يمر «null ≠ null» لحلقة بلا معلم
  if (ctx.role === 'TEACHER' && session.halaqah.teacherId !== requireTeacherProfile(ctx)) {
    throw badRequest('لا تدير هذه الحلقة');
  }
  const fromAyah = input.fromAyah ?? session.fromAyah;
  const toAyah = input.toAyah ?? session.toAyah;
  const ayahCount = fromAyah != null && toAyah != null ? toAyah - fromAyah + 1 : null;
  if (ayahCount !== null && ayahCount <= 0) throw badRequest('نطاق الآيات غير صحيح');
  return db.recitationSession.update({
    where: { id },
    data: {
      date: input.date ? new Date(input.date) : undefined,
      type: input.type,
      status: input.status,
      surahNumber: input.surahNumber,
      fromAyah: input.fromAyah,
      toAyah: input.toAyah,
      ayahCount,
      grade: input.grade,
      mistakesCount: input.mistakesCount,
      notes: input.notes,
    },
  });
}

export async function archiveSession(ctx: AuthContext, id: string, archive = true) {
  const session = await db.recitationSession.findUnique({
    where: { id },
    include: { halaqah: { include: { mosque: true } } },
  });
  if (!session) throw notFound('الجلسة غير موجودة');
  assertInScope(ctx, { complexId: session.halaqah.mosque.complexId, mosqueId: session.halaqah.mosqueId });
  if (ctx.role === 'TEACHER' && session.halaqah.teacherId !== requireTeacherProfile(ctx)) {
    throw badRequest('لا تدير هذه الحلقة');
  }
  if (archive) {
    if (session.archivedAt) throw badRequest('الجلسة مؤرشفة بالفعل');
    return db.recitationSession.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  // الاسترجاع: جلسة أُرشفت بالخطأ تعود للقوائم وتُحتسب في تقدم الطالب من جديد
  if (!session.archivedAt) throw badRequest('الجلسة غير مؤرشفة');
  return db.recitationSession.update({ where: { id }, data: { archivedAt: null } });
}

// ============ الحضور ============

/** مفتاح اليوم في سجلات الحضور: منتصف ليل UTC للتقويم الميلادي المرسل — لا يتأثر بتوقيت الخادم
 *  (كان يُحسب من حقول الخادم المحلية فينزاح يوماً في خوادم بتوقيت سالب) */
export function attendanceDay(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
}

export async function getAttendanceSheet(ctx: AuthContext, halaqahId: string, dateStr: string) {
  const halaqah = await assertHalaqahAccess(ctx, halaqahId);
  const day = attendanceDay(dateStr);
  if (Number.isNaN(day.getTime())) throw badRequest('التاريخ غير صالح');
  const [roster, records] = await Promise.all([
    db.student.findMany({ where: { halaqahId, archivedAt: null }, orderBy: { name: 'asc' }, select: { id: true, name: true, studentCode: true } }),
    db.attendanceRecord.findMany({ where: { halaqahId, date: day } }),
  ]);
  const byStudent = new Map(records.map((r) => [r.studentId, r]));
  return {
    halaqah: { id: halaqah.id, name: halaqah.name },
    date: day.toISOString().slice(0, 10),
    rows: roster.map((s) => ({
      studentId: s.id, name: s.name, studentCode: s.studentCode,
      status: byStudent.get(s.id)?.status ?? null,
      note: byStudent.get(s.id)?.note ?? null,
    })),
  };
}

export async function saveAttendance(ctx: AuthContext, halaqahId: string, dateStr: string, records: { studentId: string; status: AttendanceStatus; note?: string | null }[]) {
  await assertHalaqahAccess(ctx, halaqahId);
  const day = attendanceDay(dateStr);
  if (Number.isNaN(day.getTime())) throw badRequest('التاريخ غير صالح');
  if (records.length === 0) throw badRequest('لا توجد سجلات حضور لحفظها');
  const seen = new Set<string>();
  for (const r of records) {
    // معرّف مكرر في نفس الطلب يعني upsertين متعارضين داخل معاملة واحدة (خطأ قاعدة بيانات)
    if (seen.has(r.studentId)) throw badRequest(`الطالب ${r.studentId} مكرر في سجلات الحضور`);
    seen.add(r.studentId);
  }
  const roster = await db.student.findMany({ where: { halaqahId, archivedAt: null } });
  const rosterIds = new Set(roster.map((s) => s.id));
  for (const r of records) {
    if (!rosterIds.has(r.studentId)) throw badRequest('أحد الطلاب غير مسجل في هذه الحلقة');
  }
  await db.$transaction(records.map((r) =>
    db.attendanceRecord.upsert({
      where: { halaqahId_studentId_date: { halaqahId, studentId: r.studentId, date: day } },
      create: { halaqahId, studentId: r.studentId, date: day, status: r.status, note: r.note, recordedBy: ctx.userId },
      update: { status: r.status, note: r.note, recordedBy: ctx.userId },
    }),
  ));
  return { ok: true, saved: records.length };
}

export async function listAttendance(ctx: AuthContext, args: ListArgs & { halaqahId?: string; studentId?: string; from?: string; to?: string; status?: AttendanceStatus }) {
  const where: Prisma.AttendanceRecordWhereInput = {
    halaqahId: args.halaqahId,
    studentId: args.studentId,
    status: args.status,
    date: args.from || args.to
      ? { gte: args.from ? new Date(args.from) : undefined, lte: args.to ? new Date(args.to) : undefined }
      : undefined,
    halaqah: {
      mosque: ctx.scopeType === 'mosque' ? { id: ctx.mosqueId! } : ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {},
      ...(ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {}),
    },
    ...(ctx.role === 'STUDENT' && ctx.studentId ? { studentId: ctx.studentId } : {}),
  };
  const [items, total] = await Promise.all([
    db.attendanceRecord.findMany({
      where,
      orderBy: { date: args.order ?? 'desc' },
      skip: args.skip, take: args.take,
      include: {
        student: { select: { name: true, studentCode: true } },
        halaqah: { select: { name: true } },
      },
    }),
    db.attendanceRecord.count({ where }),
  ]);
  return {
    items: items.map((r) => ({ ...r, studentName: r.student.name, studentCode: r.student.studentCode, halaqahName: r.halaqah.name })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

// ============ الخطط الفردية ============

export async function listPlanItems(ctx: AuthContext, args: ListArgs & { studentId?: string; status?: PlanStatus; kind?: PlanKind }) {
  const where: Prisma.PlanItemWhereInput = {
    studentId: args.studentId,
    status: args.status,
    kind: args.kind,
    student: {
      archivedAt: null,
      mosque: ctx.scopeType === 'mosque' ? { id: ctx.mosqueId! } : ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {},
      halaqah: ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {},
      ...(ctx.role === 'STUDENT' && ctx.studentId ? { id: ctx.studentId } : {}),
    },
  };
  const [items, total] = await Promise.all([
    db.planItem.findMany({
      where,
      orderBy: [{ status: 'asc' }, { targetDate: 'asc' }],
      skip: args.skip, take: args.take,
      include: { student: { select: { name: true, studentCode: true } } },
    }),
    db.planItem.count({ where }),
  ]);
  return {
    items: items.map((p) => ({ ...p, studentName: p.student.name, studentCode: p.student.studentCode })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface PlanInput {
  studentId: string;
  kind: PlanKind;
  surahNumber: number;
  fromAyah?: number | null;
  toAyah?: number | null;
  targetDate?: string | null;
  notes?: string | null;
}

async function assertStudentInManageScope(ctx: AuthContext, studentId: string) {
  const student = await db.student.findUnique({ where: { id: studentId } });
  if (!student || student.archivedAt) throw notFound('الطالب غير موجود');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  if (ctx.role === 'TEACHER') {
    if (!student.halaqahId) throw badRequest('الطالب غير مسجل في حلقة');
    const h = await db.halaqah.findUnique({ where: { id: student.halaqahId } });
    if (!h || h.teacherId !== requireTeacherProfile(ctx)) throw badRequest('الطالب ليس في حلقاتك');
  }
  if (ctx.role === 'STUDENT' && student.id !== ctx.studentId) throw badRequest('يمكنك عرض خطتك فقط');
  return student;
}

export async function createPlanItem(ctx: AuthContext, input: PlanInput) {
  await assertStudentInManageScope(ctx, input.studentId);
  if (input.surahNumber < 1 || input.surahNumber > 114) throw badRequest('رقم السورة يجب أن يكون بين 1 و114');
  return db.planItem.create({
    data: {
      studentId: input.studentId,
      kind: input.kind,
      surahNumber: input.surahNumber,
      fromAyah: input.fromAyah,
      toAyah: input.toAyah,
      targetDate: input.targetDate ? new Date(input.targetDate) : null,
      notes: input.notes,
    },
  });
}

export async function updatePlanItem(ctx: AuthContext, id: string, input: Partial<PlanInput> & { status?: PlanStatus }) {
  const item = await db.planItem.findUnique({ where: { id }, include: { student: true } });
  if (!item) throw notFound('بند الخطة غير موجود');
  await assertStudentInManageScope(ctx, item.studentId);
  return db.planItem.update({
    where: { id },
    data: {
      kind: input.kind,
      surahNumber: input.surahNumber,
      fromAyah: input.fromAyah,
      toAyah: input.toAyah,
      targetDate: input.targetDate !== undefined ? (input.targetDate ? new Date(input.targetDate) : null) : undefined,
      status: input.status,
      completedAt: input.status === 'DONE' ? new Date() : input.status ? null : undefined,
      notes: input.notes,
    },
  });
}

export async function deletePlanItem(ctx: AuthContext, id: string) {
  const item = await db.planItem.findUnique({ where: { id }, include: { student: true } });
  if (!item) throw notFound('بند الخطة غير موجود');
  await assertStudentInManageScope(ctx, item.studentId);
  await db.planItem.delete({ where: { id } });
  return { ok: true };
}

/** ملخص تقدم الطالب (تستخدمه واجهة الطالب وبوابة ولي الأمر) */
export async function studentProgressSummary(studentId: string) {
  const [sessions, attendance, plans] = await Promise.all([
    db.recitationSession.groupBy({
      by: ['type'], where: { studentId, archivedAt: null },
      _count: { _all: true }, _sum: { ayahCount: true },
    }),
    db.attendanceRecord.groupBy({ by: ['status'], where: { studentId }, _count: { _all: true } }),
    db.planItem.groupBy({ by: ['status'], where: { studentId }, _count: { _all: true } }),
  ]);
  return { sessions, attendance, plans };
}
