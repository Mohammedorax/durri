import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const u = await db.user.findMany({ select: { username: true, name: true, isActive: true, assignments: { select: { role: true, complexId: true, mosqueId: true } } } });
console.log('USERS:', JSON.stringify(u, null, 0).slice(0, 1500));
const c = await db.complex.findMany({ select: { id: true, name: true, code: true } });
console.log('COMPLEXES:', JSON.stringify(c));
const s = await db.setting.findMany({ select: { key: true, complexId: true, value: true } });
console.log('SETTINGS:', JSON.stringify(s).slice(0, 1200));
const counts = {
  mosques: await db.mosque.count(), halaqat: await db.halaqah.count(), students: await db.student.count(),
  teachers: await db.teacher.count(), attend: await db.attendanceRecord.count(), sessions: await db.recitationSession.count(),
  salaries: await db.teacherSalary.count(), exams: await db.exam.count(), certs: await db.certificate.count(),
  activities: await db.activity.count(), notifs: await db.notification.count(), guardians: await db.guardian.count(),
  levels: await db.level.count(), guardianNotices: await db.guardianNotice.count(),
};
console.log('COUNTS:', JSON.stringify(counts));
process.exit(0);
