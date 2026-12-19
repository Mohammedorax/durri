// مساعدات مشتركة لمسارات API: تغليف الأخطاء، الكوكيز، التحقق من الأصل، التقسيم
import { NextRequest, NextResponse } from 'next/server';
import { PrismaClientKnownRequestError, PrismaClientValidationError } from '@prisma/client/runtime/library';
import { ZodError, ZodType } from 'zod';
import { ApiError, unprocessable, badRequest } from './errors';
import { TRUST_PROXY, ALLOWED_ORIGINS, ORIGIN_WILDCARD } from './config';
import { requestLang, runWithLang, currentServerLang, translateServerMessage } from './lang';

export type Params<P extends Record<string, string>> = { params: Promise<P> };

/** تسميات عربية لحقول النماذج — تُظهر رسالة التحقق الحقل المعني باسمه لا باسمه البرمجي */
const FIELD_LABELS: Record<string, string> = {
  name: 'الاسم', username: 'اسم المستخدم', password: 'كلمة المرور', phone: 'الهاتف', email: 'البريد الإلكتروني',
  employeeNo: 'الرقم الوظيفي', specialization: 'التخصص', mosqueId: 'المسجد', halaqahId: 'الحلقة', levelId: 'المستوى',
  birthDate: 'تاريخ الميلاد', gender: 'الجنس', notes: 'الملاحظات', customFields: 'الحقول المخصصة', account: 'حساب الدخول',
  capacity: 'السعة', teacherId: 'المعلم', schedule: 'الجدول', days: 'أيام الجدول', time: 'الوقت', color: 'اللون',
  studentId: 'الطالب', date: 'التاريخ', type: 'النوع', surahNumber: 'رقم السورة', fromAyah: 'من آية', toAyah: 'إلى آية',
  grade: 'التقدير', mistakesCount: 'عدد الأخطاء', title: 'العنوان', description: 'الوصف', status: 'الحالة',
  startsAt: 'تاريخ البداية', endsAt: 'تاريخ النهاية', complexId: 'المجمع', orderIndex: 'الترتيب', baseAmount: 'الراتب الأساسي',
  bonus: 'المكافأة', deduction: 'الخصم', note: 'الملاحظة', paidMethod: 'طريقة الدفع', examinerId: 'الممتحن', kind: 'النوع',
  fromSurah: 'من سورة', toSurah: 'إلى سورة', juzCount: 'عدد الأجزاء', score: 'الدرجة', expiresInDays: 'مدة الصلاحية',
  label: 'التسمية', section: 'القسم', value: 'القيمة', targetDate: 'التاريخ المستهدف', records: 'السجلات',
  entries: 'المشاركون', studentIds: 'الطلاب', tokenId: 'الرمز', assignmentId: 'التعيين', role: 'الدور', year: 'السنة',
  month: 'الشهر', targets: 'المستهدفون', remindAt: 'موعد التذكير', body: 'النص', relation: 'الصلة', guardianId: 'ولي الأمر',
  studentCode: 'رقم الطالب', isActive: 'النشاط', action: 'الإجراء', fields: 'الحقول', fileId: 'الملف', ids: 'المعرفات',
};

/** تسميات برمجية إنجليزية تُشتق من قاموس رسائل الخادم (نفس مصدر التسميات العربية) */
const FIELD_LABELS_EN: Record<string, string> = Object.fromEntries(
  Object.entries(FIELD_LABELS).map(([k, v]) => [k, translateServerMessage(v)]),
);

