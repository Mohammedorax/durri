// نموذج TLA-ts (بعد الإصلاح): خطة نشطة واحدة لكل (طالب، قالب) — إنشاءان متزامنان يتسلسلان بقفل المعاملة
// ويُعزَّز بفهرس فريد جزئي في قاعدة البيانات (migration 20261219090000_student_plan_active_unique).
// المراجع: student-plans.ts (createPlansFromTemplate).
// الحدود: زوج (طالب، قالب) واحد، طالبا طلب A/B، عدّاد الخطط النشطة.
let active: 0 | 1 | 2 = 0;
let lock: 'free' | 'A' | 'B' = 'free';
let stageA: 'idle' | 'locked' = 'idle';
let stageB: 'idle' | 'locked' = 'idle';

export const beginA = () => {
  if (lock !== 'free' || stageA !== 'idle') return;
  lock = 'A';
  stageA = 'locked';
};
export const createA = () => {
  if (lock !== 'A' || stageA !== 'locked') return;
  if (active === 0) active = 1;
  lock = 'free';
  stageA = 'idle';
};
export const beginB = () => {
  if (lock !== 'free' || stageB !== 'idle') return;
  lock = 'B';
  stageB = 'locked';
};
export const createB = () => {
  if (lock !== 'B' || stageB !== 'locked') return;
  if (active === 0) active = 1;
  lock = 'free';
  stageB = 'idle';
};

// الثابت: لا توجد خطتان نشطتان لنفس الطالب والقالب
export const atMostOneActivePlan = () => active <= 1;
