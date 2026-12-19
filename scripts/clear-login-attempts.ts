// تصفير عدّادات حاجب الدخول للبيئة المحلية/التطويرية — مكافئ لما يفعله النجاح تلقائياً
// (resetRateLimit يحذف الإخفاقات عند كل دخول ناجح). للإنتاج يُستخدم بانتظار النافذة فقط.
// الاستخدام: bun scripts/clear-login-attempts.ts
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
const since = new Date(Date.now() - 20 * 60 * 1000); // نافذة الحاجب 15 دقيقة + هامش

const r = await db.loginAttempt.deleteMany({ where: { success: false, createdAt: { gte: since } } });
console.log(`[rate-limit] cleared ${r.count} recent failed attempts`);
await db.$disconnect();
