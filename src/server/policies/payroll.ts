// سياسات رواتب المعلمين — دوال نقية تحكم انتقالات الحالة وتُستورد في وحدة الرواتب ونماذج التحقق
export type PayrollState = 'PENDING' | 'PAID';

/** هل يُسمح بكتابة مبالغ على السطر في حالته الحالية؟ المعتمد لا يُمسّ إلا بخطوة إرجاع صريحة إلى PENDING */
export function payrollAmountsEditable(current: PayrollState, next?: PayrollState): boolean {
  return current !== 'PAID' || next === 'PENDING';
}

/** هل يُسمح بانتقال الحالة عبر مسار التحديث العام؟ الاعتماد (PAID) حصري لمسار الصرف markPaid */
export function payrollUpdateAllowsStatus(input: PayrollState | undefined): boolean {
  return input === undefined || input === 'PENDING';
}
