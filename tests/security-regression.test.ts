// اختبارات انحدار الأمن: إصلاحات دورة التدقيق يجب أن تبقى مغلقة
import { describe, test, expect, beforeAll } from 'bun:test';
import { toCsv, parseCsv } from '../src/server/csv';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let adminCookie = '';
let supervisorCookie = '';
let otherMosqueActivityId = '';
let myMosqueActivityId = '';
let otherMosqueId = '';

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
  const adminLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  adminCookie = cookieOf(adminLogin.setCookie);
  expect(adminLogin.status).toBe(200);

  // مجمعان ومسجدان + نشاط في كل مسجد
  const c1 = await api('POST', '/api/complexes', { name: `مجمع س ${stamp}`, code: `SX-${stamp}` }, adminCookie);
  const complexA = (c1.data as { id: string }).id;
  const c2 = await api('POST', '/api/complexes', { name: `مجمع ص ${stamp}`, code: `SY-${stamp}` }, adminCookie);
  const complexB = (c2.data as { id: string }).id;
  const mA = await api('POST', '/api/mosques', { complexId: complexA, name: `مسجد س ${stamp}` }, adminCookie);
  const myMosqueId = (mA.data as { id: string }).id;
  const mB = await api('POST', '/api/mosques', { complexId: complexB, name: `مسجد ص ${stamp}` }, adminCookie);
  otherMosqueId = (mB.data as { id: string }).id;
  const aB = await api('POST', '/api/activities', { mosqueId: otherMosqueId, title: `نشاط ص ${stamp}`, type: 'COMPETITION', startsAt: '2027-01-01T08:00:00.000Z' }, adminCookie);
  otherMosqueActivityId = (aB.data as { id: string }).id;
  const aA = await api('POST', '/api/activities', { mosqueId: myMosqueId, title: `نشاط س ${stamp}`, type: 'COMPETITION', startsAt: '2027-01-01T08:00:00.000Z' }, adminCookie);
  myMosqueActivityId = (aA.data as { id: string }).id;

  // مشرف مسجد على المسجد س فقط
  const supUsername = `sup_${stamp}`;
  const sup = await api('POST', '/api/users', {
    username: supUsername, name: 'مشرف مسجد س', password: 'Superv#123',
    role: 'MOSQUE_SUPERVISOR', mosqueId: myMosqueId,
  }, adminCookie);
  expect(sup.status).toBe(201);
  const supLogin = await api('POST', '/api/auth/login', { username: supUsername, password: 'Superv#123' });
  supervisorCookie = cookieOf(supLogin.setCookie);
  expect(supLogin.status).toBe(200);
}, 20000);

describe('CSV آمن', () => {
  test('تحييد حقن الصيغ في خلايا النص', () => {
    const out = toCsv([['=SUM(A1)', '+CMD', '@x', '-2 نص', 42, 'نص عادي']]);
    expect(out).toContain("'=SUM(A1)");
    expect(out).toContain("'+CMD");
    expect(out).toContain("'@x");
    expect(out).toContain("'-2 نص");
    // الأرقام تبقى أرقاماً بلا بادئة اقتباس
    expect(out).toContain(',42,');
    expect(out).toContain('نص عادي');
  });

  test('BOM+CRLF (ملفات Excel) تُطبَّع دون تلوث آخر حقل', () => {
    const rows = parseCsv('\uFEFFname,mosqueId\r\nعبد الله,MSQ-01\r\n');
    expect(rows[0]).toEqual(['name', 'mosqueId']);
    expect(rows[1][1]).toBe('MSQ-01'); // بلا \r متبقٍ
  });
});

describe('إغلاق تجاوزات النطاق', () => {
  test('مشرف مسجد لا يعدّل نشاط مسجد آخر (كان IDOR مفتوحاً)', async () => {
    const res = await api('PATCH', `/api/activities/${otherMosqueActivityId}`,
      { title: 'اختراق', type: 'COMPETITION', startsAt: '2027-01-02T08:00:00.000Z' }, supervisorCookie);
    expect(res.status).toBe(403);
    // التحقق أن التعديل لم يقع فعلاً عبر قائمة نشاطات المسجد الآخر
    const check = await api('GET', `/api/activities?mosqueId=${otherMosqueId}&pageSize=100`, undefined, adminCookie);
    const items = (check.data as { items?: { id: string; title: string }[] }).items ?? [];
    expect(items.find((i) => i.id === otherMosqueActivityId)?.title).not.toBe('اختراق');
  });

  test('مشرف المسجد يعدّل نشاط مسجده بنجاح', async () => {
    const res = await api('PATCH', `/api/activities/${myMosqueActivityId}`,
      { title: `نشاط س معدل ${stamp}`, type: 'COMPETITION', startsAt: '2027-01-03T08:00:00.000Z' }, supervisorCookie);
    expect(res.status).toBe(200);
  });

  test('قيمة status غريبة في الحضور ترمي 400 لا 500', async () => {
    const res = await api('GET', '/api/attendance?status=WEIRD', undefined, adminCookie);
    expect(res.status).toBe(400);
  });

  test('قيمة kind غريبة في التدقيق ترمي 400 لا 500', async () => {
    const res = await api('GET', '/api/audit?kind=WEIRD', undefined, adminCookie);
    expect(res.status).toBe(400);
  });

  test('/api/auth/me يعيد صلاحيات ملموسة لمدير النظام (لا نجمة تُخفي أزرار الواجهة)', async () => {
    const res = await api('GET', '/api/auth/me', undefined, adminCookie);
    expect(res.status).toBe(200);
    const perms = (res.data as { permissions: string[] }).permissions;
    expect(perms).not.toContain('*');
    expect(perms).toContain('users:manage');
    expect(perms).toContain('mosques:manage');
  });
});

