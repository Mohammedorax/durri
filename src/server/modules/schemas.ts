// مخططات التحقق المشتركة (zod) — تُستخدم في عدة مسارات
import { z } from 'zod';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isRealDay = (v: string) => {
  if (!DAY_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const isDayOrInstant = (v: string) => isRealDay(v) || !Number.isNaN(new Date(v).getTime());
const INSTANT_RE = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const isRealInstant = (v: string) => {
  const m = INSTANT_RE.exec(v);
  return !!m && isRealDay(m[1]) && !Number.isNaN(new Date(v).getTime());
};

/** تاريخ يوم واحد بصيغة YYYY-MM-DD مع تحقق حقيقي (2026-13-45 مرفوض) */
export const isoDay = (msg = 'التاريخ يجب أن يكون بصيغة YYYY-MM-DD') =>
  z.string().regex(DAY_RE, msg).refine(isRealDay, msg);
/** يوم واحد أو لحظة كاملة (ISO) — يُخزَّن اليوم كمنتصف ليل UTC */
export const isoDayOrInstant = (msg = 'التاريخ غير صالح') =>
  z.string().min(10, msg).refine(isDayOrInstant, msg);
/** لحظة كاملة بمنطقة زمنية صريحة (Z أو ±HH:MM) — الوقت المحلي بلا منطقة يُفسَّر بتوقيت الخادم فينزاح */
export const isoInstant = (msg = 'الوقت يجب أن يكون تاريخاً ووقتاً كاملين بمنطقة زمنية') =>
  z.string().min(10, msg).refine(isRealInstant, msg);

export const studentSchema = z.object({
  name: z.string().min(2, 'اسم الطالب مطلوب').max(120),
  studentCode: z.string().max(24).optional().nullable(),
  mosqueId: z.string().min(1, 'المسجد مطلوب'),
  halaqahId: z.string().optional().nullable(),
  levelId: z.string().optional().nullable(),
  birthDate: isoDay('تاريخ الميلاد يجب أن يكون بصيغة YYYY-MM-DD').optional().nullable(),
  gender: z.enum(['MALE', 'FEMALE']).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  customFields: z.record(z.string(), z.unknown()).optional(),
  account: z.object({ username: z.string().min(3).max(64), password: z.string().min(8).max(128) }).optional().nullable(),
});

export const studentUpdateSchema = studentSchema.omit({ mosqueId: true, account: true, studentCode: true }).partial();

export const teacherSchema = z.object({
  name: z.string().min(2, 'اسم المعلم مطلوب').max(120),
  username: z.string().min(3).max(64),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128),
  phone: z.string().max(20).optional().nullable(),
  employeeNo: z.string().max(24).optional().nullable(),
  specialization: z.string().max(120).optional().nullable(),
  mosqueId: z.string().min(1, 'المسجد مطلوب'),
});

export const teacherUpdateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
  employeeNo: z.string().max(24).optional().nullable(),
  specialization: z.string().max(120).optional().nullable(),
});

export const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'اللون بصيغة #RRGGBB').optional().nullable();

export const halaqahSchema = z.object({
  mosqueId: z.string().min(1, 'المسجد مطلوب'),
  name: z.string().min(2, 'اسم الحلقة مطلوب').max(120),
  capacity: z.number().int().min(1).max(500).optional().nullable(),
  teacherId: z.string().optional().nullable(),
  levelId: z.string().optional().nullable(),
  schedule: z.object({ days: z.array(z.number().int().min(0).max(6)).max(7), time: z.string() }).optional().nullable(),
  gender: z.enum(['MALE', 'FEMALE']).optional().nullable(),
  color: colorSchema,
  notes: z.string().max(500).optional().nullable(),
});

export const levelSchema = z.object({
  name: z.string().min(2, 'اسم المستوى مطلوب').max(80),
  orderIndex: z.number().int().min(0).max(999).optional(),
  description: z.string().max(300).optional().nullable(),
  complexId: z.string().optional().nullable(),
});

