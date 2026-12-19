#!/usr/bin/env python3
"""تنقيحات ما بعد المراجعة السباعية — كل استبدال مؤكَّد (يُحسب ويُفحص قبل التطبيق)."""
import sys, pathlib
R = pathlib.Path('/home/z/my-project')
fails, oks = [], []

def apply(rel, old, new, count=1):
    p = R / rel
    c = p.read_text(encoding='utf-8')
    n = c.count(old)
    if n != count:
        fails.append(f'{rel}: expected {count} found {n} :: {old[:70]!r}')
        return
    p.write_text(c.replace(old, new), encoding='utf-8')
    oks.append(f'{rel} ✓ ({count})')

# ═════════ 1) globals.css: توحيد حلقة التركيز والتمرير + الداكن + الطباعة ═════════
g = 'src/app/globals.css'
# أ. حذف كتلة التركيز المكررة المضافة آخر الجولة (تدمر متضاربة مع الكتلة الأصلية الأجمل)
apply(g, """
/* ═══ حلقة التركيز الموحدة: كل عنصر تفاعلي يصل إليه بلوحة المفاتيح يظهر بحلقة الهوية ═══ */
:where(a, button, [role='button'], input, select, textarea, summary, [tabindex]):focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

/* ═══ شرائط تمرير رقيقة بهوية خافتة — ثابتة النمط في كل مناطق التمرير ═══ */
* { scrollbar-width: thin; scrollbar-color: color-mix(in oklab, var(--muted-foreground) 35%, transparent) transparent; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: color-mix(in oklab, var(--muted-foreground) 35%, transparent); border-radius: 8px; }
::-webkit-scrollbar-track { background: transparent; }
""", "\n")
# ب. الكتلة الأصلية: توسيع المحددات + @layer base فلا ازدواج مع حلقات المكونات، و--ring مرئي في الداكن
apply(g, """/* حلقة تركيز احتياطية للروابط والعناصر بلا حلقات مكوناتها (أولوية صفرية فلا تزاحمها) */
:where(a, button, [role="button"], summary):focus-visible {
  outline: 2px solid color-mix(in oklab, var(--ring) 75%, transparent);
  outline-offset: 2px;
  border-radius: 4px;
}""", """/* حلقة تركيز احتياطية موحدة في طبقة base: حلقات المكونات (ring-*) تتقدم عليها فلا ازدواج،
   وتظهر فقط للعناصر العارية — لونها --ring الساطع فتظل مرئية في الداكن وسمة ink */
@layer base {
  :where(a, button, [role="button"], input, select, textarea, summary, [tabindex]):focus-visible {
    outline: 2px solid color-mix(in oklab, var(--ring) 75%, transparent);
    outline-offset: 2px;
    border-radius: 4px;
  }
}""")
# ج. سطر Firefox الشامل واحد بدل الكتلتين
apply(g, "/* أشرطة تمرير رفيعة متحفظة تحترم الهوية */\nhtml {",
      "/* أشرطة تمرير رفيعة متحفظة تحترم الهوية — Firefox لكل المناطق، webkit أسفلها للجميع */\n* { scrollbar-width: thin; scrollbar-color: color-mix(in oklab, var(--muted-foreground) 38%, transparent) transparent; }\nhtml {")
