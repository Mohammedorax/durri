// وحدة الأنشطة والمسابقات والفعاليات
import { db } from '@/lib/db';
import { badRequest, conflict, notFound } from '@/server/errors';
import { AuthContext, assertInScope, scopeFilter, scopedMosqueId } from '@/server/rbac';
import { Prisma, ActivityStatus, ActivityType } from '@prisma/client';
import { ListArgs } from './list';

export async function listActivities(ctx: AuthContext, args: ListArgs & { complexId?: string; mosqueId?: string; type?: ActivityType; status?: ActivityStatus }) {
  const where: Prisma.ActivityWhereInput = {
    title: args.q ? { contains: args.q, mode: 'insensitive' } : undefined,
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...scopeFilter(ctx),
    ...(ctx.scopeType === 'global' && args.complexId ? { complexId: args.complexId } : {}),
    // فلتر المسجد المطلوب مدمج مع النطاق لا يُلغيه
    mosqueId: scopedMosqueId(ctx, args.mosqueId),
    type: args.type,
    status: args.status,
  };
  const [items, total] = await Promise.all([
    db.activity.findMany({
      where,
      // الفرز الخادمي: startsAt/title/createdAt — العنوان تصاعدياً طبيعياً، والباقي الأحدث أولاً
      orderBy: args.sort ? ({ [args.sort]: args.order ?? (args.sort === 'title' ? 'asc' : 'desc') } as Prisma.ActivityOrderByWithRelationInput) : { startsAt: args.order ?? 'desc' },
      skip: args.skip, take: args.take,
      include: {
        complex: { select: { name: true } },
        mosque: { select: { name: true } },
        _count: { select: { participants: true } },
      },
    }),
    db.activity.count({ where }),
  ]);
  return {
    items: items.map(({ _count, ...a }) => ({
      ...a, complexName: a.complex.name, mosqueName: a.mosque?.name ?? null, participantsCount: _count.participants,
    })),
    total, page: args.page, pageSize: args.pageSize,
  };
}

export interface ActivityInput {
  title: string;
  description?: string | null;
  color?: string | null;
  type: ActivityType;
  status?: ActivityStatus;
  startsAt: string;
  endsAt?: string | null;
  mosqueId?: string | null;
}

export async function resolveActivityScope(ctx: AuthContext, mosqueId?: string | null): Promise<{ complexId: string; mosqueId: string | null }> {
  if (mosqueId) {
    const mosque = await db.mosque.findUnique({ where: { id: mosqueId } });
    if (!mosque || mosque.archivedAt) throw badRequest('المسجد غير موجود');
    assertInScope(ctx, { complexId: mosque.complexId, mosqueId });
    return { complexId: mosque.complexId, mosqueId };
  }
  // نشاط على مستوى مجمع
  if (ctx.scopeType === 'complex') return { complexId: ctx.complexId!, mosqueId: null };
  if (ctx.scopeType === 'mosque') throw badRequest('حدد المسجد التابع له النشاط');
  // المدير العام يجب أن يحدد المسجد أو المجمع (كان يعيد معرّف مجمع فارغاً فيقع الإنشاء بخطأ 500)
  throw badRequest('حدد المسجد أو المجمع التابع له النشاط');
}

export async function createActivity(ctx: AuthContext, input: ActivityInput & { complexId?: string | null }) {
  let scope: { complexId: string; mosqueId: string | null };
  if (input.mosqueId) {
    scope = await resolveActivityScope(ctx, input.mosqueId);
  } else if (input.complexId) {
    const complex = await db.complex.findUnique({ where: { id: input.complexId } });
    if (!complex || complex.archivedAt) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId: input.complexId });
    scope = { complexId: input.complexId, mosqueId: null };
  } else {
    scope = await resolveActivityScope(ctx, null);
  }
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) throw badRequest('تاريخ البداية غير صالح');
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  if (endsAt && Number.isNaN(endsAt.getTime())) throw badRequest('تاريخ النهاية غير صالح');
  if (endsAt && endsAt < startsAt) throw badRequest('تاريخ النهاية قبل تاريخ البداية');
  return db.activity.create({
    data: {
      title: input.title,
      description: input.description,
      color: input.color ?? null,
      type: input.type,
      status: input.status ?? 'PLANNED',
      startsAt,
      endsAt,
      complexId: scope.complexId,
      mosqueId: scope.mosqueId,
      createdBy: ctx.userId,
    },
  });
}

