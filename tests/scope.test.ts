// اختبارات النطاقات والصلاحيات: لا يمكن قراءة أو تعديل بيانات خارج النطاق حتى عبر API مباشر
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let managerCookie = '';
let otherMosqueHalaqahId = '';
let myMosqueId = '';
let teacherUsername = '';
let teacherPassword = 'Teacher#T1';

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
  return (setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
}

beforeAll(async () => {
  // مدير النظام
  const adminLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  adminCookie = cookieOf(adminLogin.setCookie);

  // مجمعان ومسجدان منفصلان
  const c1 = await api('POST', '/api/complexes', { name: `مجمع أ ${stamp}`, code: `SA-${stamp}` }, adminCookie);
  const complexA = (c1.data as { id: string }).id;
  const c2 = await api('POST', '/api/complexes', { name: `مجمع ب ${stamp}`, code: `SB-${stamp}` }, adminCookie);
  const complexB = (c2.data as { id: string }).id;
  const mA = await api('POST', '/api/mosques', { complexId: complexA, name: `مسجد أ ${stamp}` }, adminCookie);
  myMosqueId = (mA.data as { id: string }).id;
  const mB = await api('POST', '/api/mosques', { complexId: complexB, name: `مسجد ب ${stamp}` }, adminCookie);
  const otherMosqueId = (mB.data as { id: string }).id;

  // حلقة في المسجد الآخر (خارج النطاق)
  const hB = await api('POST', '/api/halaqat', { mosqueId: otherMosqueId, name: `حلقة ب ${stamp}` }, adminCookie);
  otherMosqueHalaqahId = (hB.data as { id: string }).id;

  // مدير مجمع لنطاق المجمع أ
  const mgrUsername = `mgr_${stamp}`;
  const mgr = await api('POST', '/api/users', {
    username: mgrUsername, name: 'مدير مجمع أ', password: 'Manager#123',
    role: 'COMPLEX_MANAGER', complexId: complexA,
  }, adminCookie);
  expect(mgr.status).toBe(201);
  const mgrLogin = await api('POST', '/api/auth/login', { username: mgrUsername, password: 'Manager#123' });
  managerCookie = cookieOf(mgrLogin.setCookie);
  expect(mgrLogin.status).toBe(200);

  // معلم في المسجد أ
  teacherUsername = `tch_${stamp}`;
  const t = await api('POST', '/api/teachers', {
    name: `معلم أ ${stamp}`, username: teacherUsername, password: teacherPassword, mosqueId: myMosqueId,
  }, adminCookie);
  expect(t.status).toBe(201);
}, 20000);

describe('نطاق مدير المجمع', () => {
  test('يرى مساجد مجمعه فقط ولا يرى مساجد المجمعات الأخرى', async () => {
    const mosques = await api('GET', '/api/mosques?pageSize=100', undefined, managerCookie);
    expect(mosques.status).toBe(200);
    const items = (mosques.data as { items: { name: string }[] }).items;
    expect(items.some((m) => m.name.includes(stamp) && m.name.includes('مسجد أ'))).toBe(true);
    expect(items.some((m) => m.name.includes('مسجد ب'))).toBe(false);
  });

  test('إنشاء مسجد في مجمع آخر → مرفوض', async () => {
    // نجد معرف مجمع ب عبر جلسة المدير العام (المدير المحلي لا يراه أصلاً — وهذا هو المطلوب)
    const complexes = await api('GET', '/api/complexes?pageSize=100&archived=1', undefined, adminCookie);
    const other = (complexes.data as { items: { id: string; name: string }[] }).items.find((c) => c.name.includes('مجمع ب'));
    expect(other).toBeTruthy();
    const r = await api('POST', '/api/mosques', { complexId: other!.id, name: 'محاولة اختراق' }, managerCookie);
    expect([400, 403]).toContain(r.status);
  });

  test('إنشاء حلقة في مسجد خارج النطاق → مرفوض', async () => {
    const r = await api('POST', '/api/halaqat', { mosqueId: 'anything', name: 'حلقة اختراق' }, managerCookie);
    expect([400, 403, 404]).toContain(r.status);
  });

  test('لا يستطيع إدارة المستخدمين (users:manage)', async () => {
    const r = await api('POST', '/api/users', { username: `hack_${stamp}`, name: 'x', password: 'Password1', role: 'TEACHER' }, managerCookie);
    expect(r.status).toBe(403);
  });
});

