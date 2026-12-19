// تشخيص: آخر محاولات الدخول + عنوان القاعدة المستخدم
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
const attempts = await db.loginAttempt.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { channel: true, identifier: true, success: true, detail: true, createdAt: true, ip: true } });
console.log(JSON.stringify(attempts, null, 1));
await db.$disconnect();
console.log('DB url:', (process.env.DATABASE_URL ?? '').replace(/:[^:@]+@/, ':***@'));
