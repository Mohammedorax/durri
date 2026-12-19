// تسميات عربية موحدة وتنسيقات
export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'مدير النظام',
  COMPLEX_MANAGER: 'مدير مجمع',
  MOSQUE_SUPERVISOR: 'مشرف مسجد',
  TEACHER: 'معلم',
  STUDENT: 'طالب',
  GUARDIAN: 'ولي أمر',
};

export const SESSION_TYPE_LABELS: Record<string, string> = {
  MEMORIZE: 'حفظ',
  REVIEW: 'مراجعة',
  TALQEEN: 'تلقين',
};

export const GRADE_LABELS: Record<string, string> = {
  EXCELLENT: 'ممتاز',
  VERY_GOOD: 'جيد جداً',
  GOOD: 'جيد',
  FAIR: 'مقبول',
  NEEDS_WORK: 'يحتاج عمل',
};

export const ATTENDANCE_LABELS: Record<string, string> = {
  PRESENT: 'حاضر',
  ABSENT: 'غائب',
  LATE: 'متأخر',
  EXCUSED: 'بعذر',
};

export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  ACTIVITY: 'نشاط',
  COMPETITION: 'مسابقة',
  EVENT: 'فعالية',
};

export const ACTIVITY_STATUS_LABELS: Record<string, string> = {
  PLANNED: 'مخطط',
  ONGOING: 'جارٍ',
  COMPLETED: 'منجز',
  CANCELLED: 'ملغى',
};

export const FIELD_TYPE_LABELS: Record<string, string> = {
  TEXT: 'نص',
  NUMBER: 'رقم',
  DATE: 'تاريخ',
  SELECT: 'قائمة',
  BOOLEAN: 'مربع اختيار',
};

export const PLAN_STATUS_LABELS: Record<string, string> = {
  PENDING: 'لم يبدأ',
  IN_PROGRESS: 'جارٍ',
  DONE: 'منجز',
};

// قسم الخطط: قوالب الإدارة وخطط الطلاب
export const PLAN_TEMPLATE_KIND_LABELS: Record<string, string> = {
  MEMORIZE: 'حفظ',
  REVIEW: 'مراجعة',
  CUMULATIVE: 'تراكمي',
  OTHER: 'أخرى',
};

export const PLAN_FREQUENCY_LABELS: Record<string, string> = {
  DAILY: 'يومي',
  WEEKLY: 'أسبوعي',
  MONTHLY: 'شهري',
  ONCE: 'مرة واحدة',
};

export const PLAN_COLUMN_TYPE_LABELS: Record<string, string> = {
  TEXT: 'نص',
  NUMBER: 'رقم',
  DATE: 'تاريخ',
};

export const STUDENT_PLAN_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'جارية',
  COMPLETED: 'مكتملة',
  ARCHIVED: 'مؤرشفة',
};

export const STUDENT_PLAN_STATUS_VARIANT: Record<string, 'success' | 'warn' | 'muted'> = {
  ACTIVE: 'success',
  COMPLETED: 'muted',
  ARCHIVED: 'warn',
};

export const PAYROLL_STATUS_LABELS: Record<string, string> = {
  PENDING: 'مستحق',
  PAID: 'مصروف',
};

export const EXAM_KIND_LABELS: Record<string, string> = {
  MONTHLY: 'شهري',
  FINAL: 'نهائي',
  PLACEMENT: 'تحديد مستوى',
};

export const CERTIFICATE_KIND_LABELS: Record<string, string> = {
  COMPLETION: 'إتمام الحفظ',
  JUZ: 'إتمام أجزاء',
  EXCELLENCE: 'تفوق وتميز',
  APPRECIATION: 'شكر وتقدير',
};

export const MONTH_NAMES_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** لوحة الألوان المسموحة للحلقات والأنشطة — تُعرض كخيارات منتقي موحد */
export const ENTITY_COLORS: { hex: string; label: string }[] = [
  { hex: '#dc2626', label: 'أحمر' },
  { hex: '#ea580c', label: 'برتقالي' },
  { hex: '#d97706', label: 'عنبري' },
  { hex: '#16a34a', label: 'أخضر' },
  { hex: '#059669', label: 'زمردي' },
  { hex: '#0d9488', label: 'فيروزي' },
  { hex: '#0284c7', label: 'سماوي' },
  { hex: '#4f46e5', label: 'نيلي' },
  { hex: '#9333ea', label: 'بنفسجي' },
  { hex: '#db2777', label: 'وردي' },
  { hex: '#64748b', label: 'رمادي' },
];

/** مبلغ مالي بالريال — أرقام لاتينية للقراءة المحاسبية داخل الواجهة العربية */
export function moneyAr(n: number | null | undefined): string {
  if (n == null) return '—';
  return `${n.toLocaleString('en-US')} ر.س`;
}

/** تسمية الشهر: يناير 2026 */
export function monthLabelAr(year: number, month: number): string {
  return `${MONTH_NAMES_AR[month - 1] ?? month} ${year}`;
}

export function dateAr(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function dateTimeAr(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return `${dateAr(date)} ${date.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}`;
}

export const SURAH_NAMES: string[] = ['الفاتحة', 'البقرة', 'آل عمران', 'النساء', 'المائدة', 'الأنعام', 'الأعراف', 'الأنفال', 'التوبة', 'يونس', 'هود', 'يوسف', 'الرعد', 'إبراهيم', 'الحجر', 'النحل', 'الإسراء', 'الكهف', 'مريم', 'طه', 'الأنبياء', 'الحج', 'المؤمنون', 'النور', 'الفرقان', 'الشعراء', 'النمل', 'القصص', 'العنكبوت', 'الروم', 'لقمان', 'السجدة', 'الأحزاب', 'سبأ', 'فاطر', 'يس', 'الصافات', 'ص', 'الزمر', 'غافر', 'فصلت', 'الشورى', 'الزخرف', 'الدخان', 'الجاثية', 'الأحقاف', 'محمد', 'الفتح', 'الحجرات', 'ق', 'الذاريات', 'الطور', 'النجم', 'القمر', 'الرحمن', 'الواقعة', 'الحديد', 'المجادلة', 'الحشر', 'الممتحنة', 'الصف', 'الجمعة', 'المنافقون', 'التغابن', 'الطلاق', 'التحريم', 'الملك', 'القلم', 'الحاقة', 'المعارج', 'نوح', 'الجن', 'المزمل', 'المدثر', 'القيامة', 'الإنسان', 'المرسلات', 'النبأ', 'النازعات', 'عبس', 'التكوير', 'الانفطار', 'المطففين', 'الانشقاق', 'البروج', 'الطارق', 'الأعلى', 'الغاشية', 'الفجر', 'البلد', 'الشمس', 'الليل', 'الضحى', 'الشرح', 'التين', 'العلق', 'القدر', 'البينة', 'الزلزلة', 'العاديات', 'القارعة', 'التكاثر', 'العصر', 'الهمزة', 'الفيل', 'قريش', 'الماعون', 'الكوثر', 'الكافرون', 'النصر', 'المسد', 'الإخلاص', 'الفلق', 'الناس'];

export function surahName(n: number | null | undefined): string {
  if (!n || n < 1 || n > 114) return '—';
  return SURAH_NAMES[n - 1] ?? String(n);
}
