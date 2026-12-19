// ═══ اختبار دخاني حيّ لقسم الخطط كاملاً (E2E عبر HTTP على الخادم الجاري) ═══
// التدفق: قالب → إصدار خطط لحلقة → تسجيل تنفيذ → تراجع الحالة → صفحات الطباعة → تنظيف
// التشغيل: bun scripts/smoke-plans.ts   (يتطلب خادمًا يعمل على :3000)
export {}; // وحدة مستقلة حتى لا تتصادم مع smoke-test.ts في النطاق العالمي لـ TypeScript
const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const USER = process.env.SMOKE_USER || 'admin';
const PASS = process.env.SMOKE_PASS || 'Admin#12345';

let cookie = '';
let failures = 0;
let step = 0;

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'x-requested-with': 'XMLHttpRequest',
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = cookieOf(setCookie);
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* HTML أو نص */ }
  return { status: res.status, json, text };
}

function check(label: string, ok: boolean, detail = '') {
  step++;
  const mark = ok ? '✓' : '✗';
  console.log(`${mark} [${step}] ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function cookieOf(setCookie: string | null): string {
  return (setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
}

// ── الدخول ──
const login = await api('POST', '/api/auth/login', { username: USER, password: PASS });
check('دخول المسؤول', login.status === 200, login.json?.user?.name ?? login.json?.error?.message ?? '');

// ── 1) إنشاء قالب خطة ──
const template = await api('POST', '/api/plan-templates', {
  name: `قالب اختبار دخاني ${Date.now()}`,
  description: 'قالب مؤقت للاختبار الدخاني الشامل',
  rows: [
    { title: 'حفظ سورة يس آيات 1-20', kind: 'MEMORIZE', target: 'آيات 1-20', frequency: 'DAILY', required: true },
    { title: 'مراجعة سورة الكهف', kind: 'REVIEW', target: 'السورة كاملة', frequency: 'WEEKLY', required: true },
    { title: 'التراكمي: من البقرة إلى يس', kind: 'CUMULATIVE', target: 'نصف جزء', frequency: 'MONTHLY', required: false },
  ],
  columns: [
    { label: 'التقدير', type: 'TEXT', required: true },
    { label: 'عدد الآيات', type: 'NUMBER', required: false },
  ],
});
check('إنشاء قالب خطة (3 بنود + عمودان)', template.status === 201,
  template.status === 201 ? `id=${template.json.id} بنود=${template.json.rows?.length}` : JSON.stringify(template.json).slice(0, 200));
const templateId = template.json?.id;

// ── التحقق من حدود zod: أكثر من 50 بنداً ──
const tooMany = await api('POST', '/api/plan-templates', {
  name: 'قالب فائض',
  rows: Array.from({ length: 51 }, () => ({ title: 'بند', kind: 'MEMORIZE', frequency: 'DAILY', required: true })),
  columns: [],
});
check('رفض قالب بـ51 بنداً (حد zod 50 → 422)', tooMany.status === 422, `status=${tooMany.status}`);

// ── 2) قائمة الطلاب للعثور على حلقة ──
const students = await api('GET', '/api/students?pageSize=5&includeArchived=0');
check('جلب الطلاب', students.status === 200, `total=${students.json?.total ?? '?'}`);
const student = students.json?.items?.[0];
if (!student) { console.log('✗ لا طلاب للتجربة — شغّل seed-demo أولاً'); process.exit(1); }
const halaqahId = student.halaqah?.id ?? student.halaqahId;

// ── 3) إصدار خطة لطالب واحد ──
const planRes = await api('POST', '/api/student-plans', {
  templateId,
  studentId: student.id,
  startDate: '2026-12-17',
  notes: 'خطة تجريبية للاختبار الدخاني',
});
check('إصدار خطة لطالب واحد', planRes.status === 201,
  planRes.status === 201 ? `created=${planRes.json.createdCount} skipped=${planRes.json.skippedCount} id=${planRes.json.planIds?.[0]}` : JSON.stringify(planRes.json).slice(0, 200));
const planId = planRes.json?.planIds?.[0];

// ── 4) منع الازدواج: إصدار نفس الخطة مرة ثانية ──
const dup = await api('POST', '/api/student-plans', {
  templateId,
  studentId: student.id,
  startDate: '2026-12-18',
});
check('تخطي الطالب ذي الخطة النشطة (لا ازدواج)', dup.status === 201 && dup.json.skippedCount === 1 && dup.json.createdCount === 0,
  `created=${dup.json?.createdCount} skipped=${dup.json?.skippedCount}`);

// ── 5) تفاصيل الخطة ──
const plan = await api('GET', `/api/student-plans/${planId}`);
check('جلب تفاصيل الخطة (الصفوف والأعمدة)', plan.status === 200,
  `rows=${plan.json?.rows?.length} columns=${plan.json?.columns?.length}`);

// ── 6) تسجيل تنفيذ بند مع قيم الأعمدة ──
const rowId = plan.json?.rows?.[0]?.id;
const colId = plan.json?.columns?.[0]?.id;
const colNumId = plan.json?.columns?.[1]?.id;
const entry = await api('POST', `/api/student-plans/${planId}/entries`, {
  rowId,
  date: '2026-12-17',
  note: 'أداء جيد',
  fields: [
    { columnId: colId, value: 'ممتاز' },
    { columnId: colNumId, value: '20' },
  ],
});
check('تسجيل تنفيذ بند بقيم أعمدة', entry.status === 201, entry.status === 201 ? `id=${entry.json.id}` : JSON.stringify(entry.json).slice(0, 200));

// ── 6ب) عمود رقمي بقيمة غير رقمية يُرفض ──
const badNum = await api('POST', `/api/student-plans/${planId}/entries`, {
  rowId,
  date: '2026-12-17',
  fields: [{ columnId: colNumId, value: 'عشرون' }],
});
check('رفض قيمة غير رقمية في عمود NUMBER', badNum.status === 400, `status=${badNum.status}`);

// ── 6ج) بند لا يتبع الخطة (تحقق مسار/جسم) ──
const wrongRow = await api('POST', `/api/student-plans/${planId}/entries`, {
  rowId: 'b0000000-0000-4000-8000-000000000000',
  date: '2026-12-17',
});
check('بند لا يتبع الخطة → 404', wrongRow.status === 404, `status=${wrongRow.status}`);

// ── 7) حالة مكتملة ثم التراجع ──
const done = await api('PATCH', `/api/student-plans/${planId}`, { status: 'COMPLETED' });
check('وسم الخطة مكتملة', done.status === 200 && done.json?.status === 'COMPLETED');
const undone = await api('PATCH', `/api/student-plans/${planId}`, { status: 'ACTIVE' });
check('التراجع إلى نشطة', undone.status === 200 && undone.json?.status === 'ACTIVE');

// ── 8) فلترة القائمة بالحالة ──
const listActive = await api('GET', '/api/student-plans?status=ACTIVE&pageSize=5');
const listWeird = await api('GET', '/api/student-plans?status=WEIRD');
check('فلترة القائمة بالحالة', listActive.status === 200);
check('حالة غير صالحة → 400', listWeird.status === 400, `status=${listWeird.status}`);

// ── 9) صفحات الطباعة (HTML) ──
const printOne = await api('GET', `/print/plan/${planId}`);
const html = printOne.text ?? '';
check('صفحة طباعة الخطة الواحدة', printOne.status === 200 && html.includes('class="sheet"') && html.includes(student.name),
  `status=${printOne.status} sheet=${html.includes('class="sheet"')}`);
const printMany = await api('GET', `/print/plans?halaqahId=${halaqahId ?? ''}`);
check('صفحة توزيع خطط الحلقة', printMany.status === 200, `status=${printMany.status}`);

// ── 10) التنظيف ──
const delEntry = await api('DELETE', `/api/student-plans/${planId}/entries?entryId=${entry.json?.id}`);
check('حذف تسجيل التنفيذ', delEntry.status === 200, `status=${delEntry.status}`);
const delPlan = await api('DELETE', `/api/student-plans/${planId}`);
check('حذف الخطة', delPlan.status === 200, `status=${delPlan.status}`);
const delTemplate = await api('DELETE', `/api/plan-templates/${templateId}`);
check('حذف القالب', delTemplate.status === 200, `status=${delTemplate.status}`);

console.log(`\n${failures === 0 ? '✓ نجح الاختبار الدخاني كاملاً' : `✗ فشل ${failures} خطوة`} — ${step} خطوة`);
process.exit(failures === 0 ? 0 : 1);
