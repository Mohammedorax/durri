// اختبارات العمليات الأساسية والاستيراد والتصدير ورموز البوابة
import { describe, test, expect, beforeAll } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let complexId = '';
let mosqueId = '';
let halaqahId = '';
let studentId = '';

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
  const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  adminCookie = (login.setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
  const c = await api('POST', '/api/complexes', { name: `مجمع أساسي ${stamp}`, code: `CB-${stamp}` }, adminCookie);
  complexId = (c.data as { id: string }).id;
  const m = await api('POST', '/api/mosques', { complexId, name: `مسجد أساسي ${stamp}` }, adminCookie);
  mosqueId = (m.data as { id: string }).id;
}, 20000);

describe('العمليات الأساسية على قاعدة البيانات', () => {
  test('دورة حياة كاملة: حلقة → طالب → جلسة → حضور → تعديل → أرشفة', async () => {
    // حلقة بسعة 2
    const h = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة ${stamp}`, capacity: 2 }, adminCookie);
    expect(h.status).toBe(201);
    halaqahId = (h.data as { id: string }).id;

    // طالب
    const s = await api('POST', '/api/students', { name: `طالب ${stamp}`, mosqueId, halaqahId, gender: 'MALE' }, adminCookie);
    expect(s.status).toBe(201);
    studentId = (s.data as { id: string }).id;

    // تعديل الطالب
    const up = await api('PATCH', `/api/students/${studentId}`, { name: `طالب معدل ${stamp}`, notes: 'ملاحظة تجربة' }, adminCookie);
    expect(up.status).toBe(200);
    expect((up.data as { name: string }).name).toContain('معدل');

    // جلسة حفظ
    const today = new Date().toISOString().slice(0, 10);
    const ses = await api('POST', '/api/sessions', {
      studentId, halaqahId, date: today, type: 'MEMORIZE', surahNumber: 2, fromAyah: 1, toAyah: 5, grade: 'GOOD',
    }, adminCookie);
    expect(ses.status).toBe(201);
    expect((ses.data as { ayahCount: number | null }).ayahCount).toBe(5);

    // حضور
    const att = await api('POST', '/api/attendance/save', {
      halaqahId, date: today, records: [{ studentId, status: 'LATE' }],
    }, adminCookie);
    expect(att.status).toBe(200);

    // البحث والترقية تعمل
    const list = await api('GET', `/api/students?q=${encodeURIComponent('معدل')}&page=1&pageSize=5`, undefined, adminCookie);
    expect(list.status).toBe(200);
    expect((list.data as { total: number }).total).toBeGreaterThanOrEqual(1);

    // أرشفة الطالب ثم استرجاعه
    const arch = await api('POST', `/api/students/${studentId}/archive`, { archive: true }, adminCookie);
    expect(arch.status).toBe(200);
    const restored = await api('POST', `/api/students/${studentId}/archive`, { archive: false }, adminCookie);
    expect(restored.status).toBe(200);

    // أرشفة الجلسة
    const sesArch = await api('POST', `/api/sessions/${(ses.data as { id: string }).id}/archive`, undefined, adminCookie);
    expect(sesArch.status).toBe(200);
  });

  test('السعة تُحترم: رفض تجاوز السعة', async () => {
    // حلقة مستقلة بسعة 1 (الطلاب في الحلقة الأولى أُرشفوا واستُرجعوا بلا حلقة)
    const h1 = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة سعة ${stamp}`, capacity: 1 }, adminCookie);
    expect(h1.status).toBe(201);
    const capId = (h1.data as { id: string }).id;
    const s2 = await api('POST', '/api/students', { name: `ملء السعة ${stamp}`, mosqueId, halaqahId: capId }, adminCookie);
    expect(s2.status).toBe(201);
    const s3 = await api('POST', '/api/students', { name: `تجاوز السعة ${stamp}`, mosqueId, halaqahId: capId }, adminCookie);
    expect(s3.status).toBe(400);
    expect((s3.data as { error?: { message?: string } }).error?.message).toContain('السعة');
  });

  test('تقرير الملخص والتقدم والحضور يعمل من قاعدة البيانات', async () => {
    const summary = await api('GET', '/api/reports?type=summary', undefined, adminCookie);
    expect(summary.status).toBe(200);
    expect((summary.data as { counts: { mosques: number } }).counts.mosques).toBeGreaterThanOrEqual(1);
    const students = await api('GET', `/api/reports?type=students`, undefined, adminCookie);
    expect(students.status).toBe(200);
    const attendance = await api('GET', `/api/reports?type=attendance`, undefined, adminCookie);
    expect(attendance.status).toBe(200);
  });
});

