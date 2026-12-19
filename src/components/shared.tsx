'use client';
import { tr, uiDir } from '@/lib/i18n';

// مكوّنات مشتركة: جدول بيانات عام، حالات التحميل/الفراغ/الخطأ، شريط أدوات، حوارات تأكيد
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, EyeOff, Inbox, Search, SearchX } from 'lucide-react';
import { ApiError } from '@/lib/api-client';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
}

export function DataTable<T>({
  columns, rows, total, page, pageSize, onPage, sort, order, onSort, loading, error, onRetry, emptyMessage, toolbar, onRowClick, rowTitle,
}: {
  columns: Column<T>[];
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  onPage: (p: number) => void;
  sort?: string;
  order?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  loading: boolean;
  error?: Error | null;
  onRetry?: () => void;
  emptyMessage?: string;
  toolbar?: ReactNode;
  /** عند تمريره يصبح الصف كاملاً قابلاً للنقر/التفعيل بلوحة المفاتيح لعرض التفاصيل */
  onRowClick?: (row: T) => void;
  rowTitle?: (row: T) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (error) {
    return (
      <ErrorView
        message={error instanceof ApiError ? error.message : tr('تعذر تحميل البيانات، تحقق من الاتصال')}
        onRetry={onRetry}
      />
    );
  }
  return (
    <div className="space-y-3">
      {/* شريط الأدوات الموحد: بطاقة حدودية واحدة تحضن البحث والفلاتر والإجراءات —
          نفس لغة بطاقات الإعدادات، فتقرأ كل القوائم من يمين الورق بإيقاع واحد.
          flex-1 للابن المباشر: شريحة الشاشة تملأ البطاقة فلا يلتف الإجراء الأساسي إلى سطر ثانٍ */}
      {toolbar ? (
        <div role="toolbar" aria-label={tr("أدوات القائمة")}
          className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-2.5 py-2 shadow-sm [&>*]:min-w-0 [&>*]:flex-1">
          {toolbar}
        </div>
      ) : null}
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="[scrollbar-width:thin]">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {columns.map((c) => (
                  <TableHead
                    key={c.key}
                    aria-sort={c.sortable && sort === c.key ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`text-start whitespace-nowrap ${c.className ?? ''}`}
                  >
                    {c.sortable && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(c.key)}
                        className="inline-flex min-h-10 items-center gap-1 -mx-2 -my-2.5 rounded px-2 py-2.5 hover:text-foreground"
                        aria-label={tr("ترتيب حسب {v0}", { v0: c.label })}
                      >
                        {c.label}
                        {sort === c.key ? (order === 'asc' ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />) : null}
                      </button>
                    ) : c.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {columns.map((c) => (
                      <TableCell key={c.key}><Skeleton className="h-4 w-full max-w-36" /></TableCell>
                    ))}
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length}>
                    <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
                      <SearchX className="size-8" aria-hidden />
                      <p className="text-sm">{emptyMessage ?? tr('لا توجد سجلات مطابقة')}</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, i) => (
                  <TableRow
                    key={String((row as Record<string, unknown>).id ?? i)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => {
                      // لا يلتقط Enter/Space الصادر من زر داخل الصف (مثل قلم التعديل)
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(row); }
                    } : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    title={onRowClick && rowTitle ? rowTitle(row) : undefined}
                    className={onRowClick ? 'cursor-pointer focus-visible:bg-muted/60' : undefined}
                  >
                    {columns.map((c) => (
                      <TableCell key={c.key} className={`text-start align-middle ${c.className ?? ''}`}>
                        {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
          <span>{tr("الإجمالي:")}{' '}{total}</span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="size-10 p-1" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={tr("الصفحة السابقة")}>
              <ChevronLeft className="size-4 rtl:rotate-180" />
            </Button>
            <span className="px-2">{tr("صفحة")}{' '}{page}{' '}{tr("من")}{' '}{pages}</span>
            <Button variant="outline" size="icon" className="size-10 p-1" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={tr("الصفحة التالية")}>
              <ChevronRight className="size-4 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  // إزالة التذبذب: يحدّث الحقل فوراً ويطلق الاستعلام بعد 300ms لراحة الخادم وثبات النتائج
  const [typed, setTyped] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = typed ?? value;
  // مغادرة الشاشة والطلب لم يُطلق: يُلغى المؤقت فلا يضرب خادماً بلا شاشة تستقبله
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <div className="relative w-full max-w-xs">
      <Search className="pointer-events-none absolute inset-y-0 start-3 size-4 text-muted-foreground opacity-50" aria-hidden />
      <Input
        value={shown}
        onChange={(e) => {
          setTyped(e.target.value);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => { onChange(e.target.value); setTyped(null); }, 300);
        }}
        placeholder={placeholder ?? tr('بحث…')} className="ps-9" aria-label={placeholder ?? tr('بحث')}
      />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    // ترويسة الشاشة اللاصقة: تلتصق أعلى منطقة التمرير بزجاج شبه معتم. بلا هوامش سالبة
    // (-mt سابقة) حتى لا تنساب تحت الترويسة العلوية أبداً — كان العنوان الكبير يُرى
    // من خلالها بتداخل مبهم في الوضع الداكن. الضمانة inline للتمويه: بعض أهداف البناء
    // تُنتج البادئة فقط فتسقط الخاصية القياسية في متصفحات لا تفهم البادئة.
    <div
      className="glass-chrome sticky top-0 z-20 -mx-3 md:-mx-8 mb-5 px-3 md:px-8 pt-3 md:pt-4 pb-3 border-b"
      style={{ backdropFilter: 'blur(20px) saturate(1.5)', WebkitBackdropFilter: 'blur(20px) saturate(1.5)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl leading-snug">{title}</h1>
          {/* الخط الزخرفي: شعرة هويّ تحت العنوان تعطي إيقاعاً بصرياً ثابتاً بين الشاشات */}
          <div className="khat mt-1.5 w-24" aria-hidden />
          {subtitle ? <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

export function LoadingView({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
      {/* دوّار الهويّ: حلقة بلون العلامة تنساب بخط متدرج */}
      <div className="size-8 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden />
      <p className="text-sm">{message ?? tr('جارٍ التحميل…')}</p>
    </div>
  );
}

export function EmptyView({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground animate-enter">
      <span className="flex size-14 items-center justify-center rounded-full bg-brand-soft" aria-hidden>
        <Inbox className="size-6 text-brand" />
      </span>
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 py-12 px-4 text-center">
      <AlertTriangle className="size-8 text-destructive" aria-hidden />
      <p className="text-sm text-destructive max-w-md">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>{tr("إعادة المحاولة")}</Button>
      ) : null}
    </div>
  );
}

/** حوار تأكيد للعمليات الحساسة (أرشفة/حذف/استيراد) — confirmLabel يسمّي الإجراء الحقيقي («إلغاء الشهادة») */
export function useConfirm() {
  const [state, setState] = useState<{
    open: boolean; title: string; message: string; destructive: boolean; confirmLabel: string;
  }>({ open: false, title: '', message: '', destructive: true, confirmLabel: tr('تأكيد') });
  // آخر وعد معلّق في مرجع: تأكيد ثانٍ قبل إغلاق الأول يُنهي الأول بـ«لا» بدل تركه معلقاً إلى الأبد
  const pending = useRef<((ok: boolean) => void) | null>(null);

  const settle = (ok: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setState((s) => ({ ...s, open: false }));
    resolve?.(ok);
  };

  const confirm = (title: string, message: string, destructive = true, confirmLabel = tr('تأكيد')) =>
    new Promise<boolean>((resolve) => {
      pending.current?.(false);
      pending.current = resolve;
      setState({ open: true, title, message, destructive, confirmLabel });
    });

  const element = (
    <Dialog open={state.open} onOpenChange={(open) => { if (!open) settle(false); }}>
      <DialogContent className="max-w-sm" dir={uiDir()}>
        <DialogHeader>
          <DialogTitle>{state.title}</DialogTitle>
          <DialogDescription>{state.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row justify-start gap-2">
          {/* الإلغاء أولاً وبه التركيز الافتراضي: Enter غير المقصود لا ينفذ الإجراء الحدمي */}
          <Button variant="outline" autoFocus onClick={() => settle(false)}>{tr("إلغاء")}</Button>
          <Button variant={state.destructive ? 'destructive' : 'default'} onClick={() => settle(true)}>
            {state.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  // فك التركيب والوعد معلّق (مغادرة الشاشة): يُنهى بـ«لا» فلا يُنفّذ الإجراء لاحقاً بلا حوار
  useEffect(() => () => { pending.current?.(false); pending.current = null; }, []);

  return { confirm, element };
}

export function StatusBadge({ variant, children }: { variant: 'success' | 'warn' | 'danger' | 'muted'; children: ReactNode }) {
  const cls = {
    success: 'bg-brand-soft text-brand-strong border-brand-border',
    warn: 'bg-warn-soft text-warn-ink border-warn-line',
    danger: 'bg-danger-soft text-danger-ink border-danger-line',
    muted: 'bg-muted text-muted-foreground',
  }[variant];
  const dot = {
    success: 'bg-brand',
    warn: 'bg-warn-strong',
    danger: 'bg-danger-strong',
    muted: 'bg-muted-foreground/60',
  }[variant];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {/* نقطة الإشارة: الحالة تُقرأ لونياً قبل قراءة الكلمة */}
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {children}
    </span>
  );
}

/** نقطة لون مميز صغيرة بجانب الاسم في القوائم — تُخفى إن لم يُضبط لون */
export function ColorDot({ color }: { color?: string | null }) {
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return null;
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: color }} />;
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="card-lift relative rounded-lg border bg-card p-4 overflow-hidden">
      {/* شريط الهويّ: حافة البداية تلون البطاقة وتشد العين نحو الأرقام */}
      <span className="absolute inset-y-0 start-0 w-1 bg-brand/70" aria-hidden />
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold mt-1.5 tabular-nums">{value}</p>
      {hint ? <p className="text-[11px] text-muted-foreground mt-1">{hint}</p> : null}
    </div>
  );
}

/** حقل اختيار موحّد: تسمية مرتبطة بـ htmlFor وفئات ملمس واحدة — ينهي تكرار سلسلة الـ select عبر الشاشات */
export function SelectField({
  id, label, value, onChange, children, required, disabled, className, dir, ariaLabel,
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  dir?: 'ltr' | 'rtl';
  /** اسم بديل عند إخفاء التسمية البصرية (شريط أدوات مكتظ) — يضمن وصول الاسم لقارئات الشاشة */
  ariaLabel?: string;
}) {
  return (
    <div className="space-y-1.5">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
        dir={dir}
        aria-label={ariaLabel}
        className={`h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50 ${className ?? ''}`}
      >
        {children}
      </select>
    </div>
  );
}

/** حقل كلمة مرور موحّد: زر إظهار/إخفاء يعمل بلوحة المفاتيح + autoComplete صحيح حسب السياق */
export function PasswordField({
  id, value, onChange, required, minLength, autoComplete = 'new-password',
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: 'new-password' | 'current-password';
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        className="pe-12"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? tr('إخفاء كلمة المرور') : tr('إظهار كلمة المرور')}
        aria-pressed={show}
        className="absolute inset-y-0 end-1 my-auto size-10 p-2.5 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
      >
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
