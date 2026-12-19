'use client';

// الجذر: جهاز توجيه SPA على المسار / فقط، مع هيكل إداري عربي RTL واستجابة للجوال
import { useEffect, useState, useCallback, useRef, type UIEvent } from 'react';
import dynamic from 'next/dynamic';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api, ApiError, SESSION_EXPIRED_EVENT, SESSION_EXPIRED_MESSAGE, errorMessage } from '@/lib/api-client';
import { useAuthStore, applyBrandTheme, applyFavicon, type Assignment } from '@/lib/store';
import { hasPermission } from '@/lib/permissions';
import { LoginScreen } from '@/components/screens/login';
import { PortalApp } from '@/components/screens/portal';
import { ScreenBoundary } from '@/components/error-boundary';
import { CommandPalette } from '@/components/command-palette';
import { NotificationsBell } from '@/components/notifications';
import { LangProvider, useLang, tr } from '@/lib/i18n';
import { NAV, NAV_GROUPS, pushRecentNav, scopeShort, type NavItem } from '@/lib/nav';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { ArrowUp, BookOpen, ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, GraduationCap, ShieldCheck, Search, Languages } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

// الشاشات الثقيلة (رسوم، محررات قوالب، جداول تقارير…) تُحمَّل عند الحاجة فقط — شاشة الدخول لا تدفع ثمن حزمها
function ScreenLoading() {
  return (
    <div className="flex min-h-48 items-center justify-center" role="status" aria-label={tr("جارٍ تحميل الشاشة")}>
      <div className="size-7 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden />
    </div>
  );
}
const DashboardScreen = dynamic(() => import('@/components/screens/dashboard').then((m) => m.DashboardScreen), { loading: ScreenLoading });
const FollowupScreen = dynamic(() => import('@/components/screens/followup').then((m) => m.FollowupScreen), { loading: ScreenLoading });
const OrgScreen = dynamic(() => import('@/components/screens/org').then((m) => m.OrgScreen), { loading: ScreenLoading });
const UsersScreen = dynamic(() => import('@/components/screens/users').then((m) => m.UsersScreen), { loading: ScreenLoading });
const StudentsScreen = dynamic(() => import('@/components/screens/students').then((m) => m.StudentsScreen), { loading: ScreenLoading });
const TeachersScreen = dynamic(() => import('@/components/screens/teachers').then((m) => m.TeachersScreen), { loading: ScreenLoading });
const HalaqatScreen = dynamic(() => import('@/components/screens/halaqat').then((m) => m.HalaqatScreen), { loading: ScreenLoading });
const LevelsScreen = dynamic(() => import('@/components/screens/levels').then((m) => m.LevelsScreen), { loading: ScreenLoading });
const SessionsScreen = dynamic(() => import('@/components/screens/sessions').then((m) => m.SessionsScreen), { loading: ScreenLoading });
const AttendanceScreen = dynamic(() => import('@/components/screens/attendance').then((m) => m.AttendanceScreen), { loading: ScreenLoading });
const ActivitiesScreen = dynamic(() => import('@/components/screens/activities').then((m) => m.ActivitiesScreen), { loading: ScreenLoading });
const PlansScreen = dynamic(() => import('@/components/screens/plans').then((m) => m.PlansScreen), { loading: ScreenLoading });
const PlanTemplatesScreen = dynamic(() => import('@/components/screens/plan-templates').then((m) => m.PlanTemplatesScreen), { loading: ScreenLoading });
const StudentPlansScreen = dynamic(() => import('@/components/screens/student-plans').then((m) => m.StudentPlansScreen), { loading: ScreenLoading });
const GuardiansScreen = dynamic(() => import('@/components/screens/guardians').then((m) => m.GuardiansScreen), { loading: ScreenLoading });
const SettingsScreen = dynamic(() => import('@/components/screens/settings').then((m) => m.SettingsScreen), { loading: ScreenLoading });
const ReportsScreen = dynamic(() => import('@/components/screens/reports').then((m) => m.ReportsScreen), { loading: ScreenLoading });
const TokensScreen = dynamic(() => import('@/components/screens/tokens').then((m) => m.TokensScreen), { loading: ScreenLoading });
const AuditScreen = dynamic(() => import('@/components/screens/audit').then((m) => m.AuditScreen), { loading: ScreenLoading });
const PermissionsScreen = dynamic(() => import('@/components/screens/permissions').then((m) => m.PermissionsScreen), { loading: ScreenLoading });
const DataScreen = dynamic(() => import('@/components/screens/data').then((m) => m.DataScreen), { loading: ScreenLoading });
const MyProgressScreen = dynamic(() => import('@/components/screens/my-progress').then((m) => m.MyProgressScreen), { loading: ScreenLoading });
const PayrollScreen = dynamic(() => import('@/components/screens/payroll').then((m) => m.PayrollScreen), { loading: ScreenLoading });
const ExamsScreen = dynamic(() => import('@/components/screens/exams').then((m) => m.ExamsScreen), { loading: ScreenLoading });
const CertificatesScreen = dynamic(() => import('@/components/screens/certificates').then((m) => m.CertificatesScreen), { loading: ScreenLoading });

