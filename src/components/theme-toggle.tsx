'use client';

// مبدّل المظهر الموحد (الطبقة 2): نفس المكون في شاشة الدخول وترويسة التطبيق وبوابة أولياء الأمور.
// الضغط على القمر/الشمس يبدّل مباشرة بتدرج ناعم (شعرة theme-anim)، وسهم صغير يفتح «وفق النظام» — الافتراضي.
import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useThemeMode, type ThemeMode } from '@/lib/use-theme';
import { useLang } from '@/lib/i18n';

const OPTIONS: Array<{ value: ThemeMode; key: string; Icon: typeof Sun }> = [
  { value: 'light', key: 'theme.light', Icon: Sun },
  { value: 'dark', key: 'theme.dark', Icon: Moon },
  { value: 'system', key: 'theme.system', Icon: Monitor },
];

export function ThemeToggle({ variant = 'ghost' }: { variant?: 'ghost' | 'outline' }) {
  const { mode, resolved, setMode } = useThemeMode();
  const { t } = useLang();
  const ResolvedIcon = resolved === 'dark' ? Moon : Sun;

  return (
    <div className="inline-flex items-center">
      {/* الضغط المباشر: قمر ↔ شمس فوراً — التدرج الناعم يأتي من قاعدة theme-anim في globals.css */}
      <Button variant={variant} size="icon" aria-label={`${t('theme.toggle')} — ${resolved === 'dark' ? t('theme.dark') : t('theme.light')}`} title={t('theme.toggle')}
        onClick={() => setMode(resolved === 'dark' ? 'light' : 'dark')}>
        <ResolvedIcon className="size-4 transition-transform duration-500" aria-hidden />
      </Button>
      {/* خيار «وفق النظام» يبقى متاحاً عبر سهم صغير لا يشوش الزر الأساسي */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* يختفي على الجوال: خانة 40px لنفسية نادرة كانت تفيض بالترويسة عن 375px */}
          <Button variant="ghost" size="icon" className="hidden size-10 p-2.5 -ms-2 sm:inline-flex" aria-label={t('theme.menu')} title={t('theme.menu')}>
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" role="menu" aria-label={t('theme.menu')}>
          <DropdownMenuRadioGroup value={mode} onValueChange={(v) => setMode(v as ThemeMode)}>
            {OPTIONS.map(({ value, key, Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} className="gap-2">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {t(key)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
