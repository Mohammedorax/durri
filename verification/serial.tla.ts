// نموذج TLA-ts: الترقيم التسلسلي للشهادات — مُصدِران متزامنان (A/B) يتسابقان على قفل المعاملة (certificates.ts / policies/serial.ts).
// القفل pg_advisory_xact_lock يُمسك داخل معاملة الإصدار ويُحرَّر عند الالتزام؛ الإلغاء لا يحرّر الرقم ولا يغيّر آخر رقم.
// الحدود: سنة واحدة (2026)، مُصدِران، 3 إصدارات كحد أقصى، إلغاء واحد لآخر شهادة صادرة.
import { nextCertificateSerial } from '../src/server/policies/serial.ts';

let issued: string[] = [];
let cancelled: string[] = [];
let lock: 'free' | 'A' | 'B' = 'free';
let phaseA: 'idle' | 'locked' = 'idle';
let phaseB: 'idle' | 'locked' = 'idle';

const lastOf = (xs: string[]): string => (xs.length ? xs[xs.length - 1] : '');

// ── إصدار A: بدء المعاملة + القفل الاستشاري، ثم القراءة والكتابة والالتزام (تحرير القفل) ──
export const beginA = () => {
  if (lock !== 'free' || phaseA !== 'idle' || issued.length >= 3) return;
  lock = 'A';
  phaseA = 'locked';
};
export const issueA = () => {
  if (lock !== 'A' || phaseA !== 'locked') return;
  const serial = nextCertificateSerial(2026, lastOf(issued));
  issued = [...issued, serial];
  lock = 'free';
  phaseA = 'idle';
};

// ── إصدار B: المسار نفسه؛ لا يبدأ ما دام القفل محجوزاً ──
export const beginB = () => {
  if (lock !== 'free' || phaseB !== 'idle' || issued.length >= 3) return;
  lock = 'B';
  phaseB = 'locked';
};
export const issueB = () => {
  if (lock !== 'B' || phaseB !== 'locked') return;
  const serial = nextCertificateSerial(2026, lastOf(issued));
  issued = [...issued, serial];
  lock = 'free';
  phaseB = 'idle';
};

// ── إلغاء شهادة: وسم cancelledAt فقط — يبقى الرقم في السجل ولا يُعاد استخدامه ──
export const cancelLatest = () => {
  if (issued.length === 0 || cancelled.length >= 1) return;
  cancelled = [...cancelled, lastOf(issued)];
};

// ── الثوابت ──
// لا رقم تسلسلي مكرر في كل ما صدر (بما فيه الملغى — يبقى في issued فلا يُعاد إصداره)
export const serialsUnique = () => new Set(issued).size === issued.length;
// لا يتجاوز عدد الإصدارات الحد المفحوص
export const issuedWithinBound = () => issued.length <= 3;
// الإلغاء لا يمسّ سجل الإصدار (الرقم الملغى يبقى محسوباً)
export const cancelKeepsHistory = () => cancelled.length <= 1 && issued.length >= cancelled.length;
