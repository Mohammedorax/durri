'use client';
// لوحة الأوامر العالمية (⌘K): كل المنصة على بعد ضغطتين — تنقل فوري بين الشاشات،
// بحث حي عن الطلاب بفتح تفاصيله مباشرة، تبديل النطاق، إجراءات سريعة، ومواضعك الأخيرة
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem,
  CommandList, CommandSeparator,
} from '@/components/ui/command';
import { api } from '@/lib/api-client';
import { useLang, tr } from '@/lib/i18n';
import { NAV, readRecentNav, scopeShort, type NavItem } from '@/lib/nav';
import { applyResolvedMode, readStoredMode, THEME_STORAGE_KEY } from '@/lib/theme';
import type { Assignment } from '@/lib/store';
import {
  Compass, DoorOpen, History, LayoutDashboard, Moon, Search, Sun, UserSquare2, Wand2,
} from 'lucide-react';

interface StudentHit {
  id: string; name: string; studentCode: string; halaqahName: string | null;
}

interface PaletteProps {
  open: boolean;
  setOpen: (v: boolean) => void;
  items: NavItem[];
  currentKey: string;
  assignments: Assignment[];
  onSwitchScope: (assignmentId: string) => void;
  onLogout: () => void;
  canStudents: boolean;
}

export function CommandPalette({ open, setOpen, items, currentKey, assignments, onSwitchScope, onLogout, canStudents }: PaletteProps) {
  const { t, lang } = useLang();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');

  // اختصار ⌘K / Ctrl+K يفتح ويسدّ من أي مكان في التطبيق
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK' && !e.isComposing) {
        e.preventDefault();
        setOpen(!open);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [open, setOpen]);

  // الترجمة الحرارية للبحث: 250ms هدوء قبل ضرب الخادم حتى لا نجد كل ضغطة حرف
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const studentsQuery = useQuery({
    queryKey: ['palette-students', debounced],
    enabled: open && canStudents && debounced.length >= 2,
    staleTime: 15_000,
    queryFn: () => api(`/api/students?q=${encodeURIComponent(debounced)}&page=1&pageSize=8`),
  });
  const students = ((studentsQuery.data as { items?: StudentHit[] } | undefined)?.items ?? []);

  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const recents = readRecentNav().filter((k) => k !== currentKey).slice(0, 5);

  const go = (hash: string) => { setOpen(false); window.location.hash = hash; };
  const toggleMode = () => {
    const next = dark ? 'light' : 'dark';
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* يبقى للجلسة */ }
    applyResolvedMode(next);
    setOpen(false);
  };

  return (
    // كل فتح يمسح البحث — onOpenChange للجذر الراديك يُطلق على كل مسارات الفتح والإغلاق
    // (⌘K، زر الشريط، التنقل) فتغني عن تأثير يراقب open ويعيد ضبط الحالة بعد الرندر
    <CommandDialog open={open} onOpenChange={(o) => { if (o) { setQ(''); setDebounced(''); } setOpen(o); }}>
      <CommandInput placeholder={t('palette.placeholder')} value={q} onValueChange={setQ} />
      <CommandList className="max-h-[420px]" aria-label={t('palette.placeholder')}>
        <CommandEmpty>
          {debounced.length >= 2 ? t('palette.emptyResults') : t('palette.typeHint')}
        </CommandEmpty>

        {/* بحث الطلاب الحي: أدق بند فيه افتح تفاصيل الطالب مباشرة دون تمرير القوائم
            القيمة تحمل نص البحث العربي لأن cmdk يرشّح بالقيمة لا بمحتوى البند */}
        {canStudents && students.length > 0 ? (
          <CommandGroup heading={t('palette.students')}>
            {students.map((s) => (
              <CommandItem key={s.id} value={`${s.name} ${s.studentCode} ${s.id}`} onSelect={() => go(`#/students?view=${s.id}`)}>
                <Search className="size-4 text-brand" aria-hidden />
                <span className="font-medium">{s.name}</span>
                <span className="ms-auto text-xs text-muted-foreground font-mono" dir="ltr">{s.studentCode}</span>
                {s.halaqahName ? <span className="text-xs text-muted-foreground">· {s.halaqahName}</span> : null}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {recents.length > 0 ? (
          <CommandGroup heading={t('palette.recents')}>
            {recents.map((k) => {
              // فلترة بالصلاحية الحية (items المفلترة) لا بكل NAV — فلا يصل منفّخٌ الدور لشاشة سُحبت صلاحيتها
              const n = items.find((i) => i.key === k);
              if (!n) return null;
              return (
                <CommandItem key={k} value={`${t('palette.recents')} ${lang === 'en' && n.labelEn ? n.labelEn : n.label}`} onSelect={() => go(`#/${k}`)}>
                  <History className="size-4 text-muted-foreground" aria-hidden />
                  {lang === 'en' && n.labelEn ? n.labelEn : n.label}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}

        <CommandGroup heading={t('palette.navigate')}>
          {items.map((n) => (
            <CommandItem key={n.key} value={`${n.label} ${n.key}`} onSelect={() => go(`#/${n.key}`)}>
              <n.icon className="size-4 text-muted-foreground" aria-hidden />
              {lang === 'en' && n.labelEn ? n.labelEn : n.label}
            </CommandItem>
          ))}
        </CommandGroup>

        {assignments.length > 1 ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('palette.scopes')}>
              {assignments.map((a) => (
                <CommandItem key={a.id} value={tr("نطاق {v0} {v1}", { v0: scopeShort(a), v1: a.id })} onSelect={() => { setOpen(false); onSwitchScope(a.id); }}>
                  <Compass className="size-4 text-muted-foreground" aria-hidden />
                  {scopeShort(a)}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading={t('palette.actions')}>
          <CommandItem value={tr("تبديل المظهر إلى {v0}", { v0: dark ? tr('الفاتح') : tr('الداكن') })} onSelect={toggleMode}>
            {dark ? <Sun className="size-4 text-warn-strong" aria-hidden /> : <Moon className="size-4 text-brand" aria-hidden />}
            {dark ? t('palette.toLight') : t('palette.toDark')}
          </CommandItem>
          <CommandItem value={tr("بوابة ولي الأمر")} onSelect={() => go('#/portal')}>
            <UserSquare2 className="size-4 text-muted-foreground" aria-hidden />
            {t('palette.portal')}
          </CommandItem>
          <CommandItem value={tr("تسجيل الخروج")} onSelect={() => { setOpen(false); onLogout(); }} className="text-destructive">
            <DoorOpen className="size-4" aria-hidden />
            {t('palette.logout')}
          </CommandItem>
        </CommandGroup>
      </CommandList>
      {/* تذييل تعليمي: الاختصار الفعّال في ثوبه الحقيقي — مسطّرة صغيرة تُعلّم العادة */}
      <div className="border-t px-4 py-2 text-xs text-muted-foreground flex items-center gap-1.5" dir="ltr">
        <kbd className="pointer-events-none inline-flex h-5 items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[11px]">
          <Wand2 className="size-3" aria-hidden /> Ctrl/⌘ K
        </kbd>
        <span>{t('palette.hint')}</span>
        <LayoutDashboard className="size-3 ms-auto opacity-40" aria-hidden />
      </div>
    </CommandDialog>
  );
}
