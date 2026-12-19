// نموذج TLA-ts (بعد الإصلاح): دورة رواتب المعلمين.
// الكتابات (upsert/update) أصبحت مشروطة ذرّياً بالحالة، ومسار التحديث العام لا يرفع الحالة إلى PAID.
// frozenBase متغير شبحي يسجّل المبلغ لحظة الاعتماد لفحص ثبات المبالغ بعد الصرف.
import { payrollAmountsEditable, payrollUpdateAllowsStatus } from '../src/server/policies/payroll.ts';

let status: 'PENDING' | 'PAID' = 'PENDING';
let base: 0 | 1 = 0;
let paidAt: boolean = false;
let frozenBase: 0 | 1 = 0;
let phaseUpsert: 'idle' | 'read' = 'idle';
let phaseUpdate: 'idle' | 'read' = 'idle';
let readStatus: 'PENDING' | 'PAID' = 'PENDING';

// ── POST /api/payroll (upsertPayroll): قراءة ثم updateMany حيث status != PAID ──
export const upsertRead = () => {
  if (phaseUpsert !== 'idle' || status === 'PAID') return;
  phaseUpsert = 'read';
};
export const upsertWrite = (amount: 0 | 1) => {
  // الكتابة الشرطية تفشل (count=0 → 403) إن صُرف السطر بعد القراءة
  if (phaseUpsert !== 'read' || status === 'PAID') return;
  base = amount;
  phaseUpsert = 'idle';
};

// ── PATCH /api/payroll/{id} (updatePayroll): قراءة الحالة ثم updateMany حيث status = المقروء ──
export const updateReadAmount = () => {
  if (phaseUpdate !== 'idle' || !payrollAmountsEditable(status, undefined)) return;
  readStatus = status;
  phaseUpdate = 'read';
};
export const updateWriteAmount = (amount: 0 | 1) => {
  // تغيّر الحالة منذ القراءة (مثلاً markPaid) يُفشل الشرط ولا يُكتب على سطر معتمد
  if (phaseUpdate !== 'read' || status !== readStatus) return;
  base = amount;
  phaseUpdate = 'idle';
};
// رفع الحالة عبر مسار التحديث ممنوع بالسياسة (payrollUpdateAllowsStatus) وبالمخطط
export const updateSetsPaidDirect = () => {
  if (status !== 'PENDING' || !payrollUpdateAllowsStatus('PAID')) return;
  status = 'PAID';
  frozenBase = base;
};

// ── POST /api/payroll/{id}/pay (markPaid): updateMany ذرّي مشروط بـ status != PAID ──
export const markPaid = () => {
  if (status === 'PAID') return;
  status = 'PAID';
  paidAt = true;
  frozenBase = base;
};

// ── PATCH مع status=PENDING: إرجاع المعتمد إلى مستحق مع تصفير بيانات الصرف ──
export const revertToPending = () => {
  if (status !== 'PAID') return;
  status = 'PENDING';
  paidAt = false;
  frozenBase = base;
};

// ── الثوابت ──
// لا سطر معتمد الصرف بلا طابع صرف
export const paidRequiresReceipt = () => status !== 'PAID' || paidAt;
// مبالغ السطر المعتمد لا تتغير إلا بعد إرجاعه إلى PENDING
export const paidAmountsImmutable = () => status !== 'PAID' || base === frozenBase;
