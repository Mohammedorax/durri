// مقارنة التحقق بين node وBun لهاش admin الحالي (تشخيص فشل دخول الإنتاج)
// الاستخدام: bun scripts/verify-hash.ts [كلمة المرور — افتراضياً Admin#12345]
import { PrismaClient } from '@prisma/client';
import { scryptSync, timingSafeEqual } from 'node:crypto';

const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
const user = await db.user.findUnique({ where: { username: 'admin' }, select: { passwordHash: true } });
await db.$disconnect();
if (!user) {
  console.error('لا يوجد مستخدم باسم admin — مرر اسماً آخر أو أنشئ المدير بـ scripts/bootstrap-admin.ts');
  process.exit(1);
}
const stored = user.passwordHash;
const [, nStr, rStr, pStr, saltHex, hashHex] = stored.split('$');
console.log('tag:', `s2 $ ${nStr} $ ${rStr} $ ${pStr}`);
const opts = { N: Number(nStr), r: Number(rStr), p: Number(pStr), maxmem: 256 * 1024 * 1024 };
const password = (process.argv[2] ?? 'Admin#12345').normalize('NFKC');
try {
  const key = scryptSync(password, Buffer.from(saltHex, 'hex'), Buffer.from(hashHex, 'hex').length, opts);
  console.log('verify:', timingSafeEqual(Buffer.from(hashHex, 'hex'), key), '| runtime:', typeof Bun !== 'undefined' ? 'bun' : 'node');
} catch (e) {
  console.log('scrypt error:', (e as Error).message, '| runtime:', typeof Bun !== 'undefined' ? 'bun' : 'node');
}
