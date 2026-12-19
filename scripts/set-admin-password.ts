/**
 * تحديث كلمة مرور المدير جراحيًا (بعد استرداد قاعدة فارغة) — يلمس مستخدم admin فقط.
 * التشغيل: ADMIN_PASSWORD='<كلمة قوية>' bun scripts/set-admin-password.ts
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/server/passwords';

const password = process.env.ADMIN_PASSWORD ?? '';
if (password.length < 8) { console.error('✗ اضبط ADMIN_PASSWORD (8 أحرف على الأقل)'); process.exit(1); }
const db = new PrismaClient();
try {
  const admin = await db.user.findUnique({ where: { username: 'admin' } });
  if (!admin) { console.error('✗ لا يوجد مستخدم admin — شغّل bootstrap:admin أولًا'); process.exit(1); }
  await db.user.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(password) } });
  console.log('✓ حُدّثت كلمة مرور admin فقط (قيمة الكلمة لا تُطبع)');
} finally { await db.$disconnect(); }