const queryClient = new QueryClient({
  // staleTime 30 ثانية: التنقل بين الشاشات يعيد استخدام البيانات الطازجة بدل إعادة الجلب عند كل تركيب
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 } },
});

/** تنقّل بتغيير الـ hash فقط (بلا إعادة تحميل) — خارج جسم المكوّن فلا يُعدَّل كائن عام أثناء الرسم */
function goTo(hash: string) {
  window.location.hash = hash;
}

/** يعيد رندر الشجرة كلها عند تبديل اللغة: النصوص تمر عبر tr() وتقرأ اللغة الحية أثناء الرندر */
function AppWithLang() {
  useLang();
  return <App />;
}

export default function Home() {
  return (
    <QueryClientProvider client={queryClient}>
      <LangProvider>
        <AppWithLang />
      </LangProvider>
    </QueryClientProvider>
  );
}

function useHashRoute(): [string, (r: string) => void] {
  // يبدأ المسار بالافتراضي على الخادم والعميل معاً ثم يُزامَن من الـ hash بعد التركيب —
  // قراءة window.location.hash في مُهيّئ الحالة كانت تكسر الترطيب على #/portal المباشر
  const [route, setRoute] = useState('#/dashboard');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash || '#/dashboard');
    onChange();
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((r: string) => { goTo(r); }, []);
  return [route, navigate];
}

function App() {
  const [route] = useHashRoute();
  const { session, ready, setSession, setReady, logout } = useAuthStore();
  const [bootError, setBootError] = useState<string | null>(null);

  // لا ضبط حالة متزامن هنا: مسح خطأ الإقلاع يتم من معالج «إعادة المحاولة» لا من جسم الدالة
  const loadMe = useCallback(() => {
    api('/api/auth/me')
      .then((data) => {
        setSession(data as never);
        setReady(true);
        // الهوية الموحدة: السمة والشعار والأيقونة تنطبق فور تحميل الجلسة (حسب نطاق الجلسة النشط)
        const identity = (data as { identity?: { theme?: string; logoUrl?: string } }).identity;
        applyBrandTheme(identity?.theme);
        applyFavicon(identity?.logoUrl);
      })
      .catch((e: unknown) => {
        // 401 = لا جلسة (طبيعي) فنعرض الدخول. أي خطأ آخر = شبكة/خادم: إعادة محاولة
        // بدل طرد المستخدم إلى شاشة دخول لا تنفع — كانت كل الأخطاء تُخرج المستخدم كأن جلسته انتهت
        if (e instanceof ApiError && e.status === 401) logout();
        else setBootError(errorMessage(e, tr('تعذر الاتصال بالخادم')));
        setReady(true);
      });
  }, [setSession, setReady, logout]);

  useEffect(() => {
    if (!session && !ready) loadMe();
  }, [session, ready, loadMe]);

  // التنقل بين الدخول والبوابة والتطبيق يبدأ من أعلى الصفحة — لا يورث تمرير الشاشة السابقة
  const signedIn = !!session;
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [route, signedIn]);

  // بوابة ولي الأمر مستقلة تماماً عن جلسة الموظفين
  if (route.startsWith('#/portal')) {
    return <PortalApp />;
  }

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center"><div className="size-8 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" aria-hidden /></div>;
  }

  if (!session) {
    if (bootError) return <BootError message={bootError} onRetry={() => { setBootError(null); loadMe(); }} />;
    return <LoginScreen onDone={loadMe} onPortal={() => { window.location.hash = '#/portal'; }} />;
  }

  return <Shell route={route} />;
}

