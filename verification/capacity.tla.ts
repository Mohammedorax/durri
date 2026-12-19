// نموذج TLA-ts (بعد الإصلاح): سعة الحلقة — تسجيلان متزامنان يتسلسلان بقفل pg_advisory_xact_lock داخل المعاملة.
// المراجع: halaqat.ts (enrollStudents/updateHalaqah) و people.ts (createStudent/transferStudent).
// الحدود: حلقة واحدة بسعة 2، طالبان محتملان A/B، مرحلة قفل لكل طالب.
let students: 0 | 1 | 2 = 0;
let lock: 'free' | 'A' | 'B' = 'free';
let stageA: 'idle' | 'locked' = 'idle';
let stageB: 'idle' | 'locked' = 'idle';

// بدء المعاملة وأخذ قفل الحلقة
export const beginA = () => {
  if (lock !== 'free' || stageA !== 'idle') return;
  lock = 'A';
  stageA = 'locked';
};
// فحص السعة + الكتابة + الالتزام (تحرير القفل) — الرفض يحرر القفل بلا إضافة
export const commitA = () => {
  if (lock !== 'A' || stageA !== 'locked') return;
  if (students < 2) students += 1;
  lock = 'free';
  stageA = 'idle';
};
export const beginB = () => {
  if (lock !== 'free' || stageB !== 'idle') return;
  lock = 'B';
  stageB = 'locked';
};
export const commitB = () => {
  if (lock !== 'B' || stageB !== 'locked') return;
  if (students < 2) students += 1;
  lock = 'free';
  stageB = 'idle';
};

// الثابت: عدد الطلاب المسجلين لا يتجاوز السعة أبداً
export const withinCapacity = () => students <= 2;
