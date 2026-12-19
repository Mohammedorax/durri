// تحديد محاولات الدخول — مخزّن في قاعدة البيانات، يعمل عبر إعادة التشغيل وتعدد النسخ
import { db } from '@/lib/db';
import { LOGIN_ATTEMPT_RETENTION_DAYS } from './config';

interface AttemptInput {
  channel: string; // STAFF_LOGIN | PORTAL_LOGIN
  identifier: string;
  ip?: string | null;
  success: boolean;
  detail?: string;
}

export async function recordAttempt(input: AttemptInput): Promise<void> {
  await db.loginAttempt.create({
    data: {
      channel: input.channel,
      identifier: input.identifier,
      ip: input.ip ?? null,
      success: input.success,
      detail: input.detail,
    },
  });
}

export interface RateLimitResult {
  allowed: boolean;
  failures: number;
  retryAfterSec: number;
}

/** تصفير عدّاد الإخفاقات عند نجاح الدخول (المكتشف F-04): النجاح يبدأ عدّاداً نظيفاً
 *  فلا يتراكم على الحساب/الجلسة الشرعية إخفاق قديم داخل النافذة ويحجبه بعد ذلك */
export async function resetRateLimit(channel: string, identifier: string): Promise<void> {
  await db.loginAttempt.deleteMany({ where: { channel, identifier, success: false } });
}

/** صيانة دورية تُستدعى عند نجاح الدخول: تشذيب محاولات الدخول القديمة والجلسات الملغاة أو
 *  المنتهية في لوحة الإدارة وبوابة أولياء الأمور. مُتقنّنة بلا حاجة لمعاملة: كل حذف مستقل
 *  تماماً والفشل الجزئي غير ضار، ومحاولة إعادة التشغيل متزامنة آمنة (حذوفات بلا أثر تراكمي). */
let lastPruneAt = 0;
const PRUNE_MIN_INTERVAL_MS = 10 * 60 * 1000;
export async function pruneMaintenance(): Promise<void> {
  if (Date.now() - lastPruneAt < PRUNE_MIN_INTERVAL_MS) return;
  lastPruneAt = Date.now();
  const cutoff = new Date(Date.now() - LOGIN_ATTEMPT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const now = new Date();
  await db.loginAttempt.deleteMany({ where: { createdAt: { lt: cutoff } } });
  await db.staffSession.deleteMany({ where: { OR: [{ revokedAt: { lt: cutoff } }, { expiresAt: { lt: now } }] } });
  await db.guardianSession.deleteMany({ where: { OR: [{ revokedAt: { lt: cutoff } }, { expiresAt: { lt: now } }] } });
}

/** يتحقق من عدد الإخفاقات الأخيرة داخل النافذة الزمنية قبل السماح بمحاولة جديدة */
export async function checkRateLimit(
  channel: string,
  identifier: string,
  opts: { windowMin?: number; maxFailures?: number } = {},
): Promise<RateLimitResult> {
  const windowMin = opts.windowMin ?? 15;
  const maxFailures = opts.maxFailures ?? 5;
  const since = new Date(Date.now() - windowMin * 60 * 1000);
  // المسار السريع: العدّاد بعيد عن الحد → بلا معاملة ولا قفل (كل دخول كان يفتح معاملة قفل فيرهق الاتصالات)
  const failures = await db.loginAttempt.count({
    where: { channel, identifier, success: false, createdAt: { gte: since } },
  });
  if (failures < maxFailures - 1) return { allowed: true, failures, retryAfterSec: 0 };
  // قرب الحد: قفل استشاري على ثنائية (القناة+المعرّف) وإعادة العد داخله — المحاولات الفاشلة المتزامنة
  // تتسلسل فلا تعبر الحاجز جماعياً (count-then-allow المفتوح كان يسمح بذلك تحت التزامن)
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${channel}), hashtext(${identifier}))`;
    const locked = await tx.loginAttempt.count({
      where: { channel, identifier, success: false, createdAt: { gte: since } },
    });
    if (locked < maxFailures) return { allowed: true, failures: locked, retryAfterSec: 0 };
    const last = await tx.loginAttempt.findFirst({
      where: { channel, identifier, success: false },
      orderBy: { createdAt: 'desc' },
    });
    const retryAfterSec = last
      ? Math.max(1, Math.ceil((last.createdAt.getTime() + windowMin * 60 * 1000 - Date.now()) / 1000))
      : windowMin * 60;
    return { allowed: false, failures: locked, retryAfterSec };
  });
}
