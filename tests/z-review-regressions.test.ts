// اختبارات انحدار المراجعة الشاملة: سلوكيات أُصلحت خلال المراجعة ويجب ألا تُكسر لاحقاً
// يتطلب خادماً عاملاً على :3000 (SMOKE_BASE لتغييره) — نفس اصطلاحات tests/role-sweep.test.ts
// البادئة z تجعل الملف آخر ملف بالترتيب: اختبار الجسم الضخم يتفاعل مع اتصال bun الدائم
// (الخادم يستهلك الجسم كاملاً قبل الرفض، والبادئة دفاع إضافي للعميل القديم في bun)
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let mosqueAId = '';
let mosqueBId = '';
let teacherId = '';
let halaqahAId = '';
let studentAId = '';
let studentBId = '';
let examAId = '';
let certToCancelId = '';
let serialOfCancelled = '';
let importJobId = '';
let guardianId = '';

async function api(method: string, path: string, body?: unknown, cookie = '') {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get('set-cookie');
  let data: unknown = null;
  try { data = await res.json(); } catch { /* لا جسم */ }
  return { status: res.status, data, setCookie };
}

function cookieOf(setCookie: string | null | undefined): string {
  return (setCookie ?? '').match(/qh_[a-z_]+session=[^;]+/)?.[0] ?? '';
}

function data<T>(r: { data: unknown }): T {
  return r.data as T;
}

const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const admin = await api('POST', '/api/auth/login', {
    username: process.env.SMOKE_ADMIN_USER || 'admin', password: process.env.SMOKE_ADMIN_PASS || 'Admin#12345',
  });
  expect(admin.status).toBe(200);
  adminCookie = cookieOf(admin.setCookie);
  expect(adminCookie).not.toBe('');

  const c = await api('POST', '/api/complexes', { name: `مجمع انحدار ${stamp}`, code: `RG-${stamp}` }, adminCookie);
  expect(c.status).toBe(201);
  const complexId = data<{ id: string }>(c).id;
  const mA = await api('POST', '/api/mosques', { complexId, name: `مسجد انحدار أ ${stamp}` }, adminCookie);
  expect(mA.status).toBe(201);
  mosqueAId = data<{ id: string }>(mA).id;
  const mB = await api('POST', '/api/mosques', { complexId, name: `مسجد انحدار ب ${stamp}` }, adminCookie);
  expect(mB.status).toBe(201);
  mosqueBId = data<{ id: string }>(mB).id;

  const t1 = await api('POST', '/api/teachers', { name: `معلم انحدار ${stamp}`, username: `rgt_${stamp}`, password: 'Teacher#T1', mosqueId: mosqueAId }, adminCookie);
  expect(t1.status).toBe(201);
  teacherId = data<{ teacherId?: string; id?: string }>(t1).teacherId ?? data<{ id: string }>(t1).id;

  const h1 = await api('POST', '/api/halaqat', { mosqueId: mosqueAId, name: `حلقة انحدار أ ${stamp}`, teacherId }, adminCookie);
  expect(h1.status).toBe(201);
  halaqahAId = data<{ id: string }>(h1).id;

  const s1 = await api('POST', '/api/students', { name: `طالب انحدار أ ${stamp}`, mosqueId: mosqueAId, halaqahId: halaqahAId }, adminCookie);
  expect(s1.status).toBe(201);
  studentAId = data<{ id: string }>(s1).id;
  const s2 = await api('POST', '/api/students', { name: `طالب انحدار ب ${stamp}`, mosqueId: mosqueAId, halaqahId: halaqahAId }, adminCookie);
  expect(s2.status).toBe(201);
  studentBId = data<{ id: string }>(s2).id;

  const e1 = await api('POST', '/api/exams', { studentId: studentAId, halaqahId: halaqahAId, kind: 'MONTHLY', date: today }, adminCookie);
  expect(e1.status).toBe(201);
  examAId = data<{ id: string }>(e1).id;
});

