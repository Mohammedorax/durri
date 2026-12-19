// تواريخ الواجهة بتوقيت المتصفح: إلىISOString().slice(0,10) تنزاح يوماً كلما كان UTC في اليوم التالي

const pad = (n: number) => String(n).padStart(2, '0');

function isValid(d: Date): boolean {
  return !Number.isNaN(d.getTime());
}

/** يوم بتوقيت المتصفح بصيغة YYYY-MM-DD */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** قيمة حقل datetime-local (YYYY-MM-DDTHH:mm) من لحظة ISO — بتوقيت المتصفح */
export function toLocalInput(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (!isValid(d)) return '';
  return `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** قيمة datetime-local → لحظة ISO بمنطقة صريحة (الخادم يقبل وقتاً بمنطقة زمنية فقط) */
export function fromLocalInput(v: string): string {
  if (!v) return '';
  const d = new Date(v);
  return isValid(d) ? d.toISOString() : '';
}

/** بداية اليوم المحلي (00:00 بتوقيت المتصفح) → ISO */
export function startOfDayLocal(day: string): string | null {
  if (!day) return null;
  const d = new Date(`${day}T00:00:00`);
  return isValid(d) ? d.toISOString() : null;
}

/** نهاية اليوم المحلي (23:59:59.999) → ISO — للفترات الحصرية إلى "اليوم" */
export function endOfDayLocal(day: string): string | null {
  if (!day) return null;
  const d = new Date(`${day}T23:59:59.999`);
  return isValid(d) ? d.toISOString() : null;
}

/** إضافة أيام إلى يوم YYYY-MM-DD دون الدوران عبر UTC */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00`);
  if (!isValid(d)) return day;
  d.setDate(d.getDate() + n);
  return localDay(d);
}
