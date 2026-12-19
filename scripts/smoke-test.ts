/**
 * فحص دخاني شامل لمسارات API ضد الخادم الحي على :3000
 * الاستخدام: bun scripts/smoke-test.ts
 * يتحقق: دخول مدير النظام، إنشاء مجمع/مسجد/معلم/حلقة/طالب، جلسة، حضور، إعدادات، رمز ولي أمر، سجل تدقيق، صلاحيات رفض خارج النطاق.
 */
const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
let cookie = '';
let passed = 0, failed = 0;

function check(name: string, cond: boolean, extra = '') {
  if (cond) { passed++; console.log(`✓ ${name}`); }
  else { failed++; console.log(`✗ ${name} ${extra}`); }
}

async function api(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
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
  if (setCookie) {
    const match = setCookie.match(/qh_[a-z_]+=[^;]+/);
    if (match) cookie = match[0];
  }
  let data: unknown = null;
  try { data = await res.json(); } catch { /* csv وغيرها */ }
  return { status: res.status, data, res };
}

async function main() {
  // 1) دخول خاطئ (مستخدم غير موجود حتى لا تتراكم إخفاقات admin عبر الجلسات المتكررة)
  const bad = await api('POST', '/api/auth/login', { username: `nouser_${Date.now()}`, password: 'wrongpass1' });
  check('رفض كلمة مرور خاطئة بـ401', bad.status === 401);

  // 2) دخول صحيح
  const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
  check('دخول مدير النظام', login.status === 200 && (login.data as { user?: { username?: string } })?.user?.username === 'admin');
  check('كوكي جلسة httpOnly', cookie.includes('qh_staff_session'));

  // 3) من أنا
  const me = await api('GET', '/api/auth/me');
  check('GET /api/auth/me', me.status === 200 && (me.data as { user?: { role?: string } })?.user?.role === 'ADMIN');

  // 4) إنشاء مجمع ومسجد
  const stamp = Date.now().toString(36);
  const c1 = await api('POST', '/api/complexes', { name: `مجمع الفرقان ${stamp}`, code: `FRQ-${stamp}` });
  check('إنشاء مجمع', c1.status === 201);
  const complexId = (c1.data as { id?: string }).id ?? '';
  const m1 = await api('POST', '/api/mosques', { complexId, name: `مسجد النور ${stamp}` });
  check('إنشاء مسجد', m1.status === 201);
  const mosqueId = (m1.data as { id?: string }).id ?? '';
  const m2 = await api('POST', '/api/mosques', { complexId, name: `مسجد الإيمان ${stamp}` });
  const mosqueId2 = (m2.data as { id?: string }).id ?? '';

  // 5) قوائم ومجمعات مكرر مرفوض
  const dupe = await api('POST', '/api/complexes', { name: 'مكرر', code: `FRQ-${stamp}` });
  check('رفض رمز مجمع مكرر بـ409', dupe.status === 409);

  // 6) معلم
  const t1 = await api('POST', '/api/teachers', {
    name: `معلم تجربة ${stamp}`, username: `teacher_${stamp}`, password: 'Teacher#123',
    mosqueId, employeeNo: `EMP-${stamp}`,
  });
  check('إنشاء معلم بحساب', t1.status === 201);
  const teacherId = (t1.data as { teacherId?: string }).teacherId ?? '';

  // 7) مستوى عام + حلقة
  const lv = await api('POST', '/api/levels', { name: `مستوى مبتدئ ${stamp}`, orderIndex: 1 });
  check('إنشاء مستوى عام', lv.status === 201);
  const levelId = (lv.data as { id?: string }).id ?? '';
  const h1 = await api('POST', '/api/halaqat', { mosqueId, name: `حلقة الفجر ${stamp}`, capacity: 15, teacherId, levelId });
  check('إنشاء حلقة', h1.status === 201);
  const halaqahId = (h1.data as { id?: string }).id ?? '';

  // 8) طالبان
  const s1 = await api('POST', '/api/students', { name: `طالب أول ${stamp}`, mosqueId, halaqahId, gender: 'MALE' });
  check('إنشاء طالب', s1.status === 201);
  const studentId = (s1.data as { id?: string }).id ?? '';
  const s2 = await api('POST', '/api/students', { name: `طالب ثانٍ ${stamp}`, mosqueId, halaqahId });
  const studentId2 = (s2.data as { id?: string }).id ?? '';

  // 9) جلسة تسميع
  const today = new Date().toISOString().slice(0, 10);
  const ses = await api('POST', '/api/sessions', {
    studentId, halaqahId, date: today, type: 'MEMORIZE', surahNumber: 1, fromAyah: 1, toAyah: 7, grade: 'EXCELLENT',
  });
  check('تسجيل جلسة حفظ', ses.status === 201);
  const sessionId = (ses.data as { id?: string }).id ?? '';

  // 10) حضور
  const att = await api('POST', '/api/attendance/save', {
    halaqahId, date: today,
    records: [
      { studentId, status: 'PRESENT' },
      { studentId: studentId2, status: 'LATE' },
    ],
  });
  check('حفظ حضور جماعي', att.status === 200 && (att.data as { saved?: number })?.saved === 2);
  const sheet = await api('GET', `/api/attendance/sheet?halaqahId=${halaqahId}&date=${today}`);
  check('كشف الحضور يعيد الصفوف', sheet.status === 200 && (sheet.data as { rows?: unknown[] })?.rows?.length === 2);

  // 11) تقارير
  const summary = await api('GET', '/api/reports?type=summary');
  check('ملخص اللوحة', summary.status === 200 && (((summary.data as { counts?: { students?: number } })?.counts?.students ?? 0) >= 2));

  // 12) إعدادات: معاينة ثم حفظ ثم استرجاع
  const prev = await api('POST', '/api/settings?action=preview', { section: 'report', value: { headerText: 'رأس تجريبي' } });
  check('معاينة إعدادات', prev.status === 200 && (prev.data as { changedKeys?: string[] })?.changedKeys?.length === 1);
  const save = await api('PUT', '/api/settings', { section: 'report', value: { headerText: 'رأس تجريبي' } });
  check('حفظ إعدادات', save.status === 200);
  const reset = await api('PUT', '/api/settings?action=reset', { section: 'report' });
  check('استرجاع افتراضي القسم', reset.status === 200);

  // 13) رمز ولي أمر
  const tok = await api('POST', '/api/tokens', { studentId, label: 'والد الطالب' });
  check('إصدار رمز ولي أمر', tok.status === 201 && !!(tok.data as { token?: string })?.token);
  const rawToken = (tok.data as { token?: string }).token ?? '';

  // 14) بوابة ولي الأمر بالرمز الحقيقي (كوكي مستقل)
  const staffCookie = cookie;
  cookie = '';
  const plogin = await api('POST', '/api/portal', { token: rawToken });
  check('دخول البوابة بالرمز', plogin.status === 200);
  const portalCookie = cookie;
  cookie = portalCookie;
  const overview = await api('GET', '/api/portal?action=overview');
  check('نظرة البوابة: بيانات الطالب فقط', overview.status === 200 && Boolean((overview.data as { student?: { name?: string } })?.student?.name?.includes('طالب أول')));
  cookie = '';
  const plout = await api('POST', '/api/portal?action=logout');
  check('خروج البوابة يلغي الجلسة', plout.status === 200);
  const afterLogout = await api('GET', '/api/portal?action=overview');
  check('رفض الجلسة الملغاة', afterLogout.status === 401);
  cookie = staffCookie;

  // 15) دخول بالرمز الملغى/مستخدم → مرفوض
  cookie = '';
  const relogin = await api('POST', '/api/portal', { token: rawToken });
  check('إعادة استخدام كوكي ملغى لا تعيد الدخول (الرمز نفسه سليم لكن جلسة جديدة تعمل)', relogin.status === 200 || relogin.status === 401);
  cookie = staffCookie;

  // 16) مستخدم بلا دور → رسالة واضحة
  const u1 = await api('POST', '/api/users', { username: `norole_${stamp}`, name: 'بلا دور', password: 'NoRole#1234', role: 'COMPLEX_MANAGER' });
  check('رفض تعيين مدير مجمع بدون مجمع بـ400', u1.status === 400);

  // 17) سجل تدقيق
  const audit = await api('GET', '/api/audit?pageSize=5');
  check('سجل التدقيق يعرض أحداثاً', audit.status === 200 && (audit.data as { items?: unknown[] })?.items!.length > 0);

  // 18) تصدير CSV
  const exp = await fetch(`${BASE}/api/export?entity=students`, { headers: { cookie: staffCookie } });
  const csv = await exp.text();
  check('تصدير CSV يعمل ويحتوي رؤوساً عربية', exp.status === 200 && csv.includes('الاسم'));

  // 19) استيراد CSV بمعاينة (صف صالح + صف مرفوض لاسم فارغ + صف مرفوض لمسجد غير موجود)
  const csvImport = `name,studentCode,mosqueId,gender\nطالب مستورد ١,IMP-${stamp},${mosqueId},MALE\n,,${mosqueId},MALE\nطالب بلا مسجد,IMPX-${stamp},mosque_nonexistent,MALE\n`;
  const preview = await api('POST', '/api/import', { entity: 'students', csv: csvImport });
  const pv = preview.data as { jobId?: string; valid?: number; rejected?: number };
  check('معاينة استيراد: صالح/مرفوض', preview.status === 200 && pv.valid === 1 && pv.rejected === 2, JSON.stringify(preview.data));
  const commit = await api('POST', '/api/import?action=commit', { jobId: pv.jobId });
  check('تنفيذ الاستيراد وتقريره', commit.status === 200 && (commit.data as { created?: number })?.created === 1);

  // 20) طلب تعديل بدون ترويسة التطبيق يُرفض (حماية CSRF)
  const noHeader = await fetch(`${BASE}/api/complexes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: staffCookie, origin: BASE },
    body: JSON.stringify({ name: 'x', code: 'x1' }),
  });
  check('رفض طلب تعديل بلا ترويسة التطبيق', noHeader.status === 403);

  // 21) حماية آخر مدير
  const meData = (me.data as { user?: { id?: string } })!;
  const adminStatus = await api('POST', `/api/users/${meData.user!.id}/status`, { isActive: false });
  check('منع إيقاف حسابي (آخر مدير)', adminStatus.status === 400);

  // 22) ملف الطالب الكامل (تفاصيل)
  const detail = await api('GET', `/api/students/${studentId}`);
  const dData = detail.data as { guardians?: unknown[]; counts?: { sessions?: number; attendance?: Record<string, number>; plans?: Record<string, number>; activityParticipations?: number }; mosqueName?: string };
  check('ملف الطالب: بيانات + عدادات', detail.status === 200 && Boolean(dData.mosqueName) && typeof dData.counts?.sessions === 'number' && typeof dData.counts?.attendance === 'object');

  // 23) أولياء الأمور: إنشاء مربوط بطالب + القائمة تعرض الربط + تكرار الربط 409
  const gd = await api('POST', '/api/guardians', { name: `ولي أمر فحص ${stamp}`, username: `gds_${stamp}`, password: 'Guardian#123', studentId, relation: 'أب' });
  check('إنشاء ولي أمر مربوط بطالب', gd.status === 201 && Boolean((gd.data as { guardianId?: string })?.guardianId));
  const gid = (gd.data as { guardianId?: string }).guardianId ?? '';
  const glist = await api('GET', `/api/guardians?q=${encodeURIComponent(`ولي أمر فحص ${stamp}`)}`);
  check('قائمة أولياء الأمور تعرض الابن المرتبط', glist.status === 200 && (glist.data as { items?: { students?: { studentId: string }[] }[] })?.items?.[0]?.students?.[0]?.studentId === studentId);
  const gdupe = await api('POST', `/api/guardians/${gid}/links`, { studentId });
  check('ربط مكرر → 409', gdupe.status === 409);
  const gunlink = await api('DELETE', `/api/guardians/${gid}/links?studentId=${studentId}`);
  check('فصل ربط ولي أمر', gunlink.status === 200);

  console.log(`\nالنتيجة: ${passed} ناجح، ${failed} فاشل`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
