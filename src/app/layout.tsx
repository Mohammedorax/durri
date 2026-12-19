import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { PRELOAD_THEME_SNIPPET, CHROME_COLORS } from "@/lib/theme";

export const metadata: Metadata = {
  title: "دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم",
  description: "دُرِّي — منصة إدارية متكاملة لإدارة المجمعات والمساجد وحلقات التحفيظ والطلاب والجلسات والحضور والتقارير",
  applicationName: "دُرِّي",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icon.svg" }, { url: "/favicon.ico", sizes: "32x32" }], apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        {/* الطبقة 0 — قرار المظهر قبل أول رسم: لا وميض فاتح لمستخدم الليل ولا العكس.
            السكربت مصدره PRELOAD_THEME_SNIPPET في lib/theme.ts (مصدر الحقيقة الواحد). */}
        <script dangerouslySetInnerHTML={{ __html: PRELOAD_THEME_SNIPPET }} />
        {/* لون شريط متصفح الجوال: وسمان بmedia للمتصفحات الداعمة، ووسم ديناميكي يزامنه المظهر runtime */}
        <meta name="theme-color" content={CHROME_COLORS.light} media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content={CHROME_COLORS.dark} media="(prefers-color-scheme: dark)" />
        <meta name="theme-color" content={CHROME_COLORS.light} />
      </head>
      {/* preload لأثقل ثلاثة أوزان استخداماً (نص/عناوين/شعارات): يقتصّ الفلاش النصي (FOUT) في أول رسم */}
      <link rel="preload" href="/fonts/SAHazm-Regular.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      <link rel="preload" href="/fonts/SAHazm-SemiBold.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      <link rel="preload" href="/fonts/SAHazm-Bold.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      <body className="antialiased bg-background text-foreground font-sans">
        <ServiceWorkerRegister />
        {children}
        <Toaster position="top-center" dir="rtl" richColors />
      </body>
    </html>
  );
}
