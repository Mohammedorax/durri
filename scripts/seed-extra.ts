#!/usr/bin/env bun
/* زرع بيانات معاينة للوحدات الجديدة: رواتب، اختبارات، شهادات — معزولة ومتكررة الأمان
   الاستخدام: bun scripts/seed-extra.ts */
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

function hashPassword(password: string): Promise<string> {
  const { randomBytes, scrypt } = require('node:crypto');
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (err: Error | null, key: Buffer) => {
      if (err) reject(err);
      else resolve(`s2$16384$8$1$${salt.toString('hex')}$${key.toString('hex')}`);
    });
  });
}

const MARKER = 'platform.demoExtra';

try {
  const existing = await db.setting.findFirst({ where: { key: MARKER } });
  if (existing) {
    console.log('بيانات المعاينة الإضافية مزروعة مسبقاً — لا تكرار.');
    process.exit(0);
  }

  // معلم الحلقة التجريبية + طلابها
  const halaqah = await db.halaqah.findFirst({
    where: { name: { contains: '[DEMO]' } },
    include: { teacher: { include: { user: true } }, students: true, mosque: true },
  });
  if (!halaqah?.teacher) {
    console.log('لا توجد بيانات أساسية — شغّل scripts/seed-demo.ts أولاً.');
    process.exit(1);
  }
  const teacher = halaqah.teacher;
  const mosque = halaqah.mosque;
  const students = halaqah.students;

  // كلمة مرور للمعلم مضمونة بنفس نمط demo (إن لم يكن له حساب مسبقاً — seed الأساسي أنشأه)
  void hashPassword; // المعلم موجود بحسابه من seed الأساسي

  const now = new Date();
  const thisMonth = now.getMonth() + 1;
  const prevMonth = thisMonth === 1 ? 12 : thisMonth - 1;
  const thisYear = thisMonth === 1 ? now.getFullYear() - 1 : now.getFullYear();
  const prevYear = prevMonth === 12 ? now.getFullYear() - 1 : now.getFullYear();

  // رواتب: الشهر السابق مصروف، الشهر الحالي مستحق
  const salaryPaid = await db.teacherSalary.create({
    data: {
      teacherId: teacher.id, year: prevYear, month: prevMonth,
      baseAmount: 3500, bonus: 400, deduction: 0,
      status: 'PAID', paidAt: new Date(prevYear, prevMonth - 1, 28), paidMethod: 'تحويل بنكي',
      note: '[DEMO] راتب الشهر السابق',
      mosqueId: mosque.id, complexId: mosque.complexId,
    },
  });
  const salaryPending = await db.teacherSalary.create({
    data: {
      teacherId: teacher.id, year: thisYear, month: thisMonth,
      baseAmount: 3500, bonus: 200, deduction: 150,
      status: 'PENDING',
      note: '[DEMO] مسير الشهر الحالي',
      mosqueId: mosque.id, complexId: mosque.complexId,
    },
  });

  // اختبارات: لكل طالب اختبار شهري برصد + اختبار نهائي جزئي
  const scores = [92, 85, 78, 66, 58];
  const exams: { id: string; studentName: string; score: number }[] = [];
  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    const score = scores[i % scores.length];
    const e = await db.exam.create({
      data: {
        studentId: s.id, halaqahId: halaqah.id, examinerId: teacher.id,
        kind: 'MONTHLY', date: new Date(now.getFullYear(), now.getMonth(), Math.max(1, 5 + i * 3)),
        fromSurah: 67, toSurah: 77, juzCount: null, score,
        notes: '[DEMO] اختبار شهري',
        mosqueId: s.mosqueId, complexId: s.complexId,
      },
    });
    exams.push({ id: e.id, studentName: s.name, score });
  }
  const placement = await db.exam.create({
    data: {
      studentId: students[0].id, halaqahId: halaqah.id, examinerId: teacher.id,
      kind: 'PLACEMENT', date: new Date(now.getFullYear(), now.getMonth() - 1, 20),
      juzCount: 5, score: 88,
      notes: '[DEMO] تحديد مستوى',
      mosqueId: students[0].mosqueId, complexId: students[0].complexId,
    },
  });

  // شهادات: إتمام أجزاء (مرتبطة بالاختبار) + تفوق + شكر
  const year = now.getFullYear();
  const serial = async (n: number) => `CT-${year}-${String(n).padStart(5, '0')}`;
  const baseCount = await db.certificate.count();
  await db.certificate.create({
    data: {
      serial: await serial(baseCount + 1),
      studentId: students[0].id, kind: 'JUZ', juzCount: 5, grade: 'EXCELLENT',
      examId: placement.id, note: '[DEMO] إتمام خمسة أجزاء',
      mosqueId: students[0].mosqueId, complexId: students[0].complexId,
    },
  });
  await db.certificate.create({
    data: {
      serial: await serial(baseCount + 2),
      studentId: students[1].id, kind: 'EXCELLENCE', grade: 'VERY_GOOD',
      mosqueId: students[1].mosqueId, complexId: students[1].complexId,
    },
  });
  await db.certificate.create({
    data: {
      serial: await serial(baseCount + 3),
      studentId: students[2].id, kind: 'APPRECIATION',
      mosqueId: students[2].mosqueId, complexId: students[2].complexId,
    },
  });

  await db.setting.create({
    data: {
      key: MARKER,
      value: { seededAt: new Date().toISOString(), salaryPaid: salaryPaid.id, salaryPending: salaryPending.id } as never,
    },
  });

  console.log(`تم زرع البيانات الإضافية المعزولة:
  رواتب: سطران (${salaryPaid.id.slice(-6)}, ${salaryPending.id.slice(-6)})
  اختبارات: ${exams.length + 1} برصد درجات
  شهادات: 3 بأرقام تسلسلية CT-${year}-…`);
} finally {
  await db.$disconnect();
}