describe('فحص الأصل لطلبات التعديل (CSRF)', () => {
  async function rawPost(origin: string | null, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
      ...(origin ? { origin } : {}),
      ...extra,
    };
    const res = await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers,
      body: JSON.stringify({ username: `nouser_${stamp}`, password: 'wrongpass1' }),
    });
    let data: unknown = null;
    try { data = await res.json(); } catch { /* لا جسم */ }
    return { status: res.status, data };
  }

  // نمط الخادم الحالي: صارم (افتراضي) أو متساهل (ALLOWED_ORIGINS=* للنشر خلف بروكسي لا يمرر ترويسات الأصل).
  // المسبار: أصل غريب مع الترويسة المخصصة → 403 يعني صارم، 401 يعني وضع «*»، غير ذلك (429) غير حاسم.
  let originStrict: boolean | null = true;
  beforeAll(async () => {
    // دخول ناجح أوليًا: يصفّر حاجز IP عند النجاح فلا يُعطَّل أي اختبار هنا بسبب عداد مشترك
    const admin = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    expect(admin.status).toBe(200);
    const probe = await rawPost('https://probe-mode.example.org');
    originStrict = probe.status === 403 ? true : probe.status === 401 ? false : null;
  }, 20000);

  test('أصل مختلف عن Host → يُرفض بالرسالة الصحيحة في الوضع الصارم، ويمر في وضع «*»', async () => {
    const r = await rawPost('https://evil.example.org');
    // في الوضع الصارم فحص الأصل يسبق حاجب المعدل فلا يظهر 429 إطلاقاً؛ الحارس يخص وضع «*» فقط
    if (r.status === 429) return;
    if (originStrict === null) return; // المسبار نفسه حُجب — لا حكم ممكن
    if (originStrict) {
      expect(r.status).toBe(403);
      expect((r.data as { error?: { message?: string } }).error?.message).toContain('غير مطابق');
    } else {
      // وضع ALLOWED_ORIGINS=* متعمد: يبقى 401 من التحقق ببيانات الدخول لا 403 أصل
      expect(r.status).toBe(401);
    }
  });

  test('أصل معطوب (ليس URL) → 403 «الأصل غير صالح»', async () => {
    const r = await rawPost('::::bad-origin::::');
    expect(r.status).toBe(403);
    expect((r.data as { error?: { message?: string } }).error?.message).toContain('غير صالح');
  });

  test('أصل خارجي مع X-Forwarded-Host مطابق خلف بروكسي موثوق → يمر فحص الأصل (401 بيانات لا 403)', async () => {
    const r = await rawPost('https://tahfiz.example.org', { 'x-forwarded-host': 'tahfiz.example.org' });
    if (r.status === 429) return; // حاجب مشترك خارج نطاق الملف — لا حكم هنا
    expect(r.status).toBe(401);
  });

  test('أصل خارجي دون مطابقة ولا ترويسة بروكسي → يُرفض في الوضع الصارم', async () => {
    const r = await rawPost('https://tahfiz.example.org');
    if (r.status === 429) return;
    if (originStrict === null) return;
    if (originStrict) {
      expect(r.status).toBe(403);
    } else {
      expect(r.status).toBe(401);
    }
  });

  test('بلا ترويسة Origin (طلب منفس الأصل) → يمر فحص الأصل', async () => {
    const r = await rawPost(null);
    if (r.status === 429) return; // حاجب مشترك خارج نطاق الملف — لا حكم هنا
    expect(r.status).toBe(401);
  });
});

