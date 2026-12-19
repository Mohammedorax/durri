// إنشاء أول مدير للنظام — سكربت تشغيلي من الخادم فقط (وليس مسار API)
// الاستخدام: bun scripts/bootstrap-admin.ts --username admin --name "مدير النظام" (وكلمة المرور من ADMIN_PASSWORD أو --password)
import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';

const db = new PrismaClient();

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
  const username = (arg('username') || 'admin').trim().toLowerCase();
  const name = arg('name') || 'مدير النظام';
  const password = arg('password') || process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) {
    console.error('كلمة المرور مطلوبة (8 أحرف على الأقل): مررها عبر --password أو ADMIN_PASSWORD');
    process.exit(2);
  }
  const existingAdmins = await db.roleAssignment.count({ where: { role: 'ADMIN', isActive: true } });
  if (existingAdmins > 0) {
    console.error('يوجد مدير نظام نشط بالفعل؛ استخدم واجهة إدارة المستخدمين لإدارة الحسابات.');
    process.exit(1);
  }
  const user = await db.user.upsert({
    where: { username },
    update: { passwordHash: await hashPassword(password), name, isActive: true, archivedAt: null },
    create: { username, name, passwordHash: await hashPassword(password) },
  });
  await db.roleAssignment.create({ data: { userId: user.id, role: 'ADMIN' } });
  console.log(`تم إنشاء مدير النظام: ${username} (${user.id})`);
}

main().finally(() => db.$disconnect());