describe('الشهادات — التسلسل والإلغاء الناعم', () => {
  test('إصدار متزامن: 3 شهادات بنجاح بأرقام متمايزة (قفل الاستشاري)', async () => {
    const results = await Promise.all([1, 2, 3].map(() =>
      api('POST', '/api/certificates', { studentId: studentAId, kind: 'APPRECIATION' }, adminCookie)));
    for (const r of results) expect(r.status).toBe(201);
    const serials = results.map((r) => data<{ serial: string }>(r).serial);
    expect(new Set(serials).size).toBe(3);
    certToCancelId = data<{ id: string }>(results[0]).id;
    serialOfCancelled = serials[0];
  });

  test('إلغاء ناعم: مستبعد من القائمة الافتراضية، ظاهر بـcancelled=1، ولا يُعاد إلغاؤه ولا يُعاد رقمه', async () => {
    const cancel = await api('DELETE', `/api/certificates/${certToCancelId}`, undefined, adminCookie);
    expect(cancel.status).toBe(200);

    const list = await api('GET', `/api/certificates?studentId=${studentAId}`, undefined, adminCookie);
    expect(data<{ items: { id: string }[] }>(list).items.some((x) => x.id === certToCancelId)).toBe(false);
    const listAll = await api('GET', `/api/certificates?studentId=${studentAId}&cancelled=1`, undefined, adminCookie);
    expect(data<{ items: { id: string; cancelledAt: string | null }[] }>(listAll).items.some((x) => x.id === certToCancelId && x.cancelledAt)).toBe(true);

    const again = await api('DELETE', `/api/certificates/${certToCancelId}`, undefined, adminCookie);
    expect(again.status).toBe(400);

    const fresh = await api('POST', '/api/certificates', { studentId: studentAId, kind: 'APPRECIATION' }, adminCookie);
    expect(fresh.status).toBe(201);
    expect(data<{ serial: string }>(fresh).serial).not.toBe(serialOfCancelled);
  });

  test('examId مرجعي لطالب آخر → 400', async () => {
    const r = await api('POST', '/api/certificates', { studentId: studentBId, kind: 'JUZ', examId: examAId }, adminCookie);
    expect(r.status).toBe(400);
  });
});

describe('الأنشطة — نطاق الإنشاء والتحقق الزمني والمشاركون', () => {
  test('نشاط بلا مسجد ولا مجمع لمدير عام → 400', async () => {
    const r = await api('POST', '/api/activities', { title: `نشاط يتيم ${stamp}`, type: 'EVENT', startsAt: '2027-03-01T08:00:00.000Z' }, adminCookie);
    expect(r.status).toBe(400);
  });

  test('وقت بلا منطقة زمنية → 422 لا 500', async () => {
    const r = await api('POST', '/api/activities', { title: `نشاط بلا منطقة ${stamp}`, type: 'EVENT', mosqueId: mosqueAId, startsAt: '2027-03-01T08:00:00' }, adminCookie);
    expect(r.status).toBe(422);
  });

  test('مشاركون: الإفراغ المدمّر بلا clear يُرفض، ومع clear=true يمرّ', async () => {
    const act = await api('POST', '/api/activities', { title: `نشاط مشاركون ${stamp}`, type: 'ACTIVITY', mosqueId: mosqueAId, startsAt: '2027-03-02T08:00:00.000Z' }, adminCookie);
    expect(act.status).toBe(201);
    const id = data<{ id: string }>(act).id;
    // أضف مشاركاً أولاً: الخطر المفحوص هو مسح نتائج موجودة بطلب بلا مشاركين
    const add = await api('PUT', `/api/activities/${id}/manage`, { entries: [{ studentId: studentAId }] }, adminCookie);
    expect(add.status).toBe(200);
    const empty = await api('PUT', `/api/activities/${id}/manage`, { entries: [] }, adminCookie);
    expect(empty.status).toBe(400);
    const clear = await api('PUT', `/api/activities/${id}/manage`, { entries: [], clear: true }, adminCookie);
    expect(clear.status).toBe(200);
  });
});

describe('الاستيراد — خصوصية المعاينة وعدم التكرار وحد الحجم', () => {
  test('المعاينة لا تكشف كلمة المرور نصاً', async () => {
    const csv = `name,username,password,mosqueId\nطالب استيراد ${stamp},rgimp_${stamp},SecretPass9,${mosqueAId}`;
    const r = await api('POST', '/api/import', { entity: 'students', csv }, adminCookie);
    expect(r.status).toBe(200);
    importJobId = data<{ jobId?: string; job?: { id?: string } }>(r).jobId ?? data<{ job?: { id?: string } }>(r).job?.id ?? '';
    expect(importJobId).not.toBe('');
    expect(JSON.stringify(r.data)).not.toContain('SecretPass9');
  });

  test('تنفيذ الاستيراد مرتين → الثانية 400', async () => {
    const c1 = await api('POST', '/api/import?action=commit', { jobId: importJobId }, adminCookie);
    expect(c1.status).toBe(200);
    const c2 = await api('POST', '/api/import?action=commit', { jobId: importJobId }, adminCookie);
    expect(c2.status).toBe(400);
  });
});

