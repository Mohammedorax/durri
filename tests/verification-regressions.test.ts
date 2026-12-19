// اختبارات انحدار لإصلاحات التحقق الرسمي (TLA-ts): تدوير الرمز المتزامن، حاجز البوابة الذرّي،
// اعتماد الرواتب، وحراسة آخر مدير نظام. كلها ضد الخادم الحي مثل بقية الاختبارات.
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let mosqueId = '';
let studentId = '';
let teacherId = '';

async function api(method: string, path: string, body?: unknown, cookie = '', headers: Record<string, string> = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get('set-cookie');
  let data: unknown = null;
  try { data = await res.json(); } catch { /* لا جسم */ }
  return { status: res.status, data, setCookie };
}

beforeAll(async () => {
  const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  expect(login.status).toBe(200);
  adminCookie = (login.setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
  expect(adminCookie).toContain('qh_staff_session=');

  const c = await api('POST', '/api/complexes', { name: `مجمع تحقق ${stamp}`, code: `VR-${stamp}` }, adminCookie);
  expect(c.status).toBe(201);
  const complexId = (c.data as { id: string }).id;
  const m = await api('POST', '/api/mosques', { complexId, name: `مسجد تحقق ${stamp}` }, adminCookie);
  expect(m.status).toBe(201);
  mosqueId = (m.data as { id: string }).id;
  const s = await api('POST', '/api/students', { name: `طالب تحقق ${stamp}`, mosqueId }, adminCookie);
  expect(s.status).toBe(201);
  studentId = (s.data as { id: string }).id;
  const t = await api('POST', '/api/teachers', {
    name: `معلم تحقق ${stamp}`, username: `vt_${stamp}`, password: 'Teacher#T1', mosqueId,
  }, adminCookie);
  expect(t.status).toBe(201);
  teacherId = (t.data as { teacherId?: string; id?: string }).teacherId ?? (t.data as { id: string }).id;
  // المعلم يحتاج حلقة نشطة ليُفتح له سطر راتب (teacherScope)
  const h = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة تحقق ${stamp}`, teacherId }, adminCookie);
  expect(h.status).toBe(201);
}, 30000);

describe('انحدارات التحقق الرسمي (TLA-ts)', () => {
  test('تدوير الرمز المتزامن: ينجح طلب واحد فقط ويبقى بديل نشط واحد', async () => {
    const tok = await api('POST', '/api/tokens', { studentId }, adminCookie);
    expect(tok.status).toBe(201);
    const oldId = (tok.data as { view: { id: string } }).view.id;

    const [r1, r2] = await Promise.all([
      api('POST', '/api/tokens?action=rotate', { tokenId: oldId }, adminCookie),
      api('POST', '/api/tokens?action=rotate', { tokenId: oldId }, adminCookie),
    ]);
    const oks = [r1, r2].filter((r) => r.status === 200);
    const rejected = [r1, r2].filter((r) => r.status >= 400 && r.status < 500);
    expect(oks.length).toBe(1);
    expect(rejected.length).toBe(1);

    // القائمة تُعيد الرموز غير الملغاة فقط: يجب أن يبقى رمز نشط واحد لهذا الطالب
    const list = await api('GET', `/api/tokens?studentId=${studentId}`, undefined, adminCookie);
    expect(list.status).toBe(200);
    const active = (list.data as { id: string; studentId: string }[]).filter((r) => r.studentId === studentId);
    expect(active.length).toBe(1);
  });

  test('حاجز بوابة ولي الأمر تحت التزامن: 5 محاولات تُتحقق والباقي 429', async () => {
    const prefix = `${'VZ'}${stamp}`.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8).padEnd(8, '7');
    const bad = `${prefix}-111111-111111-111111-111111`;
    // IP فريد للطلب إن كان TRUST_PROXY مفعّلاً، وعزل القناة عن بقية الملفات
    const xff = `10.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 200) + 1}`;
    const results = await Promise.all(
      Array.from({ length: 6 }, () => api('POST', '/api/portal', { token: bad }, '', { 'x-forwarded-for': xff })),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBe(5);
    expect(statuses.filter((s) => s === 429).length).toBe(1);
  }, 20000);

  test('الرواتب: PATCH يرفض status=PAID مباشرة والاعتماد حصري عبر /pay', async () => {
    const up = await api('POST', '/api/payroll', { teacherId, year: 2026, month: 12, baseAmount: 1000 }, adminCookie);
    expect([200, 201]).toContain(up.status);
    const id = (up.data as { id: string }).id;

    const direct = await api('PATCH', `/api/payroll/${id}`, { status: 'PAID' }, adminCookie);
    expect(direct.status).toBeGreaterThanOrEqual(400);
    expect(direct.status).toBeLessThan(500);

    const pay = await api('POST', `/api/payroll/${id}/pay`, { paidMethod: 'نقدي' }, adminCookie);
    expect(pay.status).toBe(200);
    expect((pay.data as { paidAt: string | null }).paidAt).toBeTruthy();

    // بعد الاعتماد يبقى تعديل المبالغ مرفوضاً
    const editPaid = await api('PATCH', `/api/payroll/${id}`, { baseAmount: 999 }, adminCookie);
    expect(editPaid.status).toBe(403);
  });

  test('حراسة المدراء: إلغاء تعيين مدير ثانٍ مسموح، وإلغاء تعيين آخر مدير نشط مرفوض', async () => {
    const me = await api('GET', '/api/auth/me', undefined, adminCookie);
    expect(me.status).toBe(200);
    const myId = (me.data as { user: { id: string } }).user.id;

    const username = `va_${stamp}`;
    const created = await api('POST', '/api/users', {
      username, name: `مدير تحقق ${stamp}`, password: 'Admin2#12345', role: 'ADMIN',
    }, adminCookie);
    expect(created.status).toBe(201);
    const newId = (created.data as { id: string }).id;

    const list = await api('GET', '/api/users?role=ADMIN&status=active&pageSize=100', undefined, adminCookie);
    expect(list.status).toBe(200);
    type AdminRow = { id: string; assignments: { id: string; role: string }[] };
    const items = (list.data as { items: AdminRow[] }).items;
    const adminAssignmentIds = (u: AdminRow) => u.assignments.filter((a) => a.role === 'ADMIN').map((a) => a.id);
    const newAssignments = adminAssignmentIds(items.find((u) => u.id === newId) ?? { id: newId, assignments: [] });
    expect(newAssignments.length).toBe(1);

    // أبقِ مديرين نشطين فقط: حساب الاختبار الأصلي + المدير الجديد (أزل أي مدراء آخرين مثل حساب المعاينة)
    for (const u of items) {
      if (u.id === newId || u.id === myId) continue;
      for (const aid of adminAssignmentIds(u)) {
        const del = await api('DELETE', `/api/assignments/${aid}`, undefined, adminCookie);
        expect(del.status).toBe(200);
      }
    }

    // مع وجود مديرين نشطين يكفي تعيين ADMIN واحد لغيره — إلغاء تعيين الجديد يجب أن ينجح (كان ≤ 1 يرفضه)
    const delNew = await api('DELETE', `/api/assignments/${newAssignments[0]}`, undefined, adminCookie);
    expect(delNew.status).toBe(200);

    // الآن مدير الاختبار الأصلي هو آخر مدير نشط: إلغاء تعيينه يجب أن يُرفض 400
    const own = (me.data as { assignments: { id: string; role?: string }[] }).assignments.find((a) => a.role === 'ADMIN');
    expect(own?.id).toBeTruthy();
    const last = await api('DELETE', `/api/assignments/${own!.id}`, undefined, adminCookie);
    expect(last.status).toBe(400);
  });
});