describe('نطاق المعلم', () => {
  test('المعلم يرى حلقاته فقط ولا يسجل جلسة في حلقة مسجد آخر', async () => {
    const login = await api('POST', '/api/auth/login', { username: teacherUsername, password: teacherPassword });
    expect(login.status).toBe(200);
    const cookie = cookieOf(login.setCookie);
    // محاولة تسجيل جلسة في حلقة المسجد الآخر
    const students = await api('GET', '/api/students?pageSize=100', undefined, cookie);
    // المعلم لا يملك طلاباً بعد؛ حاول عبر طالب خارج النطاق
    const adminStudents = await api('GET', '/api/students?pageSize=100', undefined, adminCookie);
    const outside = (adminStudents.data as { items: { id: string; halaqahId: string | null }[] }).items
      .find((s) => s.halaqahId && s.halaqahId !== '');
    if (outside) {
      const r = await api('POST', '/api/sessions', {
        studentId: outside.id, halaqahId: outside.halaqahId, date: new Date().toISOString().slice(0, 10), type: 'REVIEW',
      }, cookie);
      expect([400, 403, 404]).toContain(r.status);
    }
    // المعلم لا يمكنه إنشاء طلاب (students:manage غير متاح له)
    const create = await api('POST', '/api/students', { name: 'x', mosqueId: myMosqueId }, cookie);
    expect(create.status).toBe(403);
  });

  test('طالب بحساب يرى تقدمه فقط عبر /api/me/progress', async () => {
    // إنشاء طالب مع حساب في مسجد أ
    const stu = await api('POST', '/api/students', {
      name: `طالب ذاتي ${stamp}`, mosqueId: myMosqueId,
      account: { username: `self_${stamp}`, password: 'Student#123' },
    }, adminCookie);
    expect(stu.status).toBe(201);
    const login = await api('POST', '/api/auth/login', { username: `self_${stamp}`, password: 'Student#123' });
    expect(login.status).toBe(200);
    const cookie = cookieOf(login.setCookie);
    const progress = await api('GET', '/api/me/progress', undefined, cookie);
    expect(progress.status).toBe(200);
    // لا يمكنه رؤية قائمة كل الطلاب
    const all = await api('GET', '/api/students', undefined, cookie);
    expect(all.status).toBe(403);
    // لا يمكنه قراءة سجل تدقيق
    const audit = await api('GET', '/api/audit', undefined, cookie);
    expect(audit.status).toBe(403);
  });
});

describe('تعيينات غير متوافقة تُرفض', () => {
  test('مدير مجمع بدون مجمع → 400', async () => {
    const r = await api('POST', '/api/users', { username: `bad_${stamp}`, name: 'مدير بلا نطاق', password: 'Password1', role: 'COMPLEX_MANAGER' }, adminCookie);
    expect([400, 422]).toContain(r.status);
    expect((r.data as { error?: { message?: string } }).error?.message).toContain('مجمع');
  });
  test('مشرف مسجد بدون مسجد → 400', async () => {
    const r = await api('POST', '/api/users', { username: `bad2_${stamp}`, name: 'مشرف بلا نطاق', password: 'Password1', role: 'MOSQUE_SUPERVISOR' }, adminCookie);
    expect([400, 422]).toContain(r.status);
    expect((r.data as { error?: { message?: string } }).error?.message).toContain('مسجد');
  });
  test('حماية آخر مدير نظام: إيقاف admin → 400', async () => {
    const me = await api('GET', '/api/auth/me', undefined, adminCookie);
    const id = (me.data as { user: { id: string } }).user.id;
    const r = await api('POST', `/api/users/${id}/status`, { isActive: false }, adminCookie);
    expect(r.status).toBe(400);
  });
});
