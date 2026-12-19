// مخزن جلسة الموظف (zustand)
import { create } from 'zustand';
import { tr } from './i18n';

export interface Assignment {
  id: string;
  role: string;
  complexId: string | null;
  complexName: string | null;
  mosqueId: string | null;
  mosqueName: string | null;
}

export interface Session {
  user: { id: string; username: string; name: string; role: string; teacherId?: string | null; studentId?: string | null };
  permissions: string[];
  assignments: Assignment[];
  activeAssignmentId: string | null;
  scope: { scopeType: 'global' | 'complex' | 'mosque'; complexId: string | null; mosqueId: string | null };
  /** الهوية الموحدة — تُطبَّق على النظام كله عند كل تحميل جلسة */
  identity?: { theme: string; logoUrl?: string; organizationName?: string };
}

/** السمات المعتمدة وقيمها للعرض في واجهة الإعدادات */
export const BRAND_THEMES = [
  { key: 'emerald', label: 'زمردي', swatch: '#047857' },
  { key: 'ink', label: 'حبري', swatch: '#1c1917' },
  { key: 'indigo', label: 'نيلي', swatch: '#4338ca' },
  { key: 'gold', label: 'ذهبي', swatch: '#a16207' },
  { key: 'sand', label: 'رملي', swatch: '#b45309' },
  { key: 'teal', label: 'فيروزي', swatch: '#0f766e' },
  { key: 'plum', label: 'أرجواني', swatch: '#a21caf' },
] as const;

/** تطبيق سمة الهوية على النظام كله (عنصر html) */
export function applyBrandTheme(theme?: string) {
  if (typeof document === 'undefined') return;
  const valid = BRAND_THEMES.some((t) => t.key === theme);
  if (valid) document.documentElement.dataset.brand = theme;
  else delete document.documentElement.dataset.brand;
}

/** الأيقونة المفضلة تتبع الشعار: علامة المجمع تصل حتى تبويب المتصفح */
export function applyFavicon(logoUrl?: string | null) {
  if (typeof document === 'undefined') return;
  const href = logoUrl && logoUrl.startsWith('data:image/') ? logoUrl : '/favicon.svg';
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (link) link.href = href;
  else {
    const el = document.createElement('link');
    el.rel = 'icon';
    el.href = href;
    document.head.appendChild(el);
  }
}

interface AuthState {
  session: Session | null;
  ready: boolean;
  setSession: (s: Session | null) => void;
  setReady: (v: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  ready: false,
  setSession: (session) => set({ session }),
  setReady: (ready) => set({ ready }),
  logout: () => set({ session: null, ready: true }),
}));

export function scopeLabel(s: Session | null): string {
  if (!s) return '';
  const active = s.assignments.find((a) => a.id === s.activeAssignmentId);
  if (s.scope.scopeType === 'global') return tr('نطاق عام (كل المجمعات)');
  if (s.scope.scopeType === 'complex') return tr('مجمع: {v0}', { v0: active?.complexName ?? '' });
  return tr('مسجد: {v0}', { v0: active?.mosqueName ?? '' });
}
