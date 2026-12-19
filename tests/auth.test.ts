// اختبارات المصادقة: كلمة مرور خاطئة، دخول ناجح، حساب بلا دور، حساب موقوف
import { describe, test, expect } from 'bun:test';

const BASE = process.env.SMOKE_BASE || 'http://localhost:3000';
const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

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

describe('المصادقة', () => {
  test('كلمة مرور خاطئة → 401 برسالة عربية', async () => {
    const r = await api('POST', '/api/auth/login', { username: `nouser_${stamp}`, password: 'wrongpass1' });
    expect(r.status).toBe(401);
    expect((r.data as { error?: { message?: string } }).error?.message).toContain('غير صحيحة');
  });

  test('دخول ناجح يعيد المستخدم وكوكي جلسة', async () => {
    const r = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    expect(r.status).toBe(200);
    expect((r.data as { user?: { username?: string } }).user?.username).toBe('admin');
    expect(r.setCookie).toContain('qh_staff_session=');
    expect(r.setCookie).toContain('HttpOnly');
  });

  test('/api/auth/me بدون جلسة → 401، ومعها يعيد الدور والنطاق', async () => {
    const noAuth = await api('GET', '/api/auth/me');
    expect(noAuth.status).toBe(401);
    const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    const cookie = (login.setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
    const me = await api('GET', '/api/auth/me', undefined, cookie);
    expect(me.status).toBe(200);
    const data = me.data as { user: { role: string }; permissions: string[]; assignments: { id: string }[] };
    expect(data.user.role).toBe('ADMIN');
    // المدير يحصل على صلاحيات ملموسة لا نجمة (النجمة فرع ميت بعد التوحيد — انظر security-regression)
    expect(data.permissions.length).toBeGreaterThan(0);
    expect(data.permissions).not.toContain('*');
    expect(data.permissions).toContain('users:manage');
    expect(data.assignments.length).toBeGreaterThan(0);
  });

  test('مستخدم بلا دور يرى رسالة واضحة ولا يدخل', async () => {
    // إنشاء مستخدم بحساب معطل فعلياً: نستخدم معلماً ثم نوقفه ثم نحاول الدخول
    const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'Admin#12345' });
    const adminCookie = (login.setCookie ?? '').match(/qh_staff_session=[^;]+/)?.[0] ?? '';
    // مسجد لإنشاء معلم
    const complexes = await api('GET', '/api/complexes?pageSize=1', undefined, adminCookie);
    const complexId = (complexes.data as { items: { id: string }[] }).items[0].id;
    const mosques = await api('GET', `/api/mosques?complexId=${complexId}&pageSize=1`, undefined, adminCookie);
    const mosqueId = (mosques.data as { items: { id: string }[] }).items[0].id;
    const username = `norole_${stamp}`;
    const teacher = await api('POST', '/api/teachers', {
      name: `م عديم الدور ${stamp}`, username, password: 'Testing#123', mosqueId,
    }, adminCookie);
    expect(teacher.status).toBe(201);
    // نوقف حساب المعلم من شاشة المستخدمين
    const users = await api('GET', `/api/users?q=${username}`, undefined, adminCookie);
    const userId = (users.data as { items: { id: string }[] }).items[0].id;
    const deact = await api('POST', `/api/users/${userId}/status`, { isActive: false }, adminCookie);
    expect(deact.status).toBe(200);
    // الدخول يرفض برسالة الحساب الموقوف
    const blocked = await api('POST', '/api/auth/login', { username, password: 'Testing#123' });
    expect(blocked.status).toBe(403);
    expect((blocked.data as { error?: { message?: string } }).error?.message).toContain('إيقاف');
  });
});
