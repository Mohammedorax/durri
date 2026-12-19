// وحدة الاختبارات: اختبارات الطلاب الشهرية والنهائية وتحديد المستوى
import { db } from '@/lib/db';
import { badRequest, forbidden, notFound } from '@/server/errors';
import { AuthContext, assertInScope, scopeFilter } from '@/server/rbac';
import { Prisma, ExamKind } from '@prisma/client';

export interface ExamListArgs {
  q?: string;
  studentId?: string; halaqahId?: string; kind?: ExamKind;
  from?: string; to?: string;   // نطاق تاريخ ISO
  sort?: string; order?: 'asc' | 'desc'; // الفرز الخادمي (المسار يقيد المفاتيح)
  page: number; pageSize: number; skip: number; take: number;
}

export async function listExams(ctx: AuthContext, args: ExamListArgs) {
  const where: Prisma.ExamWhereInput = {
    ...scopeFilter(ctx),
    ...(args.studentId ? { studentId: args.studentId } : {}),
    ...(args.halaqahId ? { halaqahId: args.halaqahId } : {}),
    ...(args.kind ? { kind: args.kind } : {}),
    ...(args.from || args.to
      ? { date: { ...(args.from ? { gte: new Date(args.from) } : {}), ...(args.to ? { lte: new Date(`${args.to}T23:59:59.999Z`) } : {}) } }
      : {}),
    ...(args.q ? { student: { name: { contains: args.q, mode: 'insensitive' } } } : {}),
    // المعلم: اختبارات طلاب حلقته الحالية فقط — سياسة F-13 الموحدة
    ...(ctx.role === 'TEACHER' ? { halaqah: { teacherId: ctx.teacherId ?? '__none__' } } : {}),
  };
  const [items, total, agg, graded] = await Promise.all([
    db.exam.findMany({
      where,
      // الفرز الخادمي: date/createdAt فقط (المسار يقيد المفاتيح) — الافتراضي الأحدث أولاً
      orderBy: args.sort ? ({ [args.sort]: args.order ?? 'desc' } as Prisma.ExamOrderByWithRelationInput) : { date: 'desc' },
      skip: args.skip, take: args.take,
      include: {
        student: { select: { id: true, name: true, studentCode: true } },
        halaqah: { select: { name: true } },
        examiner: { include: { user: { select: { name: true } } } },
      },
    }),
    db.exam.count({ where }),
    db.exam.aggregate({ where, _avg: { score: true }, _count: { _all: true } }),
    db.exam.count({ where: { ...where, score: { not: null } } }),
  ]);
  const passed = await db.exam.count({ where: { ...where, score: { gte: 60 } } });
  return {
    items: items.map((r) => ({
      id: r.id, kind: r.kind, date: r.date,
      studentId: r.studentId, studentName: r.student.name, studentCode: r.student.studentCode,
      halaqahName: r.halaqah?.name ?? null,
      examinerName: r.examiner?.user.name ?? null,
      fromSurah: r.fromSurah, toSurah: r.toSurah, juzCount: r.juzCount,
      score: r.score, notes: r.notes,
    })),
    total, page: args.page, pageSize: args.pageSize,
    summary: {
      count: agg._count._all,
      graded,
      avgScore: agg._avg.score ? Math.round(agg._avg.score) : null,
      passRate: graded ? Math.round((passed / graded) * 100) : null,
    },
  };
}

export async function createExam(ctx: AuthContext, input: {
  studentId: string; halaqahId?: string | null; examinerId?: string | null;
  kind: ExamKind; date: string;
  fromSurah?: number | null; toSurah?: number | null; juzCount?: number | null;
  score?: number | null; notes?: string | null;
}) {
  const student = await db.student.findUnique({ where: { id: input.studentId } });
  if (!student) throw badRequest('الطالب غير موجود');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  // الاختبار يحتاج حلقة: حلقة الطالب أو اختيار المستخدم — بلا حلقة كان يُنشأ سجلاً يتيمًا لا يظهر في أي قائمة
  const halaqahId = input.halaqahId ?? student.halaqahId;
  if (!halaqahId) throw badRequest('لا يمكن تسجيل اختبار لطالب بلا حلقة — انسبه إلى حلقة أولاً');
  const halaqah = await db.halaqah.findUnique({ where: { id: halaqahId }, select: { id: true, teacherId: true, mosqueId: true } });
  if (!halaqah || halaqah.mosqueId !== student.mosqueId) throw badRequest('الحلقة المحددة غير موجودة أو لا تتبع مسجد الطالب');
  // المعلم: اختبارات طلاب حلقته الحالية فقط — حتى لو حُددت حلقة أخرى يدوياً
  if (ctx.role === 'TEACHER' && halaqah.teacherId !== ctx.teacherId) {
    throw badRequest('يمكنك تسجيل اختبارات طلاب حلقتك الحالية فقط');
  }
  if (input.examinerId) {
    const t = await db.teacher.findUnique({ where: { id: input.examinerId }, select: { id: true } });
    if (!t) throw badRequest('المعلم الممتحن غير موجود');
  }
  return db.exam.create({
    data: {
      studentId: input.studentId,
      halaqahId,
      examinerId: input.examinerId ?? undefined,
      kind: input.kind,
      date: new Date(input.date),
      fromSurah: input.fromSurah ?? undefined,
      toSurah: input.toSurah ?? undefined,
      juzCount: input.juzCount ?? undefined,
      score: input.score ?? undefined,
      notes: input.notes ?? undefined,
      mosqueId: student.mosqueId,
      complexId: student.complexId,
    },
  });
}