describe('الرواتب — الذرّية', () => {
  test('الصرف المزدوج → الثانية 403، وتعديل مبالغ معتمد → 403', async () => {
    const up = await api('POST', '/api/payroll', { teacherId, year: 2026, month: 11, baseAmount: 2500 }, adminCookie);
    expect([200, 201]).toContain(up.status);
    const id = data<{ id: string }>(up).id;
    const p1 = await api('POST', `/api/payroll/${id}/pay`, { paidMethod: 'نقدي' }, adminCookie);
    expect(p1.status).toBe(200);
    expect(data<{ paidAt: string | null }>(p1).paidAt).toBeTruthy();
    const p2 = await api('POST', `/api/payroll/${id}/pay`, { paidMethod: 'نقدي' }, adminCookie);
    expect(p2.status).toBe(403);
    const edit = await api('PATCH', `/api/payroll/${id}`, { baseAmount: 999 }, adminCookie);
    expect(edit.status).toBe(403);
  });
});

describe('أولياء الأمور — التعديل', () => {
  test('PATCH /api/guardians/{id} يعدّل الاسم والجوال', async () => {
    const g = await api('POST', '/api/guardians', {
      name: `ولي انحدار ${stamp}`, username: `rgg_${stamp}`, password: 'Guardian#123',
      phone: '0555000000', studentId: studentAId, relation: 'أب',
    }, adminCookie);
    expect(g.status).toBe(201);
    guardianId = data<{ guardianId?: string; id?: string }>(g).guardianId ?? data<{ id?: string }>(g).id ?? '';
    expect(guardianId).not.toBe('');
    const patch = await api('PATCH', `/api/guardians/${guardianId}`, { name: `ولي انحدار معدل ${stamp}`, phone: '0555111111' }, adminCookie);
    expect(patch.status).toBe(200);
    expect(data<{ name: string }>(patch).name).toBe(`ولي انحدار معدل ${stamp}`);
  });
});

describe('المستخدمون — الأرشفة والاسترجاع وكلمة المرور', () => {
  test('حساب مؤرشف لا يدخل، الاسترجاع يعيده، وكلمة المرور المؤقتة تعمل للدخول', async () => {
    const uname = `rgu_${stamp}`;
    const u = await api('POST', '/api/users', { username: uname, name: `مشرف انحدار ${stamp}`, password: 'Super#12345', role: 'MOSQUE_SUPERVISOR', mosqueId: mosqueBId }, adminCookie);
    expect(u.status).toBe(201);
    const uid = data<{ id: string }>(u).id;

    const arch = await api('POST', `/api/users/${uid}/archive`, {}, adminCookie);
    expect(arch.status).toBe(200);
    const loginArchived = await api('POST', '/api/auth/login', { username: uname, password: 'Super#12345' });
    // الرفض هو المهم (401 أو 403 برسالة الحالة) — المهم ألا يُنشأ إذن دخول لحساب مؤرشف
    expect([401, 403]).toContain(loginArchived.status);

    const restore = await api('POST', `/api/users/${uid}/restore`, {}, adminCookie);
    expect(restore.status).toBe(200);

    const reset = await api('POST', `/api/users/${uid}/password`, {}, adminCookie);
    expect(reset.status).toBe(200);
    const temp = data<{ temporary: boolean; password: string }>(reset);
    expect(temp.temporary).toBe(true);
    expect(temp.password.length).toBeGreaterThanOrEqual(8);
    const login2 = await api('POST', '/api/auth/login', { username: uname, password: temp.password });
    expect(login2.status).toBe(200);
  });
});

