// بوابة ولي الأمر: دخول بالرمز، جلسات محددة قابلة للإلغاء، بيانات الطالب المصرح بها فقط
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { hashToken } from './tokens';

export interface PortalContext {
  sessionId: string;
  tokenId: string;
  studentId: string;
}

export async function resolvePortalSession(cookieValue: string | undefined): Promise<PortalContext | null> {
  if (!cookieValue) return null;
  const session = await db.guardianSession.findUnique({
    where: { id: cookieValue },
    include: { token: true },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;
  if (session.token.revokedAt || (session.token.expiresAt && session.token.expiresAt <= new Date())) return null;
  // طالب مؤرشف = لا عرض عبر البوابة حتى لو بقيت جلسة حية من قبل الأرشفة (الجلسة لا تحمل علاقة طالب)
  const student = await db.student.findUnique({ where: { id: session.studentId }, select: { archivedAt: true } });
  if (!student || student.archivedAt) return null;
  return { sessionId: session.id, tokenId: session.tokenId, studentId: session.studentId };
}

/** بيانات الطالب المصرح بها لولي الأمر: تقدم، جلسات أخيرة، حضور */
export async function portalOverview(studentId: string) {
  const student = await db.student.findUnique({
    where: { id: studentId },
    include: {
      mosque: { select: { name: true } },
      halaqah: { select: { name: true, teacher: { include: { user: { select: { name: true } } } } } },
      level: { select: { name: true } },
    },
  });
  if (!student) throw notFound('الطالب غير موجود');
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // آخر 60 يوماً
  // إشعارات أولياء الأمور: إشعارات مسجد الطالب + الإشعارات العامة (mosqueId null)
  const [recentSessions, attendance, plans, attendanceAgg, notices, exams, certificates] = await Promise.all([
    db.recitationSession.findMany({
      where: { studentId, archivedAt: null, date: { gte: since } },
      orderBy: { date: 'desc' },
      take: 20,
      select: { id: true, date: true, type: true, surahNumber: true, fromAyah: true, toAyah: true, ayahCount: true, grade: true, teacher: { include: { user: { select: { name: true } } } } },
    }),
    db.attendanceRecord.findMany({
      where: { studentId, date: { gte: since } },
      orderBy: { date: 'desc' },
      take: 40,
      select: { date: true, status: true, halaqah: { select: { name: true } } },
    }),
    db.planItem.findMany({
      where: { studentId, status: { not: 'DONE' } },
      orderBy: { targetDate: 'asc' },
      take: 10,
    }),
    db.attendanceRecord.groupBy({ by: ['status'], where: { studentId }, _count: { _all: true } }),
    db.guardianNotice.findMany({
      where: { OR: [{ mosqueId: student.mosqueId }, { mosqueId: null }] },
      orderBy: { createdAt: 'desc' }, take: 10,
      select: { id: true, title: true, body: true, createdAt: true },
    }),
    db.exam.findMany({
      where: { studentId },
      orderBy: { date: 'desc' },
      take: 8,
      select: { id: true, kind: true, date: true, fromSurah: true, toSurah: true, juzCount: true, score: true, notes: true },
    }),
    db.certificate.findMany({
      where: { studentId, cancelledAt: null },
      orderBy: { issuedAt: 'desc' },
      take: 10,
      select: { id: true, serial: true, kind: true, title: true, juzCount: true, grade: true, issuedAt: true },
    }),
  ]);
  return {
    student: {
      name: student.name,
      studentCode: student.studentCode,
      mosqueName: student.mosque.name,
      halaqahName: student.halaqah?.name ?? null,
      teacherName: student.halaqah?.teacher?.user.name ?? null,
      levelName: student.level?.name ?? null,
    },
    recentSessions: recentSessions.map((s) => ({
      date: s.date, type: s.type, surahNumber: s.surahNumber, fromAyah: s.fromAyah, toAyah: s.toAyah,
      ayahCount: s.ayahCount, grade: s.grade, teacherName: s.teacher?.user.name ?? null,
    })),
    attendance: attendance.map((a) => ({ date: a.date, status: a.status, halaqahName: a.halaqah.name })),
    attendanceTotals: attendanceAgg.map((a) => ({ status: a.status, count: a._count._all })),
    notices: notices.map((n) => ({ id: n.id, title: n.title, body: n.body, createdAt: n.createdAt.toISOString() })),
    plans: plans.map((p) => ({ id: p.id, kind: p.kind, surahNumber: p.surahNumber, fromAyah: p.fromAyah, toAyah: p.toAyah, targetDate: p.targetDate, status: p.status })),
    exams: exams.map((e) => ({ id: e.id, kind: e.kind, date: e.date, fromSurah: e.fromSurah, toSurah: e.toSurah, juzCount: e.juzCount, score: e.score, notes: e.notes })),
    certificates: certificates.map((c) => ({ id: c.id, serial: c.serial, kind: c.kind, title: c.title, juzCount: c.juzCount, grade: c.grade, issuedAt: c.issuedAt })),
  };
}
