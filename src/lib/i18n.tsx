'use client';

// نظام اللغتين: قاموس مركزي + سياق React + قلب الاتجاه RTL/LTR حسب اللغة
// النطاق الحالي: الهيكل (التنقل/الترويسة/الدخول/لوحة الأوامر/الإشعارات) ولوحتا المؤشرات والمتابعة —
// بيانات الأعمال (أسماء الطلاب والحلقات وغيرها) تبقى كما أدخلها المستخدم بأي لغة
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getLang, setActiveLang, type Lang } from './lang-state';
import { EN_MESSAGES } from './en-messages';

export type { Lang };

/** نص عربي ثابت مع متغيرات {v0}: في العربية يمر كما هو، وفي الإنجليزية يُترجم من قاموس EN_MESSAGES */
export function tr(ar: string, vars?: Record<string, string | number>): string {
  let s = getLang() === 'en' ? (EN_MESSAGES[ar] ?? ar) : ar;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

/** اتجاه الواجهة الحالي للعناصر التي تحتاج dir صريحاً (النوافذ المنبثقة والبوابات) */
export function uiDir(): 'rtl' | 'ltr' {
  return getLang() === 'en' ? 'ltr' : 'rtl';
}

export const DICT: Record<string, { ar: string; en: string }> = {
  // التنقل
  'nav.home': { ar: 'الرئيسية', en: 'Home' },
  'nav.dashboard': { ar: 'اللوحة الرئيسية', en: 'Dashboard' },
  'nav.followup': { ar: 'متابعة اليوم', en: 'Daily Follow-up' },
  'nav.teaching': { ar: 'التحفيظ والطلاب', en: 'Memorization & Students' },
  'nav.halaqat': { ar: 'حلقات التحفيظ', en: 'Memorization Circles' },
  'nav.students': { ar: 'الطلاب', en: 'Students' },
  'nav.teachers': { ar: 'المعلمون', en: 'Teachers' },
  'nav.sessions': { ar: 'جلسات التسميع', en: 'Recitation Sessions' },
  'nav.exams': { ar: 'اختبارات الطلاب', en: 'Student Exams' },
  'nav.attendance': { ar: 'الحضور', en: 'Attendance' },
  'nav.plans': { ar: 'الخطط الفردية', en: 'Individual Plans' },
  'nav.levels': { ar: 'المستويات', en: 'Levels' },
  'nav.activities': { ar: 'الأنشطة والمسابقات', en: 'Activities & Contests' },
  'nav.finance': { ar: 'المالية والإصدارات', en: 'Finance & Issuance' },
  'nav.payroll': { ar: 'رواتب المعلمين', en: 'Teacher Payroll' },
  'nav.certificates': { ar: 'الشهادات', en: 'Certificates' },
  'nav.reportsGroup': { ar: 'التقارير والبيانات', en: 'Reports & Data' },
  'nav.reports': { ar: 'التقارير', en: 'Reports' },
  'nav.data': { ar: 'الاستيراد والتصدير', en: 'Import & Export' },
  'nav.admin': { ar: 'الإدارة والنظام', en: 'Administration' },
  'nav.org': { ar: 'المجمعات والمساجد', en: 'Complexes & Mosques' },
  'nav.guardians': { ar: 'أولياء الأمور', en: 'Guardians' },
  'nav.tokens': { ar: 'رموز أولياء الأمور', en: 'Guardian Tokens' },
  'nav.users': { ar: 'المستخدمون والصلاحيات', en: 'Users & Permissions' },
  'nav.settings': { ar: 'الإعدادات والتخصيص', en: 'Settings & Branding' },
  'nav.audit': { ar: 'سجل التدقيق', en: 'Audit Log' },
  'nav.permissions': { ar: 'شرح الصلاحيات', en: 'Permissions Guide' },
  // الترويسة والواجهة
  'header.quickSearch': { ar: 'بحث سريع', en: 'Quick search' },
  'header.language': { ar: 'English', en: 'العربية' },
  'header.logout': { ar: 'تسجيل الخروج', en: 'Sign out' },
  'header.account': { ar: 'الحساب', en: 'Account' },
  'header.scope': { ar: 'النطاق النشط', en: 'Active scope' },
  'header.globalScope': { ar: 'نطاق عام', en: 'Global scope' },
  // المظهر
  'theme.toggle': { ar: 'تبديل المظهر فاتح/داكن', en: 'Toggle light/dark theme' },
  'theme.menu': { ar: 'خيارات المظهر', en: 'Theme options' },
  'theme.light': { ar: 'فاتح', en: 'Light' },
  'theme.dark': { ar: 'داكن', en: 'Dark' },
  'theme.system': { ar: 'وفق النظام', en: 'System' },
  // المصادقة
  'auth.welcome': { ar: 'مرحباً بعودتك', en: 'Welcome back' },
  'auth.subtitle': { ar: 'سجّل الدخول لمتابعة حلقاتك', en: 'Sign in to manage your circles' },
  'auth.username': { ar: 'اسم المستخدم', en: 'Username' },
  'auth.password': { ar: 'كلمة المرور', en: 'Password' },
  'auth.login': { ar: 'تسجيل الدخول', en: 'Sign in' },
  // لوحة الأوامر
  'palette.placeholder': { ar: 'ابحث عن شاشة أو طالب أو أمر — جرّب «طالب» أو «حلقة»…', en: 'Search screens, students, actions…' },
  'palette.emptyResults': { ar: 'لا نتائج مطابقة — جرّب كلمة أقصر', en: 'No matching results — try a shorter word' },
  'palette.typeHint': { ar: 'اكتب للبحث… أو اختر من الأسفل', en: 'Type to search… or pick below' },
  'palette.students': { ar: 'الطلاب', en: 'Students' },
  'palette.recents': { ar: 'المواضع الأخيرة', en: 'Recent' },
  'palette.navigate': { ar: 'التنقل', en: 'Navigation' },
  'palette.scopes': { ar: 'تبديل النطاق النشط', en: 'Switch active scope' },
  'palette.actions': { ar: 'إجراءات سريعة', en: 'Quick actions' },
  'palette.toLight': { ar: 'التبديل إلى الوضع الفاتح', en: 'Switch to light mode' },
  'palette.toDark': { ar: 'التبديل إلى الوضع الداكن', en: 'Switch to dark mode' },
  'palette.portal': { ar: 'بوابة ولي الأمر', en: 'Guardian portal' },
  'palette.logout': { ar: 'تسجيل الخروج', en: 'Sign out' },
  'palette.close': { ar: 'إلغاء', en: 'Cancel' },
  'palette.hint': { ar: 'للفتح · الأسهم للتنقل · Enter للاختيار · Esc للإغلاق', en: 'To open · arrows navigate · Enter selects · Esc closes' },
  // الإشعارات
  'notif.inbox': { ar: 'صندوق الإشعارات', en: 'Notification inbox' },
  'notif.empty': { ar: 'لا إشعارات بعد — ستجد هنا أخبار الإدارة والتذكيرات', en: 'No notifications yet — announcements and reminders appear here' },
  'notif.markAll': { ar: 'تعليم الكل كمقروء', en: 'Mark all as read' },
  'notif.compose': { ar: 'إرسال إشعار', en: 'Send notification' },
  'notif.to': { ar: 'المستلمون', en: 'Recipients' },
  'notif.targetUser': { ar: 'معلم محدد', en: 'A specific teacher' },
  'notif.targetTeachers': { ar: 'كل المعلمين', en: 'All teachers' },
  'notif.targetStaff': { ar: 'كل الموظفين', en: 'All staff' },
  'notif.targetGuardians': { ar: 'أولياء الأمور (البوابة)', en: 'Guardians (portal)' },
  'notif.pickUser': { ar: 'اختر المعلم…', en: 'Pick a teacher…' },
  'notif.title': { ar: 'العنوان', en: 'Title' },
  'notif.body': { ar: 'النص', en: 'Message body' },
  'notif.schedule': { ar: 'جدولة (اختياري)', en: 'Schedule (optional)' },
  'notif.send': { ar: 'إرسال', en: 'Send' },
  'notif.sentTo': { ar: 'أُرسل إلى {n} مستلم', en: 'Sent to {n} recipients' },
  'notif.scheduled': { ar: 'حُفظ كتذكير مجدول — سيصل عند استحقاقه', en: 'Saved as a scheduled reminder — arrives when due' },
  'notif.scheduledCount': { ar: 'تذكير مجدول بانتظار استحقاقه', en: 'scheduled reminder pending' },
  'notif.auto': { ar: 'آلي', en: 'Auto' },
  'notif.reminder': { ar: 'تذكير', en: 'Reminder' },
  'notif.justNow': { ar: 'الآن', en: 'just now' },
  'notif.minAgo': { ar: 'قبل {n} د', en: '{n}m ago' },
  'notif.hourAgo': { ar: 'قبل {n} س', en: '{n}h ago' },
  'notif.dayAgo': { ar: 'قبل {n} يوم', en: '{n}d ago' },
  // اللوحة الرئيسية
  'dash.title': { ar: 'اللوحة الرئيسية', en: 'Dashboard' },
  'dash.subtitle': { ar: 'ملخص المؤشرات داخل نطاقك خلال آخر 30 يوماً', en: 'Your scope highlights over the last 30 days' },
  'dash.complexes': { ar: 'المجمعات', en: 'Complexes' },
  'dash.mosques': { ar: 'المساجد', en: 'Mosques' },
  'dash.halaqat': { ar: 'الحلقات', en: 'Circles' },
  'dash.students': { ar: 'الطلاب النشطون', en: 'Active students' },
  'dash.teachers': { ar: 'المعلمون', en: 'Teachers' },
  'dash.sessions': { ar: 'جلسات التسميع', en: 'Recitation sessions' },
  'dash.attendanceRate': { ar: 'نسبة الحضور', en: 'Attendance rate' },
  'dash.attendanceTrend': { ar: 'مخطط اتجاه الحضور اليومي', en: 'Daily attendance trend chart' },
  'dash.sessionSplit': { ar: 'توزيع أنواع الجلسات في آخر ثلاثين يوماً', en: 'Session type split over the last 30 days' },
  'dash.present': { ar: 'حاضر', en: 'Present' },
  'dash.late': { ar: 'متأخر', en: 'Late' },
  'dash.absent': { ar: 'غائب', en: 'Absent' },
  'dash.excused': { ar: 'بعذر', en: 'Excused' },
  'dash.trendTitle': { ar: 'اتجاه الحضور — آخر 30 يوماً', en: 'Attendance trend — last 30 days' },
  'dash.splitTitle': { ar: 'جلسات التسميع حسب النوع', en: 'Sessions by type' },
  'dash.sessionsCount': { ar: 'جلسة', en: 'sessions' },
  'dash.noSessions': { ar: 'لا جلسات مسجلة في هذه الفترة بعد.', en: 'No sessions recorded in this period yet.' },
  'dash.upcoming': { ar: 'الأنشطة والمسابقات القادمة', en: 'Upcoming activities & contests' },
  'dash.upcomingEmpty': { ar: 'لا توجد أنشطة مجدولة قريباً.', en: 'No activities scheduled soon.' },
  'dash.memorize': { ar: 'حفظ', en: 'Memorization' },
  'dash.review': { ar: 'مراجعة', en: 'Review' },
  // متابعة اليوم
  'fu.title': { ar: 'متابعة اليوم', en: 'Daily Follow-up' },
  'fu.subtitle': { ar: 'صورة التشغيل الحية', en: 'Live operations snapshot' },
  'fu.openAttendance': { ar: 'فتح شاشة الحضور', en: 'Open attendance' },
  'fu.activeCircles': { ar: 'الحلقات النشطة', en: 'Active circles' },
  'fu.recorded': { ar: 'سجّلت حضور اليوم', en: 'Recorded today' },
  'fu.missing': { ar: 'لم تسجل بعد', en: 'Not recorded yet' },
  'fu.needsFollow': { ar: 'تحتاج متابعة', en: 'Needs follow-up' },
  'fu.allGood': { ar: 'وضع سليم', en: 'All good' },
  'fu.sessionsToday': { ar: 'جلسات تسميع اليوم', en: 'Sessions today' },
  'fu.circleStudents': { ar: 'طلاب الحلقات', en: 'Circle students' },
  'fu.weekActivities': { ar: 'أنشطة هذا الأسبوع', en: 'Activities this week' },
  'fu.alertMissing': { ar: 'حلقة لم تسجل حضور اليوم:', en: 'circle(s) with no attendance today:' },
  'fu.allRecorded': { ar: 'جميع الحلقات سجّلت حضور اليوم — وضع مثالي.', en: 'All circles recorded attendance today — perfect.' },
  'fu.tableTitle': { ar: 'حلقات اليوم — الحضور والتسميع', en: "Today's circles — attendance & recitation" },
  'fu.colCircle': { ar: 'الحلقة', en: 'Circle' },
  'fu.colTeacher': { ar: 'المعلم', en: 'Teacher' },
  'fu.colTime': { ar: 'الوقت', en: 'Time' },
  'fu.colStudents': { ar: 'الطلاب', en: 'Students' },
  'fu.colSessions': { ar: 'جلسات اليوم', en: 'Sessions today' },
  'fu.colAttendance': { ar: 'حضور اليوم', en: "Today's attendance" },
  'fu.colStatus': { ar: 'الحالة', en: 'Status' },
  'fu.recordedBadge': { ar: 'مكتمل', en: 'Complete' },
  'fu.partial': { ar: 'جزئي', en: 'Partial' },
  'fu.notRecorded': { ar: 'لم تسجل', en: 'Not recorded' },
  'fu.weekTitle': { ar: 'أنشطة ومسابقات الأسبوع القادم', en: 'Next 7 days' },
  'fu.noWeek': { ar: 'لا أنشطة مجدولة خلال 7 أيام قادمة.', en: 'No activities in the next 7 days.' },
  'fu.noCircles': { ar: 'لا حلقات نشطة في نطاقك.', en: 'No active circles in your scope.' },
  'fu.presentShort': { ar: 'حاضر', en: 'present' },
  'fu.lateShort': { ar: 'متأخر', en: 'late' },
  'fu.absentShort': { ar: 'غائب', en: 'absent' },
  'fu.excusedShort': { ar: 'بعذر', en: 'excused' },
};

interface LangValue {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LangCtx = createContext<LangValue>({ lang: 'ar', dir: 'rtl', setLang: () => {}, t: (k) => k });

// القرار المحفوظ يُقرأ مخزناً خارجياً عبر useSyncExternalStore: بلا تأثير يضبط حالة
// (بلا تمويجات رندر متتالية)، وبلا اختلاف ترطيب — SSR يقرأ «ar» والعميل يقرأ المحفوظ مباشرة
// اللغة الافتراضية للمنظمة (إعداد «لغة الواجهة الافتراضية») تُطبَّق على من لم يختر لغة بعد —
// اختيار المستخدم المحفوظ مقدم عليها دائماً. الإعداد كان معروضاً بلا أي أثر على الواجهة.
let orgDefaultLang: Lang = 'ar';
const langListeners = new Set<() => void>();
export function setOrgDefaultLang(lang: string | null | undefined) {
  const next: Lang = lang === 'en' ? 'en' : 'ar';
  if (next === orgDefaultLang) return;
  orgDefaultLang = next;
  langListeners.forEach((l) => l());
}
const readStoredLang = (): Lang => {
  try {
    const stored = localStorage.getItem('tahfiz-lang');
    if (stored === 'en' || stored === 'ar') return stored;
  } catch { /* تخزين محظور: تُستخدم الافتراضية */ }
  return orgDefaultLang;
};
const subscribeLang = (listener: () => void) => {
  langListeners.add(listener);
  return () => { langListeners.delete(listener); };
};

export function LangProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore(subscribeLang, readStoredLang, () => 'ar' as Lang);
  // القرار الحي يبقى في الحالة؛ القراءة الخارجية تخدم أول تركيب فقط (استرجاع الجلسة السابقة)
  const [override, setLangState] = useState<Lang | null>(null);
  const lang = override ?? stored;
  // مزامنة اللغة الحية قبل رندر الأبناء: دوال format.ts (التسميات والتواريخ) تقرأها أثناء الرندر
  setActiveLang(lang);

  // القرار يُحفظ عند اختيار المستخدم فقط: تدوين اللغة عند أول تحميل كان يحوّل الافتراضية إلى «قرار»
  // فيتجاوز لغة المنظمة المضبوطة في الإعدادات
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('tahfiz-lang', l); } catch { /* يبقى للجلسة */ }
  }, []);

  // تطبيق اللغة على المستند: lang + dir — القلب ينعكس على كل التخطيط المنطقي
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'en'
      ? 'Durri — Quran Memorization Center Management Platform'
      : 'دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم';
    // إشعار المكونات خارج شجرة السياق (مثل Toaster في التخطيط الجذري) بتبدّل الاتجاه
    window.dispatchEvent(new Event('tahfiz-lang'));
  }, [lang]);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    const entry = DICT[key];
    let s = entry ? (lang === 'en' ? entry.en : entry.ar) : key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  }, [lang]);

  return <LangCtx.Provider value={{ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, t }}>{children}</LangCtx.Provider>;
}

export function useLang(): LangValue {
  return useContext(LangCtx);
}