describe('بوابة ولي الأمر — بطلان الجلسة عند أرشفة الطالب', () => {
  test('جلسة حية تصبح 401 بعد أرشفة الطالب', async () => {
    const tok = await api('POST', '/api/tokens', { studentId: studentBId }, adminCookie);
    expect(tok.status).toBe(201);
    const rawToken = data<{ token: string }>(tok).token;

    const login = await api('POST', '/api/portal', { token: rawToken });
    expect(login.status).toBe(200);
    const portalCookie = cookieOf(login.setCookie);
    expect(portalCookie).not.toBe('');

    const over1 = await api('GET', '/api/portal?action=overview', undefined, portalCookie);
    expect(over1.status).toBe(200);

    const arch = await api('POST', `/api/students/${studentBId}/archive`, { archive: true }, adminCookie);
    expect(arch.status).toBe(200);

    const over2 = await api('GET', '/api/portal?action=overview', undefined, portalCookie);
    expect(over2.status).toBe(401);
  });
});

describe('المعلمون — فلتر المسجد', () => {
  test('mosqueId يستبعد معلمي مسجد آخر ويستبقي من له حلقة فيه', async () => {
    const inA = await api('GET', `/api/teachers?mosqueId=${mosqueAId}&pageSize=100`, undefined, adminCookie);
    expect(data<{ items: { id: string }[] }>(inA).items.some((t) => t.id === teacherId)).toBe(true);
    const inB = await api('GET', `/api/teachers?mosqueId=${mosqueBId}&pageSize=100`, undefined, adminCookie);
    expect(data<{ items: { id: string }[] }>(inB).items.some((t) => t.id === teacherId)).toBe(false);
  });
});

describe('الجلسات — أرشفة واسترجاع', () => {
  test('أرشفة تخرجها من القائمة النشطة، والاسترجاع يعيدها، والاسترجاع المزدوج 400', async () => {
    const s = await api('POST', '/api/sessions', { studentId: studentAId, halaqahId: halaqahAId, date: today, type: 'REVIEW' }, adminCookie);
    expect(s.status).toBe(201);
    const sid = data<{ id: string }>(s).id;

    const arch = await api('POST', `/api/sessions/${sid}/archive`, {}, adminCookie);
    expect(arch.status).toBe(200);
    const active = await api('GET', `/api/sessions?halaqahId=${halaqahAId}&pageSize=100`, undefined, adminCookie);
    expect(data<{ items: { id: string }[] }>(active).items.some((x) => x.id === sid)).toBe(false);
    const withArchived = await api('GET', `/api/sessions?halaqahId=${halaqahAId}&archived=1&pageSize=100`, undefined, adminCookie);
    expect(data<{ items: { id: string; archivedAt: string | null }[] }>(withArchived).items.some((x) => x.id === sid && x.archivedAt)).toBe(true);

    const restore = await api('POST', `/api/sessions/${sid}/archive`, { archive: false }, adminCookie);
    expect(restore.status).toBe(200);
    const active2 = await api('GET', `/api/sessions?halaqahId=${halaqahAId}&pageSize=100`, undefined, adminCookie);
    expect(data<{ items: { id: string }[] }>(active2).items.some((x) => x.id === sid)).toBe(true);
    const restoreAgain = await api('POST', `/api/sessions/${sid}/archive`, { archive: false }, adminCookie);
    expect(restoreAgain.status).toBe(400);
  });
});

describe('الخطط — التراجع عن الإنجاز', () => {
  test('إنجاز ثم تراجع: الحالة تعود قيد التنفيذ ويُمسح وقت الإتمام', async () => {
    const p = await api('POST', '/api/plans', { studentId: studentAId, kind: 'MEMORIZE', surahNumber: 1 }, adminCookie);
    expect(p.status).toBe(201);
    const pid = data<{ id: string }>(p).id;
    const done = await api('PATCH', `/api/plans?id=${pid}`, { status: 'DONE' }, adminCookie);
    expect(done.status).toBe(200);
    expect(data<{ completedAt: string | null }>(done).completedAt).toBeTruthy();
    const back = await api('PATCH', `/api/plans?id=${pid}`, { status: 'IN_PROGRESS' }, adminCookie);
    expect(back.status).toBe(200);
    const after = data<{ status: string; completedAt: string | null }>(back);
    expect(after.status).toBe('IN_PROGRESS');
    expect(after.completedAt).toBeNull();
  });
});

describe('المستويات — الإيقاف والارتباط', () => {
  test('إيقاف مستوى مرتبط بطلاب → 400', async () => {
    const lv = await api('POST', '/api/levels', { name: `مستوى انحدار ${stamp}` }, adminCookie);
    expect(lv.status).toBe(201);
    const levelId = data<{ id: string }>(lv).id;
    const upd = await api('PATCH', `/api/students/${studentAId}`, { levelId }, adminCookie);
    expect(upd.status).toBe(200);
    const arch = await api('POST', `/api/levels/${levelId}/archive`, {}, adminCookie);
    expect(arch.status).toBe(400);
  });
});

