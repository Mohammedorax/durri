#!/usr/bin/env node
/* اختبار هوية المجمع المستقلة: دخول demo_manager، حفظ استثناء (ثيم نيلي + درع نيلي)،
   ثم التحقق أن جلسة المدير ترى هوية مجمعه بينما الزوار العامون يبقون على زمردی */
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3000';
const H = { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', origin: BASE };

async function login(u, p) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: H, body: JSON.stringify({ username: u, password: p }) });
  if (!r.ok) throw new Error(`فشل دخول ${u} → ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const cookie = await login('demo_manager', 'Tahfiz#2026');
const me = await (await fetch(`${BASE}/api/auth/me`, { headers: { cookie } })).json();
const complexId = me.scope.complexId;
console.log('نطاق المدير:', JSON.stringify(me.identity), '| complexId:', complexId);

const logo2 = readFileSync('/tmp/logo2.b64', 'utf8').trim();
const put = await fetch(`${BASE}/api/settings`, {
  method: 'PUT', headers: { ...H, cookie },
  body: JSON.stringify({ section: 'identity', complexId, value: { theme: 'indigo', logoUrl: logo2 } }),
});
console.log('حفظ استثناء المجمع:', put.status);

const me2 = await (await fetch(`${BASE}/api/auth/me`, { headers: { cookie } })).json();
console.log('هوية المدير بعد الاستثناء:', me2.identity.theme, me2.identity.logoUrl ? 'شعار الدرع النيلي ✓' : 'بلا شعار!', '| اسم المنظمة:', me2.identity.organizationName);

const pub = await (await fetch(`${BASE}/api/identity`)).json();
console.log('الهوية العامة (للزوار):', pub.theme, '| الشعار العام سليم:', pub.logoUrl.startsWith('data:image/') ? 'نعم ✓' : 'مفقود!');

// دخول المشرف العام للتأكد أنه يبقى على الهوية العامة
const adminCookie = await login('demo_admin', 'Admin#12345');
const admin = await (await fetch(`${BASE}/api/auth/me`, { headers: { cookie: adminCookie } })).json();
console.log('هوية المشرف العام:', admin.identity.theme, admin.identity.logoUrl?.startsWith('data:image/') ? 'شعار عام ✓' : '؟');