/** رسالة لأول خطأ تحقق: تسمّي الحقل ونوع الخطأ (حد أدنى/أقصى/نوع/قيمة غير معتمدة) — بالعربية أو الإنجليزية */
export function zodMessage(err: ZodError, en = false): string {
  const first = err.issues[0];
  if (!first) return en ? 'The submitted data is invalid' : 'البيانات المرسلة غير صحيحة';
  const path = (first.path ?? []).map(String);
  const root = path[0] ?? '';
  const labels = en ? FIELD_LABELS_EN : FIELD_LABELS;
  const where = labels[root] ? (en ? `“${labels[root]}”` : `«${labels[root]}»`) : root ? (en ? `“${root}”` : `«${root}»`) : '';
  const nested = path.length > 1
    ? en
      ? ` (row ${Number(path[1]) + 1}${labels[path[2]] ? ` — ${labels[path[2]]}` : ''})`
      : ` (السجل ${Number(path[1]) + 1}${labels[path[2]] ? ` — ${labels[path[2]]}` : ''})`
    : '';
  if (first.code === 'custom') return `${where} ${en ? translateServerMessage(first.message) : first.message}`.trim();
  const issue = first as { code?: string; minimum?: unknown; maximum?: unknown; values?: unknown };
  if (issue.code === 'too_small') return en ? `${where} is below the minimum (${String(issue.minimum)})${nested}`.trim() : `${where} أقل من الحد الأدنى (${String(issue.minimum)})${nested}`.trim();
  if (issue.code === 'too_big') return en ? `${where} exceeds the maximum (${String(issue.maximum)})${nested}`.trim() : `${where} يتجاوز الحد الأقصى (${String(issue.maximum)})${nested}`.trim();
  if (issue.code === 'invalid_value') return en ? `${where} has an unsupported value${nested}`.trim() : `${where} قيمة غير معتمدة${nested}`.trim();
  if (issue.code === 'invalid_type') return en ? `${where} is required or has an invalid type${nested}`.trim() : `${where} مطلوب أو نوع قيمته غير صحيح${nested}`.trim();
  if (issue.code === 'unrecognized_keys') return en ? 'The data contains unrecognized fields' : 'البيانات تحتوي حقولاً غير معتمدة';
  return `${where} ${en ? translateServerMessage(first.message) : first.message}`.trim();
}

export function json(data: unknown, init?: ResponseInit): NextResponse {
  // استجابات الخطأ المباشرة (json({error:{message}}) بلا throw) تُترجم أيضاً حسب لغة الطلب
  if (currentServerLang() === 'en' && data && typeof data === 'object' && !Array.isArray(data)) {
    const err = (data as { error?: { message?: unknown } }).error;
    if (err && typeof err === 'object' && typeof err.message === 'string') {
      data = { ...(data as Record<string, unknown>), error: { ...err, message: translateServerMessage(err.message, 'en') } };
    }
  }
  return NextResponse.json(data, init);
}

export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  // لغة واجهة الطالب تُقرأ من الترويسة مرة واحدة لكل استجابة؛ الافتراضي العربية
  const lang = await requestLang();
  const loc = (m: string) => (lang === 'en' ? translateServerMessage(m, 'en') : m);
  return runWithLang(lang, async () => {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError) {
      // 413 يغلق الاتصال: الرفض المبكر قبل استهلاك الجسم كاملاً يترك بقايا الطلب على السلك،
      // والاتصال الدائم (keep-alive) الذي يُعاد استخدامه يقرأها كطلب تالٍ فيعلّق العميل
      const res = NextResponse.json(
        { error: { code: err.code, message: loc(err.message), details: err.details } },
        { status: err.status, ...(err.status === 413 ? { headers: { connection: 'close' } } : {}) },
      );
      return res;
    }
    // تعارض تفرد قاعدة البيانات (سباق متزامن على فحص-ثم-أنشئ): 409 بدل 500 داخلي
    if (err instanceof PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'CONFLICT', message: loc('هذه القيمة موجودة مسبقاً (تعارض مع سجل قائم)') } },
        { status: 409 },
      );
    }
    if (err instanceof ZodError) {
      return NextResponse.json(
        { error: { code: 'UNPROCESSABLE', message: zodMessage(err, lang === 'en'), details: err.issues } },
        { status: 422 },
      );
    }
    // خطأ تحقق في استعلام Prisma = قيمة غير صالحة وصلت من العميل (تاريخ/enum/حقل خاطئ) — 400 لا 500.
    // يُسجَّل كاملاً حتى يظهر للمطور (قد يكون حقلاً غير موجود في نموذج: خطأ برمجي لا يُدفن)
    if (err instanceof PrismaClientValidationError) {
      console.error('[api] invalid query/value rejected by prisma', String(err.message).split('\n').slice(0, 6).join('\n'));
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: loc('قيمة أحد معاملات الطلب غير صالحة') } },
        { status: 400 },
      );
    }
    console.error('[api] unexpected error', err);
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: loc('حدث خطأ غير متوقع في الخادم، حاول مرة أخرى') } },
      { status: 500 },
    );
  }
  });
}

