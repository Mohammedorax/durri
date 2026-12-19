// اختبارات انحدار لتدقيق الأمان والبيانات (F1–F10): تحقق الشعار، بيانات المعاينة، نطاق المعاينة والإشعارات،
// تحديث الاختبار، سباقا السعة والخطط، واستيراد الطلاب فوق السعة.
import { describe, test, expect, beforeAll } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isSafeLogoDataUrl } from '../src/server/policies/settings';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).toLowerCase();

let adminCookie = '';
let managerCookie = '';
let teacherACookie = '';
let complexA = '';
let complexB = '';
let mosqueA = '';
let mosqueB = '';
let teacherAUserId = '';
let teacherBUserId = '';
let halaqahA = '';
let halaqahA2 = '';
let halaqahB = '';
let studentA = '';

async function api(method: string, path: string, body?: unknown, cookie = '') {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get('set-cookie');
  let data: unknown = null;
  try { data = await res.json(); } catch { /* لا جسم */ }
  return { status: res.status, data, setCookie };
}
const cookieOf = (setCookie: string | null | undefined, name: string) =>
  (setCookie ?? '').match(new RegExp(`${name}=[^;]+`))?.[0] ?? '';

beforeAll(async () => {
  const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  expect(login.status).toBe(200);
  adminCookie = cookieOf(login.setCookie, 'qh_staff_session');

  const ca = await api('POST', '/api/complexes', { name: `مجمع تدقيق أ ${stamp}`, code: `AU-A-${stamp}` }, adminCookie);
  expect(ca.status).toBe(201);
  complexA = (ca.data as { id: string }).id;
  const cb = await api('POST', '/api/complexes', { name: `مجمع تدقيق ب ${stamp}`, code: `AU-B-${stamp}` }, adminCookie);
  expect(cb.status).toBe(201);
  complexB = (cb.data as { id: string }).id;

  const ma = await api('POST', '/api/mosques', { complexId: complexA, name: `مسجد تدقيق أ ${stamp}` }, adminCookie);
  expect(ma.status).toBe(201);
  mosqueA = (ma.data as { id: string }).id;
  const mb = await api('POST', '/api/mosques', { complexId: complexB, name: `مسجد تدقيق ب ${stamp}` }, adminCookie);
  expect(mb.status).toBe(201);
  mosqueB = (mb.data as { id: string }).id;

  const managerUsername = `am_${stamp}`;
  const mgr = await api('POST', '/api/users', {
    username: managerUsername, name: `مدير تدقيق ${stamp}`, password: 'Manager#123', role: 'COMPLEX_MANAGER', complexId: complexA,
  }, adminCookie);
  expect(mgr.status).toBe(201);
  const mgrLogin = await api('POST', '/api/auth/login', { username: managerUsername, password: 'Manager#123' });
  expect(mgrLogin.status).toBe(200);
  managerCookie = cookieOf(mgrLogin.setCookie, 'qh_staff_session');

  const tA = await api('POST', '/api/teachers', {
    name: `معلم تدقيق أ ${stamp}`, username: `at_a_${stamp}`, password: 'Teacher#A1', mosqueId: mosqueA,
  }, adminCookie);
  expect(tA.status).toBe(201);
  teacherAUserId = (tA.data as { id: string }).id;
  const teacherAId = (tA.data as { teacherId: string }).teacherId;
  const tB = await api('POST', '/api/teachers', {
    name: `معلم تدقيق ب ${stamp}`, username: `at_b_${stamp}`, password: 'Teacher#B1', mosqueId: mosqueB,
  }, adminCookie);
  expect(tB.status).toBe(201);
  teacherBUserId = (tB.data as { id: string }).id;

  const tALogin = await api('POST', '/api/auth/login', { username: `at_a_${stamp}`, password: 'Teacher#A1' });
  expect(tALogin.status).toBe(200);
  teacherACookie = cookieOf(tALogin.setCookie, 'qh_staff_session');

  const hA = await api('POST', '/api/halaqat', { mosqueId: mosqueA, name: `حلقة تدقيق أ ${stamp}`, teacherId: teacherAId }, adminCookie);
  expect(hA.status).toBe(201);
  halaqahA = (hA.data as { id: string }).id;
  // حلقة ثانية في المسجد نفسه بمعلم آخر (لفحص ملكية المعلم في updateExam)
  const tA2 = await api('POST', '/api/teachers', {
    name: `معلم تدقيق أ2 ${stamp}`, username: `at_a2_${stamp}`, password: 'Teacher#A2', mosqueId: mosqueA,
  }, adminCookie);
  expect(tA2.status).toBe(201);
  const hA2 = await api('POST', '/api/halaqat', {
    mosqueId: mosqueA, name: `حلقة تدقيق أ2 ${stamp}`, teacherId: (tA2.data as { teacherId: string }).teacherId,
  }, adminCookie);
  expect(hA2.status).toBe(201);
  halaqahA2 = (hA2.data as { id: string }).id;
  const hB = await api('POST', '/api/halaqat', { mosqueId: mosqueB, name: `حلقة تدقيق ب ${stamp}` }, adminCookie);
  expect(hB.status).toBe(201);
  halaqahB = (hB.data as { id: string }).id;

  const st = await api('POST', '/api/students', { name: `طالب تدقيق ${stamp}`, mosqueId: mosqueA, halaqahId: halaqahA }, adminCookie);
  expect(st.status).toBe(201);
  studentA = (st.data as { id: string }).id;
}, 60000);

