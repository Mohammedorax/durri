'use client';

// تسجيل عامل الخدمة في الإنتاج فقط — في التطوير قد يعطل التحميل السريع (HMR)
import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
