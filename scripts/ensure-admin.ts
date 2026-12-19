// ضمان وجود مدير النظام 'admin' بكلمة المرور القياسية للفحوص — يستخدمه CI والاختبارات فقط
// لا يمس أي مستخدم آخر ولا بيانات العرض، ويعيد ضبط كلمة المرور إن غيّرها أحدهم أثناء الفحوص
import { db } from '../src/lib/db';
import { hashPassword } from '../src/server/passwords';

const USERNAME = process.env.ADMIN_USERNAME || 'admin';
const PASSWORD = process.env.ADMIN_PASSWORD || 'Admin#12345';
if (PASSWORD.length < 8) throw new Error('ADMIN_PASSWORD يجب أن تكون 8 أحرف على الأقل');

const passwordHash = await hashPassword(PASSWORD);
const user = await db.user.upsert({
  where: { username: USERNAME },
  update: { passwordHash, isActive: true, archivedAt: null },
  create: { username: USERNAME, name: 'مدير النظام', passwordHash, isActive: true },
});
const assignment = await db.roleAssignment.findFirst({ where: { userId: user.id, role: 'ADMIN', isActive: true } });
if (!assignment) {
  await db.roleAssignment.create({ data: { userId: user.id, role: 'ADMIN', isActive: true } });
}
console.log(`✓ المدير ${USERNAME} جاهز (تعيين ADMIN: ${assignment ? 'موجود' : 'أُنشئ'})`);
await db.$disconnect();
