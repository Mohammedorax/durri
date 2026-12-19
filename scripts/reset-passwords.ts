/**
 * وضع كلمات مرور افتراضية مؤقتة لكل المستخدمين النشطين غير المؤرشفين حسب الدور الفعّال.
 * التشغيل: bun scripts/reset-passwords.ts --yes    (بدون --yes يطبع خطة التغيير فقط ولا ينفذ)
 * الأدوار وأساسها أعلى تعيين نشط: ADMIN > COMPLEX_MANAGER > MOSQUE_SUPERVISOR > TEACHER > STUDENT
 * المستخدم بلا تعيين نشط لا يستطيع الدخول أصلاً فيُترك كما هو (يُعرض في التقرير).
 * تحذير: الكلمات افتراضية معروفة — لا تُشغَّل على قاعدة إنتاج إلا قبل تدويرها فوراً.
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/server/passwords';

const prisma = new PrismaClient();

const DEFAULTS: Record<string, string> = {
  ADMIN: 'Admin#12345',
  COMPLEX_MANAGER: 'Tahfiz#2026',
  MOSQUE_SUPERVISOR: 'Tahfiz#2026',
  TEACHER: 'Tahfiz#2026',
  STUDENT: 'Student#2026',
};
// أولوية الدور الفعّال عند تعدد التعيينات (الأعلى يفوز)
const PRECEDENCE = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT'];

async function main() {
  const apply = process.argv.includes('--yes');
  const users = await prisma.user.findMany({
    // النشطون فقط: إعادة تعيين كلمة مرور موقوف لا معنى له، وتصبح معروفة لحظة إعادة تفعيله
    where: { archivedAt: null, isActive: true },
    select: {
      id: true, username: true, name: true,
      assignments: { where: { isActive: true }, select: { role: true } },
    },
  });

  const counts: Record<string, number> = {};
  const targets: { id: string; role: string }[] = [];
  for (const u of users) {
    const roles = u.assignments.map((a) => a.role as string);
    const effective = PRECEDENCE.find((r) => roles.includes(r));
    if (!effective) continue;
    targets.push({ id: u.id, role: effective });
    counts[effective] = (counts[effective] ?? 0) + 1;
  }

  console.log('خطة وضع كلمات المرور الافتراضية المؤقتة:');
  for (const [role, n] of Object.entries(counts)) console.log(`  ${role}: ${n} مستخدم ← ${DEFAULTS[role]}`);
  console.log(`  الإجمالي: ${targets.length} من ${users.length} مستخدم نشط`);
  console.log('  ⚠ كلمات مؤقتة معروفة — يجب تدويرها من شاشة المستخدمين بعد الاستقرار');

  if (!apply) {
    console.log('\nوضع المعاينة — لم يُغيَّر شيء. أعد التشغيل مع --yes للتنفيذ الفعلي.');
    return;
  }

  for (const t of targets) {
    await prisma.user.update({ where: { id: t.id }, data: { passwordHash: await hashPassword(DEFAULTS[t.role]) } });
  }
  // أثر تدقيق واحد يوثق العملية الجماعية (بلا أي كلمات مرور في السجل)
  await prisma.auditLog.create({
    data: {
      kind: 'SECURITY',
      action: 'password.bulk_reset',
      summary: `وضع كلمات مرور مؤقتة افتراضية لـ${targets.length} مستخدماً حسب الدور`,
      meta: { counts },
    },
  });
  console.log(`\nنُفِّذ: ${targets.length} حساباً حُدّثت، وسُجّل أثر تدقيق password.bulk_reset`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