describe('استيراد CSV: معاينة → تنفيذ → تقرير', () => {
  test('معاينة تُظهر صالح/مكرر/مرفوض ثم التنفيذ يعيد تقريراً', async () => {
    const csv = [
      'name,studentCode,mosqueId,gender',
      `مستورد أ,IMP-A-${stamp},${mosqueId},MALE`,
      `مستورد ب,IMP-B-${stamp},${mosqueId},FEMALE`,
      `مستورد ب مكرر,IMP-A-${stamp},${mosqueId},MALE`,
      `,IMP-C-${stamp},${mosqueId},MALE`,
      `مستورد د,IMP-D-${stamp},mosque_wrong,MALE`,
    ].join('\n');
    const preview = await api('POST', '/api/import', { entity: 'students', csv }, adminCookie);
    expect(preview.status).toBe(200);
    const pv = preview.data as { jobId: string; valid: number; duplicates: number; rejected: number };
    expect(pv.valid).toBe(2);
    expect(pv.duplicates).toBe(1);
    expect(pv.rejected).toBe(2);

    const commit = await api('POST', '/api/import?action=commit', { jobId: pv.jobId }, adminCookie);
    expect(commit.status).toBe(200);
    const rep = commit.data as { created: number };
    expect(rep.created).toBe(2);

    // إعادة تنفيذ نفس المهمة مرفوضة
    const again = await api('POST', '/api/import?action=commit', { jobId: pv.jobId }, adminCookie);
    expect(again.status).toBe(400);
  });

  test('التصدير يقرأ من قاعدة البيانات ويشمل الطالب المستورد', async () => {
    const res = await fetch(`${BASE}/api/export?entity=students`, { headers: { cookie: adminCookie } });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('الاسم');
    expect(text).toContain(`مستورد أ`);
  });
});

describe('رموز بوابة ولي الأمر', () => {
  test('إصدار → دخول بالرمز → التدوير يلغي القديم → الإلغاء يقتل الجلسة', async () => {
    // إصدار رمز للطالب
    const tok = await api('POST', '/api/tokens', { studentId, label: 'اختبار' }, adminCookie);
    expect(tok.status).toBe(201);
    const raw = (tok.data as { token: string }).token;

    // دخول البوابة
    const p1 = await api('POST', '/api/portal', { token: raw });
    expect(p1.status).toBe(200);
    const portalCookie = (p1.setCookie ?? '').match(/qh_portal_session=[^;]+/)?.[0] ?? '';
    const overview = await api('GET', '/api/portal?action=overview', undefined, portalCookie);
    expect(overview.status).toBe(200);
    expect((overview.data as { student: { studentCode: string } }).student.studentCode).toBeTruthy();

    // قائمة الرموز لا تعرض تجزئة (تعيد مصفوفة مباشرة)
    const list = await api('GET', '/api/tokens', undefined, adminCookie);
    const items = list.data as { id: string; studentId: string }[];
    expect(Array.isArray(items)).toBe(true);
    expect(items.some((i) => i.studentId === studentId)).toBe(true);
    expect(JSON.stringify(list.data)).not.toContain(raw);

    // تدوير: يعيد رمزاً جديداً ويبطل الجلسة القديمة
    const oldId = (items.find((i) => i.studentId === studentId) as { id: string }).id;
    const rot = await api('POST', '/api/tokens?action=rotate', { tokenId: oldId }, adminCookie);
    expect(rot.status).toBe(200);
    const sessionAfterRotate = await api('GET', '/api/portal?action=overview', undefined, portalCookie);
    expect(sessionAfterRotate.status).toBe(401);

    // الدخول بالرمز الجديد
    const newRaw = (rot.data as { token: string }).token;
    const p2 = await api('POST', '/api/portal', { token: newRaw });
    expect(p2.status).toBe(200);
    const cookie2 = (p2.setCookie ?? '').match(/qh_portal_session=[^;]+/)?.[0] ?? '';

    // الإلغاء يقتل الجلسة الجديدة أيضاً
    const items2 = (await (await api('GET', '/api/tokens', undefined, adminCookie)).data as { id: string; studentId: string }[]);
    const id2 = (items2.find((i) => i.studentId === studentId) as { id: string }).id;
    const rev = await api('DELETE', '/api/tokens', { tokenId: id2 }, adminCookie);
    expect(rev.status).toBe(200);
    const after = await api('GET', '/api/portal?action=overview', undefined, cookie2);
    expect(after.status).toBe(401);
  });

  test('تحديد المحاولات الدائم: 5 إخفاقات تُقفل البوابة مؤقتاً', async () => {
    const bad = 'ZZZZ-111111-111111-111111-111111';
    for (let i = 0; i < 5; i++) {
      await api('POST', '/api/portal', { token: bad });
    }
    const sixth = await api('POST', '/api/portal', { token: bad });
    expect(sixth.status).toBe(429);
    expect((sixth.data as { error?: { message?: string } }).error?.message).toContain('تجاوز');
  });
});

describe('سجل التدقيق', () => {
  test('يوثّق الأحداث الإدارية والأمنية وهو للقراءة فقط', async () => {
    const audit = await api('GET', '/api/audit?pageSize=10', undefined, adminCookie);
    expect(audit.status).toBe(200);
    const items = (audit.data as { items: { action: string; kind: string }[] }).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => i.action.startsWith('portal.login') || i.action.startsWith('token.'))).toBe(true);
    // لا يوجد مسار تعديل — PATCH/DELETE على /api/audit يعود 405 من Next تلقائياً
    const patch = await fetch(`${BASE}/api/audit`, { method: 'DELETE', headers: { cookie: adminCookie, 'x-requested-with': 'XMLHttpRequest' } });
    expect([404, 405]).toContain(patch.status);
  });
});