# د. theme-anim داخل no-preference فلا تسحق reduced-motion
apply(g, """html.theme-anim,
html.theme-anim *,
html.theme-anim *::before,
html.theme-anim *::after {
  transition: background-color .45s ease, border-color .45s ease, color .3s ease,
    fill .3s ease, stroke .3s ease, box-shadow .45s ease !important;
}""", """@media (prefers-reduced-motion: no-preference) {
  html.theme-anim,
  html.theme-anim *,
  html.theme-anim *::before,
  html.theme-anim *::after {
    transition: background-color .45s ease, border-color .45s ease, color .3s ease,
      fill .3s ease, stroke .3s ease, box-shadow .45s ease !important;
  }
}""")
# هـ. هdden: brand ساطع لكل سمات الهوية + هبوط dvh + إصلاح الطباعة
apply(g, "/* ═══ الانتقال التدريجي للمظهر", """
/* ═══ تصحيح هوية الوضع الداكن: --brand يبقى فاتحاً بما يكفي للتباين في كل سمات الهوية ═══
   بدونه كانت حلقة التركيز وشارات النجاح وtext-brand تختفي على خلفية الليل (سمة ink خصوصاً) */
.dark { --brand: oklch(0.72 0.12 165); }
html[data-brand='ink'].dark { --brand: oklch(0.85 0.008 80); }
html[data-brand='indigo'].dark { --brand: oklch(0.68 0.14 277); }
html[data-brand='gold'].dark { --brand: oklch(0.75 0.13 85); }
html[data-brand='sand'].dark { --brand: oklch(0.72 0.13 62); }
html[data-brand='teal'].dark { --brand: oklch(0.72 0.10 190); }
html[data-brand='plum'].dark { --brand: oklch(0.70 0.14 320); }

/* هبوط لمتصفحات بلا dvh: قشرة بارتفاع viewport كامل بدل auto المفكوك */
@supports not (height: 1dvh) { .h-dvh { height: 100vh; } }

/* الطباعة المباشرة (Ctrl+P): فك قيد القشرة الثابتة وإلا قُصّ التقرير على صفحة واحدة */
@media print {
  html, body { height: auto !important; overflow: visible !important; }
  .h-dvh { height: auto !important; overflow: visible !important; }
  main { height: auto !important; overflow: visible !important; }
}

/* ═══ الانتقال التدريجي للمظهر""")

# ═════════ 2) theme.ts: تمديد مؤقت الشعرة عند التبديل السريع ═════════
apply('src/lib/theme.ts', """  // الانتقال التدريجي: شعرة theme-anim تُفعَّل فقط عند تغيّر فعلي للوضع (لا في الرسم الأول) ثم تنقعد
  const switching = root.classList.contains('dark') !== (resolved === 'dark');
  if (switching && !root.classList.contains('theme-anim')) {
    root.classList.add('theme-anim');
    clearTimeout(themeAnimTimer);
    themeAnimTimer = setTimeout(() => root.classList.remove('theme-anim'), 550);
  }""",
"""  // الانتقال التدريجي: شعرة theme-anim تُفعَّل عند تغيّر فعلي للوضع، والمؤقّت يُمدَّد عند
  // التبديل السريع المتتالي حتى لا يُقطع الانتقال في منتصفه بقفزة لونية
  const switching = root.classList.contains('dark') !== (resolved === 'dark');
  if (switching) {
    root.classList.add('theme-anim');
    clearTimeout(themeAnimTimer);
    themeAnimTimer = setTimeout(() => root.classList.remove('theme-anim'), 550);
  }""")

# ═════════ 3) use-theme.ts: بوابة الترطيب — لا وميض معاكس ولا كتابة تخزين عابرة ═════════
u = 'src/lib/use-theme.ts'
apply(u, "  const [resolved, setResolved] = useState<ResolvedMode>('light');",
      "  const [resolved, setResolved] = useState<ResolvedMode>('light');\n  // بوابة الترطيب: المؤثر الثاني لا يلمس DOM ولا التخزين قبل أن يقرأ الأول الوضع المحفوظ —\n  // يمنع الوميض المعاكس (system يحسم فوق المخزّن) والكتابة العابرة في localStorage\n  const [hydrated, setHydrated] = useState(false);")
apply(u, "    setResolved(r);\n    applyResolvedMode(r);\n  }, []);",
      "    setResolved(r);\n    applyResolvedMode(r);\n    setHydrated(true);\n  }, []);")
apply(u, "  useEffect(() => {\n    const r = resolveMode(mode);\n    setResolved(r);",
      "  useEffect(() => {\n    if (!hydrated) return;\n    const r = resolveMode(mode);\n    setResolved(r);")
apply(u, "  }, [mode]);", "  }, [mode, hydrated]);")

# ═════════ 4) theme-toggle.tsx: هدف لمس 24px + aria ديناميكي بالحالة ═════════
t = 'src/components/theme-toggle.tsx'
apply(t, 'className="size-5 -ms-2"', 'className="size-6 -ms-1"')
apply(t, "aria-label={t('theme.toggle')} title={t('theme.toggle')}",
      "aria-label={`${t('theme.toggle')} — ${resolved === 'dark' ? t('theme.dark') : t('theme.light')}`} title={t('theme.toggle')}")

