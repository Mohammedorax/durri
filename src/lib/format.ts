// تسميات موحدة وتنسيقات — تتبع اللغة الحية (ar/en) عبر lang-state
import { getLang } from './lang-state';

/** خريطة تسميات ثنائية اللغة: المفتاح نفسه، والقيمة تُقرأ حسب اللغة الحية وقت الرندر */
function bilingual(ar: Record<string, string>, en: Record<string, string>): Record<string, string> {
  return new Proxy(ar, {
    get(target, prop, receiver) {
      if (getLang() === 'en' && typeof prop === 'string' && prop in en) return en[prop];
      return Reflect.get(target, prop, receiver);
    },
  });
}

export const ROLE_LABELS: Record<string, string> = bilingual(
  {
    ADMIN: 'مدير النظام',
    COMPLEX_MANAGER: 'مدير مجمع',
    MOSQUE_SUPERVISOR: 'مشرف مسجد',
    TEACHER: 'معلم',
    STUDENT: 'طالب',
    GUARDIAN: 'ولي أمر',
  },
  {
    ADMIN: 'System administrator',
    COMPLEX_MANAGER: 'Complex manager',
    MOSQUE_SUPERVISOR: 'Mosque supervisor',
    TEACHER: 'Teacher',
    STUDENT: 'Student',
    GUARDIAN: 'Guardian',
  },
);

export const SESSION_TYPE_LABELS: Record<string, string> = bilingual(
  { MEMORIZE: 'حفظ', REVIEW: 'مراجعة', TALQEEN: 'تلقين' },
  { MEMORIZE: 'Memorization', REVIEW: 'Review', TALQEEN: 'Talaqqin' },
);

export const GRADE_LABELS: Record<string, string> = bilingual(
  { EXCELLENT: 'ممتاز', VERY_GOOD: 'جيد جداً', GOOD: 'جيد', FAIR: 'مقبول', NEEDS_WORK: 'يحتاج عمل' },
  { EXCELLENT: 'Excellent', VERY_GOOD: 'Very good', GOOD: 'Good', FAIR: 'Fair', NEEDS_WORK: 'Needs work' },
);

