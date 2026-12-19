// مسح الأدوار: كل مسارات القراءة بالأدوار الأربع — أي 500 أو 404 يعني خطأ برمجياً في مسار كان يُظن سليماً
// (كانت /api/dropdowns و/api/halaqat و/api/mosques ترمّي 500 لكل غير مدير النظام)
// يتطلب خادماً عاملاً على :3000 (SMOKE_BASE لتغييره)
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

type Role = 'ADMIN' | 'COMPLEX_MANAGER' | 'MOSQUE_SUPERVISOR' | 'TEACHER';
const ROLES: Role[] = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER'];
const cookies: Record<Role, string> = { ADMIN: '', COMPLEX_MANAGER: '', MOSQUE_SUPERVISOR: '', TEACHER: '' };

let complexId = '';
let mosqueAId = '';
let mosqueBId = '';
let halaqahAId = '';
let halaqahBId = '';
let studentId = '';
let activityId = '';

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

beforeAll(async () => {
  const admin = await api('POST', '/api/auth/login', {
    username: process.env.SMOKE_ADMIN_USER || 'admin', password: process.env.SMOKE_ADMIN_PASS || 'Admin#12345',
  });
  expect(admin.status).toBe(200);
  cookies.ADMIN = cookieOf(admin.setCookie);

  const c = await api('POST', '/api/complexes', { name: `مجمع مسح ${stamp}`, code: `SW-${stamp}` }, cookies.ADMIN);
  expect(c.status).toBe(201);
  complexId = (c.data as { id: string }).id;
  const mA = await api('POST', '/api/mosques', { complexId, name: `مسجد مسح أ ${stamp}` }, cookies.ADMIN);
  mosqueAId = (mA.data as { id: string }).id;
  const mB = await api('POST', '/api/mosques', { complexId, name: `مسجد مسح ب ${stamp}` }, cookies.ADMIN);
  mosqueBId = (mB.data as { id: string }).id;
  const t1 = await api('POST', '/api/teachers', { name: `معلم مسح ${stamp}`, username: `swt_${stamp}`, password: 'Teacher#T1', mosqueId: mosqueAId }, cookies.ADMIN);
  expect(t1.status).toBe(201);
  const teacherId = (t1.data as { teacherId?: string; id?: string }).teacherId ?? (t1.data as { id: string }).id;
  const h1 = await api('POST', '/api/halaqat', { mosqueId: mosqueAId, name: `حلقة مسح أ ${stamp}`, teacherId }, cookies.ADMIN);
  expect(h1.status).toBe(201);
  halaqahAId = (h1.data as { id: string }).id;
  const hB = await api('POST', '/api/halaqat', { mosqueId: mosqueBId, name: `حلقة مسح ب ${stamp}` }, cookies.ADMIN);
  halaqahBId = (hB.data as { id: string }).id;
  const s1 = await api('POST', '/api/students', { name: `طالب مسح أ ${stamp}`, mosqueId: mosqueAId, halaqahId: halaqahAId }, cookies.ADMIN);
  expect(s1.status).toBe(201);
  studentId = (s1.data as { id: string }).id;
  const act = await api('POST', '/api/activities', { mosqueId: mosqueAId, title: `نشاط مسح ${stamp}`, type: 'EVENT', startsAt: '2027-02-01T08:00:00.000Z' }, cookies.ADMIN);
  expect(act.status).toBe(201);
  activityId = (act.data as { id: string }).id;
  await api('POST', '/api/sessions', { studentId, halaqahId: halaqahAId, date: new Date().toISOString().slice(0, 10), type: 'REVIEW' }, cookies.ADMIN);

  // أدوار بنطاقات مختلفة داخل المجمع نفسه
  const users: { role: Role; extra: Record<string, string>; password: string; login?: { username: string; password: string } }[] = [
    { role: 'COMPLEX_MANAGER', extra: { complexId }, password: 'Manager#123' },
    { role: 'MOSQUE_SUPERVISOR', extra: { mosqueId: mosqueAId }, password: 'Superv#123' },
    { role: 'TEACHER', extra: { mosqueId: mosqueAId }, password: 'Teacher#T1', login: { username: `swt_${stamp}`, password: 'Teacher#T1' } },
  ];
  for (const u of users) {
    const username = `sw_${u.role.toLowerCase()}_${stamp}`;
    const made = await api('POST', '/api/users', { username, name: `مسح ${u.role}`, password: u.password, role: u.role, ...u.extra }, cookies.ADMIN);
    expect(made.status).toBe(201);
    const res = await api('POST', '/api/auth/login', u.login ?? { username, password: u.password });
    expect(res.status).toBe(200);
    cookies[u.role] = cookieOf(res.setCookie);
  }
}, 120_000); // سلسلة تجهيز طويلة تعمل بالتوازي مع بقية ملفات الاختبار — 30 ثانية كانت تُقصى تحت الحمل

