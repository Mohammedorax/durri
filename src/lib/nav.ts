import { tr } from './i18n';
// بيانات التنقل المشتركة: مصدر واحد للقائمة الجانبية ولوحة الجوال ولوحة الأوامر ⌘K
// أيقونات حقيقية + ملصقان (عربي/إنجليزي) — أي بند جديد يظهر في الأسطح الثلاثة فوراً
import type { ComponentType } from 'react';
import {
  Award, BarChart3, Building2, CalendarCheck, CircleDot, ClipboardCheck, Database,
  GraduationCap, HeartHandshake, KeyRound, LayoutDashboard, LayoutTemplate, ListChecks,
  NotebookPen, PartyPopper, Radar, Route, ScrollText, Settings as SettingsIcon, ShieldCheck,
  UserCog, Users as UsersIcon, Wallet,
} from 'lucide-react';
import type { Assignment } from '@/lib/store';

export interface NavItem {
  key: string; label: string; labelEn?: string; icon: ComponentType<{ className?: string }>; perm?: string;
}

export interface NavGroup {
  title: string; titleEn?: string; icon: ComponentType<{ className?: string }>; items: NavItem[];
}

/* القائمة مجمّعة في أقسام مُسمّاة بأيقوناتها: بند يتحول إلى مسار تصوّر واضح
   في الشريط الجانبي ولوحة الجوال ولوحة الأوامر معاً — أيقونة القسم تكرّس تصنيفه قبل قراءة عنوانه */
export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'الرئيسية', titleEn: 'Home', icon: LayoutDashboard,
    items: [
      { key: 'dashboard', label: 'اللوحة الرئيسية', labelEn: 'Dashboard', icon: LayoutDashboard, perm: 'reports:read' },
      { key: 'followup', label: 'متابعة اليوم', labelEn: 'Daily Follow-up', icon: Radar, perm: 'reports:read' },
    ],
  },
  {
    title: 'التحفيظ والطلاب', titleEn: 'Memorization & Students', icon: NotebookPen,
    items: [
      { key: 'halaqat', label: 'حلقات التحفيظ', labelEn: 'Memorization Circles', icon: CircleDot, perm: 'halaqat:read' },
      { key: 'students', label: 'الطلاب', labelEn: 'Students', icon: UsersIcon, perm: 'students:read' },
      { key: 'teachers', label: 'المعلمون', labelEn: 'Teachers', icon: UserCog, perm: 'teachers:read' },
      { key: 'sessions', label: 'جلسات التسميع', labelEn: 'Recitation Sessions', icon: NotebookPen, perm: 'sessions:read' },
      { key: 'exams', label: 'اختبارات الطلاب', labelEn: 'Student Exams', icon: ClipboardCheck, perm: 'exams:read' },
      { key: 'attendance', label: 'الحضور', labelEn: 'Attendance', icon: CalendarCheck, perm: 'attendance:read' },
      { key: 'plans', label: 'الخطط الفردية', labelEn: 'Individual Plans', icon: ListChecks, perm: 'plans:read' },
      { key: 'student-plans', label: 'خطط الطلاب', labelEn: 'Student Plans', icon: Route, perm: 'plans:read' },
      { key: 'plan-templates', label: 'قوالب الخطط', labelEn: 'Plan Templates', icon: LayoutTemplate, perm: 'plan-templates:read' },
      { key: 'levels', label: 'المستويات', labelEn: 'Levels', icon: GraduationCap, perm: 'levels:read' },
      { key: 'activities', label: 'الأنشطة والمسابقات', labelEn: 'Activities & Contests', icon: PartyPopper, perm: 'activities:read' },
    ],
  },
  {
    title: 'المالية والإصدارات', titleEn: 'Finance & Issuance', icon: Wallet,
    items: [
      { key: 'payroll', label: 'رواتب المعلمين', labelEn: 'Teacher Payroll', icon: Wallet, perm: 'payroll:read' },
      { key: 'certificates', label: 'الشهادات', labelEn: 'Certificates', icon: Award, perm: 'certificates:read' },
    ],
  },
  {
    title: 'التقارير والبيانات', titleEn: 'Reports & Data', icon: BarChart3,
    items: [
      { key: 'reports', label: 'التقارير', labelEn: 'Reports', icon: BarChart3, perm: 'reports:read' },
      { key: 'data', label: 'الاستيراد والتصدير', labelEn: 'Import & Export', icon: Database, perm: 'imports:manage' },
    ],
  },
  {
    title: 'الإدارة والنظام', titleEn: 'Administration', icon: SettingsIcon,
    items: [
      { key: 'org', label: 'المجمعات والمساجد', labelEn: 'Complexes & Mosques', icon: Building2, perm: 'mosques:read' },
      { key: 'guardians', label: 'أولياء الأمور', labelEn: 'Guardians', icon: HeartHandshake, perm: 'tokens:manage' },
      { key: 'tokens', label: 'رموز أولياء الأمور', labelEn: 'Guardian Tokens', icon: KeyRound, perm: 'tokens:manage' },
      { key: 'users', label: 'المستخدمون والصلاحيات', labelEn: 'Users & Permissions', icon: UserCog, perm: 'users:read' },
      { key: 'settings', label: 'الإعدادات والتخصيص', labelEn: 'Settings & Branding', icon: SettingsIcon, perm: 'settings:read' },
      { key: 'audit', label: 'سجل التدقيق', labelEn: 'Audit Log', icon: ScrollText, perm: 'audit:read' },
      { key: 'permissions', label: 'شرح الصلاحيات', labelEn: 'Permissions Guide', icon: ShieldCheck },
    ],
  },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** اسم النطاق المختصر للاستخدام في شارة التبديل ولوحة الأوامر */
export function scopeShort(a: Assignment): string {
  if (a.role === 'ADMIN') return tr('نطاق عام');
  if (a.mosqueName) return a.mosqueName;
  return a.complexName ?? tr('نطاق');
}

/** سجل المواضع الأخيرة — يغذي مجموعة «الأخيرة» في لوحة الأوامر (نفس عائلة مفاتيح المظهر) */
const RECENTS_KEY = 'tahfiz-recent-nav';
const RECENTS_MAX = 6;

export function readRecentNav(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

/** تدوين موضع زيارة: الأحدث أولاً بلا تكرار وبحد أقصى ثابت — الفشل بلا تخزين غير مُتلف */
export function pushRecentNav(key: string): void {
  try {
    const next = [key, ...readRecentNav().filter((k) => k !== key)].slice(0, RECENTS_MAX);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    /* بلا تخزين — السجل يعمل للجلسة الحالية عبر الحالة فقط */
  }
}
