// لغة طلب API: قراءة ترويسة x-ui-lang وربطها بسياق الطلب غير المتزامن (AsyncLocalStorage)
import { AsyncLocalStorage } from 'node:async_hooks';
import { headers } from 'next/headers';

export type ServerLang = 'ar' | 'en';
export { translateServerMessage } from './translate';

const als = new AsyncLocalStorage<ServerLang>();

/** يربط لغة الطلب بسياق التنفيذ غير المتزامن كله (تقرأها json() وhandle()) */
export function runWithLang<T>(lang: ServerLang, fn: () => T): T {
  return als.run(lang, fn);
}

export function currentServerLang(): ServerLang {
  return als.getStore() ?? 'ar';
}

export async function requestLang(): Promise<ServerLang> {
  try {
    const h = await headers();
    return h.get('x-ui-lang') === 'en' ? 'en' : 'ar';
  } catch {
    // خارج سياق طلب (اختبار/سكربت) — العربية الافتراضية
    return 'ar';
  }
}