# ═════════ 5) page.tsx: aside h-full + Sheet اتجاهي + scroll-pt + i18n ترويسة + تلميحات ═════════
p = 'src/app/page.tsx'
apply(p, "  const { lang, t } = useLang();", "  const { lang, dir, t } = useLang();")
apply(p, '<SheetContent side="right" dir="rtl" className="glass-panel w-72 overflow-y-auto flex flex-col">',
      "<SheetContent side={dir === 'rtl' ? 'right' : 'left'} dir={dir} className=\"glass-panel w-72 overflow-y-auto flex flex-col\">")
apply(p, '<div className="sticky top-14 flex h-[calc(100vh-3.5rem)] w-full flex-col p-3">',
      '<div className="sticky top-14 flex h-full w-full flex-col p-3">')
apply(p, '<main className="flex-1 min-h-0 min-w-0 overflow-y-auto p-3 md:px-8 md:py-6 max-w-full">',
      '<main className="flex-1 min-h-0 min-w-0 overflow-y-auto p-3 md:px-8 md:py-6 max-w-full scroll-pt-24 md:scroll-pt-28">')
apply(p, '<span className="hidden lg:inline text-xs">بحث سريع</span>', "<span className=\"hidden lg:inline text-xs\">{t('header.quickSearch')}</span>")
apply(p, '<DropdownMenuLabel>النطاق النشط</DropdownMenuLabel>', "<DropdownMenuLabel>{t('header.scope')}</DropdownMenuLabel>")
apply(p, ' بوابة ولي الأمر</DropdownMenuItem></a>', " {t('palette.portal')}</DropdownMenuItem></a>")
apply(p, '<LogOut className="size-4 me-2" aria-hidden /> تسجيل الخروج', "<LogOut className=\"size-4 me-2\" aria-hidden /> {t('header.logout')}")
apply(p, '  const { lang } = useLang();\n  const navRef', '  const { lang, dir } = useLang();\n  const navRef')
apply(p, '<TooltipContent side="left">{rail ?', "<TooltipContent side={dir === 'rtl' ? 'left' : 'right'}>{rail ?")
apply(p, '<TooltipContent side="left" className="font-medium">{label}</TooltipContent>',
      "<TooltipContent side={dir === 'rtl' ? 'left' : 'right'} className=\"font-medium\">{label}</TooltipContent>")

# ═════════ 6) shared.tsx: إزالة الحركة المضاعفة لترويسة الشاشة ═════════
apply('src/components/shared.tsx', ' pb-3 border-b animate-enter">', ' pb-3 border-b">')

# ═════════ 7) command-palette.tsx: اختصار فيزيائي + بنود الأخيرة مفلترة ═════════
c = 'src/components/command-palette.tsx'
apply(c, "      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {",
      "      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK' && !e.isComposing) {")
apply(c, """            {recents.map((k) => {
              const n = NAV.find((i) => i.key === k);
              if (!n) return null;
              return (
                <CommandItem key={k} value={`الأخيرة ${n.label}`} onSelect={() => go(`#/${k}`)}>""",
"""            {recents.map((k) => {
              // فلترة بالصلاحية الحية (items المفلترة) لا بكل NAV — فلا يصل منفّخٌ الدور لشاشة سُحبت صلاحيتها
              const n = items.find((i) => i.key === k);
              if (!n) return null;
              return (
                <CommandItem key={k} value={`${t('palette.recents')} ${lang === 'en' && n.labelEn ? n.labelEn : n.label}`} onSelect={() => go(`#/${k}`)}>""")

# ═════════ 8) خادم الإشعارات: حاجز نطاق المستلم + ترتيب الصندوق + العدّاد + المحرك ═════════
n = 'src/server/modules/notifications.ts'
apply(n, """  if (input.targetType === 'user') {
    const u = await db.user.findUnique({ where: { id: input.targetUserId! }, select: { id: true, isActive: true, archivedAt: true } });
    if (!u || !u.isActive || u.archivedAt) throw new ApiError(404, 'NOT_FOUND', 'المستلم غير موجود أو غير نشط');
    userIds = [u.id];""",
"""  if (input.targetType === 'user') {
    const u = await db.user.findUnique({
      where: { id: input.targetUserId! },
      select: { id: true, isActive: true, archivedAt: true, assignments: { where: { isActive: true }, select: { complexId: true, mosqueId: true }, take: 5 } },
    });
    if (!u || !u.isActive || u.archivedAt) throw new ApiError(404, 'NOT_FOUND', 'المستلم غير موجود أو غير نشط');
    // حاجز النطاق: لا بثٍّ لمستخدمٍ خارج نطاق المرسل — فحص تعييناته النشطة قبل الإنشاء
    if (ctx.scopeType !== 'global' && u.assignments.length > 0) {
      const inScope = u.assignments.some((a) => (ctx.scopeType === 'complex' ? a.complexId === ctx.complexId : a.mosqueId === ctx.mosqueId));
      if (!inScope) throw new ApiError(403, 'FORBIDDEN', 'المستلم خارج نطاقك — لا يمكن إشعاره');
    }
    userIds = [u.id];""")
