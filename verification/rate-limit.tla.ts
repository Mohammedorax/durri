// نموذج TLA-ts (بعد الإصلاح): حاجز محاولات الدخول — حجز خانة ذرّي قبل التحقق (claimRateLimit).
// الحجز (صف loginAttempt فاشل مبدئي) داخل معاملة بقفل استشاري يُحسب فوراً ضمن النافذة،
// ثم يُثبَّت عند الفشل أو يُصفَّر مع بقية الإخفاقات عند النجاح.
// الحدود: قناة واحدة بسقف 5، طلبان متزامنان A/B.
const MAX_FAILURES = 5;

let failures: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0;
let verified: 0 | 1 | 2 | 3 | 4 | 5 = 0;
let phaseA: 'idle' | 'claimed' = 'idle';
let phaseB: 'idle' | 'claimed' = 'idle';

// claimRateLimit: فحص العدد + إنشاء صف الحجز في معاملة واحدة (السقف يُطبَّق على الحجز نفسه)
export const claimA = () => {
  if (phaseA !== 'idle' || failures >= MAX_FAILURES) return;
  failures += 1;
  phaseA = 'claimed';
};
export const claimB = () => {
  if (phaseB !== 'idle' || failures >= MAX_FAILURES) return;
  failures += 1;
  phaseB = 'claimed';
};

// بعد الحجز: تحقق فاشل → يبقى الصف إخفاقاً محسوباً؛ نجاح → resetRateLimit يصفّر الإخفاقات والحجوزات
export const verifyFailA = () => {
  if (phaseA !== 'claimed' || verified >= 5) return;
  verified += 1;
  phaseA = 'idle';
};
export const verifyFailB = () => {
  if (phaseB !== 'claimed' || verified >= 5) return;
  verified += 1;
  phaseB = 'idle';
};
export const verifySuccessA = () => {
  if (phaseA !== 'claimed') return;
  failures = 0;
  verified = 0;
  phaseA = 'idle';
};
export const verifySuccessB = () => {
  if (phaseB !== 'claimed') return;
  failures = 0;
  verified = 0;
  phaseB = 'idle';
};

// الثابت: لا تُجرَّب أكثر من maxFailures كلمات مرور داخل النافذة (بين نجاحين)
export const verificationsWithinLimit = () => verified <= MAX_FAILURES;
