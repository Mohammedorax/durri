import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { handle, json, parseJson, clientIp, setSessionCookie, clearSessionCookie, assertMutationAllowed } from '@/server/api';
import { resolvePortalSession, portalOverview } from '@/server/modules/portal';
import { hashToken } from '@/server/modules/tokens';
import { checkRateLimit, recordAttempt, resetRateLimit, pruneMaintenance } from '@/server/rate-limit';
import { logAudit } from '@/server/audit';
import { ApiError, tooMany } from '@/server/errors';
import { PORTAL_COOKIE } from '@/server/config';
import { portalLimits } from '@/server/modules/settings';
import { randomBytes } from 'node:crypto';

const loginSchema = z.object({ token: z.string().min(8).max(64) });

/** دخول بوابة ولي الأمر بالرمز — منفصل تماماً عن دخول الموظفين */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const url = req.nextUrl;
    const action = url.searchParams.get('action');

    if (action === 'logout') {
      const ctx = await resolvePortalSession(req.cookies.get(PORTAL_COOKIE)?.value);
      if (ctx) {
        await db.guardianSession.update({ where: { id: ctx.sessionId }, data: { revokedAt: new Date() } });
        await logAudit({ kind: 'SECURITY', action: 'portal.logout', summary: 'خروج من بوابة ولي الأمر', ip: clientIp(req) });
      }
      const res = json({ ok: true });
      clearSessionCookie(res, PORTAL_COOKIE);
      return res as NextResponse;
    }

    const ip = clientIp(req);
    const { token } = await parseJson(req, loginSchema);
    const normalized = token.trim().toUpperCase();
    // تحديد المحاولات دائم في قاعدة البيانات (يعمل عبر إعادة التشغيل وتعدد النسخ)
    const identifier = normalized.slice(0, 8);
    // سقف المحاولات وعمر الجلسة من إعدادات البوابة («أقصى محاولات دخول فاشلة» و«صلاحية الجلسة»)
    const limits = await portalLimits();
    // حاجب ثانٍ على مستوى IP: يمنع تجاوز حاجب البادئة بتوليد بادئات جديدة بلا حدود
    const ipLimit = await checkRateLimit('PORTAL_LOGIN_IP', ip ?? 'unknown', { maxFailures: 20 });
    if (!ipLimit.allowed) {
      await logAudit({ kind: 'SECURITY', action: 'portal.login.rate_limited', summary: 'تجاوز محاولات بوابة ولي الأمر من عنوان IP واحد', ip });
      throw tooMany(`تم تجاوز عدد المحاولات المسموح، حاول بعد ${Math.ceil(ipLimit.retryAfterSec / 60)} دقيقة`);
    }
    // الحاجب الصارم على ثنائية (بادئة الرمز+IP): فشل مهاجم بعيد لا يحجب صاحب الرمز الحقيقي
    const limit = await checkRateLimit('PORTAL_LOGIN', `${identifier}|${ip ?? 'unknown'}`, { windowMin: 15, maxFailures: limits.maxLoginFailures });
    if (!limit.allowed) {
      await logAudit({ kind: 'SECURITY', action: 'portal.login.rate_limited', summary: 'تجاوز محاولات بوابة ولي الأمر', ip });
      throw tooMany(`تم تجاوز عدد المحاولات المسموح، حاول بعد ${Math.ceil(limit.retryAfterSec / 60)} دقيقة`);
    }

    const record = await db.guardianToken.findUnique({ where: { tokenHash: hashToken(normalized) } });
    const valid = record && !record.revokedAt && (!record.expiresAt || record.expiresAt > new Date());
    if (!valid) {
      await recordAttempt({ channel: 'PORTAL_LOGIN', identifier: `${identifier}|${ip ?? 'unknown'}`, ip, success: false, detail: record ? 'revoked_or_expired' : 'invalid_token' });
      await recordAttempt({ channel: 'PORTAL_LOGIN_IP', identifier: ip ?? 'unknown', ip, success: false, detail: 'invalid_token' });
      await logAudit({ kind: 'SECURITY', action: 'portal.login.failed', summary: 'محاولة دخول فاشلة لبوابة ولي الأمر', ip, meta: { prefix: identifier } });
      throw new ApiError(401, 'INVALID_TOKEN', 'الرمز غير صحيح أو ملغى');
    }

    const student = await db.student.findUnique({ where: { id: record.studentId } });
    if (!student || student.archivedAt) {
      await recordAttempt({ channel: 'PORTAL_LOGIN', identifier: `${identifier}|${ip ?? 'unknown'}`, ip, success: false, detail: 'student_archived' });
      await recordAttempt({ channel: 'PORTAL_LOGIN_IP', identifier: ip ?? 'unknown', ip, success: false, detail: 'student_archived' });
      throw new ApiError(403, 'STUDENT_INACTIVE', 'لا يمكن الدخول؛ سجل الطالب غير نشط');
    }

    const sessionId = randomBytes(24).toString('hex');
    const ttlMs = limits.sessionTtlHours * 60 * 60 * 1000;
    await db.$transaction([
      db.guardianSession.create({
        data: { id: sessionId, tokenId: record.id, studentId: student.id, expiresAt: new Date(Date.now() + ttlMs) },
      }),
      db.guardianToken.update({ where: { id: record.id }, data: { lastUsedAt: new Date() } }),
    ]);
    // توحيد مفتاح صف النجاح مع مفتاح فحص الحاجز (بادئة|IP)
    await recordAttempt({ channel: 'PORTAL_LOGIN', identifier: `${identifier}|${ip ?? 'unknown'}`, ip, success: true });
    // تصفير عدادات الإخفاقات عند النجاح (F-04): أصحاب الرموز يتشاركون NAT غالباً فلا يُحجبوا مجتمعين
    await Promise.all([
      resetRateLimit('PORTAL_LOGIN', `${identifier}|${ip ?? 'unknown'}`),
      resetRateLimit('PORTAL_LOGIN_IP', ip ?? 'unknown'),
    ]).catch(() => {});
    pruneMaintenance().catch((e) => console.error('[rate-limit] prune failed', e));
    await logAudit({ kind: 'SECURITY', action: 'portal.login.success', summary: 'دخول ناجح لبوابة ولي الأمر', ip, meta: { studentId: student.id } });

    const res = json({ ok: true, student: { name: student.name } });
    setSessionCookie(res, PORTAL_COOKIE, sessionId, ttlMs);
    return res as NextResponse;
  });
}

/** بيانات الطالب المصرح بها فقط: التقدم، الجلسات الأخيرة، الحضور */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const url = req.nextUrl;
    if (url.searchParams.get('action') === 'overview') {
      const ctx = await resolvePortalSession(req.cookies.get(PORTAL_COOKIE)?.value);
      if (!ctx) return json({ error: { code: 'UNAUTHORIZED', message: 'يجب الدخول برمز ولي الأمر' } }, { status: 401 });
      await db.guardianSession.update({ where: { id: ctx.sessionId }, data: { lastSeenAt: new Date() } }).catch(() => {});
      return json(await portalOverview(ctx.studentId));
    }
    return json({ ok: true, portal: true });
  });
}