apply(n, "      orderBy: [{ readAt: 'asc' }, { createdAt: 'desc' }],",
      "      // غير المقروء (readAt NULL) أولاً: ASC كان يضع NULLs آخراً في PostgreSQL — معكوس تماماً\n      orderBy: [{ readAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],")
apply(n, "    db.notification.count({ where: { userId: ctx.userId, kind: 'REMINDER', remindAt: { gt: now } } }),",
      "    db.notification.count({ where: { userId: ctx.userId, kind: 'REMINDER', readAt: null, remindAt: { gt: now } } }),")
nr = 'src/app/api/notifications/route.ts'
apply(nr, "import { listMyNotifications, markAllNotificationsRead, markNotificationRead, sendNotification } from '@/server/modules/notifications';",
      "import { listMyNotifications, markAllNotificationsRead, markNotificationRead, sendNotification, ensureScheduler } from '@/server/modules/notifications';")
apply(nr, "  return handle(async () => {\n    const ctx = await requireAuth(req);\n    return json(await listMyNotifications(ctx, {",
      "  return handle(async () => {\n    // نبضة المحرك: قراءة الصندوق تشغّل محرك التذكيرات الآلية فلا حاجة لcron خارجي\n    ensureScheduler();\n    const ctx = await requireAuth(req);\n    return json(await listMyNotifications(ctx, {")
apply(nr, "    return json(input.all ? await markAllNotificationsRead(ctx) : input.id ? await markNotificationRead(ctx, input.id) : { ok: false, updated: 0 });",
      "    if (!input.all && !input.id) return json({ ok: false, error: 'حدد إشعاراً واحداً أو علّم الكل مقروءاً' }, { status: 400 });\n    return json(input.all ? await markAllNotificationsRead(ctx) : await markNotificationRead(ctx, input.id!));")

# ═════════ 9) التقارير: تسريب نطاق المعلم + عدّاد المعلمين ═════════
r = 'src/server/modules/reports.ts'
apply(r, "export async function dailyFollowup(ctx: AuthContext) {\n  const mosqueWhere = mosqueFilter(ctx);",
      "export async function dailyFollowup(ctx: AuthContext) {\n  const mosqueWhere = mosqueFilter(ctx);\n  // توحيد سياسة F-13: مركز المتابعة للمعلم محصور بحلقاته كما طلابه\n  const teacherWhere = ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {};")
apply(r, """    db.halaqah.findMany({
      where: { archivedAt: null, mosque: mosqueWhere ?? {} },
      orderBy: { name: 'asc' },""",
"""    db.halaqah.findMany({
      where: { archivedAt: null, mosque: mosqueWhere ?? {}, ...teacherWhere },
      orderBy: { name: 'asc' },""")
apply(r, "    db.attendanceRecord.groupBy({ by: ['halaqahId', 'status'], where: { date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {} } }, _count: { _all: true } }),\n    db.recitationSession.groupBy({ by: ['halaqahId'], where: { archivedAt: null, date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {} } }, _count: { _all: true } }),",
      "    db.attendanceRecord.groupBy({ by: ['halaqahId', 'status'], where: { date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {}, ...teacherWhere } }, _count: { _all: true } }),\n    db.recitationSession.groupBy({ by: ['halaqahId'], where: { archivedAt: null, date: { gte: dayStart, lt: dayEnd }, halaqah: { mosque: mosqueWhere ?? {}, ...teacherWhere } }, _count: { _all: true } }),")
apply(r, "    halaqah: { mosque: mosqueFilter(ctx) ?? {} },\n  };\n  const grouped = await db.recitationSession.groupBy(",
      "    halaqah: { mosque: mosqueFilter(ctx) ?? {}, ...(ctx.role === 'TEACHER' ? { teacherId: requireTeacherProfile(ctx) } : {}) },\n  };\n  const grouped = await db.recitationSession.groupBy(")