export const ATTENDANCE_LABELS: Record<string, string> = bilingual(
  { PRESENT: 'حاضر', ABSENT: 'غائب', LATE: 'متأخر', EXCUSED: 'بعذر' },
  { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', EXCUSED: 'Excused' },
);

export const ACTIVITY_TYPE_LABELS: Record<string, string> = bilingual(
  { ACTIVITY: 'نشاط', COMPETITION: 'مسابقة', EVENT: 'فعالية' },
  { ACTIVITY: 'Activity', COMPETITION: 'Competition', EVENT: 'Event' },
);

export const ACTIVITY_STATUS_LABELS: Record<string, string> = bilingual(
  { PLANNED: 'مخطط', ONGOING: 'جارٍ', COMPLETED: 'منجز', CANCELLED: 'ملغى' },
  { PLANNED: 'Planned', ONGOING: 'Ongoing', COMPLETED: 'Completed', CANCELLED: 'Cancelled' },
);

export const FIELD_TYPE_LABELS: Record<string, string> = bilingual(
  { TEXT: 'نص', NUMBER: 'رقم', DATE: 'تاريخ', SELECT: 'قائمة', BOOLEAN: 'مربع اختيار' },
  { TEXT: 'Text', NUMBER: 'Number', DATE: 'Date', SELECT: 'Select', BOOLEAN: 'Checkbox' },
);

export const PLAN_STATUS_LABELS: Record<string, string> = bilingual(
  { PENDING: 'لم يبدأ', IN_PROGRESS: 'جارٍ', DONE: 'منجز' },
  { PENDING: 'Not started', IN_PROGRESS: 'In progress', DONE: 'Done' },
);

// قسم الخطط: قوالب الإدارة وخطط الطلاب
export const PLAN_TEMPLATE_KIND_LABELS: Record<string, string> = bilingual(
  { MEMORIZE: 'حفظ', REVIEW: 'مراجعة', CUMULATIVE: 'تراكمي', OTHER: 'أخرى' },
  { MEMORIZE: 'Memorization', REVIEW: 'Review', CUMULATIVE: 'Cumulative', OTHER: 'Other' },
);

export const PLAN_FREQUENCY_LABELS: Record<string, string> = bilingual(
  { DAILY: 'يومي', WEEKLY: 'أسبوعي', MONTHLY: 'شهري', ONCE: 'مرة واحدة' },
  { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly', ONCE: 'Once' },
);

export const PLAN_COLUMN_TYPE_LABELS: Record<string, string> = bilingual(
  { TEXT: 'نص', NUMBER: 'رقم', DATE: 'تاريخ' },
  { TEXT: 'Text', NUMBER: 'Number', DATE: 'Date' },
);

export const STUDENT_PLAN_STATUS_LABELS: Record<string, string> = bilingual(
  { ACTIVE: 'جارية', COMPLETED: 'مكتملة', ARCHIVED: 'مؤرشفة' },
  { ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived' },
);

export const STUDENT_PLAN_STATUS_VARIANT: Record<string, 'success' | 'warn' | 'muted'> = {
  ACTIVE: 'success',
  COMPLETED: 'muted',
  ARCHIVED: 'warn',
};

export const PAYROLL_STATUS_LABELS: Record<string, string> = bilingual(
  { PENDING: 'مستحق', PAID: 'مصروف' },
  { PENDING: 'Due', PAID: 'Paid' },
);

export const EXAM_KIND_LABELS: Record<string, string> = bilingual(
  { MONTHLY: 'شهري', FINAL: 'نهائي', PLACEMENT: 'تحديد مستوى' },
  { MONTHLY: 'Monthly', FINAL: 'Final', PLACEMENT: 'Placement' },
);

export const CERTIFICATE_KIND_LABELS: Record<string, string> = bilingual(
  { COMPLETION: 'إتمام الحفظ', JUZ: 'إتمام أجزاء', EXCELLENCE: 'تفوق وتميز', APPRECIATION: 'شكر وتقدير' },
  { COMPLETION: 'Memorization completion', JUZ: 'Juz completion', EXCELLENCE: 'Excellence & distinction', APPRECIATION: 'Appreciation' },
);

export const MONTH_NAMES_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTH_NAMES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** لوحة الألوان المسموحة للحلقات والأنشطة — تُعرض كخيارات منتقي موحد */
const COLOR_DEFS: { hex: string; ar: string; en: string }[] = [
  { hex: '#dc2626', ar: 'أحمر', en: 'Red' },
  { hex: '#ea580c', ar: 'برتقالي', en: 'Orange' },
  { hex: '#d97706', ar: 'عنبري', en: 'Amber' },
  { hex: '#16a34a', ar: 'أخضر', en: 'Green' },
  { hex: '#059669', ar: 'زمردي', en: 'Emerald' },
  { hex: '#0d9488', ar: 'فيروزي', en: 'Teal' },
  { hex: '#0284c7', ar: 'سماوي', en: 'Sky blue' },
  { hex: '#4f46e5', ar: 'نيلي', en: 'Indigo' },
  { hex: '#9333ea', ar: 'بنفسجي', en: 'Purple' },
  { hex: '#db2777', ar: 'وردي', en: 'Pink' },
  { hex: '#64748b', ar: 'رمادي', en: 'Gray' },
];
export const ENTITY_COLORS: { hex: string; label: string }[] = COLOR_DEFS.map(({ hex, ar, en }) => ({
  hex,
  get label() { return getLang() === 'en' ? en : ar; },
}));

/** مبلغ مالي بالريال — أرقام لاتينية للقراءة المحاسبية داخل الواجهة العربية */
export function moneyAr(n: number | null | undefined): string {
  if (n == null) return '—';
  return getLang() === 'en' ? `${n.toLocaleString('en-US')} SAR` : `${n.toLocaleString('en-US')} ر.س`;
}

/** تسمية الشهر: يناير 2026 */
export function monthLabelAr(year: number, month: number): string {
  const names = getLang() === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_AR;
  return `${names[month - 1] ?? month} ${year}`;
}

export function dateAr(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function dateTimeAr(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  const locale = getLang() === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn';
  return `${dateAr(date)} ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
}

export const SURAH_NAMES: string[] = ['الفاتحة', 'البقرة', 'آل عمران', 'النساء', 'المائدة', 'الأنعام', 'الأعراف', 'الأنفال', 'التوبة', 'يونس', 'هود', 'يوسف', 'الرعد', 'إبراهيم', 'الحجر', 'النحل', 'الإسراء', 'الكهف', 'مريم', 'طه', 'الأنبياء', 'الحج', 'المؤمنون', 'النور', 'الفرقان', 'الشعراء', 'النمل', 'القصص', 'العنكبوت', 'الروم', 'لقمان', 'السجدة', 'الأحزاب', 'سبأ', 'فاطر', 'يس', 'الصافات', 'ص', 'الزمر', 'غافر', 'فصلت', 'الشورى', 'الزخرف', 'الدخان', 'الجاثية', 'الأحقاف', 'محمد', 'الفتح', 'الحجرات', 'ق', 'الذاريات', 'الطور', 'النجم', 'القمر', 'الرحمن', 'الواقعة', 'الحديد', 'المجادلة', 'الحشر', 'الممتحنة', 'الصف', 'الجمعة', 'المنافقون', 'التغابن', 'الطلاق', 'التحريم', 'الملك', 'القلم', 'الحاقة', 'المعارج', 'نوح', 'الجن', 'المزمل', 'المدثر', 'القيامة', 'الإنسان', 'المرسلات', 'النبأ', 'النازعات', 'عبس', 'التكوير', 'الانفطار', 'المطففين', 'الانشقاق', 'البروج', 'الطارق', 'الأعلى', 'الغاشية', 'الفجر', 'البلد', 'الشمس', 'الليل', 'الضحى', 'الشرح', 'التين', 'العلق', 'القدر', 'البينة', 'الزلزلة', 'العاديات', 'القارعة', 'التكاثر', 'العصر', 'الهمزة', 'الفيل', 'قريش', 'الماعون', 'الكوثر', 'الكافرون', 'النصر', 'المسد', 'الإخلاص', 'الفلق', 'الناس'];

const SURAH_NAMES_EN: string[] = ['Al-Fatihah', 'Al-Baqarah', 'Aal-Imran', 'An-Nisa', 'Al-Ma\'idah', 'Al-An\'am', 'Al-A\'raf', 'Al-Anfal', 'At-Tawbah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra\'d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahf', 'Maryam', 'Taha', 'Al-Anbiya', 'Al-Hajj', 'Al-Mu\'minun', 'An-Nur', 'Al-Furqan', 'Ash-Shu\'ara', 'An-Naml', 'Al-Qasas', 'Al-Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fatir', 'Ya-Sin', 'As-Saffat', 'Sad', 'Az-Zumar', 'Ghafir', 'Fussilat', 'Ash-Shura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jathiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Adh-Dhariyat', 'At-Tur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi\'ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hashr', 'Al-Mumtahanah', 'As-Saff', 'Al-Jumu\'ah', 'Al-Munafiqun', 'At-Taghabun', 'At-Talaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma\'arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddaththir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi\'at', 'Abasa', 'At-Takwir', 'Al-Infitar', 'Al-Mutaffifin', 'Al-Inshiqaq', 'Al-Buruj', 'At-Tariq', 'Al-A\'la', 'Al-Ghashiyah', 'Al-Fajr', 'Al-Balad', 'Ash-Shams', 'Al-Layl', 'Ad-Duha', 'Ash-Sharh', 'At-Tin', 'Al-Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-Adiyat', 'Al-Qari\'ah', 'At-Takathur', 'Al-Asr', 'Al-Humazah', 'Al-Fil', 'Quraysh', 'Al-Ma\'un', 'Al-Kawthar', 'Al-Kafirun', 'An-Nasr', 'Al-Masad', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas'];

export function surahNameIn(lang: 'ar' | 'en', n: number | null | undefined): string {
  if (!n || n < 1 || n > 114) return '—';
  const names = lang === 'en' ? SURAH_NAMES_EN : SURAH_NAMES;
  return names[n - 1] ?? String(n);
}

export function surahName(n: number | null | undefined): string {
  return surahNameIn(getLang(), n);
}
