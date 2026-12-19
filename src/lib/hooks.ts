'use client';

// خطّافات مشتركة: تنفيذ الكتابة مرة واحدة في كل مرة، وحالة قائمة مخزنة في رابط الصفحة
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/api-client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false };

/** يُعاد من دالة الإجراء عند إلغاء المستخدم حوار التأكيد: لا رسالة نجاح ولا خطأ */
export const CANCELLED = Symbol('cancelled');

export interface ActionOptions<TResult = unknown> {
  /** null = لا رسالة نجاح */
  successMessage?: string | null;
  /** null = لا رسالة خطأ (يعالجه المستدعي) */
  errorMessage?: string | null;
  onSuccess?: (data: TResult) => void;
}

/**
 * useAction — طلب كتابة مقفول ضد التكرار:
 * قفل مرجعي متزامن يُمسك قبل أول await، فالنقر المزدوج أو Enter المتكرر لا يرسل طلبين
 * حتى قبل أن يعاد الرسم. القفل يسقط في finally فلا يعلق الزر أبداً.
 * النتيجة { ok } بدل رمي الخطأ: لا وعد مرفوض بلا معالج، والمستدعي يقرر الإغلاق أو البقاء.
 */
export function useAction<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  opts: ActionOptions<TResult> = {},
) {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  // أحدث نسخة من الدالة في مرجع: run ثابتة الهوية فلا تعاد تهيئتها مع كل رسم.
  // التحديث بعد الالتزام (وليس أثناء الرسم) — أي نقرة تحدث بعد انتهاء التأثيرات فترى آخر نسخة.
  const fnRef = useRef(fn);
  const optsRef = useRef(opts);
  useEffect(() => {
    fnRef.current = fn;
    optsRef.current = opts;
  });

  const run = useCallback(async (...args: TArgs): Promise<ActionResult<TResult>> => {
    if (lock.current) return { ok: false };
    lock.current = true;
    setPending(true);
    try {
      const data = await fnRef.current(...args);
      if ((data as unknown) === CANCELLED) return { ok: false };
      const { successMessage, onSuccess } = optsRef.current;
      if (successMessage) toast.success(successMessage);
      onSuccess?.(data);
      return { ok: true, data };
    } catch (e) {
      const { errorMessage: prefix } = optsRef.current;
      if (prefix !== null) {
        const detail = errorMessage(e);
        toast.error(prefix ? `${prefix}: ${detail}` : detail);
      }
      return { ok: false };
    } finally {
      lock.current = false;
      setPending(false);
    }
  }, []);

  return { run, pending };
}

function readHashQuery(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const raw = window.location.hash.split('?')[1] ?? '';
  const out: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(raw)) out[k] = v;
  return out;
}

function writeHashQuery(next: Record<string, string>) {
  try {
    const base = (window.location.hash.split('?')[0] || '#/dashboard');
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) sp.set(k, v);
    const query = sp.toString();
    // replaceState بلا hashchange: لا دخل حلقي مع الموجّه ولا مدخل تاريخ لكل ضغطة
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${base}${query ? `?${query}` : ''}`);
  } catch { /* متصفح يمنع replaceState: الحالة تبقى داخلية فقط */ }
}

/**
 * useUrlState — حالة الشاشة في رابطها (بحث/صفحة/فلاتر): رجوع المتصفح وفتح الرابط
 * واستمرار الفلاتر بين الشاشات — القشرة تركّب الشاشة من جديد عند كل تنقل فتضيع الحالة الداخلية.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T) {
  // قراءة الافتراضات مرة واحدة في الإقلاع وضمن مستمع التغيير (الغلق يلتقط أول نسخة)
  const [state, setState] = useState<T>(() => ({ ...defaults, ...readHashQuery() }));

  useEffect(() => {
    const sync = () => setState({ ...defaults, ...readHashQuery() });
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  const set = useCallback((patch: Partial<T>) => {
    setState((s) => {
      const next = { ...s, ...patch };
      writeHashQuery(next);
      return next;
    });
  }, []);

  return [state, set] as const;
}

/** قيمة متأخرة (300ms) لحقل بحث — تُصفّي الطلبات مع كل ضغطة */
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
