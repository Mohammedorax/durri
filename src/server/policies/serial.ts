// سياسة الترقيم التسلسلي للشهادات — دالة نقية تُستورد في وحدة الشهادات ونماذج التحقق
export const CERTIFICATE_SERIAL_LOCK_ID = 7_265_641;

/** الرقم التسلسلي التالي بصيغة CT-YYYY-NNNNN من آخر رقم مخزَّن للسنة (أعلى رقم + 1، ولا يُعاد استخدام أي رقم) */
export function nextCertificateSerial(year: number, lastSerial: string | null | undefined): string {
  const prefix = `CT-${year}-`;
  const lastNum = lastSerial ? Number(lastSerial.slice(prefix.length)) : 0;
  return `${prefix}${String((Number.isFinite(lastNum) ? lastNum : 0) + 1).padStart(5, '0')}`;
}
