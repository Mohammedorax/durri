/**
 * بيانات اصطناعية للمعاينة فقط — معزولة تماماً عن الإنتاج.
 * الاستخدام: bun scripts/seed-demo.ts
 * الحماية: ترفض التنفيذ ضد قاعدة الإنتاج ما لم يُمرر ALLOW_DEMO_SEED=1 صراحة،
 * وتُنشئ دائماً مجمعاً باسم يحمل اللاحقة [DEMO] وجميع حساباتها تحمل بادئة demo_.
 */
import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';

const db = new PrismaClient();
const PROD_HINT = process.env.DATABASE_URL ?? '';

function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(`s2$16384$8$1$${salt.toString('hex')}$${key.toString('hex')}`);
    });
  });
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  if (!PROD_HINT.includes('localhost') && !PROD_HINT.includes('127.0.0.1') && process.env.ALLOW_DEMO_SEED !== '1') {
    console.error('رفض التنفيذ: DATABASE_URL لا يشير إلى localhost. للإنتاج لا تزرع بيانات تجريبية أبداً.');
    console.error('للتجربة على خادم غير محلي مرر ALLOW_DEMO_SEED=1 صراحة.');
    process.exit(1);
  }
  const password = arg('password') || 'Demo#12345';

  const marker = await db.setting.findFirst({ where: { key: 'platform.demoData' } });
  if (marker) {
    console.log('بيانات المعاينة مزروعة مسبقاً — لا تكرار.');
    process.exit(0);
  }

  // الفاعل في السجلات: مدير النظام الحقيقي إن وُجد (لا ننشئ حساب إدارة تجريبي مكشوفاً)
  const actor = await db.user.findFirst({ where: { username: 'admin' }, select: { id: true } });
  const actorId = actor?.id ?? 'seed-demo';

  const hash = await hashPassword(password);
  const complex = await db.complex.create({ data: { name: `[DEMO] مجمع النور`, code: `DEMO-NUR-${Date.now().toString(36)}`, address: 'عنوان افتراضي للمعاينة' } });
  await db.user.create({
    data: {
      username: 'demo_manager', name: 'مدير المعاينة (مجمع)', passwordHash: hash,
      assignments: { create: { role: 'COMPLEX_MANAGER', complexId: complex.id } },
    },
  });

  const mosqueNames = ['مسجد الرحمة', 'مسجد الفرقان'];
  const mosques = [] as { id: string }[];
  for (const name of mosqueNames) {
    mosques.push(await db.mosque.create({ data: { complexId: complex.id, name: `[DEMO] ${name}` } }));
  }
  // مشرف المسجد التجريبي (نطاق مسجد فقط) — لا يوجد حساب ADMIN تجريبي مكشوف
  await db.user.create({
    data: {
      username: 'demo_supervisor', name: 'مشرف المعاينة (مسجد)', passwordHash: hash,
      assignments: { create: { role: 'MOSQUE_SUPERVISOR', mosqueId: mosques[0].id } },
    },
  });
  const teacherUser = await db.user.create({
    data: {
      username: 'demo_teacher', name: 'خالد المعلم (تجريبي)', passwordHash: hash,
      assignments: { create: { role: 'TEACHER', mosqueId: mosques[0].id } },
      teacherProfile: { create: { specialization: 'تجويد' } },
    },
  });
  const teacher = await db.teacher.findUniqueOrThrow({ where: { userId: teacherUser.id } });

  const level = await db.level.create({ data: { complexId: complex.id, name: '[DEMO] مبتدئ', orderIndex: 1 } });
  const halaqah = await db.halaqah.create({
    // اللون يميّز الحلقة في الحلقات والطلاب وتفاصيل الطالب — كذلك لون النشاط أدناه
    data: { mosqueId: mosques[0].id, name: '[DEMO] حلقة الفجر', capacity: 20, teacherId: teacher.id, levelId: level.id, color: '#0d9488', schedule: { days: [0, 2, 4], time: '16:00' } as never },
  });

  const studentsData = [
    { name: 'أحمد السيد (تجريبي)', gender: 'MALE' as const },
    { name: 'محمد عبدالله (تجريبي)', gender: 'MALE' as const },
    { name: 'عمر يوسف (تجريبي)', gender: 'MALE' as const },
    { name: 'سارة أحمد (تجريبي)', gender: 'FEMALE' as const },
    { name: 'مريم خالد (تجريبي)', gender: 'FEMALE' as const },
  ];
  let i = 0;
  let firstStudentId = '';
  for (const s of studentsData) {
    const student = await db.student.create({
      data: {
        name: s.name, studentCode: `DEMO-${String(++i).padStart(3, '0')}`,
        mosqueId: mosques[0].id, complexId: complex.id, halaqahId: halaqah.id, levelId: level.id,
        gender: s.gender, customFields: { memorizedBefore: 'جزء عم' } as never,
      },
    });
    if (!firstStudentId) firstStudentId = student.id;
    await db.enrollment.create({ data: { studentId: student.id, halaqahId: halaqah.id } });
    // جلسات وحضور تجريبية
    for (let d = 1; d <= 4; d++) {
      const date = new Date(Date.now() - d * 3 * 24 * 60 * 60 * 1000);
      await db.recitationSession.create({
        data: {
          studentId: student.id, halaqahId: halaqah.id, teacherId: teacher.id, date,
          type: d % 2 === 0 ? 'MEMORIZE' : 'REVIEW', surahNumber: 67 + d, fromAyah: 1, toAyah: 10,
          ayahCount: 10, grade: d % 2 === 0 ? 'EXCELLENT' : 'GOOD', mistakesCount: d, createdBy: actorId,
        },
      });
      await db.attendanceRecord.create({
        data: { halaqahId: halaqah.id, studentId: student.id, date, status: d === 3 ? 'LATE' : d === 4 ? 'ABSENT' : 'PRESENT', recordedBy: actorId },
      });
    }
  }

  // حساب طالب تجريبي مرتبط بأول طالب لعرض شاشة «تقدّمي» وبوابة الطالب
  if (firstStudentId) {
    const studentUser = await db.user.create({
      data: {
        username: 'demo_student', name: 'أحمد السيد (تجريبي)', passwordHash: hash,
        assignments: { create: { role: 'STUDENT', mosqueId: mosques[0].id } },
      },
    });
    await db.student.update({ where: { id: firstStudentId }, data: { userId: studentUser.id } });
  }

  const activity = await db.activity.create({
    data: {
      complexId: complex.id, title: '[DEMO] مسابقة حفظ جزء عم', type: 'COMPETITION', color: '#d97706',
      startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), description: 'فعالية معاينة فقط',
      createdBy: actorId,
    },
  });
  if (firstStudentId) {
    await db.activityParticipant.create({ data: { activityId: activity.id, studentId: firstStudentId, score: 95, rank: 1, notes: '[DEMO]' } });
    await db.exam.create({
      data: {
        studentId: firstStudentId, halaqahId: halaqah.id, examinerId: teacher.id,
        kind: 'MONTHLY', date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        fromSurah: 78, toSurah: 78, juzCount: 1, score: 92, notes: '[DEMO] اختبار تجريبي',
        mosqueId: mosques[0].id, complexId: complex.id,
      },
    });
  }
  const now = new Date();
  await db.teacherSalary.upsert({
    where: { teacherId_year_month: { teacherId: teacher.id, year: now.getFullYear(), month: now.getMonth() + 1 } },
    update: {},
    create: {
      teacherId: teacher.id, year: now.getFullYear(), month: now.getMonth() + 1,
      baseAmount: 3000, bonus: 200, deduction: 0, status: 'PENDING',
      mosqueId: mosques[0].id, complexId: complex.id, note: '[DEMO] راتب تجريبي',
    },
  });
  await db.guardianNotice.create({
    data: { mosqueId: mosques[0].id, title: '[DEMO] إشعار أولياء الأمور', body: 'رسالة تجريبية للمعاينة: اجتماع أولياء الأمور يوم الخميس القادم.' },
  });

  // قسم الخطط: قالب معاينة + خطة لأول طالب تجريبي مع تسجيلَي تنفيذ
  if (firstStudentId) {
    const tpl = await db.planTemplate.create({
      data: {
        name: '[DEMO] خطة الحفظ الأسبوعية',
        description: 'قالب معاينة: حفظ يومي ومراجعة أسبوعية وتراكمي شهري مع عمودي متابعة',
        rows: {
          create: [
            { orderIndex: 0, title: 'حفظ 5 أوجه من سورة البقرة', kind: 'MEMORIZE', target: '5 أوجه يومياً', frequency: 'DAILY', required: true },
            { orderIndex: 1, title: 'مراجعة جزء عم مع المعلم', kind: 'REVIEW', target: 'جزء كامل أسبوعياً', frequency: 'WEEKLY', required: true },
            { orderIndex: 2, title: 'تراكمي من حفظ المسبق', kind: 'CUMULATIVE', target: 'نصف جزء شهرياً', frequency: 'MONTHLY', required: false },
          ],
        },
        columns: {
          create: [
            { orderIndex: 0, label: 'المقدار المنجز', type: 'NUMBER', required: true },
            { orderIndex: 1, label: 'تقييم المعلم', type: 'TEXT', required: false },
          ],
        },
      },
    });
    const plan = await db.studentPlan.create({
      data: {
        studentId: firstStudentId, templateId: tpl.id, templateName: tpl.name,
        startDate: new Date(), notes: 'خطة معاينة للقسم الجديد',
        rows: {
          create: [
            { orderIndex: 0, title: 'حفظ 5 أوجه من سورة البقرة', kind: 'MEMORIZE', target: '5 أوجه يومياً', frequency: 'DAILY', required: true },
            { orderIndex: 1, title: 'مراجعة جزء عم مع المعلم', kind: 'REVIEW', target: 'جزء كامل أسبوعياً', frequency: 'WEEKLY', required: true },
            { orderIndex: 2, title: 'تراكمي من حفظ المسبق', kind: 'CUMULATIVE', target: 'نصف جزء شهرياً', frequency: 'MONTHLY', required: false },
          ],
        },
        columns: {
          create: [
            { orderIndex: 0, label: 'المقدار المنجز', type: 'NUMBER', required: true },
            { orderIndex: 1, label: 'تقييم المعلم', type: 'TEXT', required: false },
          ],
        },
      },
      include: { rows: { orderBy: { orderIndex: 'asc' } }, columns: { orderBy: { orderIndex: 'asc' } } },
    });
    const firstRow = plan.rows[0];
    await db.planEntry.create({
      data: {
        rowId: firstRow.id, date: new Date(Date.now() - 24 * 60 * 60 * 1000), note: 'تنفيذ كامل بلا تلعثم',
        fields: {
          create: [
            { columnId: plan.columns[0].id, value: '5' },
            { columnId: plan.columns[1].id, value: 'ممتاز' },
          ],
        },
      },
    });
    await db.planEntry.create({
      data: {
        rowId: firstRow.id, date: new Date(), note: null,
        fields: { create: [{ columnId: plan.columns[0].id, value: '3' }] },
      },
    });
  }

  await db.setting.create({ data: { key: 'platform.demoData', value: { seededAt: new Date().toISOString() } as never } });
  console.log('تم زرع بيانات المعاينة المعزولة (بدون أي حساب ADMIN تجريبي):');
  console.log(`  demo_manager / demo_supervisor / demo_teacher / demo_student — كلمة المرور: ${password}`);
  console.log('  جميع السجلات تحمل وسم [DEMO] ومحصورة في مجمع المعاينة.');
}

main().finally(() => db.$disconnect());