describe('الفرز الخادمي على القوائم', () => {
  test('مفتاح غير مسموح → 400، والمفاتيح المسموحة → 200', async () => {
    const bad = await api('GET', '/api/exams?sort=hacked&order=asc', undefined, adminCookie);
    expect(bad.status).toBe(400);
    const exams = await api('GET', '/api/exams?sort=date&order=asc&pageSize=5', undefined, adminCookie);
    expect(exams.status).toBe(200);
    const certs = await api('GET', '/api/certificates?sort=issuedAt&order=desc&pageSize=5', undefined, adminCookie);
    expect(certs.status).toBe(200);
    const guar = await api('GET', '/api/guardians?sort=name&order=desc&pageSize=5', undefined, adminCookie);
    expect(guar.status).toBe(200);
    const acts = await api('GET', '/api/activities?sort=title&order=asc&pageSize=5', undefined, adminCookie);
    expect(acts.status).toBe(200);
    const sess = await api('GET', `/api/sessions?sort=date&order=asc&halaqahId=${halaqahAId}&pageSize=5`, undefined, adminCookie);
    expect(sess.status).toBe(200);
  });
});

describe('قسم الخطط: القوالب وخطط الطلاب', () => {
  test('قالب كامل → خطة لطالب بصورة ثابتة → تسجيل تنفيذ بقيم الأعمدة', async () => {
    const tpl = await api('POST', '/api/plan-templates', {
      name: `قالب انحدار ${stamp}`,
      rows: [
        { title: 'حفظ 5 أوجه', kind: 'MEMORIZE', target: '5 أوجه يومياً', frequency: 'DAILY', required: true },
        { title: 'مراجعة جزء عم', kind: 'REVIEW', target: 'جزء أسبوعياً', frequency: 'WEEKLY', required: true },
        { title: 'تراكمي من المسبق', kind: 'CUMULATIVE', target: null, frequency: 'MONTHLY', required: false },
      ],
      columns: [
        { label: 'المقدار المنجز', type: 'NUMBER', required: true },
        { label: 'تقييم المعلم', type: 'TEXT', required: false },
      ],
    }, adminCookie);
    expect(tpl.status).toBe(201);
    const templateId = (tpl.data as { id: string }).id;

    // التحقق: قالب بلا صفوف يُرفض، ونوع بند غير معروف يُرفض — أخطاء zod → 422 باصطلاح المنصة
    const empty = await api('POST', '/api/plan-templates', { name: 'فارغ', rows: [], columns: [] }, adminCookie);
    expect(empty.status).toBe(422);
    const weirdKind = await api('POST', '/api/plan-templates', { name: 'غريب', rows: [{ title: 'بند', kind: 'WEIRD', frequency: 'DAILY', required: true }] }, adminCookie);
    expect(weirdKind.status).toBe(422);

    // طالب جديد في حلقة المسح ثم إصدار خطة له من القالب
    const st = await api('POST', '/api/students', { name: `طالب خطة ${stamp}`, mosqueId: mosqueAId, halaqahId: halaqahAId }, adminCookie);
    expect(st.status).toBe(201);
    const studentId = (st.data as { id: string }).id;

    const made = await api('POST', '/api/student-plans', { templateId, studentId, startDate: '2026-12-20' }, adminCookie);
    expect(made.status).toBe(201);
    const result = made.data as { createdCount: number; skippedCount: number };
    expect(result.createdCount).toBe(1);
    expect(result.skippedCount).toBe(0);
    // إعادة الإصدار لنفس الطالب → تخطٍّ بلا ازدواج
    const again = await api('POST', '/api/student-plans', { templateId, studentId, startDate: '2026-12-20' }, adminCookie);
    expect((again.data as { createdCount: number }).createdCount).toBe(0);
    expect((again.data as { skippedCount: number }).skippedCount).toBe(1);

    const list = await api('GET', `/api/student-plans?studentId=${studentId}`, undefined, adminCookie);
    expect(list.status).toBe(200);
    const planId = (list.data as { items: { id: string }[] }).items[0].id;

    // الصورة الثابتة: 3 صفوف وعمودان — تعديل القالب بعدها لا يغيّر الخطة
    const detail = await api('GET', `/api/student-plans/${planId}`, undefined, adminCookie);
    expect(detail.status).toBe(200);
    const d = detail.data as { rows: { id: string; title: string }[]; columns: { id: string; label: string; type: string }[] };
    expect(d.rows.length).toBe(3);
    expect(d.columns.length).toBe(2);
    expect(d.columns[0].type).toBe('NUMBER');

    const tplUpdate = await api('PATCH', `/api/plan-templates/${templateId}`, {
      name: `قالب انحدار ${stamp} معدل`,
      rows: [{ title: 'بند وحيد بعد التعديل', kind: 'OTHER', frequency: 'ONCE', required: false }],
      columns: [],
    }, adminCookie);
    expect(tplUpdate.status).toBe(200);
    const after = await api('GET', `/api/student-plans/${planId}`, undefined, adminCookie);
    expect((after.data as { rows: unknown[] }).rows.length).toBe(3);

    // تسجيل تنفيذ: قيمة رقمية غير صالحة → 400، عمود لا يتبع الخطة → 400، عمود مطلوب غائب → 400
    const rowId = d.rows[0].id;
    const badNum = await api('POST', `/api/student-plans/${planId}/entries`, { rowId, date: '2026-12-20', fields: [{ columnId: d.columns[0].id, value: 'abc' }] }, adminCookie);
    expect(badNum.status).toBe(400);
    const badCol = await api('POST', `/api/student-plans/${planId}/entries`, { rowId, date: '2026-12-20', fields: [{ columnId: 'no-such-column', value: '1' }] }, adminCookie);
    expect(badCol.status).toBe(400);
    const missingRequired = await api('POST', `/api/student-plans/${planId}/entries`, { rowId, date: '2026-12-20', fields: [] }, adminCookie);
    expect(missingRequired.status).toBe(400);
    const ok = await api('POST', `/api/student-plans/${planId}/entries`, { rowId, date: '2026-12-20', note: 'تنفيذ كامل', fields: [{ columnId: d.columns[0].id, value: '5' }, { columnId: d.columns[1].id, value: 'ممتاز' }] }, adminCookie);
    expect(ok.status).toBe(201);
    const entryId = (ok.data as { id: string }).id;
    const shown = await api('GET', `/api/student-plans/${planId}`, undefined, adminCookie);
    const entries = (shown.data as { rows: { id: string; entries: { id: string }[] }[] }).rows.find((r) => r.id === rowId)?.entries ?? [];
    expect(entries.some((e) => e.id === entryId)).toBe(true);
    // حذف التسجيل
    const del = await api('DELETE', `/api/student-plans/${planId}/entries?entryId=${entryId}`, undefined, adminCookie);
    expect(del.status).toBe(200);

    // إكمال الخطة ثم أرشفة القالب يخفيه من القائمة الافتراضية دون مس الخطط
    const complete = await api('PATCH', `/api/student-plans/${planId}`, { status: 'COMPLETED' }, adminCookie);
    expect(complete.status).toBe(200);
    const tplArchive = await api('PATCH', `/api/plan-templates/${templateId}?archived=1`, undefined, adminCookie);
    expect(tplArchive.status).toBe(200);
    const defaultList = await api('GET', '/api/plan-templates?pageSize=100', undefined, adminCookie);
    expect(((defaultList.data as { items: { id: string }[] }).items.some((t) => t.id === templateId))).toBe(false);
    const fullList = await api('GET', '/api/plan-templates?archived=1&pageSize=100', undefined, adminCookie);
    expect(((fullList.data as { items: { id: string }[] }).items.some((t) => t.id === templateId))).toBe(true);
    // الخطة اكتملت ولا تزال بصورها
    const final = await api('GET', `/api/student-plans/${planId}`, undefined, adminCookie);
    expect((final.data as { status: string; templateName: string }).status).toBe('COMPLETED');
    expect((final.data as { templateName: string }).templateName).toContain('قالب انحدار');
    // حذف الخطة
    const delPlan = await api('DELETE', `/api/student-plans/${planId}`, undefined, adminCookie);
    expect(delPlan.status).toBe(200);
    const gone = await api('GET', `/api/student-plans/${planId}`, undefined, adminCookie);
    expect(gone.status).toBe(404);
  });

  test('إنشاء خطة لحلقة كاملة يصدر خطة لكل طالب نشط داخل النطاق', async () => {
    const tpl = await api('POST', '/api/plan-templates', {
      name: `قالب حلقة ${stamp}`,
      rows: [{ title: 'حفظ يومي', kind: 'MEMORIZE', frequency: 'DAILY', required: true }],
      columns: [],
    }, adminCookie);
    expect(tpl.status).toBe(201);
    const made = await api('POST', '/api/student-plans', { templateId: (tpl.data as { id: string }).id, halaqahId: halaqahAId, startDate: '2026-12-20' }, adminCookie);
    expect(made.status).toBe(201);
    const r = made.data as { createdCount: number };
    expect(r.createdCount).toBeGreaterThan(0);
    // طالب بلا تحديد الطالب/الحلقة → 422 (superRefine)، وكلتيهما معاً → 422
    const none = await api('POST', '/api/student-plans', { templateId: (tpl.data as { id: string }).id, startDate: '2026-12-20' }, adminCookie);
    expect(none.status).toBe(422);
    const both = await api('POST', '/api/student-plans', { templateId: (tpl.data as { id: string }).id, studentId: 'x', halaqahId: halaqahAId, startDate: '2026-12-20' }, adminCookie);
    expect(both.status).toBe(422);
    // قالب مؤرشف لا تُصدر منه خطط
    await api('PATCH', `/api/plan-templates/${(tpl.data as { id: string }).id}?archived=1`, undefined, adminCookie);
    const fromArchived = await api('POST', '/api/student-plans', { templateId: (tpl.data as { id: string }).id, halaqahId: halaqahAId, startDate: '2026-12-20' }, adminCookie);
    expect(fromArchived.status).toBe(404);
  });
});