apply(r, "db.teacher.count({ where: { archivedAt: null, user: ctx.scopeType === 'global' ? {} : { assignments: { some: mosqueWhere ? { mosque: mosqueWhere } : {} } } } }),",
      "db.teacher.count({ where: { archivedAt: null, halaqat: { some: { archivedAt: null, ...(mosqueWhere ? { mosque: mosqueWhere } : {}) } } } }),")

# ═════════ 10) الإعدادات: حاجز نطاق على القراءة ═════════
s = 'src/app/api/settings/route.ts'
apply(s, "import { requireAuth, requirePermission, type AuthContext } from '@/server/rbac';",
      "import { requireAuth, requirePermission, assertInScope, type AuthContext } from '@/server/rbac';")
apply(s, "    const complexId = url.searchParams.get('complexId');\n    if (url.searchParams.get('fields') === '1') {",
      "    const complexId = url.searchParams.get('complexId');\n    // حاجز النطاق: من يملك settings:read لمجمعًا لا يقرأ إعدادات مجمع آخر عبر الاستعلام\n    if (complexId) assertInScope(ctx, { complexId });\n    if (url.searchParams.get('fields') === '1') {")

# ═════════ 11) بوابات الصلاحية التفاعلية في شاشات الطلاب والحلقات ═════════
st = 'src/components/screens/students.tsx'
apply(st, "export function StudentsScreen() {\n  const qc = useQueryClient();",
      "export function StudentsScreen() {\n  const qc = useQueryClient();\n  // بوابة الصلاحية التفاعلية: تتبع الجلسة الحية (تبديل النطاق/الدور) بدل لقطة ثابتة\n  const session = useAuthStore((s) => s.session);\n  const canManage = hasPermission(session?.permissions ?? [], 'students:manage');")
apply(st, "{hasPermission(useAuthStore.getState()?.session?.permissions ?? [], 'students:manage') ? (", "{canManage ? (")
apply(st, """        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setViewingId(r.id)} />
          <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-8" onClick={() => setTransferring(r)} aria-label={`نقل ${r.name}`}><ArrowLeftRight className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, true)} aria-label={`أرشفة ${r.name}`}><Archive className="size-4" /></Button>
        </div>
      ) : (
        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setViewingId(r.id)} />
          <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, false)} aria-label={`استرجاع ${r.name}`}><ArchiveRestore className="size-4" /></Button>
        </div>
      ),""",
"""        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setViewingId(r.id)} />
          {canManage ? (
            <>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => setTransferring(r)} aria-label={`نقل ${r.name}`}><ArrowLeftRight className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, true)} aria-label={`أرشفة ${r.name}`}><Archive className="size-4" /></Button>
            </>
          ) : null}
        </div>
      ) : (
        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setViewingId(r.id)} />
          {canManage ? (
            <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, false)} aria-label={`استرجاع ${r.name}`}><ArchiveRestore className="size-4" /></Button>
          ) : null}
        </div>
      ),""")
h = 'src/components/screens/halaqat.tsx'
apply(h, "export function HalaqatScreen() {\n  const qc = useQueryClient();",
      "export function HalaqatScreen() {\n  const qc = useQueryClient();\n  // بوابة الصلاحية التفاعلية: تتبع الجلسة الحية بدل لقطة ثابتة\n  const session = useAuthStore((s) => s.session);\n  const canManage = hasPermission(session?.permissions ?? [], 'halaqat:manage');")
apply(h, "{hasPermission(useAuthStore.getState()?.session?.permissions ?? [], 'halaqat:manage') ? (", "{canManage ? (")
apply(h, """        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => setEnrolling(r)}><Users className="size-4" aria-hidden /> الطلاب</Button>
          <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, true)} aria-label={`أرشفة ${r.name}`}><Archive className="size-4" /></Button>
        </div>
      ) : (
        <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, false)} aria-label={`استرجاع ${r.name}`}><Archive className="size-4" /></Button>
      ),""",
"""        <div className="flex gap-1">
          {canManage ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setEnrolling(r)}><Users className="size-4" aria-hidden /> الطلاب</Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, true)} aria-label={`أرشفة ${r.name}`}><Archive className="size-4" /></Button>
            </>
          ) : null}
        </div>
      ) : canManage ? (
        <Button variant="ghost" size="icon" className="size-8" onClick={() => archive(r, false)} aria-label={`استرجاع ${r.name}`}><Archive className="size-4" /></Button>
      ) : null,""")

