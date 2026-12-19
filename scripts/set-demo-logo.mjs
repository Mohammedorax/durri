#!/usr/bin/env node
/* ضبط شعار المعاينة: يقرأ SVG من ملف ويحوّله لرابط بيانات ويحفظه في إعدادات الهوية عبر API */
import { readFileSync } from 'node:fs';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="24" fill="#047857"/>
  <path d="M84 34a26 26 0 1 0 0 42 21 21 0 1 1 0-42z" fill="#fefce8"/>
  <path d="M28 76c10-6 22-6 30 0v26c-8-6-20-6-30 0zM60 76c8-6 20-6 30 0v26c-10-6-22-6-30 0z" fill="#fefce8" opacity="0.92"/>
  <path d="M38 84h12M38 90h12M78 84h12M78 90h12" stroke="#047857" stroke-width="3" stroke-linecap="round"/>
</svg>`;
const logoUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
console.log('طول رابط البيانات:', logoUrl.length);

const BASE = 'http://127.0.0.1:3000';
const headers = { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', origin: BASE };

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers,
  body: JSON.stringify({ username: 'demo_admin', password: 'Admin#12345' }),
});
const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
if (!cookie) throw new Error('فشل الدخول');

const put = await fetch(`${BASE}/api/settings`, {
  method: 'PUT',
  headers: { ...headers, cookie },
  body: JSON.stringify({ section: 'identity', complexId: null, value: { theme: 'emerald', logoUrl } }),
});
console.log('حفظ الشعار:', put.status);
const id = await (await fetch(`${BASE}/api/identity`)).json();
const roundTrip = Buffer.from(id.logoUrl.split(',')[1], 'base64').toString().length;
console.log('تحقق الترميم: طول SVG بعد الفك', roundTrip, '| ينتهي بـ', JSON.stringify(Buffer.from(id.logoUrl.split(',')[1], 'base64').toString().slice(-20)));
