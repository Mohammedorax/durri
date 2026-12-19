import { json } from '@/server/api';
import { ALLOWED_ORIGINS, ORIGIN_WILDCARD, TRUST_PROXY } from '@/server/config';

/** فحص جاهزية بلا معلومات حساسة: يكشف وضع الأصل الفعّال لتمييز إعدادات النشر بعد كل نشر —
 *  يمنع تكرار حادثة الردّ من خادم قديم بإعدادات قديمة عند التحقق */
export async function GET() {
  const originMode = ALLOWED_ORIGINS.includes(ORIGIN_WILDCARD)
    ? 'wildcard'
    : ALLOWED_ORIGINS.length
      ? 'list'
      : 'strict';
  return json({ ok: true, originMode, trustedProxy: TRUST_PROXY, time: new Date().toISOString() });
}
