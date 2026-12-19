'use client';

// توحيد بوابات الصلاحيات في الواجهة: فحص واحد يتعامل مع نجمة النطاق العام
import { useAuthStore } from './store';

/** فحص صلاحية من قائمة صلاحيات (تدعم '*' كنجمة نطاق عام) */
export function hasPermission(perms: string[] | undefined | null, perm: string): boolean {
  if (!perms?.length) return false;
  return perms.includes('*') || perms.includes(perm);
}

/** خطّاف واجهة: هل الجلسة الحالية تملك الصلاحية؟ (perm اختياري = بلا باب صلاحية) */
export function useCan(perm?: string): boolean {
  return useAuthStore((s) => (!perm ? true : hasPermission(s.session?.permissions, perm)));
}
