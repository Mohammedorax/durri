// عامل خدمة دُرِّي (منصة إدارة مراكز تحفيظ القرآن) — PWA: تثبيت على الجوال وعمل دون اتصال للقشرة والأصول الثابتة
// استراتيجيات: كاش-أولاً للملفات غير القابلة للتغيير، شبكة-أولاً للتنقل مع سقوط للقشرة،
// شبكة فقط لواجهات API وأي طلب غير GET (لا تُخزَّن بيانات الطلاب في كاش المتصفح أبداً)
const VERSION = 'v3';
const SHELL_CACHE = `tahfiz-shell-${VERSION}`;
const ASSET_CACHE = `tahfiz-assets-${VERSION}`;

const SHELL_ASSETS = [
  '/',
  '/landing.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/logo.svg',
];

const FONT_ASSETS = [
  '/fonts/SAHazm-Regular.ttf', '/fonts/SAHazm-Medium.ttf',
  '/fonts/SAHazm-SemiBold.ttf', '/fonts/SAHazm-Bold.ttf',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_ASSETS)),
      caches.open(ASSET_CACHE).then((c) => c.addAll(FONT_ASSETS)),
    ]).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // كل التعديلات تمر للشبكة مباشرة
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // واجهات API: شبكة فقط — لا كاش لبيانات الطلاب أو الجلسات
  if (url.pathname.startsWith('/api/')) return;

  // التنقل: شبكة أولاً مع سقوط للقشرة (تطبيق SPA يعمل دون اتصال).
  // cache:no-store يضمن تجاوز كاش HTTP للمتصفح — نشر جديد يعني قشرة جديدة من أول زيارة
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match(url.pathname).then((m) => m || caches.match('/')))
    );
    return;
  }

  // أصول غير قابلة للتغيير: كاش-أولاً
  const immutable = url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/') ||
    /\.(woff2|svg|png|jpg|jpeg|webp|webmanifest)$/.test(url.pathname);
  if (immutable) {
    event.respondWith(
      caches.match(request).then((m) => m || fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(ASSET_CACHE).then((c) => c.put(request, copy));
        }
        return res;
      }))
    );
    return;
  }

  // بقية GET نفس الأصل: شبكة مع تحديث الكاش في الخلفية (stale-while-revalidate)
  event.respondWith(
    caches.match(request).then((m) => {
      const network = fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(ASSET_CACHE).then((c) => c.put(request, copy));
        }
        return res;
      }).catch(() => m);
      return m || network;
    })
  );
});
