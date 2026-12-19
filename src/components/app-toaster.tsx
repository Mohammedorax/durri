'use client';

// إشعارات Sonner تتبع اتجاه اللغة الحية (خارج شجرة LangProvider الموضوعة في صفحة الجذر)
import { useSyncExternalStore } from 'react';
import { Toaster } from '@/components/ui/sonner';

function subscribe(cb: () => void) {
  window.addEventListener('tahfiz-lang', cb);
  return () => window.removeEventListener('tahfiz-lang', cb);
}
const getSnapshot = (): 'rtl' | 'ltr' => (document.documentElement.dir === 'ltr' ? 'ltr' : 'rtl');
const getServerSnapshot = (): 'rtl' | 'ltr' => 'rtl';

export function AppToaster() {
  const dir = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return <Toaster position="top-center" dir={dir} richColors />;
}