export function clientIp(req: NextRequest): string | null {
  // ترويسات البروكسي لا تُوثق إلا خلف بروكسي يضبطها بمعرفته (TRUST_PROXY): التعرض المباشر
  // يجعل x-forwarded-for/x-real-ip مزوَّرة بالكامل فيصبح حاجز حد الدخول قابلًا للالتفاف
  if (!TRUST_PROXY) return null;
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip');
}

/* إشعار أصول البروكسي مرة واحدة لكل أصل بدل تحذير بكل طلب */
const warnedOrigins = new Set<string>();

/** حماية طلبات التعديل: فحص الأصل + ترويسة مخصصة مع SameSite=Lax */
export function assertMutationAllowed(req: NextRequest): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  const origin = req.headers.get('origin');
  if (origin) {
    // التحليل في كتلة مستقلة: لا يُلتقط خطأ الرفض المُرمي من فحص المطابقة
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ApiError(403, 'BAD_ORIGIN', 'طلب مرفوض: الأصل غير صالح');
    }
    // أصل مصرّح به صراحة (ALLOWED_ORIGINS) يُقبل مهما كان Host — للنشر خلف بروكسي
    // القيمة «*» تعطل المقارنة كلها (انظر config.ts) مع بقاء إلزام الترويسة المخصصة
    const explicitAllowed = ALLOWED_ORIGINS.includes(ORIGIN_WILDCARD) || ALLOWED_ORIGINS.some((o) => {
      try { return new URL(o).host === originHost; } catch { return false; }
    });
    if (!explicitAllowed) {
      // خلف بروكسي قد يعيد كتابة Host لعنوان داخلي أو يُسقط ترويسات الأصل المتناثرة —
      // نحاول المطابقة مع Host وX-Forwarded-Host بالصيغتين (host مجرد وproto://host كامل)
      // وإن لم تتحقق خلف بروكسي موثوق (TRUST_PROXY) نسمح مع إشعار واحد لكل أصل بدل 403:
      // حماية CSRF الأساسية باقية (المتصفح وحده يضبط Origin، وSameSite=Lax تمنع الكوكيز،
      // والترويسة المخصصة إلزامية أدناه). التعرض المباشر بلا بروكسي يبقى صارمًا بالرفض.
      const stripPort = (h: string) => h.replace(/:\d+$/, '');
      const fwdHost = req.headers.get('x-forwarded-host')?.split(',')[0].trim();
      const fwdProto = req.headers.get('x-forwarded-proto')?.split(',')[0].trim();
      const candidates: string[] = [];
      const rawHost = req.headers.get('host');
      if (rawHost) candidates.push(rawHost);
      if (fwdHost) {
        candidates.push(fwdHost);
        if (fwdProto) candidates.push(`${fwdProto}://${fwdHost}`);
      }
      const matched = candidates.some((h) => h === origin || h === originHost || stripPort(h) === stripPort(originHost));
      if (!matched) {
        if (TRUST_PROXY) {
          if (!warnedOrigins.has(originHost)) {
            warnedOrigins.add(originHost);
            console.info(`[api] أصل «${originHost}» لا يطابق Host خلف بروكسي موثوق — يُقبل بحماية CSRF المتبقية (الترويسة المخصصة + SameSite=Lax). لإسكات هذا الإشعار أضِفه إلى ALLOWED_ORIGINS`);
          }
        } else {
          throw new ApiError(403, 'BAD_ORIGIN', 'طلب مرفوض: الأصل غير مطابق');
        }
      }
    }
  }
  if (req.headers.get('x-requested-with') !== 'XMLHttpRequest') {
    throw new ApiError(403, 'BAD_ORIGIN', 'طلب مرفوض: ترويسة التطبيق مفقودة');
  }
}

export async function parseJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  // فحص الحجم قبل القراءة: ترويسة الطول تُرصد أولاً ثم تُقطع القراءة عند تجاوز الحد —
  // كان الجسم يُقرأ كاملاً (حتى جيغابات) قبل مقارنة طوله، فيستنزف الذاكرة قبل الرفض
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم البيانات المرسلة يتجاوز الحد المسموح');
  }
  const raw = await readBodyLimited(req, MAX_BODY_BYTES);
  if (raw.length > MAX_BODY_CHARS) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم البيانات المرسلة يتجاوز الحد المسموح');
  }
  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    throw unprocessable('صيغة JSON غير صالحة');
  }
  return schema.parse(body);
}