/** تعذّر التحقق من الجلسة عند الإقلاع: سبب واضح وإعادة محاولة — لا شاشة دخول تخفي الخلل */
function BootError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center">
        <h1 className="font-display text-xl font-bold">{tr("تعذر تحميل الجلسة")}</h1>
        <p className="mt-2 text-sm text-destructive">{message}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tr("بياناتك محفوظة على الخادم — أعد المحاولة عندما يعود الاتصال.")}</p>
        <Button className="mt-4" onClick={onRetry}>{tr("إعادة المحاولة")}</Button>
      </div>
    </div>
  );
}

function Shell({ route }: { route: string }) {
  const session = useAuthStore((s) => s.session)!;
  const logout = useAuthStore((s) => s.logout);
  const currentKey = (route.replace('#/', '') || 'dashboard').split('?')[0];
  const items = NAV.filter((n) => !n.perm || hasPermission(session.permissions, n.perm));
  // لوحة الجوال مُتحكَّم بها: تُغلق عند كل تغيّر مسار — حتى الرجوع بالمتصفح — عبر hashchange
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const close = () => setMenuOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);

  // انتهاء الجلسة (401 من أي طلب): الخروج مرة واحدة مع مسح الذاكرة — وإلا بقيت بيانات
  // المستخدم السابق في الكاش ودُوّرت له رسالة لكل استعلام فاشل
  useEffect(() => {
    const onExpired = () => {
      useAuthStore.getState().logout();
      queryClient.clear();
      toast.error(tr(SESSION_EXPIRED_MESSAGE), { id: 'qh-session-expired' });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  // وضع القضيب: قائمة أيقونات مضغوطة للشاشات الكبيرة — قرار المستخدم يبقى بين الزيارات
  const [rail, setRail] = useState(() => {
    if (typeof window === 'undefined') return false;
    try { return localStorage.getItem(NAV_RAIL_KEY) === '1'; } catch { return false; }
  });
  const toggleRail = () => setRail((r) => {
    const next = !r;
    try { localStorage.setItem(NAV_RAIL_KEY, next ? '1' : '0'); } catch { /* بلا تخزين — يبقى للجلسة */ }
    return next;
  });

  // لوحة الأوامر ⌘K: تُفتح من الاختصار أو زر الترويسة، وسجل المواضع الأخيرة يتغذى من التنقل
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => { pushRecentNav(currentKey); }, [currentKey]);

  // حاوية التمرير الرئيسية: تبدأ من الأعلى عند كل تنقل، ويظهر زر «العودة للأعلى» بعد النزول
  const mainRef = useRef<HTMLElement>(null);
  const [showTop, setShowTop] = useState(false);
  const showTopRef = useRef(false);
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    // تصفير فوري لا يمر بحركة التمرير الناعمة المفعّلة على الحاوية
    const previous = el.style.scrollBehavior;
    el.style.scrollBehavior = 'auto';
    el.scrollTop = 0;
    el.style.scrollBehavior = previous;
    showTopRef.current = false;
    setShowTop(false);
  }, [currentKey]);
  const onMainScroll = (e: UIEvent<HTMLElement>) => {
    const next = e.currentTarget.scrollTop > 360;
    if (next !== showTopRef.current) {
      showTopRef.current = next;
      setShowTop(next);
    }
  };
  const scrollMainToTop = () => {
    const el = mainRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  // تسجيل الخروج يمسح الذاكرة كلها: مستخدم آخر على الجهاز نفسه لا يرى قوائم سابقه من الكاش
  const doLogout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    logout();
    queryClient.clear();
  };

  // قفل متزامن: اختيار نطاق مرتين متتاليتين لا يرسل طلبين متنافسين على الجلسة
  const switching = useRef(false);
  const switchScope = async (assignmentId: string) => {
    if (switching.current) return;
    switching.current = true;
    try {
      await api('/api/auth/switch-scope', { method: 'POST', body: { assignmentId } });
      const me = await api('/api/auth/me');
      useAuthStore.getState().setSession(me as never);
      // تبديل النطاق يجلب هويته (سمة/شعار/اسم) إن كان للمجمع استثناء خاص
      const identity = (me as { identity?: { theme?: string; logoUrl?: string } }).identity;
      applyBrandTheme(identity?.theme);
      applyFavicon(identity?.logoUrl);
      // مسح كامل لا إبطال: إبطال المفاتيح يُبقي المُخزَّن الطازج من النطاق السابق فتظهر
      // بيانات نطاق آخر حتى ينتهي الاستعلام الجديد — وتصفير الشاشة إلى اللوحة لأن الشاشة
      // الحالية قد لا تكون متاحة في النطاق الجديد
      queryClient.clear();
      toast.success(tr('تم تبديل النطاق النشط'));
      if (currentKey !== 'dashboard') goTo('#/dashboard');
    } catch (e) { toast.error(errorMessage(e)); }
    finally { switching.current = false; }
  };

  const { lang, dir, t } = useLang();
  const activeNav = NAV.find((n) => n.key === currentKey);
  const activeLabel = activeNav ? (lang === 'en' && activeNav.labelEn ? activeNav.labelEn : activeNav.label) : tr('اللوحة');

  // المظهر: المنطق كله في lib/theme.ts (مصدر الحقيقة) — لا حالة ولا localStorage هنا
  return (
    // قصد هيكل تطبيق: القشرة بارتفاع الشاشة الكامل بلا تمرير جسم — الترويسة والقائمة مثبتتان
    // دائماً، والتمرير حكرٌ على منطقة المحتوى الداخلية فقط
    <div className="h-dvh overflow-hidden flex flex-col">
      {/* ضمانة inline للتمويه الخلفي: أهداف البناء قد تسقط الخاصية القياسية فتبقى البادئة وحدها */}
      <header
        className="glass-chrome sticky top-0 z-40 border-b"
        style={{ backdropFilter: 'blur(20px) saturate(1.5)', WebkitBackdropFilter: 'blur(20px) saturate(1.5)' }}
      >
        {/* شعرة الهويّ: تدرّج لوني رقيق أسفل الترويسة يربطها بالهوية */}
        <div className="h-[2px] w-full bg-gradient-to-l from-brand via-brand/40 to-transparent" aria-hidden />
        <div className="flex items-center gap-1.5 px-2 md:gap-3 md:px-4 h-14">
          {/* قائمة الجوال */}
          <div className="md:hidden">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={tr("القائمة")} aria-expanded={menuOpen}>
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side={dir === 'rtl' ? 'right' : 'left'} dir={dir} className="glass-panel w-72 overflow-y-auto overscroll-contain flex flex-col">
                <SheetTitle className="flex items-center gap-2">
                  {session.identity?.logoUrl ? (
                    <img src={session.identity.logoUrl} alt={tr("شعار المجمع")} className="size-6 rounded-md border bg-white object-contain" />
                  ) : (
                    <BookOpen className="size-5 text-brand" aria-hidden />
                  )}
                  {session.identity?.organizationName || tr('دُرِّي')}
                </SheetTitle>
                {/* سطر النطاق: أين أنت الآن — يوازن breadcrumb الترويسة على الجوال */}
                {session.identity?.organizationName ? (
                  <p className="text-xs text-muted-foreground">{tr("النطاق النشط:")}{' '}{scopeShort(session.assignments.find((a) => a.id === session.activeAssignmentId) ?? session.assignments[0])}</p>
                ) : null}
                <NavList items={items} currentKey={currentKey} onNavigate={() => setMenuOpen(false)} />
                {/* ذيل اللوحة: مسارا الحساب متاحان بدون الغرق في قائمة الحساب العلوية */}
                <div className="mt-auto border-t pt-3 pb-2 space-y-1">
                  <a href="#/portal"
                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                    <GraduationCap className="size-4" aria-hidden /> {t('palette.portal')}
                  </a>
                  <button type="button" onClick={doLogout}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/10">
                    <LogOut className="size-4" aria-hidden /> {t('palette.logout')}
                  </button>
                </div>
              </SheetContent>
            </Sheet>
          </div>

          <a href="#/dashboard" className="flex h-10 items-center gap-2 font-bold text-sm md:text-base">
            {session.identity?.logoUrl ? (
              <img src={session.identity.logoUrl} alt={tr("شعار المجمع")} className="size-8 rounded-lg border bg-white object-contain p-0.5" />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-lg bg-brand-soft">
                <BookOpen className="size-5 text-brand" aria-hidden />
              </span>
            )}
            <span className="hidden sm:inline">{session.identity?.organizationName || tr('منصة إدارة التحفيظ')}</span>
            <span className="sm:hidden">{session.identity?.organizationName ? session.identity.organizationName.slice(0, 12) : tr('التحفيظ')}</span>
          </a>

          <span className="hidden md:inline text-sm text-muted-foreground">/ {activeLabel}</span>

          <div className="ms-auto flex items-center gap-2">
            {/* لوحة الأوامر: كل المنصة على بعد Ctrl+K — الزر يذكّر بالاختصار ويخدم من لا يعرفه */}
            <Button variant="outline" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setPaletteOpen(true)}>
              <Search className="size-4" aria-hidden />
              <span className="sr-only">{tr("فتح لوحة الأوامر —")}{' '}</span>
              <span className="hidden lg:inline text-xs">{t('header.quickSearch')}</span>
              <kbd className="hidden md:inline-flex h-5 items-center rounded border bg-muted px-1.5 font-mono text-[11px]" dir="ltr">Ctrl K</kbd>
            </Button>
            {/* صندوق الإشعارات: عدّاد غير المقروء + وارد متكامل + تأليف للإدارة */}
            <NotificationsBell />
            {/* مبدّل اللغة: عربي RTL ↔ English LTR — القرار يبقى بين الزيارات */}
            <LangToggle />
            {/* تبديل النطاق النشط */}
            {session.assignments.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="max-w-44 gap-1" aria-label={tr("تبديل النطاق النشط")}>
                    <span className="truncate">
                      {session.assignments.find((a) => a.id === session.activeAssignmentId)
                        ? scopeShort(session.assignments.find((a) => a.id === session.activeAssignmentId)!)
                        : tr('نطاق')}
                    </span>
                    <ChevronDown className="size-4 shrink-0" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>{t('header.scope')}</DropdownMenuLabel>
                  {session.assignments.map((a) => (
                    <DropdownMenuItem key={a.id} onClick={() => switchScope(a.id)}>
                      {scopeShort(a)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}

            {/* المظهر: مبدّل موحد مكشوف بنقرة واحدة (فاتح/داكن/وفق النظام) */}
            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1" aria-label={tr("قائمة الحساب")}>
                  <span className="size-7 rounded-full bg-gradient-to-bl from-brand to-brand-strong text-white flex items-center justify-center text-xs font-bold shadow-sm">
                    {session.user.name.slice(0, 1)}
                  </span>
                  <span className="hidden sm:inline max-w-28 truncate">{session.user.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{session.user.name}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <a href="#/portal"><DropdownMenuItem><GraduationCap className="size-4 me-2" aria-hidden /> {t('palette.portal')}</DropdownMenuItem></a>
                <DropdownMenuItem onClick={doLogout} className="text-destructive">
                  <LogOut className="size-4 me-2" aria-hidden /> {t('header.logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* القائمة الجانبية للشاشات الكبيرة: عرضان — لوحة كاملة أو قضيب أيقونات، والانتقال ناعم */}
        <aside className={`glass-chrome relative hidden md:flex shrink-0 border-e transition-[width] duration-300 ease-[var(--ease-soft)] ${rail ? 'w-[4.75rem]' : 'w-60'}`}>
          {/* شعرة الهوية الرأسية: امتداد لشعرة الترويسة يربط تقسيم الشاشة بالهوية */}
          <div className="pointer-events-none absolute inset-y-0 end-0 w-[2px] bg-gradient-to-b from-brand/60 via-brand/25 to-transparent" aria-hidden />
          <div className="sticky top-14 flex h-full w-full flex-col p-3">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-1">
              <NavList items={items} currentKey={currentKey} rail={rail} />
            </div>
            {/* مفتاح العرض: لوحة ↔ قضيب — في ذيل القائمة كعرف واجهات سطح المكتب */}
            <div className={`mt-2 border-t pt-2 ${rail ? 'flex justify-center' : ''}`}>
              <TooltipProvider delayDuration={200}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={rail ? tr('توسيع القائمة الجانبية') : tr('تصغير القائمة الجانبية')} aria-pressed={rail} onClick={toggleRail}>
                      {rail ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side={dir === 'rtl' ? 'left' : 'right'}>{rail ? tr('توسيع القائمة') : tr('تصغير القائمة')}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </aside>

        <main
          ref={mainRef}
          onScroll={onMainScroll}
          tabIndex={0}
          className="app-scroll flex-1 min-h-0 min-w-0 overflow-y-auto p-3 md:px-8 md:py-6 max-w-full scroll-pt-24 md:scroll-pt-28 scroll-pb-24 focus-visible:outline-offset-[-2px]"
        >
          {/* مفتاح المسار يعيد تركيب الشاشة فتدخل بحركة منسّقة عند كل تنقل */}
          <ScreenBoundary key={currentKey}>
            <div className="animate-enter">
              <Screen currentKey={currentKey} />
            </div>
          </ScreenBoundary>
        </main>
      </div>

      {/* العودة للأعلى: يظهر بعد النزول في منطقة التمرير ويعيد إليها الصعود بسلاسة */}
      <button
        type="button"
        onClick={(e) => {
          scrollMainToTop();
          // لا يبقى التركيز على زر سيختفي عند الأعلى — يعود إلى بند التنقل النشط إن وُجد
          const active = document.querySelector<HTMLElement>('nav a[aria-current="page"]');
          if (active) active.focus({ preventScroll: true });
          else e.currentTarget.blur();
        }}
        aria-label={tr("العودة إلى أعلى الصفحة")}
        title={tr("العودة إلى الأعلى")}
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        className={`glass-chrome fixed end-5 z-30 flex size-10 items-center justify-center rounded-full border text-brand shadow-lg transition-[opacity,transform] duration-300 ease-[var(--ease-soft)] motion-reduce:transition-none ${showTop ? 'opacity-100 translate-y-0' : 'pointer-events-none translate-y-2 opacity-0'}`}
      >
        <ArrowUp className="size-4" aria-hidden />
      </button>

      {/* لوحة الأوامر العالمية — تعيش داخل Shell فترث الجلسة والصلاحيات والنطاقات */}
      <CommandPalette open={paletteOpen} setOpen={setPaletteOpen} items={items} currentKey={currentKey}
        assignments={session.assignments} onSwitchScope={switchScope} onLogout={doLogout}
        canStudents={hasPermission(session.permissions, 'students:read')} />
    </div>
  );
}

/** مفتاح حفظ المجموعات المطوية — قرار المستخدم يبقى بين الزيارات (نفس عائلة مفاتيح المظهر) */
const NAV_COLLAPSED_KEY = 'tahfiz-nav-collapsed';
/** مفتاح وضع القضيب (قائمة أيقونات) للشاشات الكبيرة — عائلة المفاتيح نفسها */
const NAV_RAIL_KEY = 'tahfiz-nav-rail';

function NavList({ items, currentKey, rail = false, onNavigate }: { items: NavItem[]; currentKey: string; rail?: boolean; onNavigate?: () => void }) {
  const { lang, dir } = useLang();
  const navRef = useRef<HTMLElement>(null);
  // المجموعات المطوية كما حفظها المستخدم — تُقرأ مرة عند التركيب وتُكتب عند كل طي/فتح
  const [collapsed, setCollapsed] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(NAV_COLLAPSED_KEY) ?? '[]');
      return Array.isArray(saved) ? saved.filter((t): t is string => typeof t === 'string') : [];
    } catch {
      return [];
    }
  });

  // المجموعة الحالية مشتقة من المسار لا محفوظة: موقعك مفتوح ومرئي دائماً حتى لو طُويت سابقاً
  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.key === currentKey))?.title;

  // التعامل مع التغيّرات: كل تغيّر مسار (تنقل، رجوع بالمتصفح، رابط مباشر) يمرّر البند النشط إلى مجال الرؤية
  useEffect(() => {
    const active = navRef.current?.querySelector('a[aria-current="page"]');
    if (!active) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // إطار واحد ينتظر انفتاح المجموعة قبل القياس
    requestAnimationFrame(() => active.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' }));
  }, [currentKey]);

  const toggle = (title: string) => {
    setCollapsed((c) => {
      const next = c.includes(title) ? c.filter((t) => t !== title) : [...c, title];
      try {
        localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        /* بلا تخزين — الطي يعمل للجلسة الحالية فقط */
      }
      return next;
    });
  };

  // الأقسام المرئية بترتيبها بعد فلترة الصلاحيات، وفواصل زخرفية (الخط) بينها لا بعدها
  const visible = NAV_GROUPS.map((g) => ({ group: g, groupItems: g.items.filter((it) => items.some((i) => i.key === it.key)) })).filter((x) => x.groupItems.length);

  return (
    <TooltipProvider delayDuration={200}>
      <nav ref={navRef} aria-label={tr("التنقل الرئيسي")} className="space-y-1">
        {visible.map(({ group, groupItems }, idx) => {
          // وضع القضيب: بلا رؤوس أقسام — خط زخرفي قصير يفصل الأقسام والأيقونات تتكلم
          if (rail) {
            return (
              <div key={group.title} className="space-y-0.5">
                {idx > 0 ? <div className="khat mx-3 my-2 opacity-40" aria-hidden /> : null}
                {groupItems.map((n) => (
                  <NavLink key={n.key} n={n} active={currentKey === n.key} rail onNavigate={onNavigate} />
                ))}
              </div>
            );
          }
          const open = !collapsed.includes(group.title) || group.title === activeGroup;
          return (
            <div key={group.title}>
              {idx > 0 ? <div className="khat mx-2.5 mb-1.5 opacity-45" aria-hidden /> : null}
              <Collapsible open={open} onOpenChange={() => toggle(group.title)} className="pt-1 first:pt-0">
                {/* رأس القسم: أيقونته ثم سهم الاتجاه + العنوان + عدّاد البنود — والقسم النشط يتلون بالهويّ */}
                <CollapsibleTrigger className={`group flex w-full items-center gap-1.5 rounded-md px-2.5 py-2.5 text-[11px] font-bold transition-colors select-none hover:bg-muted hover:text-foreground ${group.title === activeGroup ? 'text-brand-strong' : 'text-muted-foreground/85'}`}>
                  <group.icon className={`size-3 shrink-0 ${group.title === activeGroup ? 'text-brand' : 'opacity-70'}`} aria-hidden />
                  <ChevronDown className={`size-3.5 shrink-0 transition-transform duration-200 ${open ? '' : 'rotate-90'}`} aria-hidden />
                  <span className="flex-1 text-start">{lang === 'en' && group.titleEn ? group.titleEn : group.title}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold transition-colors group-hover:bg-background ${group.title === activeGroup ? 'bg-brand-soft text-brand-strong' : 'bg-muted text-muted-foreground/80'}`} aria-hidden>
                    {groupItems.length}
                  </span>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  {groupItems.map((n) => (
                    <NavLink key={n.key} n={n} active={currentKey === n.key} onNavigate={onNavigate} />
                  ))}
                </CollapsibleContent>
              </Collapsible>
            </div>
          );
        })}
      </nav>
    </TooltipProvider>
  );
}

/** بند تنقل واحد بلوحين: لوحة كاملة بنص، أو قضيب أيقونة بتلميح Radix (لا يُقص بحاوية التمرير).
    المؤشر النشط شريط حافة البداية ينهض بحركة spring، والنشط تدرّج هويّ هادئ. */
function NavLink({ n, active, rail = false, onNavigate }: { n: NavItem; active: boolean; rail?: boolean; onNavigate?: () => void }) {
  const { lang, dir } = useLang();
  const label = lang === 'en' && n.labelEn ? n.labelEn : n.label;
  const indicator = (
    <span aria-hidden
      className={`absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-brand transition-all duration-300 ease-[var(--ease-spring)] ${active ? 'scale-y-100 opacity-100' : 'scale-y-0 opacity-0'}`} />
  );
  const icon = (
    <n.icon aria-hidden
      className={`shrink-0 transition-transform duration-200 group-hover:scale-110 ${rail ? 'size-4.5' : 'size-4'} ${active ? 'text-brand' : ''}`} />
  );
  if (rail) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <a href={`#/${n.key}`} onClick={onNavigate} aria-label={label} aria-current={active ? 'page' : undefined}
            className={`group relative mx-1 flex items-center justify-center rounded-lg py-2.5 transition-colors duration-200 ${
              active
                ? 'bg-gradient-to-b from-brand/20 to-brand/10 text-brand-strong shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}>
            {indicator}
            {icon}
          </a>
        </TooltipTrigger>
        <TooltipContent side={dir === 'rtl' ? 'left' : 'right'} className="font-medium">{label}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <a href={`#/${n.key}`} onClick={onNavigate} aria-current={active ? 'page' : undefined}
      className={`group relative flex h-10 items-center gap-2.5 rounded-md px-3 text-sm transition-all duration-200 ${
        active
          ? 'bg-gradient-to-l from-brand/15 via-brand/10 to-brand/5 font-semibold text-brand-strong dark:text-brand shadow-[inset_0_1px_0_var(--glass-highlight)]'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground hover:ps-4'
      }`}>
      {indicator}
      {icon}
      <span className="truncate">{label}</span>
    </a>
  );
}

/** مبدّل اللغة: عربي ↔ English مع قلب الاتجاه — أيقونة عالمية لا تحتاج شرحاً */
function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      title={tr("Switch language / تغيير اللغة")}>
      <Languages className="size-4" aria-hidden />
      <span className="sr-only">{lang === 'ar' ? tr('تبديل اللغة إلى الإنجليزية') : 'Switch language to Arabic'}</span>
      <span className="hidden lg:inline text-xs">{lang === 'ar' ? 'English' : tr('العربية')}</span>
    </Button>
  );
}

function Screen({ currentKey }: { currentKey: string }) {
  const session = useAuthStore((s) => s.session)!;
  const allowed = (perm?: string) => !perm || hasPermission(session.permissions, perm);

  switch (currentKey) {
    case 'dashboard':
      return allowed('reports:read') ? <DashboardScreen /> : <MyProgressScreen />;
    case 'followup':
      return allowed('reports:read') ? <FollowupScreen /> : <Denied />;
    case 'org': return allowed('mosques:read') ? <OrgScreen /> : <Denied />;
    case 'halaqat': return allowed('halaqat:read') ? <HalaqatScreen /> : <Denied />;
    case 'students': return allowed('students:read') ? <StudentsScreen /> : <Denied />;
    case 'teachers': return allowed('teachers:read') ? <TeachersScreen /> : <Denied />;
    case 'sessions': return allowed('sessions:read') ? <SessionsScreen /> : <Denied />;
    case 'exams': return allowed('exams:read') ? <ExamsScreen /> : <Denied />;
    case 'payroll': return allowed('payroll:read') ? <PayrollScreen /> : <Denied />;
    case 'certificates': return allowed('certificates:read') ? <CertificatesScreen /> : <Denied />;
    case 'attendance': return allowed('attendance:read') ? <AttendanceScreen /> : <Denied />;
    case 'plans': return allowed('plans:read') ? <PlansScreen /> : <Denied />;
    case 'student-plans': return allowed('plans:read') ? <StudentPlansScreen /> : <Denied />;
    case 'plan-templates': return allowed('plan-templates:read') ? <PlanTemplatesScreen /> : <Denied />;
    case 'levels': return allowed('levels:read') ? <LevelsScreen /> : <Denied />;
    case 'activities': return allowed('activities:read') ? <ActivitiesScreen /> : <Denied />;
    case 'reports': return allowed('reports:read') ? <ReportsScreen /> : <Denied />;
    case 'data': return allowed('imports:manage') ? <DataScreen /> : <Denied />;
    case 'guardians': return allowed('tokens:manage') ? <GuardiansScreen /> : <Denied />;
    case 'tokens': return allowed('tokens:manage') ? <TokensScreen /> : <Denied />;
    case 'users': return allowed('users:read') ? <UsersScreen /> : <Denied />;
    case 'settings': return allowed('settings:read') ? <SettingsScreen /> : <Denied />;
    case 'audit': return allowed('audit:read') ? <AuditScreen /> : <Denied />;
    case 'permissions': return <PermissionsScreen />;
    default: return <Denied />;
  }
}

function Denied() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <ShieldCheck className="size-10 text-muted-foreground" aria-hidden />
      <h1 className="font-display text-lg font-bold">{tr("لا تملك صلاحية الوصول لهذه الشاشة")}</h1>
      <p className="text-sm text-muted-foreground max-w-sm">{tr("التحقق يتم على الخادم أيضاً — هذه الشاشة غير متاحة لدورك الحالي. يمكنك مراجعة شاشة «شرح الصلاحيات».")}</p>
      <a href="#/permissions" className="text-sm text-brand underline underline-offset-4">{tr("عرض شرح الصلاحيات")}</a>
    </div>
  );
}