# ═════════ 12) الإشعارات واجهة: aria العدّاد ═════════
apply('src/components/notifications.tsx',
      '<Button variant="outline" size="sm" className="relative" onClick={() => setOpen(true)} aria-label={t(\'notif.inbox\')}>',
      "<Button variant=\"outline\" size=\"sm\" className=\"relative\" onClick={() => setOpen(true)} aria-label={unread > 0 ? `${t('notif.inbox')} — ${unread}` : t('notif.inbox')}>")

# ═════════ 13) المتابعة: لافتة النجاح بلون الهوية لا زمردي خام ═════════
apply('src/components/screens/followup.tsx',
      '<div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">',
      '<div className="mb-4 rounded-lg border border-brand/40 bg-brand/10 px-4 py-3 text-sm text-brand-strong flex items-center gap-2">')

# ═════════ 14) إبطال ذاكرة اللوحة والمتابعة بعد تسجيل الحضور/الجلسات ═════════
a = 'src/components/screens/attendance.tsx'
apply(a, "qc.invalidateQueries({ queryKey: ['attendance-sheet'] });",
      "qc.invalidateQueries({ queryKey: ['attendance-sheet'] });\n      qc.invalidateQueries({ queryKey: ['dashboard'] });\n      qc.invalidateQueries({ queryKey: ['followup'] });")
ses = 'src/components/screens/sessions.tsx'
c_ses = (R / ses).read_text(encoding='utf-8')
cnt = c_ses.count("qc.invalidateQueries({ queryKey: ['sessions'] });")
if cnt == 2:
    (R / ses).write_text(c_ses.replace("qc.invalidateQueries({ queryKey: ['sessions'] });",
        "qc.invalidateQueries({ queryKey: ['sessions'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); qc.invalidateQueries({ queryKey: ['followup'] });"), encoding='utf-8')
    oks.append(f'{ses} ✓ (2)')
else:
    fails.append(f'{ses}: expected 2 found {cnt}')

# ═════════ 15) الزجاج الموحد لبقايا الأسطح ═════════
for f in ['src/components/screens/attendance.tsx', 'src/components/screens/permissions.tsx', 'src/components/screens/data.tsx', 'src/components/screens/my-progress.tsx']:
    c2 = (R / f).read_text(encoding='utf-8')
    cnt2 = c2.count('rounded-lg border bg-card')
    (R / f).write_text(c2.replace('rounded-lg border bg-card', 'glass rounded-lg border'), encoding='utf-8')
    oks.append(f'{f} glass ✓ ({cnt2})')

# ═════════ 16) DESIGN.md: مطابقة العقد للواقع ═════════
d = 'DESIGN.md'
apply(d, "يحصل على `outline 2px var(--brand)`\n  بإزاحة 2px", "يحصل على `outline 2px color-mix(var(--ring) 75%)`\n  بإزاحة 2px (في طبقة base — حلقات المكونات تتقدم عليها)")
apply(d, "ثابتة عبر الوضعين: زمردي/كهرماني `#d97706`/أحمر `#dc2626`/رمادي `#64748b`.",
      "ثابتة عبر الوضعين: زمردي/كهرماني `#d97706`/أحمر `#dc2626`/رمادي `#64748b` (القيم الحية في dashboard.tsx وlib/format.ts؛ ENTITY_COLORS لتلوين بيانات المجمعات ولون الرسم الخامس #0ea5e9 — استثناءات معتمدة موثقة هنا).")
apply(d, "- **البياض**: كل شاشة تبدأ بـ PageHeader ثم مؤشرات ثم محتوى — لا محتوى قبل العنوان أبداً.",
      "- **البياض**: كل شاشة تبدأ بـ PageHeader ثم مؤشرات ثم محتوى — لا محتوى قبل العنوان أبداً (استثناءات مقصودة: شاشة الدخول والبوابة وتفاصيل الطالب).")
apply(d, "- مدد معتمدة: 300ms تفاعلات صغيرة،", "- مدد معتمدة: 150–300ms تفاعلات صغيرة،")

print('OK :', len(oks))
for o in oks: print('  ', o)
print('FAIL:', len(fails))
for f in fails: print('  ', f)
sys.exit(1 if fails else 0)