export async function updateActivity(ctx: AuthContext, id: string, input: ActivityInput) {
  const current = await db.activity.findUnique({ where: { id } });
  if (!current || current.archivedAt) throw notFound('النشاط غير موجود');
  // فحص نطاق السجل الحالي قبل أي تعديل (الغياب كان يسمح بتعديل نشاط خارج النطاق)
  assertInScope(ctx, { complexId: current.complexId, mosqueId: current.mosqueId });
  const scope = input.mosqueId
    ? await resolveActivityScope(ctx, input.mosqueId)
    : { complexId: current.complexId, mosqueId: current.mosqueId };
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) throw badRequest('تاريخ البداية غير صالح');
  const endsAt = input.endsAt ? new Date(input.endsAt) : null;
  if (endsAt && endsAt < startsAt) throw badRequest('تاريخ النهاية قبل تاريخ البداية');
  return db.activity.update({
    where: { id },
    data: {
      title: input.title, description: input.description, type: input.type, status: input.status,
      color: input.color === undefined ? undefined : (input.color ?? null),
      startsAt, endsAt,
      ...(input.mosqueId ? { complexId: scope.complexId, mosqueId: scope.mosqueId } : {}),
    },
  });
}

export async function archiveActivity(ctx: AuthContext, id: string, archive: boolean) {
  const current = await db.activity.findUnique({ where: { id } });
  if (!current) throw notFound('النشاط غير موجود');
  assertInScope(ctx, { complexId: current.complexId, mosqueId: current.mosqueId });
  if (archive && !current.archivedAt) {
    return db.activity.update({ where: { id }, data: { archivedAt: new Date() } });
  }
  if (!archive && current.archivedAt) {
    return db.activity.update({ where: { id }, data: { archivedAt: null } });
  }
  return current;
}

export async function listParticipants(ctx: AuthContext, activityId: string) {
  const activity = await db.activity.findUnique({ where: { id: activityId } });
  if (!activity) throw notFound('النشاط غير موجود');
  assertInScope(ctx, { complexId: activity.complexId, mosqueId: activity.mosqueId });
  const participants = await db.activityParticipant.findMany({
    where: { activityId },
    include: { student: { select: { name: true, studentCode: true, halaqahId: true } } },
    orderBy: [{ rank: 'asc' }, { score: 'desc' }],
  });
  return participants.map((p) => ({
    id: p.id, score: p.score, rank: p.rank, notes: p.notes,
    studentId: p.studentId, studentName: p.student.name, studentCode: p.student.studentCode,
  }));
}

export async function setParticipants(ctx: AuthContext, activityId: string, entries: { studentId: string; score?: number | null; rank?: number | null; notes?: string | null }[], clear = false) {
  const activity = await db.activity.findUnique({ where: { id: activityId } });
  if (!activity || activity.archivedAt) throw notFound('النشاط غير موجود');
  assertInScope(ctx, { complexId: activity.complexId, mosqueId: activity.mosqueId });
  // قائمة فارغة تحذف كل المشاركين: طلبٌ بلا مشاركين (نموذج لم يُحمَّل بعد) كان يمسح النتائج المسجّلة
  // الإفراغ المتعمَّد وحده يمرّ بـ clear=true
  if (entries.length === 0) {
    if (!clear) {
      const existing = await db.activityParticipant.count({ where: { activityId } });
      if (existing > 0) throw badRequest('لا يمكن إفراغ قائمة المشاركين بهذا الطلب؛ أرسل القائمة كاملة أو فعِّل clear للحذف الشامل');
    }
    await db.activityParticipant.deleteMany({ where: { activityId } });
    return { ok: true, count: 0 };
  }
  const studentIds = entries.map((e) => e.studentId);
  const students = await db.student.findMany({ where: { id: { in: studentIds }, archivedAt: null } });
  const found = new Set(students.map((s) => s.id));
  const invalid = studentIds.filter((id) => !found.has(id));
  if (invalid.length > 0) throw badRequest('بعض الطلاب المحددين غير موجودين أو مؤرشفين');
  for (const s of students) {
    assertInScope(ctx, { complexId: s.complexId, mosqueId: s.mosqueId });
  }
  const dupe = new Set<string>();
  for (const e of entries) {
    if (dupe.has(e.studentId)) throw conflict('طالب مكرر في قائمة المشاركين');
    dupe.add(e.studentId);
  }
  await db.$transaction([
    db.activityParticipant.deleteMany({ where: { activityId, studentId: { notIn: studentIds } } }),
    ...entries.map((e) =>
      db.activityParticipant.upsert({
        where: { activityId_studentId: { activityId, studentId: e.studentId } },
        create: { activityId, studentId: e.studentId, score: e.score, rank: e.rank, notes: e.notes },
        update: { score: e.score, rank: e.rank, notes: e.notes },
      }),
    ),
  ]);
  return { ok: true, count: entries.length };
}