export async function getExamOrThrow(ctx: AuthContext, id: string) {
  const exam = await db.exam.findUnique({ where: { id } });
  if (!exam) throw notFound('الاختبار غير موجود');
  assertInScope(ctx, { complexId: exam.complexId, mosqueId: exam.mosqueId });
  return exam;
}

/** حذف/تعديل الاختبار للمعلم: اختبارات حلقته الحالية فقط — كان بلا أي قيد فيحذف اختبارات غير حلقته */
async function assertExamManageAllowed(ctx: AuthContext, exam: { halaqahId: string | null }) {
  if (ctx.role !== 'TEACHER') return;
  const h = exam.halaqahId ? await db.halaqah.findUnique({ where: { id: exam.halaqahId }, select: { teacherId: true } }) : null;
  if (h?.teacherId !== ctx.teacherId) throw forbidden('يمكنك تعديل اختبارات طلاب حلقتك الحالية فقط');
}

export async function updateExam(ctx: AuthContext, id: string, input: {
  halaqahId?: string | null; examinerId?: string | null; kind?: ExamKind; date?: string;
  fromSurah?: number | null; toSurah?: number | null; juzCount?: number | null;
  score?: number | null; notes?: string | null;
}) {
  const exam = await getExamOrThrow(ctx, id);
  await assertExamManageAllowed(ctx, exam);
  if (input.halaqahId !== undefined) {
    if (input.halaqahId === null) {
      // اختبار بلا حلقة يتيم لا يظهر في قوائم المعلم/الحلقة — يُمنع كما في الإنشاء
      if (ctx.role === 'TEACHER') throw forbidden('يمكنك تعديل اختبارات طلاب حلقتك الحالية فقط');
    } else {
      const h = await db.halaqah.findUnique({ where: { id: input.halaqahId }, select: { id: true, archivedAt: true, mosqueId: true, teacherId: true } });
      if (!h || h.archivedAt) throw badRequest('الحلقة المحددة غير موجودة');
      // الحلقة الجديدة تتبع مسجد الاختبار (نطاق الطالب) — لا نقل لاختبار لحلقة مسجد آخر
      if (exam.mosqueId && h.mosqueId !== exam.mosqueId) throw badRequest('الحلقة المحددة لا تتبع مسجد الطالب');
      if (ctx.role === 'TEACHER' && h.teacherId !== ctx.teacherId) {
        throw badRequest('يمكنك تسجيل اختبارات طلاب حلقتك الحالية فقط');
      }
    }
  }
  if (input.examinerId) {
    const t = await db.teacher.findUnique({ where: { id: input.examinerId }, select: { id: true, archivedAt: true } });
    if (!t || t.archivedAt) throw badRequest('المعلم الممتحن غير موجود');
  }
  return db.exam.update({
    where: { id },
    data: {
      halaqahId: input.halaqahId === undefined ? undefined : (input.halaqahId ?? null),
      examinerId: input.examinerId === undefined ? undefined : (input.examinerId ?? null),
      kind: input.kind,
      date: input.date ? new Date(input.date) : undefined,
      fromSurah: input.fromSurah === undefined ? undefined : (input.fromSurah ?? null),
      toSurah: input.toSurah === undefined ? undefined : (input.toSurah ?? null),
      juzCount: input.juzCount === undefined ? undefined : (input.juzCount ?? null),
      score: input.score === undefined ? undefined : (input.score ?? null),
      notes: input.notes === undefined ? undefined : (input.notes ?? null),
    },
  });
}

export async function deleteExam(ctx: AuthContext, id: string) {
  const exam = await getExamOrThrow(ctx, id);
  await assertExamManageAllowed(ctx, exam);
  await db.exam.delete({ where: { id } });
}