describe('انحدارات التدقيق الأمني والبيانات', () => {
  test('F1: مدقق الشعار يرفض الحقن ويقبل Base64 الصالح فقط', () => {
    expect(isSafeLogoDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeLogoDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(true);
    expect(isSafeLogoDataUrl('data:image/png" onerror="alert(1)')).toBe(false);
    expect(isSafeLogoDataUrl('data:image/svg+xml,<svg onload=alert(1)>')).toBe(false);
    expect(isSafeLogoDataUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLogoDataUrl('data:image/png;base64,AAAA" onerror="x')).toBe(false);
  });

  test('F2: بيانات المعاينة مخفية خلف NEXT_PUBLIC_DEMO_MODE ومتطابقة مع seed-demo', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/screens/login.tsx'), 'utf8');
    expect(src).toContain('NEXT_PUBLIC_DEMO_MODE');
    expect(src).toContain('SHOW_DEMO ?');
    expect(src).toContain('Demo#12345');
  });

  test('F5: التجزئة الوهمية تستخدم معاملات N الحالية (131072)', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/auth/login/route.ts'), 'utf8');
    expect(src).toContain('s2$131072$8$1$');
    expect(src).not.toContain('s2$16384$8$1$27a7bf244e934a07');
  });

  test('F1+F4: الإعدادات ترفض شعاراً محقوناً وتقبل السليم، والمعاينة لا تتجاوز نطاق المجمع', async () => {
    const bad = await api('PUT', '/api/settings', {
      section: 'identity', complexId: complexA, value: { logoUrl: 'data:image/png" onerror="alert(1)' },
    }, adminCookie);
    expect(bad.status).toBe(400);
    const good = await api('PUT', '/api/settings', {
      section: 'identity', complexId: complexA, value: { logoUrl: 'data:image/png;base64,iVBORw0KGgo=' },
    }, adminCookie);
    expect(good.status).toBe(200);
    expect((good.data as { effective: { logoUrl: string } }).effective.logoUrl).toBe('data:image/png;base64,iVBORw0KGgo=');

    // مدير مجمع A لا يعاين إعدادات مجمع B
    const cross = await api('POST', '/api/settings?action=preview', {
      section: 'identity', complexId: complexB, value: { theme: 'gold' },
    }, managerCookie);
    expect(cross.status).toBe(403);
    const own = await api('POST', '/api/settings?action=preview', {
      section: 'identity', complexId: complexA, value: { theme: 'gold' },
    }, managerCookie);
    expect(own.status).toBe(200);
  });

  test('F8: إشعار المستخدم داخل المجمع (تعيين عبر المسجد) ينجح وخارج النطاق يُرفض', async () => {
    const ok = await api('POST', '/api/notifications', {
      title: 'إشعار تدقيق', body: 'نص إشعار اختباري', targetType: 'user', targetUserId: teacherAUserId,
    }, managerCookie);
    expect(ok.status).toBe(201);
    expect((ok.data as { sent?: number }).sent).toBe(1);
    const denied = await api('POST', '/api/notifications', {
      title: 'إشعار تدقيق', body: 'نص إشعار اختباري', targetType: 'user', targetUserId: teacherBUserId,
    }, managerCookie);
    expect(denied.status).toBe(403);
  });

  test('F9: تحديث الاختبار يرفض حلقة معلم آخر أو حلقة مسجد آخر ويقبل التعديل المشروع', async () => {
    const exam = await api('POST', '/api/exams', {
      studentId: studentA, halaqahId: halaqahA, kind: 'MONTHLY', date: '2026-12-19', score: 85,
    }, adminCookie);
    expect(exam.status).toBe(201);
    const examId = (exam.data as { id: string }).id;

    const toOtherTeacher = await api('PATCH', `/api/exams/${examId}`, { halaqahId: halaqahA2 }, teacherACookie);
    expect(toOtherTeacher.status).toBeGreaterThanOrEqual(400);
    expect(toOtherTeacher.status).toBeLessThan(500);

    const toOtherMosque = await api('PATCH', `/api/exams/${examId}`, { halaqahId: halaqahB }, adminCookie);
    expect(toOtherMosque.status).toBe(400);

    const missingExaminer = await api('PATCH', `/api/exams/${examId}`, { examinerId: 'does-not-exist' }, adminCookie);
    expect(missingExaminer.status).toBe(400);

    const okNote = await api('PATCH', `/api/exams/${examId}`, { notes: 'تعديل مشروع' }, teacherACookie);
    expect(okNote.status).toBe(200);
  });

  test('F6: طلبا تسجيل متزامنان على حلقة سعتها 1 → نجاح واحد ورفض واحد', async () => {
    const h = await api('POST', '/api/halaqat', { mosqueId: mosqueA, name: `حلقة سعة ${stamp}`, capacity: 1 }, adminCookie);
    expect(h.status).toBe(201);
    const hid = (h.data as { id: string }).id;
    const s1 = await api('POST', '/api/students', { name: `طالب سعة 1 ${stamp}`, mosqueId: mosqueA }, adminCookie);
    const s2 = await api('POST', '/api/students', { name: `طالب سعة 2 ${stamp}`, mosqueId: mosqueA }, adminCookie);
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    const id1 = (s1.data as { id: string }).id;
    const id2 = (s2.data as { id: string }).id;

    const [r1, r2] = await Promise.all([
      api('POST', `/api/halaqat/${hid}/students`, { studentIds: [id1] }, adminCookie),
      api('POST', `/api/halaqat/${hid}/students`, { studentIds: [id2] }, adminCookie),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 400]);
    const roster = await api('GET', `/api/halaqat/${hid}/students`, undefined, adminCookie);
    expect(roster.status).toBe(200);
    expect((roster.data as { total: number }).total).toBe(1);
  }, 20000);

  test('F6: طلبا إنشاء خطة متزامنان لنفس الطالب والقالب → خطة نشطة واحدة', async () => {
    const tpl = await api('POST', '/api/plan-templates', {
      name: `قالب تدقيق ${stamp}`,
      rows: [{ title: 'حفظ يومي', kind: 'MEMORIZE', frequency: 'DAILY' }],
      columns: [],
    }, adminCookie);
    expect(tpl.status).toBe(201);
    const templateId = (tpl.data as { id: string }).id;
    const stu = await api('POST', '/api/students', { name: `طالب خطة ${stamp}`, mosqueId: mosqueA }, adminCookie);
    expect(stu.status).toBe(201);
    const sid = (stu.data as { id: string }).id;

    const [a, b] = await Promise.all([
      api('POST', '/api/student-plans', { templateId, studentId: sid, startDate: '2026-12-20' }, adminCookie),
      api('POST', '/api/student-plans', { templateId, studentId: sid, startDate: '2026-12-20' }, adminCookie),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 201]);
    const list = await api('GET', `/api/student-plans?studentId=${sid}&status=ACTIVE`, undefined, adminCookie);
    expect(list.status).toBe(200);
    const items = (list.data as { items: { templateId: string | null }[] }).items.filter((p) => p.templateId === templateId);
    expect(items.length).toBe(1);
  }, 20000);

  test('F7: استيراد طالب إلى حلقة ممتلئة يُرفض في التنفيذ ولا ينشئ طالباً يتيماً', async () => {
    const h = await api('POST', '/api/halaqat', { mosqueId: mosqueA, name: `حلقة استيراد ${stamp}`, capacity: 1 }, adminCookie);
    expect(h.status).toBe(201);
    const hid = (h.data as { id: string }).id;
    const first = await api('POST', '/api/students', { name: `مالئ الحلقة ${stamp}`, mosqueId: mosqueA, halaqahId: hid }, adminCookie);
    expect(first.status).toBe(201);

    const importedName = `مستورد فوق السعة ${stamp}`;
    const csv = `name,mosqueId,halaqahId\n${importedName},${mosqueA},${hid}\n`;
    const preview = await api('POST', '/api/import', { entity: 'students', csv }, adminCookie);
    expect(preview.status).toBe(200);
    const jobId = (preview.data as { jobId: string }).jobId;
    expect((preview.data as { valid: number }).valid).toBe(1);
    const commit = await api('POST', '/api/import?action=commit', { jobId }, adminCookie);
    expect(commit.status).toBe(200);
    const report = commit.data as { created: number; rejectedAtCommit: { row: number; reason: string }[] };
    expect(report.created).toBe(0);
    expect(report.rejectedAtCommit.length).toBe(1);
    const check = await api('GET', `/api/students?q=${encodeURIComponent(importedName)}`, undefined, adminCookie);
    expect(check.status).toBe(200);
    expect((check.data as { total: number }).total).toBe(0);
  }, 30000);
});
