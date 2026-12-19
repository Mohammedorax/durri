// وحدة التقارير والملخصات — كل الحسابات ضمن نطاق المستخدم في قاعدة البيانات
import { db } from '@/lib/db';
import { AuthContext, requireTeacherProfile, scopeFilter } from '@/server/rbac';
import { Prisma } from '@prisma/client';

function mosqueFilter(ctx: AuthContext): Prisma.MosqueWhereInput | undefined {
  if (ctx.scopeType === 'mosque') return { id: ctx.mosqueId! };
  if (ctx.scopeType === 'complex') return { complexId: ctx.complexId! };
  return undefined;
}

function studentFilter(ctx: AuthContext): Prisma.StudentWhereInput {
  const f = scopeFilter(ctx);
  const base: Prisma.StudentWhereInput = { archivedAt: null, mosque: f.mosqueId ? { id: f.mosqueId } : f.complexId ? { complexId: f.complexId } : undefined };
  // تقارير الطلاب للمعلم محصورة بحلقاته — توحيد سياسة F-13 عبر كل الأسطح
  if (ctx.role === 'TEACHER') return { ...base, halaqah: { teacherId: requireTeacherProfile(ctx) } };
  return base;
}

export async function dashboardSummary(ctx: AuthContext, period: { from?: string; to?: string } = {}) {
  const mosqueWhere = mosqueFilter(ctx);
  const studentWhere = studentFilter(ctx);
  // الأنشطة تنتمي للمجمع أو للمسجد مباشرة (mosqueId قابل للفراغ) — الفلترة بحقل النطاق لا عبر مسار المسجد وإلا سقطت أنشطة المجمع
  const activityWhere: Prisma.ActivityWhereInput = {
    archivedAt: null,
    ...(ctx.scopeType === 'mosque' ? { mosqueId: ctx.mosqueId! } : ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {}),
  };
  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const sessionWhere: Prisma.RecitationSessionWhereInput = {
    archivedAt: null,
    halaqah: { mosque: mosqueWhere },
    date: { gte: period.from ? new Date(period.from) : monthAgo, lte: period.to ? new Date(period.to) : undefined },
  };
  const attendanceWhere: Prisma.AttendanceRecordWhereInput = {
    halaqah: { mosque: mosqueWhere },
    date: { gte: period.from ? new Date(period.from) : monthAgo, lte: period.to ? new Date(period.to) : undefined },
  };
  const [
    complexes, mosques, teachers, students, halaqat,
    sessions30, sessionTypes, attendance30, attendanceByStatus, attendanceByDate,
    upcomingActivities, guardians,
  ] = await Promise.all([
    ctx.scopeType === 'global' ? db.complex.count({ where: { archivedAt: null } }) : Promise.resolve(ctx.scopeType === 'complex' ? 1 : 0),
    db.mosque.count({ where: { archivedAt: null, ...(mosqueWhere ?? {}) } }),
    db.teacher.count({ where: { archivedAt: null, halaqat: { some: { archivedAt: null, ...(mosqueWhere ? { mosque: mosqueWhere } : {}) } } } }),
    db.student.count({ where: studentWhere }),
    db.halaqah.count({ where: { archivedAt: null, mosque: mosqueWhere ?? {} } }),
    db.recitationSession.count({ where: sessionWhere }),
    // تجميع واحد بدل استعلامين منفصلين لكل نوع جلسة
    db.recitationSession.groupBy({ by: ['type'], where: sessionWhere, _count: { _all: true } }),
    db.attendanceRecord.count({ where: attendanceWhere }),
    // تجميع واحد بدل أربعة استعلامات لكل حالة حضور
    db.attendanceRecord.groupBy({ by: ['status'], where: attendanceWhere, _count: { _all: true } }),
    // اتجاه الحضور: تجميع يومي لكل الحالات في نافذة الفترة — يغذي رسوم لوحة المؤشرات
    db.attendanceRecord.groupBy({ by: ['date', 'status'], where: attendanceWhere, _count: { _all: true } }),
    db.activity.findMany({
      where: { ...activityWhere, startsAt: { gte: weekAgo } },
      orderBy: { startsAt: 'asc' }, take: 5,
      select: { id: true, title: true, type: true, startsAt: true, status: true, color: true },
    }),
    db.guardianStudent.count({ where: { student: studentWhere } }),
  ]);
  const memorize30 = sessionTypes.find((g) => g.type === 'MEMORIZE')?._count._all ?? 0;
  const review30 = sessionTypes.find((g) => g.type === 'REVIEW')?._count._all ?? 0;
  const present30 = attendanceByStatus.find((g) => g.status === 'PRESENT')?._count._all ?? 0;
  const late30 = attendanceByStatus.find((g) => g.status === 'LATE')?._count._all ?? 0;
  const absent30 = attendanceByStatus.find((g) => g.status === 'ABSENT')?._count._all ?? 0;
  const excused30 = attendanceByStatus.find((g) => g.status === 'EXCUSED')?._count._all ?? 0;
  const attendanceRate = attendance30 > 0 ? Math.round((present30 / attendance30) * 100) : null;
  // اتجاه الحضور 30 يوماً: الأيام الفارغة تُعبأ صفراً حتى يرسم المنحنى فراغات الحقيقة لا فجوات بيانات
  const attendanceTrend: { date: string; present: number; late: number; absent: number; excused: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const key = new Date(now.getTime() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    attendanceTrend.push({ date: key, present: 0, late: 0, absent: 0, excused: 0 });
  }
  const trendByKey = new Map(attendanceTrend.map((d) => [d.date, d]));
  for (const r of attendanceByDate) {
    const day = trendByKey.get(new Date(r.date).toISOString().slice(0, 10));
    if (!day) continue;
    if (r.status === 'PRESENT') day.present += r._count._all;
    else if (r.status === 'LATE') day.late += r._count._all;
    else if (r.status === 'ABSENT') day.absent += r._count._all;
    else if (r.status === 'EXCUSED') day.excused += r._count._all;
  }
  return {
    counts: {
      complexes, mosques, teachers, students, halaqat, guardians,
      sessions30, memorize30, review30,
      attendance30, present30, late30, absent30, excused30,
      attendanceRate,
    },
    upcomingActivities,
    attendanceTrend,
    sessionSplit: sessionTypes.map((g) => ({ type: g.type, count: g._count._all })),
    period: { from: period.from ?? monthAgo.toISOString().slice(0, 10), to: period.to ?? now.toISOString().slice(0, 10) },
  };
}

/** تقرير تقدم الطلاب: عدد الجلسات والآيات المحفوظة والتقييمات ضمن النطاق */
export async function studentsProgressReport(ctx: AuthContext, args: { halaqahId?: string; from?: string; to?: string; page: number; pageSize: number }) {
  const studentWhere: Prisma.StudentWhereInput = {
    ...studentFilter(ctx),
    halaqahId: args.halaqahId,
  };
  const sessionWhere: Prisma.RecitationSessionWhereInput = {
    archivedAt: null,
    date: { gte: args.from ? new Date(args.from) : undefined, lte: args.to ? new Date(args.to) : undefined },
    student: studentWhere,
  };
  // الترقيم على مستوى الاستعلام: لا جلب لكل الطلاب ثم تقسيم في الذاكرة
  const [students, total] = await Promise.all([
    db.student.findMany({
      where: studentWhere,
      select: { id: true, name: true, studentCode: true, halaqah: { select: { name: true } }, level: { select: { name: true } } },
      orderBy: { name: 'asc' },
      skip: (args.page - 1) * args.pageSize,
      take: args.pageSize,
    }),
    db.student.count({ where: studentWhere }),
  ]);
  const pageIds = students.map((s) => s.id);
  const grouped = pageIds.length
    ? await db.recitationSession.groupBy({
        by: ['studentId'],
        where: { ...sessionWhere, studentId: { in: pageIds } },
        _count: { _all: true },
        _sum: { ayahCount: true, mistakesCount: true },
      })
    : [];
  const byStudent = new Map(grouped.map((g) => [g.studentId, g]));
  const rows = students.map((s) => {
    const g = byStudent.get(s.id);
    return {
      studentId: s.id, name: s.name, studentCode: s.studentCode,
      halaqahName: s.halaqah?.name ?? null, levelName: s.level?.name ?? null,
      sessionsCount: g?._count._all ?? 0,
      ayahsSum: g?._sum.ayahCount ?? 0,
      mistakesSum: g?._sum.mistakesCount ?? 0,
    };
  });
  return { rows, total, page: args.page, pageSize: args.pageSize };
}

/** تقرير الحضور لكل حلقة خلال فترة */
export async function attendanceReport(ctx: AuthContext, args: { from?: string; to?: string }) {
  const now = new Date();
  const from = args.from ? new Date(args.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = args.to ? new Date(args.to) : now;
  const grouped = await db.attendanceRecord.groupBy({
    by: ['halaqahId', 'status'],
    where: { date: { gte: from, lte: to }, halaqah: { mosque: mosqueFilter(ctx) ?? {} } },
    _count: { _all: true },
  });
  const halaqat = await db.halaqah.findMany({
    where: { archivedAt: null, mosque: mosqueFilter(ctx) ?? {} },
    select: { id: true, name: true, mosque: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });
  const rows = halaqat.map((h) => {
    const entries = grouped.filter((g) => g.halaqahId === h.id);
    const count = (s: string) => entries.find((e) => e.status === s)?._count._all ?? 0;
    const present = count('PRESENT'), late = count('LATE'), absent = count('ABSENT'), excused = count('EXCUSED');
    const total = present + late + absent + excused;
    return {
      halaqahId: h.id, halaqahName: h.name, mosqueName: h.mosque.name,
      present, late, absent, excused, total,
      rate: total > 0 ? Math.round(((present + late) / total) * 100) : null,
    };
  });
  return { rows, from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

/** تقرير مقارنة المساجد: مؤشرات مجمّعة لكل مسجد داخل نطاق المستخدم */
export async function mosquesReport(ctx: AuthContext, args: { from?: string; to?: string }) {
  const now = new Date();
  const from = args.from ? new Date(args.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = args.to ? new Date(args.to) : now;
  const mosques = await db.mosque.findMany({
    where: { archivedAt: null, ...(mosqueFilter(ctx) ?? {}) },
    select: { id: true, name: true, complex: { select: { name: true } } },
    orderBy: { name: 'asc' },
  });
  const ids = mosques.map((m) => m.id);
  const base = { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  if (ids.length === 0) return { rows: [], ...base };
  const [students, halaqatCounts, sessions, attendance, exams, halaqat] = await Promise.all([
    db.student.groupBy({ by: ['mosqueId'], where: { archivedAt: null, mosqueId: { in: ids } }, _count: { _all: true } }),
    db.halaqah.groupBy({ by: ['mosqueId'], where: { archivedAt: null, mosqueId: { in: ids } }, _count: { _all: true } }),
    db.recitationSession.groupBy({
      by: ['halaqahId'],
      where: { archivedAt: null, date: { gte: from, lte: to }, halaqah: { mosqueId: { in: ids } } },
      _count: { _all: true }, _sum: { ayahCount: true },
    }),
    db.attendanceRecord.groupBy({
      by: ['halaqahId', 'status'],
      where: { date: { gte: from, lte: to }, halaqah: { mosqueId: { in: ids } } },
      _count: { _all: true },
    }),
    db.exam.groupBy({
      by: ['mosqueId'],
      where: { mosqueId: { in: ids }, date: { gte: from, lte: to }, score: { not: null } },
      _count: { _all: true }, _avg: { score: true },
    }),
    // خريطة الحلقات لكل مسجد (بما فيها المؤرشفة) لعزو الجلسات والحضور التاريخية
    db.halaqah.findMany({ where: { mosqueId: { in: ids } }, select: { id: true, mosqueId: true } }),
  ]);
  const halaqahToMosque = new Map(halaqat.map((h) => [h.id, h.mosqueId]));
  const studentsBy = new Map(students.map((s) => [s.mosqueId, s._count._all]));
  const halaqatBy = new Map(halaqatCounts.map((h) => [h.mosqueId, h._count._all]));
  const examsBy = new Map(exams.map((e) => [e.mosqueId, e]));
  const sessionAgg = new Map<string, { sessions: number; ayahs: number }>();
  for (const s of sessions) {
    const mosqueId = halaqahToMosque.get(s.halaqahId);
    if (!mosqueId) continue;
    const cur = sessionAgg.get(mosqueId) ?? { sessions: 0, ayahs: 0 };
    cur.sessions += s._count._all; cur.ayahs += s._sum.ayahCount ?? 0;
    sessionAgg.set(mosqueId, cur);
  }
  const attAgg = new Map<string, { present: number; late: number; absent: number; excused: number }>();
  for (const a of attendance) {
    const mosqueId = halaqahToMosque.get(a.halaqahId);
    if (!mosqueId) continue;
    const cur = attAgg.get(mosqueId) ?? { present: 0, late: 0, absent: 0, excused: 0 };
    if (a.status === 'PRESENT') cur.present += a._count._all;
    else if (a.status === 'LATE') cur.late += a._count._all;
    else if (a.status === 'ABSENT') cur.absent += a._count._all;
    else if (a.status === 'EXCUSED') cur.excused += a._count._all;
    attAgg.set(mosqueId, cur);
  }
  const rows = mosques.map((m) => {
    const s = sessionAgg.get(m.id) ?? { sessions: 0, ayahs: 0 };
    const a = attAgg.get(m.id) ?? { present: 0, late: 0, absent: 0, excused: 0 };
    const total = a.present + a.late + a.absent + a.excused;
    const e = examsBy.get(m.id);
    return {
      mosqueId: m.id, mosqueName: m.name, complexName: m.complex.name,
      students: studentsBy.get(m.id) ?? 0, halaqat: halaqatBy.get(m.id) ?? 0,
      sessions: s.sessions, ayahs: s.ayahs,
      present: a.present, late: a.late, absent: a.absent, excused: a.excused, attendanceTotal: total,
      attendanceRate: total > 0 ? Math.round(((a.present + a.late) / total) * 100) : null,
      examsCount: e?._count._all ?? 0,
      examAvg: e?._avg.score != null ? Math.round(e._avg.score * 10) / 10 : null,
    };
  });
  return { rows, ...base };
}

/** تقرير التقييمات لكل جلسة نوع */
export async function gradesBreakdown(ctx: AuthContext, args: { from?: string; to?: string }) {
  const now = new Date();
  const where: Prisma.RecitationSessionWhereInput = {
    archivedAt: null,
    grade: { not: null },
    date: { gte: args.from ? new Date(args.from) : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), lte: args.to ? new Date(args.to) : now },
    halaqah: { mosque: mosqueFilter(ctx) ?? {}, ...(ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {}) },
  };
  const grouped = await db.recitationSession.groupBy({ by: ['grade'], where, _count: { _all: true } });
  return grouped.map((g) => ({ grade: g.grade, count: g._count._all }));
}

/** مركز المتابعة اليومية: صورة التشغيل لهذا اليوم — أي حلقة سجلت حضورها وأيها لم تسجل بعد،
    عدد جلسات التسميع اليوم، وأنشطة الأسبوع القادم. هذا أول طلب للمدير صباحاً. */
export async function dailyFollowup(ctx: AuthContext) {
  const mosqueWhere = mosqueFilter(ctx);
  // توحيد سياسة F-13: مركز المتابعة للمعلم محصور بحلقاته كما طلابه
  const teacherWhere = ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {};
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [halaqatRows, enrollCounts, attendanceToday, sessionsToday, weekActivities] = await Promise.all([
    db.halaqah.findMany({
      where: { archivedAt: null, mosque: mosqueWhere ?? {}, ...teacherWhere },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, color: true, schedule: true,
        mosque: { select: { name: true } },
        teacher: { select: { user: { select: { name: true } } } },
      },
    }),
    db.enrollment.groupBy({ by: ['halaqahId'], where: { leftAt: null, student: studentFilter(ctx) }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({ by: ['halaqahId', 'status'], where: { date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {}, ...teacherWhere } }, _count: { _all: true } }),
    db.recitationSession.groupBy({ by: ['halaqahId'], where: { archivedAt: null, date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {}, ...teacherWhere } }, _count: { _all: true } }),
    db.activity.findMany({
      where: {
        archivedAt: null,
        startsAt: { gte: now, lte: weekAhead },
        ...(ctx.scopeType === 'mosque' ? { mosqueId: ctx.mosqueId! } : ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {}),
      },
      orderBy: { startsAt: 'asc' }, take: 8,
      select: { id: true, title: true, type: true, startsAt: true, status: true, color: true },
    }),
  ]);

  const rows = halaqatRows.map((h) => {
    const att = attendanceToday.filter((g) => g.halaqahId === h.id);
    const count = (s: string) => att.find((e) => e.status === s)?._count._all ?? 0;
    const present = count('PRESENT'), late = count('LATE'), absent = count('ABSENT'), excused = count('EXCUSED');
    const total = present + late + absent + excused;
    const studentCount = enrollCounts.find((e) => e.halaqahId === h.id)?._count._all ?? 0;
    return {
      id: h.id, name: h.name, color: h.color, mosqueName: h.mosque.name,
      teacherName: h.teacher?.user?.name ?? null, studentCount,
      scheduleTime: (h.schedule as { time?: string } | null)?.time ?? null,
      sessionsToday: sessionsToday.find((g) => g.halaqahId === h.id)?._count._all ?? 0,
      present, late, absent, excused,
      recorded: total > 0,
      rate: total > 0 ? Math.round((present / total) * 100) : null,
    };
  })
  // غير المسجّلة أولاً: مركز المتابعة يصفّق للمكتمل ويذكر الناقص بالاسم
  .sort((a, b) => Number(a.recorded) - Number(b.recorded) || a.name.localeCompare(b.name, 'ar'));

  const recorded = rows.filter((r) => r.recorded).length;
  return {
    date: dayStart.toISOString(),
    summary: {
      halaqat: rows.length, recorded, missing: rows.length - recorded,
      sessionsToday: rows.reduce((s, r) => s + r.sessionsToday, 0),
      students: rows.reduce((s, r) => s + r.studentCount, 0),
      weekActivities: weekActivities.length,
    },
    halaqat: rows,
    weekActivities,
  };
}
