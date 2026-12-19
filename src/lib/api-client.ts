// عميل API موحد: ترويسة التطبيق، رسائل خطأ عربية، مهلة زمنية، معالجة انتهاء الجلسة
import { tr } from './i18n';
import { getLang } from './lang-state';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  /** صفر = بلا مهلة */
  timeoutMs?: number;
  /** إلغاء من المستدعي (سيغنال react-query) يلغي الطلب نفسه */
  signal?: AbortSignal;
}

/** 20 ثانية تكفي كل الطلبات العادية؛ التصدير والاستيراد يمرّران مهلة أطول */
export const DEFAULT_TIMEOUT_MS = 20_000;
export const LONG_TIMEOUT_MS = 90_000;

/** يُبثّ عند أول 401 لجلسة سابقة — القشرة تفرغ الجلسة وتعيد إلى الدخول مرة واحدة */
export const SESSION_EXPIRED_EVENT = 'qh:session-expired';
export const SESSION_EXPIRED_MESSAGE = 'انتهت الجلسة — سجّل الدخول مجدداً';

// محاولات الدخول والبوابة تدير 401 بنفسها: كلمة مرور خاطئة ليست «انتهت جلستك»
const SELF_HANDLED_PATHS = new Set(['/api/auth/login', '/api/auth/me', '/api/portal/login']);

function notifiesExpiry(path: string): boolean {
  return !SELF_HANDLED_PATHS.has(path) && !path.startsWith('/api/portal');
}

function noteSession(path: string, status: number) {
  if (status !== 401 || typeof window === 'undefined' || !notifiesExpiry(path)) return;
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

export function errorMessage(e: unknown, fallback = tr('تعذر إتمام العملية')): string {
  if (e instanceof ApiError || e instanceof Error) return e.message || fallback;
  return fallback;
}

async function request(path: string, opts: ApiOptions, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const onAbort = () => controller.abort();
  if (opts.signal?.aborted) controller.abort();
  else opts.signal?.addEventListener('abort', onAbort, { once: true });
  if (Number.isFinite(timeout) && timeout > 0) {
    timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  }
  try {
    return await fetch(path, {
      method: opts.method ?? 'GET',
      headers: { 'content-type': 'application/json', accept, 'x-requested-with': 'XMLHttpRequest', 'x-ui-lang': getLang() },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (e) {
    // إلغاء المستدعي مقصود (مغادرة الشاشة): يُترك كما هو حتى لا يتحول إلى خطأ ظاهر
    if (opts.signal?.aborted) throw e;
    if (timedOut) throw new ApiError(0, 'TIMEOUT', tr('استغرق الطلب وقتاً أطول من المعتاد — تحقق من الاتصال ثم أعد المحاولة'));
    throw new ApiError(0, 'NETWORK', tr('تعذر الوصول إلى الخادم — تحقق من الاتصال بالشبكة'));
  } finally {
    if (timer) clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

function toApiError(res: Response, data: unknown): ApiError {
  const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
  return new ApiError(res.status, err?.code ?? 'ERROR', err?.message ?? tr('تعذر إتمام الطلب ({v0})', { v0: res.status }));
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const res = await request(path, opts, 'application/json');
  let data: unknown = null;
  try { data = await res.json(); } catch { /* ردود بدون جسم */ }
  if (!res.ok) {
    noteSession(path, res.status);
    throw toApiError(res, data);
  }
  return data as T;
}

/** طلب نصي (لتنزيل CSV) — مهلة أطول لأن التصدير يجلب كل الصفوف */
export async function apiText(path: string, opts: { timeoutMs?: number; signal?: AbortSignal } = {}): Promise<{ text: string; fileName: string | null }> {
  const res = await request(path, { timeoutMs: opts.timeoutMs ?? LONG_TIMEOUT_MS, signal: opts.signal }, 'text/csv');
  if (!res.ok) {
    let msg = tr('تعذر إتمام الطلب ({v0})', { v0: res.status });
    try {
      const data = await res.json();
      msg = data?.error?.message ?? msg;
    } catch { /* لا شيء */ }
    noteSession(path, res.status);
    throw new ApiError(res.status, 'ERROR', msg);
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="?([^";]+)"?/);
  return { text: await res.text(), fileName: match ? match[1] : null };
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    // false يُسقط (قيمته الافتراضية عند الغياب) وtrue يُرسل 1 كما تقرأه الخوادم
    if (v === undefined || v === null || v === '' || v === false) continue;
    sp.set(k, v === true ? '1' : String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
