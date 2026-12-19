import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { handle, json, parseJson, clientIp, setSessionCookie, assertMutationAllowed } from '@/server/api';
import { verifyPassword, hashPassword, needsRehash } from '@/server/passwords';
import { claimRateLimit, finalizeFailedAttempts, recordAttempt, resetRateLimit, pruneMaintenance } from '@/server/rate-limit';
import { logAudit } from '@/server/audit';
import { ApiError, tooMany } from '@/server/errors';
import { STAFF_COOKIE, STAFF_TTL_MS } from '@/server/config';
import { portalLimits } from '@/server/modules/settings';
import { randomBytes } from 'node:crypto';
import { Role } from '@prisma/client';

const schema = z.object({
  username: z.string().min(3, 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل').max(64),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل').max(128),
});

/** أدوار لوحة الإدارة؛ بوابة ولي الأمر تُدخل من مسار مستقل */
const STAFF_ROLES: Role[] = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT'];
const ROLE_PRIORITY: Record<Role, number> = { ADMIN: 0, COMPLEX_MANAGER: 1, MOSQUE_SUPERVISOR: 2, TEACHER: 3, STUDENT: 4, GUARDIAN: 5 };

/** ترتيب ثابت للتعيينات: الأوسع دوراً أولاً (صاحب عدة أدوار يبدأ بأقواها) ثم بترتيب المعرّف */
export function sortedAssignments<T extends { id: string; role: Role }>(list: T[]): T[] {
  return [...list].sort((a, b) => ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role] || a.id.localeCompare(b.id));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ip = clientIp(req);
    const { username, password } = await parseJson(req, schema);
    const identifier = username.trim().toLowerCase();

    // حجز خانة المحاولة ذرّياً قبل التحقق: القنوات الثلاث (IP، الحساب، ثنائي الحساب+IP)
    // تُفحص وتُحجز في معاملة واحدة فلا تتجاوز طلبات متزامنة السقف.
    const scopedKey = `${identifier}|${ip ?? 'unknown'}`;
    // سقف المحاولات الفاشلة من الإعدادات («أقصى محاولات دخول فاشلة»)
    const limits = await portalLimits();
    const claim = await claimRateLimit([
      { channel: 'STAFF_LOGIN_IP', identifier: ip ?? 'unknown', maxFailures: 20, ip },
      // سقف واسع على الحساب نفسه (بغض النظر عن IP): يحدّ من هجوم موزّع مركّز دون أن يحجب مهاجم واحد صاحب الحساب
      { channel: 'STAFF_LOGIN_ID', identifier, maxFailures: 50, ip },
      { channel: 'STAFF_LOGIN', identifier: scopedKey, maxFailures: limits.maxLoginFailures, ip },
    ]);
    if (!claim.allowed) {
      if (claim.channel === 'STAFF_LOGIN_IP') {
        await logAudit({ kind: 'SECURITY', action: 'staff.login.rate_limited', summary: 'تجاوز محاولات الدخول من عنوان IP واحد', ip });
      } else if (claim.channel === 'STAFF_LOGIN_ID') {
        await logAudit({ kind: 'SECURITY', action: 'staff.login.rate_limited', summary: `تجاوز محاولات الدخول الموزعة للمستخدم ${identifier}`, ip, meta: { identifier } });
      } else {
        await logAudit({ kind: 'SECURITY', action: 'staff.login.rate_limited', summary: `تجاوز محاولات الدخول للمستخدم ${identifier}`, ip, meta: { identifier } });
      }
      throw tooMany(`تم تجاوز عدد محاولات الدخول المسموح، حاول بعد ${Math.ceil(claim.retryAfterSec / 60)} دقيقة`);
    }
    const { attemptIds } = claim;

    const user = await db.user.findUnique({
      where: { username: identifier },
      include: {
        assignments: {
          where: { isActive: true, role: { in: STAFF_ROLES } },
          include: { complex: true, mosque: true },
        },
      },
    });

    // تجزئة وهمية بمعاملات N الحالية (131072) كي يتساوى زمن رفض الاسم غير الموجود مع كلمة المرور الخاطئة
    const DUMMY_HASH = 's2$131072$8$1$dd18e9693a93d8e7a5616c2b46d1aff3$a49d8a0078bb57b1c91abb7d64d8487372633451e76484b5ce755a54f8991f4a9fcb7f2fa750b00215c432cf6aa88559f296756353d4ba84bf2a9a3786d584bc';
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    // صفوف الحجز سُجّلت أصلاً كإخفاقات محسوبة؛ نثبّت سبب الفشل فقط
    const recordFailure = (detail: string) => finalizeFailedAttempts(attemptIds, detail);
    if (!user || !ok) {
      await recordFailure(user ? 'wrong_password' : 'unknown_user');
      await logAudit({ kind: 'SECURITY', action: 'staff.login.failed', summary: 'محاولة دخول فاشلة', ip, meta: { identifier } });
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'اسم المستخدم أو كلمة المرور غير صحيحة');
    }
    if (!user.isActive || user.archivedAt) {
      await recordFailure('inactive');
      await logAudit({ kind: 'SECURITY', action: 'staff.login.blocked', summary: 'محاولة دخول بحساب موقوف أو مؤرشف', ip, meta: { identifier } });
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'تم إيقاف هذا الحساب، يرجى مراجعة مدير النظام');
    }
    if (user.assignments.length === 0) {
      await recordFailure('no_role');
      throw new ApiError(403, 'NO_ROLE', 'حسابك لا يملك دوراً معيناً بعد، يرجى مراجعة مدير النظام لتعيين دور ونطاق');
    }

    // تنظيف الجلسات المنتهية بانتظار الطلب (ضمان متزامن يكمل التشذيب الدوري بالمناسبة) + ترقية تدريجية لتجزئة كلمة مرور أضعف من معاملاتنا الحالية
    await db.staffSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    if (needsRehash(user.passwordHash)) {
      await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
    }

    // تعيين البداية محدد دائماً: الأوسع دوراً أولاً ثم بالمعرّف — كان assignments[0] يعتمد على ترتيب قاعدة البيانات
    const order = sortedAssignments(user.assignments);
    const primary = order[0];
    const sessionId = randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + STAFF_TTL_MS);
    await db.staffSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        activeAssignmentId: primary.id,
        expiresAt,
        ip,
        userAgent: req.headers.get('user-agent')?.slice(0, 200) ?? null,
      },
    });
    // توحيد مفتاح صف النجاح مع مفتاح الفشل (ثنائية اسم|IP) — عمود ip يبقى محفوظاً للتدقيق
    await recordAttempt({ channel: 'STAFF_LOGIN', identifier: scopedKey, ip, success: true });
    // تصفير عدادات الإخفاقات عند النجاح (F-04): لا يتراكم إخفاق قديم داخل النافذة على المستخدم الشرعي.
    // تصفير قناة IP مقصود رغم كونها مشتركة: موظفو المدرسة يتشاركون عنوان NAT واحداً فلا يُحجبوا مجتمعين
    // بسبب أخطاء بعضهم، والمؤسس تُدوَّن في صفوف النجاح وسجل التدقيق — ويُلغى حاجب الدخول الفاشل بلا هَدَر
    await Promise.all([
      resetRateLimit('STAFF_LOGIN', scopedKey),
      resetRateLimit('STAFF_LOGIN_ID', identifier),
      resetRateLimit('STAFF_LOGIN_IP', ip ?? 'unknown'),
    ]).catch(() => {});
    // صيانة دورية بالمناسبة: تشذيب المحاولات القديمة والجلسات المنتهية (فشلها لا يعطّل الدخول ويُسجَّل)
    pruneMaintenance().catch((e) => console.error('[rate-limit] prune failed', e));
    await logAudit({ kind: 'SECURITY', action: 'staff.login.success', actorId: user.id, actorName: user.name, summary: 'دخول ناجح للوحة الإدارة', ip });

    const res = json({
      user: { id: user.id, username: user.username, name: user.name },
      assignments: order.map((a) => ({
        id: a.id, role: a.role, complexId: a.complexId, complexName: a.complex?.name ?? null,
        mosqueId: a.mosqueId, mosqueName: a.mosque?.name ?? null,
      })),
      activeAssignmentId: primary.id,
    });
    setSessionCookie(res, STAFF_COOKIE, sessionId, STAFF_TTL_MS);
    return res as NextResponse;
  });
}