export const sessionSchema = z.object({
  studentId: z.string().min(1, 'الطالب مطلوب'),
  halaqahId: z.string().min(1, 'الحلقة مطلوبة'),
  // يوم صالح أو لحظة كاملة: سلسلة عشوائية كانت تنفذ إلى تاريخ غير صالح في القاعدة
  date: isoDayOrInstant('تاريخ الجلسة غير صالح'),
  type: z.enum(['MEMORIZE', 'REVIEW', 'TALQEEN']),
  surahNumber: z.number().int().min(1).max(114).optional().nullable(),
  fromAyah: z.number().int().min(1).max(286).optional().nullable(),
  toAyah: z.number().int().min(1).max(286).optional().nullable(),
  grade: z.enum(['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'NEEDS_WORK']).optional().nullable(),
  mistakesCount: z.number().int().min(0).max(999).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const sessionUpdateSchema = sessionSchema.omit({ studentId: true, halaqahId: true }).partial();

export const activitySchema = z.object({
  title: z.string().min(2, 'عنوان النشاط مطلوب').max(150),
  description: z.string().max(1000).optional().nullable(),
  color: colorSchema,
  type: z.enum(['ACTIVITY', 'COMPETITION', 'EVENT']),
  status: z.enum(['PLANNED', 'ONGOING', 'COMPLETED', 'CANCELLED']).optional(),
  // وقت بمنطقة زمنية صريحة: قيمة datetime-local بلا منطقة كانت تُفسَّر بتوقيت الخادم فتنزاح ساعات
  startsAt: isoInstant('وقت البداية يجب أن يكون تاريخاً ووقتاً كاملين بمنطقة زمنية'),
  endsAt: isoInstant('وقت النهاية يجب أن يكون تاريخاً ووقتاً كاملين بمنطقة زمنية').optional().nullable(),
  mosqueId: z.string().optional().nullable(),
  complexId: z.string().optional().nullable(),
});

// ============ الرواتب ============

export const payrollSchema = z.object({
  teacherId: z.string().min(1, 'المعلم مطلوب'),
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
  baseAmount: z.number().int().min(0, 'المبلغ لا يكون سالباً').max(10_000_000),
  bonus: z.number().int().min(0).max(10_000_000).optional().default(0),
  deduction: z.number().int().min(0).max(10_000_000).optional().default(0),
  note: z.string().max(300).optional().nullable(),
});

export const payrollUpdateSchema = z.object({
  baseAmount: z.number().int().min(0).max(10_000_000).optional(),
  bonus: z.number().int().min(0).max(10_000_000).optional(),
  deduction: z.number().int().min(0).max(10_000_000).optional(),
  note: z.string().max(300).optional().nullable(),
  // الإرجاع فقط عبر التحديث العام؛ الاعتماد (PAID) حصري لمسار /pay مع paidAt
  status: z.enum(['PENDING']).optional(),
});

export const payrollPaySchema = z.object({
  paidMethod: z.string().max(60).optional().nullable(),
});

// ============ الاختبارات ============

export const examSchema = z.object({
  studentId: z.string().min(1, 'الطالب مطلوب'),
  halaqahId: z.string().optional().nullable(),
  examinerId: z.string().optional().nullable(),
  kind: z.enum(['MONTHLY', 'FINAL', 'PLACEMENT']).default('MONTHLY'),
  date: isoDay('تاريخ الاختبار يجب أن يكون بصيغة YYYY-MM-DD'),
  fromSurah: z.number().int().min(1).max(114).optional().nullable(),
  toSurah: z.number().int().min(1).max(114).optional().nullable(),
  juzCount: z.number().int().min(1).max(30).optional().nullable(),
  score: z.number().int().min(0).max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const examUpdateSchema = examSchema.omit({ studentId: true }).partial();

// ============ الشهادات ============

export const certificateSchema = z.object({
  studentId: z.string().min(1, 'الطالب مطلوب'),
  kind: z.enum(['COMPLETION', 'JUZ', 'EXCELLENCE', 'APPRECIATION']),
  title: z.string().max(120).optional().nullable(),
  juzCount: z.number().int().min(1).max(30).optional().nullable(),
  grade: z.enum(['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'NEEDS_WORK']).optional().nullable(),
  examId: z.string().optional().nullable(),
  note: z.string().max(300).optional().nullable(),
});