/** حد الجسم بالأحرف (العقد القائم) وبالبايتات (حرف عربي حتى 4 بايتات في UTF-8) */
export const MAX_BODY_CHARS = 1_000_000;
export const MAX_BODY_BYTES = MAX_BODY_CHARS * 4;

/** قراءة جسم الطلب مع قطع فوري عند تجاوز الحد — بلا ترويسة طول (chunked) يبقى الحد نافذاً */
/** استهلاك جسم الطلب المتبقي ورميه: ضروري قبل رفض 413 ليبقى اتصال keep-alive صالحاً للطلب التالي
 *  (رفض الجسم قبل استهلاكه يترك بقايا الطلب على السلك فيعلّق الطلب التالي على الاتصال نفسه) */
export async function drainBody(req: NextRequest): Promise<void> {
  if (!req.body) return;
  const reader = req.body.getReader();
  try { for (;;) { const { done } = await reader.read(); if (done) break; } }
  catch { /* العميل قطع الإرسال مبكراً — لا شيء يُستهلك */ }
  finally { reader.releaseLock(); }
}

export async function readBodyLimited(req: NextRequest, maxBytes: number): Promise<string> {
  if (!req.body) return '';
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  let oversized = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) { oversized = true; continue; }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    // الرفض بعد الاستهلاك الكامل لا قبله: cancel في المنتصف كانت تُعطّل اتصال keep-alive
    if (oversized) throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم البيانات المرسلة يتجاوز الحد المسموح');
    return text;
  } finally {
    reader.releaseLock();
  }
}

/** قراءة جسم الطلب كبايتات بحد أقصى فعلي (لـmultipart): يتجاوز غياب Content-Length ويستهلك الزائد لدعم keep-alive */
export async function readBodyBytesLimited(req: NextRequest, maxBytes: number): Promise<Uint8Array> {
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  let oversized = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) { oversized = true; continue; }
      chunks.push(value);
    }
    if (oversized) throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم البيانات المرسلة يتجاوز الحد المسموح');
    const out = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
    return out;
  } finally {
    reader.releaseLock();
  }
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** معامل تاريخ اختياري بصيغة YYYY-MM-DD مع تحقق حقيقي من صلاحيته (2026-13-45 مرفوض بـ400 لا 500) */
export function dateParam(url: URL, name: string): string | undefined {
  const raw = url.searchParams.get(name);
  if (!raw) return undefined;
  const parsed = ISO_DAY.test(raw) ? new Date(`${raw}T00:00:00Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw badRequest(`قيمة «${name}» يجب أن تكون تاريخاً صالحاً بصيغة YYYY-MM-DD`);
  }
  return raw;
}

/** معامل قيمة معدة (enum) اختياري: أي قيمة خارج المسموح تُرفض بـ400 */
export function enumParam<T extends string>(url: URL, name: string, allowed: readonly T[]): T | undefined {
  const raw = url.searchParams.get(name);
  if (!raw) return undefined;
  if (!allowed.includes(raw as T)) throw badRequest(`قيمة «${name}» غير معتمدة؛ المسموح: ${allowed.join('، ')}`);
  return raw as T;
}

export function getPagination(url: URL): { page: number; pageSize: number; skip: number; take: number } {
  const page = Math.min(10_000, Math.max(1, Number(url.searchParams.get('page') || 1) || 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function setSessionCookie(res: NextResponse, name: string, value: string, ttlMs: number): void {
  res.cookies.set({
    name,
    value,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(ttlMs / 1000),
    secure: process.env.NODE_ENV === 'production',
  });
}

export function clearSessionCookie(res: NextResponse, name: string): void {
  // مطابقة سمة secure مع الكوكي الأصلي: متصفحات ترفض مسح كوكي Secure بSet-Cookie بلا Secure
  res.cookies.set({ name, value: '', httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0, secure: process.env.NODE_ENV === 'production' });
}