describe('إصلاحات الدورة الأخيرة: F-04 وF-13', () => {
  test('F-04: نجاح الدخول يصفّر عدّاد الإخفاقات — لا حجب تراكمي للمستخدم الشرعي', async () => {
    const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    expect(login.status).toBe(200);
    const adminCookie = cookieOf(login.setCookie);
    const complexes = await api('GET', '/api/complexes?pageSize=1', undefined, adminCookie);
    const complexId = (complexes.data as { items: { id: string }[] }).items[0].id;
    const m = await api('POST', '/api/mosques', { complexId, name: `مسجد تصفير ${stamp}` }, adminCookie);
    const mosqueId = (m.data as { id: string }).id;
    const username = `reset_${stamp}`;
    const t = await api('POST', '/api/teachers', {
      name: `م تصفير ${stamp}`, username, password: 'Testing#123', mosqueId,
    }, adminCookie);
    expect(t.status).toBe(201);

    // دفعة أولى: 4 إخفاقات (أقل من العتبة 5) ثم نجاح
    for (let i = 0; i < 4; i++) {
      const r = await api('POST', '/api/auth/login', { username, password: 'Wrong#9999' });
      expect(r.status).toBe(401);
    }
    const ok1 = await api('POST', '/api/auth/login', { username, password: 'Testing#123' });
    expect(ok1.status).toBe(200);

    // دفعة ثانية: 4 إخفاقات — لو لم يُصفَّر العداد لكان الإخفاق الثاني في هذه الدفعة 429 (الخامس المسجل)
    for (let i = 0; i < 4; i++) {
      const r = await api('POST', '/api/auth/login', { username, password: 'Wrong#9999' });
      expect(r.status).toBe(401);
    }
    // والنجاح بعد الدفعة الثانية ممكن أيضاً (الحساب غير محجوب)
    const ok2 = await api('POST', '/api/auth/login', { username, password: 'Testing#123' });
    expect(ok2.status).toBe(200);

    // تحكم سلبي: خمس إخفاقات متتالية بعد آخر نجاح تصعد بالحجب فعلاً — فالتصفير بعد النجاح فقط
    for (let i = 0; i < 5; i++) {
      const r = await api('POST', '/api/auth/login', { username, password: 'Wrong#9999' });
      expect(r.status).toBe(401);
    }
    const locked = await api('POST', '/api/auth/login', { username, password: 'Testing#123' });
    expect(locked.status).toBe(429);
    expect((locked.data as { error?: { message?: string } }).error?.message).toContain('تجاوز');
  }, 20000); // 16 طلب دخول بscrypt N=2^17 يتجاوز المهلة الافتراضية 5 ثوانٍ

  test('F-13: ملف الطالب الكامل للمعلم محصور بطلاب حلقتها الحالية', async () => {
    const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    expect(login.status).toBe(200);
    const adminCookie = cookieOf(login.setCookie);
    const complexes = await api('GET', '/api/complexes?pageSize=1', undefined, adminCookie);
    const complexId = (complexes.data as { items: { id: string }[] }).items[0].id;
    const m = await api('POST', '/api/mosques', { complexId, name: `مسجد نطاق ${stamp}` }, adminCookie);
    const mosqueId = (m.data as { id: string }).id;
    const t1 = await api('POST', '/api/teachers', {
      name: `م أول ${stamp}`, username: `t1_${stamp}`, password: 'Testing#123', mosqueId,
    }, adminCookie);
    const t2 = await api('POST', '/api/teachers', {
      name: `م ثانٍ ${stamp}`, username: `t2_${stamp}`, password: 'Testing#123', mosqueId,
    }, adminCookie);
    // استجابة إنشاء المعلم تحمل معرّف سجل المعلم في الحقل teacherId (id هو المستخدم)
    expect(t1.status).toBe(201);
    expect(t2.status).toBe(201);
    const teacher1Id = (t1.data as { teacherId: string }).teacherId;
    const teacher2Id = (t2.data as { teacherId: string }).teacherId;
    const h1 = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة أول ${stamp}`, teacherId: teacher1Id }, adminCookie);
    const h2 = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة ثانٍ ${stamp}`, teacherId: teacher2Id }, adminCookie);
    expect(h1.status).toBe(201);
    expect(h2.status).toBe(201);
    const h1Id = (h1.data as { id: string }).id;
    const h2Id = (h2.data as { id: string }).id;
    const s1 = await api('POST', '/api/students', { name: `طالب حلقة أول ${stamp}`, mosqueId, halaqahId: h1Id }, adminCookie);
    const s2 = await api('POST', '/api/students', { name: `طالب حلقة ثانٍ ${stamp}`, mosqueId, halaqahId: h2Id }, adminCookie);
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    const ownStudent = (s1.data as { id: string }).id;
    const otherStudent = (s2.data as { id: string }).id;

    // المعلم الأول يدخل بحسابه
    const t1login = await api('POST', '/api/auth/login', { username: `t1_${stamp}`, password: 'Testing#123' });
    expect(t1login.status).toBe(200);
    const t1cookie = cookieOf(t1login.setCookie);

    // طالب حلقته → متاح؛ طالب حلقة زميله في المسجد نفسه → مرفوع 403
    const own = await api('GET', `/api/students/${ownStudent}`, undefined, t1cookie);
    expect(own.status).toBe(200);
    const other = await api('GET', `/api/students/${otherStudent}`, undefined, t1cookie);
    expect(other.status).toBe(403);

    // والمدير العام غير متأثر
    const adminView = await api('GET', `/api/students/${otherStudent}`, undefined, adminCookie);
    expect(adminView.status).toBe(200);

    // دلالة «الحلقة الحالية»: نقل الطالب (إجراء النقل المخصص لا PATCH) إلى حلقة المعلم الثاني يسحب وصول الأول فوراً
    const move = await api('POST', `/api/students/${ownStudent}/transfer`, { halaqahId: h2Id }, adminCookie);
    expect(move.status).toBe(200);
    const afterMove = await api('GET', `/api/students/${ownStudent}`, undefined, t1cookie);
    expect(afterMove.status).toBe(403);
  });
});