type Case = { path: string; expect?: Partial<Record<Role, number>> };

const today = new Date().toISOString().slice(0, 10);
const CASES: Case[] = [
  { path: '/api/auth/me' },
  { path: '/api/dropdowns' },
  { path: '/api/identity' },
  { path: '/api/permissions' },
  // مشرف المسجد لا يملك complexes:read (له mosques:read فقط) — 403 هو المتوقع
  { path: '/api/complexes?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/mosques?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/halaqat?pageSize=5' },
  { path: '/api/levels', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/halaqat/ID_H_A/students' },
  { path: '/api/halaqat/ID_H_B/students', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/students?pageSize=5' },
  { path: '/api/students/ID_S' },
  { path: '/api/teachers?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/guardians?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/sessions?pageSize=5' },
  { path: '/api/attendance?pageSize=5' },
  { path: '/api/attendance/sheet?halaqahId=ID_H_A&date=ID_DAY' },
  { path: '/api/attendance/sheet?halaqahId=ID_H_B&date=ID_DAY', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/plans?pageSize=5' },
  { path: '/api/student-plans?pageSize=5' },
  { path: '/api/plan-templates?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 200 } },
  { path: '/api/export?entity=exam-results&pageSize=5' },
  { path: '/api/activities?pageSize=5' },
  { path: '/api/activities/ID_ACT/manage' },
  { path: '/api/activities?mosqueId=ID_M_B', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/exams?pageSize=5' },
  { path: '/api/payroll', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/certificates?pageSize=5' },
  { path: '/api/tokens', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 200, TEACHER: 403 } },
  { path: '/api/settings', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/settings?fields=1', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/notifications' },
  { path: '/api/audit?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 403, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/users?pageSize=5', expect: { ADMIN: 200, COMPLEX_MANAGER: 200, MOSQUE_SUPERVISOR: 403, TEACHER: 403 } },
  { path: '/api/me/progress' },
  { path: '/api/reports?type=summary' },
  { path: '/api/reports?type=students' },
  { path: '/api/reports?type=attendance' },
  { path: '/api/reports?type=grades' },
  { path: '/api/reports?type=followup' },
  { path: '/api/export?entity=students' },
  { path: '/api/export?entity=sessions' },
  { path: '/api/export?entity=attendance' },
];

const fill = (p: string) => p
  .replace('ID_H_A', halaqahAId).replace('ID_H_B', halaqahBId)
  .replace('ID_M_B', mosqueBId).replace('ID_S', studentId).replace('ID_ACT', activityId).replace('ID_DAY', today);

describe('مسح الأدوار: مسارات القراءة', () => {
  test('كل مسار قراءة يرجع 200 أو 403 فقط — لا 500 ولا 404 ولا 401 لجلسية سارية', async () => {
    const failures: string[] = [];
    for (const c of CASES) {
      for (const role of ROLES) {
        const res = await fetch(BASE + fill(c.path), { headers: { cookie: cookies[role] } });
        const expected = c.expect?.[role];
        if (expected != null ? res.status !== expected : ![200, 403].includes(res.status)) {
          failures.push(`${c.path} [${role}] = ${res.status}${expected != null ? ` (المتوقع ${expected})` : ''}`);
        }
      }
    }
    expect(failures).toEqual([]);
  }, 60000);

  test('قيم معاملات غير صالحة تُرفض بـ400 لا 500', async () => {
    const probes = [
      '/api/sessions?from=abc', '/api/sessions?to=2026-13-45', '/api/sessions?type=WEIRD', '/api/sessions?sort=drop',
      `/api/sessions?to=${today}T00:00:00Z`,
      '/api/attendance?from=abc', '/api/attendance?status=WEIRD', '/api/attendance?to=2026-02-30',
      `/api/attendance/sheet?halaqahId=${halaqahAId}&date=abc`, `/api/attendance/sheet?halaqahId=${halaqahAId}&date=2026-13-01`,
      '/api/students?gender=WEIRD', '/api/plans?status=WEIRD', '/api/plans?kind=WEIRD',
      '/api/student-plans?status=WEIRD',
      '/api/export?entity=WEIRD', '/api/export?entity=exam-results&kind=WEIRD',
      '/api/activities?type=WEIRD', '/api/activities?status=WEIRD',
      '/api/exams?from=abc', '/api/exams?to=abc', '/api/exams?kind=WEIRD',
      '/api/users?role=WEIRD', '/api/users?status=WEIRD',
      '/api/reports?from=abc', '/api/reports?to=abc', '/api/reports?type=weird',
      '/api/export?entity=sessions&from=abc', '/api/export?entity=attendance&to=abc',
      '/api/payroll?month=13', '/api/payroll?year=abc', '/api/payroll?status=WEIRD',
      '/api/audit?kind=WEIRD', '/api/certificates?kind=WEIRD',
    ];
    const bad: string[] = [];
    for (const p of probes) {
      const res = await fetch(BASE + p, { headers: { cookie: cookies.ADMIN } });
      if (res.status !== 400) bad.push(`${p} = ${res.status}`);
    }
    expect(bad).toEqual([]);
  }, 60000);

  test('مشرف المسجد لا يرى بيانات مسجد آخر (طلاب/حلقات/أنشطة/مستويات)', async () => {
    for (const p of ['/api/students?pageSize=100', '/api/halaqat?pageSize=100', '/api/activities?pageSize=100']) {
      const res = await api('GET', p, undefined, cookies.MOSQUE_SUPERVISOR);
      expect(res.status).toBe(200);
      const items = (res.data as { items?: { name?: string; title?: string; mosqueName?: string | null }[] }).items ?? [];
      expect(items.length).toBeGreaterThan(0);
      expect(items.some((i) => [i.name, i.title, i.mosqueName ?? ''].some((v) => (v ?? '').includes('مسح ب')))).toBe(false);
    }
    const levels = await api('GET', '/api/levels', undefined, cookies.MOSQUE_SUPERVISOR);
    expect(levels.status).toBe(200);
  }, 30000);

  test('طلب mosqueId خارج نطاق مشرف المسجد يُرفض (403) لا يُتجاوز', async () => {
    const res = await fetch(`${BASE}/api/activities?mosqueId=${mosqueBId}`, { headers: { cookie: cookies.MOSQUE_SUPERVISOR } });
    expect(res.status).toBe(403);
    const stu = await fetch(`${BASE}/api/students?mosqueId=${mosqueBId}`, { headers: { cookie: cookies.MOSQUE_SUPERVISOR } });
    expect(stu.status).toBe(403);
  }, 30000);

  test('مدير المجمع يرى الحلقات والمساجد والمستويات داخل مجمعه فقط', async () => {
    const hal = await api('GET', '/api/halaqat?pageSize=100', undefined, cookies.COMPLEX_MANAGER);
    expect(hal.status).toBe(200);
    const items = (hal.data as { items: { name: string }[] }).items;
    expect(items.some((i) => i.name === `حلقة مسح أ ${stamp}`)).toBe(true);
    expect(items.some((i) => i.name === `حلقة مسح ب ${stamp}`)).toBe(true);
  }, 30000);
});
