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

export interface RateLimitClaim {
  channel: string;
  identifier: string;
  maxFailures: number;
  windowMin?: number;
  ip?: string | null;
  detail?: string;
}

export type RateLimitClaimResult =
  | { allowed: true; attemptIds: string[] }
  | { allowed: false; channel: string; identifier: string; failures: number; retryAfterSec: number; pending: number };

const PENDING_DETAIL = 'pending';
// انتظار قصير لحجوزات قيد التحقق (تسجيل دخول شرعي متزامن) قبل الحكم بالرفض
const PENDING_WAIT_BUDGET_MS = 4000;
const PENDING_POLL_MS = 60;

/**
 * حجز خانة محاولة ذرّي قبل التحقق من كلمة المرور/الرمز:
 * كل القنوات المطلوبة تُفحص وتُحجز داخل معاملة واحدة تحت أقفال استشارية مرتبة،
 * فطلبان متزامنان لا يمرّان معاً فوق السقف (كان check ثم verify ثم record يسمح بذلك).
 * الحجز صف loginAttempt(success=false, detail='pending') يُثبَّت كفشل عند رفض المحاولة،
 * ويُصفَّر مع بقية الإخفاقات عند النجاح عبر resetRateLimit.
 * إن كان الرفض بسبب حجوزات «pending» فقط (طلبات شرعية قيد التحقق) يُنتظر قليلاً ثم يُعاد الفحص
 * بدل حجب تسجيلات دخول صحيحة متزامنة.
 */
export async function claimRateLimit(claims: readonly RateLimitClaim[]): Promise<RateLimitClaimResult> {
  const prepared = claims
    .map((c) => ({ ...c, windowMin: c.windowMin ?? 15 }))
    .sort((a, b) => `${a.channel}\u0000${a.identifier}`.localeCompare(`${b.channel}\u0000${b.identifier}`));

  const claimOnce = () =>
    db.$transaction(async (tx) => {
      // ترتيب أقفال ثابت يمنع الجمود بين الطلبات المتقاطعة القنوات
      for (const c of prepared) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${c.channel}), hashtext(${c.identifier}))`;
      }
      const now = Date.now();
      for (const c of prepared) {
        const since = new Date(now - c.windowMin * 60_000);
        const where = { channel: c.channel, identifier: c.identifier, success: false, createdAt: { gte: since } };
        const failures = await tx.loginAttempt.count({ where });
        if (failures >= c.maxFailures) {
          const pending = await tx.loginAttempt.count({ where: { ...where, detail: PENDING_DETAIL } });
          const last = await tx.loginAttempt.findFirst({
            where: { channel: c.channel, identifier: c.identifier, success: false },
            orderBy: { createdAt: 'desc' },
            select: { createdAt: true },
          });
          const retryAfterSec = last
            ? Math.max(1, Math.ceil((last.createdAt.getTime() + c.windowMin * 60_000 - now) / 1000))
            : c.windowMin * 60;
          return { allowed: false as const, channel: c.channel, identifier: c.identifier, failures, retryAfterSec, pending };
        }
      }
      const attemptIds: string[] = [];
      for (const c of prepared) {
        const row = await tx.loginAttempt.create({
          data: {
            channel: c.channel,
            identifier: c.identifier,
            ip: c.ip ?? null,
            success: false,
            detail: c.detail ?? PENDING_DETAIL,
          },
          select: { id: true },
        });
        attemptIds.push(row.id);
      }
      return { allowed: true as const, attemptIds };
    });

  const deadline = Date.now() + PENDING_WAIT_BUDGET_MS;
  for (;;) {
    const result = await claimOnce();
    if (result.allowed || result.pending === 0 || Date.now() >= deadline) return result;
    await new Promise((resolve) => setTimeout(resolve, PENDING_POLL_MS));
  }
}

/** تثبيت سبب الفشل على صفوف الحجز بعد رفض بيانات الدخول (تبقى محسوبة كإخفاقات) */
export async function finalizeFailedAttempts(attemptIds: readonly string[], detail: string): Promise<void> {
  if (!attemptIds.length) return;
  await db.loginAttempt.updateMany({ where: { id: { in: [...attemptIds] } }, data: { detail } });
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
