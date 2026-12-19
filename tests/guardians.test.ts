// اختبارات أولياء الأمور: إنشاء حساب، ربط/فصل بالطلاب، التكرار والنطاق، ومنع دخولهم لوحة الموظفين
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let complexId = '';
let mosqueA = '';
let mosqueB = '';
let studentA = '';
let studentB = '';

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

function staffCookieOf(setCookie: string | null | undefined): string {
  return (setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
}

beforeAll(async () => {
  const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  adminCookie = staffCookieOf(login.setCookie);
  const c = await api('POST', '/api/complexes', { name: `مجمع أولياء ${stamp}`, code: `GD-${stamp}` }, adminCookie);
  complexId = (c.data as { id: string }).id;
  const mA = await api('POST', '/api/mosques', { complexId, name: `مسجد أ ${stamp}` }, adminCookie);
  mosqueA = (mA.data as { id: string }).id;
  const mB = await api('POST', '/api/mosques', { complexId, name: `مسجد ب ${stamp}` }, adminCookie);
  mosqueB = (mB.data as { id: string }).id;
  const sA = await api('POST', '/api/students', { name: `ابن أ ${stamp}`, mosqueId: mosqueA }, adminCookie);
  studentA = (sA.data as { id: string }).id;
  const sB = await api('POST', '/api/students', { name: `ابن ب ${stamp}`, mosqueId: mosqueB }, adminCookie);
  studentB = (sB.data as { id: string }).id;
}, 20000);

describe('أولياء الأمور', () => {
  test('إنشاء ولي أمر مربوط بطالب + قائمة تعرض الربط', async () => {
    const g = await api('POST', '/api/guardians', {
      name: `ولي أمر تجربة ${stamp}`, username: `gd_${stamp}`, password: 'Guardian#123',
      phone: '0555000000', studentId: studentA, relation: 'أب',
    }, adminCookie);
    expect(g.status).toBe(201);
    const list = await api('GET', `/api/guardians?q=${encodeURIComponent(`ولي أمر تجربة ${stamp}`)}`, undefined, adminCookie);
    expect(list.status).toBe(200);
    const row = (list.data as { items: { students: { studentId: string; relation: string | null }[] }[] }).items[0];
    expect(row.students.length).toBe(1);
    expect(row.students[0].studentId).toBe(studentA);
    expect(row.students[0].relation).toBe('أب');
  });

  test('حساب ولي الأمر لا يدخل لوحة الموظفين (رسالة بلا دور)', async () => {
    const login = await api('POST', '/api/auth/login', { username: `gd_${stamp}`, password: 'Guardian#123' });
    expect(login.status).toBe(403);
    expect((login.data as { error?: { message?: string } }).error?.message).toContain('دوراً');
  });

  test('ربط مكرر → 409، وفصل الربط يعمل ثم إعادة الربط ممكنة', async () => {
    const guardians = await api('GET', `/api/guardians?q=${encodeURIComponent(`ولي أمر تجربة ${stamp}`)}`, undefined, adminCookie);
    const gid = (guardians.data as { items: { id: string }[] }).items[0].id;
    const dupe = await api('POST', `/api/guardians/${gid}/links`, { studentId: studentA }, adminCookie);
    expect(dupe.status).toBe(409);
    const unlink = await api('DELETE', `/api/guardians/${gid}/links?studentId=${studentA}`, undefined, adminCookie);
    expect(unlink.status).toBe(200);
    const relink = await api('POST', `/api/guardians/${gid}/links`, { studentId: studentA, relation: 'أب' }, adminCookie);
    expect(relink.status).toBe(201);
  });

  test('ربط طالب من مسجد آخر يوسع نطاق حساب ولي الأمر (يغطي كلا المسجدين)', async () => {
    const guardians = await api('GET', `/api/guardians?q=${encodeURIComponent(`ولي أمر تجربة ${stamp}`)}`, undefined, adminCookie);
    const gid = (guardians.data as { items: { id: string }[] }).items[0].id;
    const link = await api('POST', `/api/guardians/${gid}/links`, { studentId: studentB, relation: 'وصي' }, adminCookie);
    expect(link.status).toBe(201);
    const list = await api('GET', `/api/guardians?q=${encodeURIComponent(`ولي أمر تجربة ${stamp}`)}`, undefined, adminCookie);
    const row = (list.data as { items: { students: { studentId: string }[] }[] }).items[0];
    expect(row.students.length).toBe(2);
  });

  test('رمز البوابة مرتبط بطالب واحد والربط لا يغيّر بيانات الرمز', async () => {
    const tok = await api('POST', '/api/tokens', { studentId: studentA }, adminCookie);
    expect(tok.status).toBe(201);
    const p = await api('POST', '/api/portal', { token: (tok.data as { token: string }).token });
    expect(p.status).toBe(200);
    const cookie = (p.setCookie ?? '').match(/qh_portal_session=[^;]+/)?.[0] ?? '';
    const overview = await api('GET', '/api/portal?action=overview', undefined, cookie);
    expect(overview.status).toBe(200);
    expect((overview.data as { student: { name: string } }).student.name).toContain('ابن أ');
  });

  test('ملف الطالب الكامل يعرض أولياء الأمور والعدادات', async () => {
    const detail = await api('GET', `/api/students/${studentA}`, undefined, adminCookie);
    expect(detail.status).toBe(200);
    const d = detail.data as {
      mosqueName: string;
      guardians: { name: string; relation: string | null }[];
      counts: { sessions: number; attendance: Record<string, number>; plans: Record<string, number>; activityParticipations: number };
    };
    expect(d.mosqueName).toContain('مسجد أ');
    expect(d.guardians.some((g) => g.relation === 'أب')).toBe(true);
    expect(typeof d.counts.sessions).toBe('number');
    expect(typeof d.counts.attendance).toBe('object');
    expect(typeof d.counts.plans).toBe('object');
  });
});