describe('الهوية الرسمية للطباعة: توحيد المستندات وتجاوز الأقسام', () => {
  /** جلب خام لصفحات الطباعة الخادمية وCSV — يقرأ النص لا JSON */
  async function rawGet(path: string, cookie = ''): Promise<{ status: number; text: string; type: string }> {
    const res = await fetch(BASE + path, { headers: { ...(cookie ? { cookie } : {}) } });
    return { status: res.status, text: await res.text(), type: res.headers.get('content-type') ?? '' };
  }

  test('حفظ هوية الطباعة العامة وتجاوزات الأقسام — والقيم غير الصالحة تُرفض بـ400', async () => {
    const idn = await api('PUT', '/api/settings', { section: 'identity', complexId: null, value: { printFont: 'amiri', printAccent: '#123456' } }, adminCookie);
    expect(idn.status).toBe(200);
    expect((idn.data as { effective?: { printFont?: string } }).effective?.printFont).toBe('amiri');
    const badFont = await api('PUT', '/api/settings', { section: 'identity', complexId: null, value: { printFont: 'weird' } }, adminCookie);
    expect(badFont.status).toBe(400);
    const badAccent = await api('PUT', '/api/settings', { section: 'identity', complexId: null, value: { printAccent: 'green' } }, adminCookie);
    expect(badAccent.status).toBe(400);

    const planCfg = await api('PUT', '/api/settings', { section: 'planPrint', complexId: null, value: { title: 'خطة مركزنا', trackingRows: 12, font: 'hazm', accent: '#0e5a44', signatureLabel: 'المحفظ' } }, adminCookie);
    expect(planCfg.status).toBe(200);
    expect((planCfg.data as { effective?: { title?: string } }).effective?.title).toBe('خطة مركزنا');
    const badRows = await api('PUT', '/api/settings', { section: 'planPrint', complexId: null, value: { trackingRows: 99 } }, adminCookie);
    expect(badRows.status).toBe(400);
    const certCfg = await api('PUT', '/api/settings', { section: 'certificatePrint', complexId: null, value: { showLogo: false, accent: '#b9892f', footerText: 'شهادة رسمية معتمدة' } }, adminCookie);
    expect(certCfg.status).toBe(200);
    // استرجاع الافتراضي لقسم لا يمس بقية الأقسام
    const reset = await api('PUT', '/api/settings?action=reset', { section: 'planPrint', complexId: null }, adminCookie);
    expect(reset.status).toBe(200);
  });

  test('تصدير نتائج الاختبارات CSV: أعمدة ونتائج وسور — والكيان غير المعروف 400', async () => {
    const made = await api('POST', '/api/exams', {
      studentId: studentAId, halaqahId: halaqahAId, kind: 'MONTHLY', date: today, score: 85, fromSurah: 1, toSurah: 2,
    }, adminCookie);
    expect(made.status).toBe(201);

    const csv = await rawGet(`/api/export?entity=exam-results&halaqahId=${halaqahAId}`, adminCookie);
    expect(csv.status).toBe(200);
    expect(csv.type).toContain('text/csv');
    expect(csv.text).toContain('الدرجة');
    expect(csv.text).toContain('النتيجة');
    expect(csv.text).toContain('ناجح');
    // نوع غير صالح في المسار → 400 (لا 500)
    const bad = await rawGet('/api/export?entity=weird', adminCookie);
    expect(bad.status).toBe(400);
  });

  test('صفحات الطباعة الخادمية: الخطة والتوزيع وكشف النتائج — بجلسة وبلا جلسة', async () => {
    // قالب + خطة لطالب جديد ثم طباعتها
    const tpl = await api('POST', '/api/plan-templates', {
      name: `قالب طباعة ${stamp}`,
      rows: [{ title: 'حفظ يومي', kind: 'MEMORIZE', target: 'صفحتان', frequency: 'DAILY', required: true }],
      columns: [{ label: 'المقدار المنجز', type: 'NUMBER', required: false }],
    }, adminCookie);
    expect(tpl.status).toBe(201);
    const st = await api('POST', '/api/students', { name: `طالب طباعة ${stamp}`, mosqueId: mosqueAId, halaqahId: halaqahAId }, adminCookie);
    expect(st.status).toBe(201);
    const planMade = await api('POST', '/api/student-plans', { templateId: (tpl.data as { id: string }).id, studentId: (st.data as { id: string }).id, startDate: today }, adminCookie);
    expect(planMade.status).toBe(201);
    const planId = (planMade.data as { planIds: string[] }).planIds[0];

    // صفحة الخطة: بالجلسة تحمل الورقة وبنودها، وبلا جلسة رسالة الدخول
    const page = await rawGet(`/print/plan/${planId}`, adminCookie);
    expect(page.status).toBe(200);
    expect(page.text).toContain('خطة');
    expect(page.text).toContain(`طالب طباعة ${stamp}`);
    expect(page.text).toContain('بنود الخطة');
    expect(page.text).toContain('جدول المتابعة');
    const anon = await rawGet(`/print/plan/${planId}`);
    expect(anon.status).toBe(200);
    expect(anon.text).toContain('سجّل الدخول');

    // توزيع الحلقة: بيان التوزيع + ورقة لكل طالب
    const batch = await rawGet(`/print/plans?halaqahId=${halaqahAId}`, adminCookie);
    expect(batch.status).toBe(200);
    expect(batch.text).toContain('بيان توزيع خطط الحلقة');
    expect(batch.text).toContain(`طالب طباعة ${stamp}`);
    // بلا حلقة → إرشاد تحديدها
    const noHalaqah = await rawGet('/print/plans', adminCookie);
    expect(noHalaqah.status).toBe(200);
    expect(noHalaqah.text).toContain('حدد الحلقة');

    // كشف نتائج الاختبارات: هوية التقارير + إحصاءات + فلتر نوع غير صالح يُرفض بلطف
    const sheet = await rawGet(`/print/exam-results?halaqahId=${halaqahAId}`, adminCookie);
    expect(sheet.status).toBe(200);
    expect(sheet.text).toContain('كشف نتائج الاختبارات');
    expect(sheet.text).toContain('نسبة النجاح');
    expect(sheet.text).toContain('ناجح');
    const badKind = await rawGet('/print/exam-results?kind=WEIRD', adminCookie);
    expect(badKind.status).toBe(200);
    expect(badKind.text).toContain('نوع الاختبار غير صالح');
  });
});

// آخر الملف عمداً: اختبار الجسم الضخم يتفاعل مع اتصال bun الدائم — الخادم يستهلك الجسم قبل
// الرفض (drain) فاتصال bun يبقى سليماً، والبادئة z دفاع إضافي للنسخ القديمة من الخادم
describe('حدود الحجم (آخر الملف)', () => {
  test('جسم ضخم فوق السقف → 413 لا 500', async () => {
    const big = 'x'.repeat(9_000_000);
    const r = await api('POST', '/api/import', { entity: 'students', csv: `name\n${big}` }, adminCookie);
    expect(r.status).toBe(413);
  });
});
