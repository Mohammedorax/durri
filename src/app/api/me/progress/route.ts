import { NextRequest } from 'next/server';
import { handle, json } from '@/server/api';
import { requireAuth } from '@/server/rbac';
import { studentProgressSummary } from '@/server/modules/learning';
import { db } from '@/lib/db';
import { forbidden } from '@/server/errors';

/** تقدم الطالب المسجل نفسه — نطاق ذاتي فقط */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    if (ctx.role !== 'STUDENT' || !ctx.studentId) {
      throw forbidden('هذه البيانات لحسابات الطلاب فقط');
    }
    const student = await db.student.findUnique({
      where: { id: ctx.studentId },
      include: {
        mosque: { select: { name: true } },
        halaqah: { select: { name: true, teacher: { include: { user: { select: { name: true } } } } } },
        level: { select: { name: true } },
      },
    });
    if (!student || student.archivedAt) throw forbidden('سجلك كطالب غير نشط');
    const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const [summary, recentSessions, attendance] = await Promise.all([
      studentProgressSummary(ctx.studentId),
      db.recitationSession.findMany({
        where: { studentId: ctx.studentId, archivedAt: null, date: { gte: since } },
        orderBy: { date: 'desc' }, take: 20,
        select: { date: true, type: true, surahNumber: true, fromAyah: true, toAyah: true, ayahCount: true, grade: true },
      }),
      db.attendanceRecord.findMany({
        where: { studentId: ctx.studentId, date: { gte: since } },
        orderBy: { date: 'desc' }, take: 40,
        select: { date: true, status: true },
      }),
    ]);
    return json({
      student: {
        name: student.name, studentCode: student.studentCode,
        mosqueName: student.mosque.name,
        halaqahName: student.halaqah?.name ?? null,
        teacherName: student.halaqah?.teacher?.user.name ?? null,
        levelName: student.level?.name ?? null,
      },
      ...summary,
      recentSessions, attendance,
    });
  });
}
