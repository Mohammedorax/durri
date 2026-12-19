// إعدادات الخادم العامة
// فشل سريع دائماً: غياب APP_SECRET خطأ تشغيل لا قيمة افتراضية (رموز أولياء الأمور تُجزأ به)
// البيئة المحلية: انسخ .env.example إلى .env وولّد قيمة بـ crypto.randomBytes(32).toString('hex')
export const APP_SECRET = process.env.APP_SECRET || '';
if (!APP_SECRET || APP_SECRET === 'dev-insecure-secret-change-me' || APP_SECRET === 'change-me-32-bytes-hex') {
  throw new Error('APP_SECRET مطلوب: اضبطه في .env على قيمة عشوائية قوية (32 بايت hex) قبل التشغيل');
}
export const STAFF_COOKIE = 'qh_staff_session';
export const PORTAL_COOKIE = 'qh_portal_session';
export const STAFF_TTL_MS = 7 * 24 * 60 * 60 * 1000; // أسبوع
export const PORTAL_TTL_MS = 12 * 60 * 60 * 1000; // 12 ساعة
export const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // بدون أحرف ملتبسة
export const TOKEN_LENGTH = 28;
export const COOKIE_NAME = `${STAFF_COOKIE}|${PORTAL_COOKIE}`;
/**
 * توثيق ترويسات البروكسي: عند التشغيل خلف Caddy (الذي يستبدل X-Forwarded-For بـ remote_host)
 * اترك TRUST_PROXY افتراضياً (true). عند التعرض المباشر بدون بروكسي اضبط TRUST_PROXY=false
 * لتجاهل الترويسة المزوَّرة — يصبح حاجز IP في تحديد المعدل حاجزاً عاماً صارماً بلا تجاوز.
 */
// الافتراضي آمن: لا نثق بترويسات البروكسي إلا على Vercel (بروكسيها يكتبها) أو عند TRUST_PROXY=true صراحة
const TRUST_PROXY_DEFAULT = process.env.VERCEL ? 'true' : 'false';
export const TRUST_PROXY = (process.env.TRUST_PROXY ?? TRUST_PROXY_DEFAULT) !== 'false';

/**
 * أصول مصرّح بها صراحة لطلبات التعديل، مفصولة بفواصل، تُقبل مهما كانت ترويسة Host:
 * للنشر خلف بروكسي/نفق يعيد كتابة Host بحيث لا يطابق Origin العام.
 * مثال: ALLOWED_ORIGINS=https://tahfiz.example.org,https://app.example.com
 * القيمة الخاصة «*» تعطل مقارنة الأصل مع Host تماماً (الوصول عبر بروكسي لا يمرر
 * ترويسات الأصل) مع بقاء حماية CSRF الأساسية: SameSite=Lax + إلزام x-requested-with
 * التي لا يستطيع موقع خارجي ضبطها على طلب متعدد الأصل بلا موافقة CORS.
 * القائمة المفرغة (الافتراض) تعتمد على فحص Origin مقابل Host أو X-Forwarded-Host.
 */
export const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
/** قيمة تعطيل فحص الأصل بالكامل (الوضع المتساهل للنشر خلف بروكسي لا يمرر ترويسات الأصل) */
export const ORIGIN_WILDCARD = '*';
/** مدة احتفاظ صفوف محاولات الدخول قبل تشذيبها في صيانة الدخول */
export const LOGIN_ATTEMPT_RETENTION_DAYS = 30;
// تحذير إقلاعي: قيمة بلا مخطط أو ببادئة * للنطاق الفرعي تجعل new URL تفشل وتُتجاهل القيمة صامتة
for (const o of ALLOWED_ORIGINS) {
  if (o === ORIGIN_WILDCARD) continue;
  try { new URL(o); } catch { console.warn(`[config] قيمة غير صالحة في ALLOWED_ORIGINS ستُتجاهل: «${o}» — استخدم أصلًا كاملًا مثل https://host`); }
}

/** أدوار لوحة الإدارة (بوابة ولي الأمر منفصلة عنها) */
export const STAFF_ROLES = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT'] as const;
