'use client';

// شاشة الإعدادات: أقسام عامة وخاصة بالمجمع + معاينة قبل الحفظ + استرجاع الافتراضي + تخصيص الحقول
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { PageHeader, LoadingView, ErrorView, SelectField, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { FIELD_TYPE_LABELS } from '@/lib/format';
import { useLang } from '@/lib/i18n';
import { BRAND_THEMES, applyBrandTheme, useAuthStore } from '@/lib/store';
import { useAction, CANCELLED } from '@/lib/hooks';
import { invalidateOrg } from '@/lib/cache';
import { Eye, RotateCcw, Save, Plus, Check, ImageUp, Undo2, Pencil } from 'lucide-react';

type Rule = { min?: number; max?: number; oneOf?: readonly string[] };
type ExportColumns = Record<'students' | 'teachers' | 'sessions' | 'attendance', { key: string; label: string }[]>;

interface SectionData {
  key: string; label: string;
  effective: Record<string, unknown>;
  defaults: Record<string, unknown>;
  hasGlobal: boolean; hasComplexOverride: boolean;
  rules: Record<string, Rule>;
  exportColumns?: ExportColumns;
}
interface FieldConfigRow {
  id: string; target: 'STUDENT' | 'TEACHER'; fieldKey: string; label: string; fieldType: string;
  required: boolean; visible: boolean; orderIndex: number; options: string[] | null; complexId: string | null;
}

/** تسميات مفاتيح الإعدادات — تُعرض في النموذج وفي نتيجة المعاينة */
export const SETTING_LABELS: Record<string, string> = {
  organizationName: 'اسم المنظمة', academicYear: 'العام الدراسي', language: 'لغة الواجهة الافتراضية',
  headerText: 'نص رأس الطباعة', subHeaderText: 'سطر ثانٍ للرأس', footerText: 'نص التذييل', showLogo: 'إظهار الشعار في الطباعة',
  printFont: 'خط الطباعة الرسمي', printAccent: 'لون الطباعة الرسمي',
  accent: 'لون مميز للقسم (فارغ = العام)', font: 'خط القسم (فارغ = العام)',
  title: 'عنوان صفحة الخطة', signatureLabel: 'تسمية خانة التوقيع',
  trackingGrid: 'إدراج جدول المتابعة الفارغ', trackingRows: 'عدد صفوف جدول المتابعة',
  welcomeText: 'نص الترحيب والإرشاد في البوابة', tokenTtlDays: 'صلاحية رمز ولي الأمر (أيام)',
  sessionTtlHours: 'صلاحية جلسة البوابة (ساعات)', maxLoginFailures: 'أقصى محاولات دخول فاشلة',
  students: 'أعمدة تصدير الطلاب', teachers: 'أعمدة تصدير المعلمين', sessions: 'أعمدة تصدير الجلسات', attendance: 'أعمدة تصدير الحضور',
};
const EXPORT_ENTITY_LABELS: Record<string, string> = { students: 'الطلاب', teachers: 'المعلمون', sessions: 'الجلسات', attendance: 'الحضور', 'exam-results': 'نتائج الاختبارات' };
const MANAGE_ONLY = 'إدارة هذا القسم لمدير النظام — أما هوية المجمع فيُخصصها مدير المجمع ضمن نطاقه.';
const FONT_OPTIONS: Record<string, string> = { hazm: 'خط المنصة (حزم)', amiri: 'رسمي (أميري)', sans: 'حديث بلا زخرفة' };
/** لون معاينة حقل الطباعة حين لا لون محفوظاً — من سمة زمردي (الشاشات بلا ألوان ثابتة) */
const PRINT_ACCENT_FALLBACK = BRAND_THEMES.find((t) => t.key === 'emerald')?.swatch ?? '#ffffff';
const OPTION_LABELS: Record<string, Record<string, string>> = {
  language: { ar: 'العربية', en: 'English' },
  printFont: FONT_OPTIONS,
  font: { '': 'تبع الهوية العامة', ...FONT_OPTIONS },
};

export function SettingsScreen() {
  const { dir } = useLang();
  const { dropdowns } = useDropdowns();
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const perms = useAuthStore((s) => s.session?.permissions ?? []);
  // إدارة الإعدادات كاملة لصاحب settings:manage؛ هوية المجمع تُخصص ضمن النطاق لمن يملك settings:identity
  const canManage = perms.includes('*') || perms.includes('settings:manage');
  const [complexId, setComplexId] = useState('');
  const [tab, setTab] = useState('general');
  const [draft, setDraft] = useState<Record<string, unknown> | null>(null);
  const [previewInfo, setPreviewInfo] = useState<Record<string, unknown> | null>(null);

  const sections = useQuery<SectionData[]>({
    queryKey: ['settings', complexId],
    queryFn: () => api(`/api/settings${complexId ? `?complexId=${complexId}` : ''}`),
  });
  const fields = useQuery<{ global: FieldConfigRow[]; complexOverrides: FieldConfigRow[] }>({
    queryKey: ['field-configs', complexId],
    queryFn: () => api(`/api/settings?fields=1${complexId ? `&complexId=${complexId}` : ''}`),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['settings'] });
    qc.invalidateQueries({ queryKey: ['field-configs'] });
    invalidateOrg(qc);
  };
  const clearDraft = () => { setDraft(null); setPreviewInfo(null); };

  const current = sections.data?.find((s) => s.key === tab);
  const value = draft ?? current?.effective ?? {};
  const dirty = draft !== null;

  const save = useAction(async () => {
    await api('/api/settings', { method: 'PUT', body: { section: tab, complexId: complexId || null, value } });
    // اسم المنظمة والهوية يُقرآن من الجلسة في الترويسة: تُحدَّث الجلسة فور الحفظ ليعكس الشريط التغيير
    if (tab === 'general' || tab === 'identity') {
      await api('/api/auth/me').then((me) => useAuthStore.getState().setSession(me as never)).catch(() => {});
    }
    clearDraft();
    invalidate();
  }, { successMessage: 'تم حفظ الإعدادات' });

  const preview = useAction(async () => {
    const d = await api<{ after: Record<string, unknown> }>('/api/settings?action=preview', {
      method: 'POST', body: { section: tab, complexId: complexId || null, value },
    });
    setPreviewInfo(d.after);
  }, { successMessage: null });

  const reset = useAction(async () => {
    const ok = await confirm('استرجاع الافتراضي',
      `سيُحذف كل ما عُدِّل في قسم «${current?.label ?? tab}»${complexId ? ' لهذا المجمع' : ' على مستوى النظام'} ويعود إلى الافتراضي. لا يمكن التراجع.`,
      true, 'استرجاع الافتراضي');
    if (!ok) return CANCELLED;
    await api('/api/settings?action=reset', { method: 'PUT', body: { section: tab, complexId: complexId || null } });
    clearDraft();
    invalidate();
  }, { successMessage: 'استُرجع الافتراضي لهذا القسم' });

  if (sections.isLoading) return <LoadingView />;
  if (sections.error) return <ErrorView message={(sections.error as Error).message} onRetry={() => sections.refetch()} />;

  const actions = current?.key === 'export' || (current && current.key !== 'identity');
  const busy = save.pending || reset.pending || preview.pending;

  return (
    <div>
      {element}
      <PageHeader
        title="الإعدادات والتخصيص"
        subtitle="القيم الفعالة = الافتراضي ← العام ← استثناء المجمع"
        actions={
          <select value={complexId} onChange={(e) => { setComplexId(e.target.value); clearDraft(); }}
            className="h-10 rounded-md border border-input bg-background px-2.5 text-sm w-full sm:w-auto sm:max-w-48" aria-label="نطاق الإعدادات">
            <option value="">عام (كل المجمعات)</option>
            {dropdowns?.complexes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        }
      />

      {complexId ? (
        <p className="text-xs mb-3 inline-flex items-center rounded-full border px-3 py-1 bg-warn-soft text-warn-ink border-warn-line">
          أنت تعدل استثناء خاص بمجمع محدد — الحقول غير المعدلة ترث القيمة العامة
        </p>
      ) : null}

      <Tabs dir={dir} value={tab} onValueChange={(v) => { setTab(v); clearDraft(); }}>
        <TabsList>
          {sections.data?.map((s) => (
            <TabsTrigger key={s.key} value={s.key}>
              {s.label}
              {complexId && s.hasComplexOverride ? ' *' : ''}
            </TabsTrigger>
          ))}
          <TabsTrigger value="fields">تخصيص الحقول</TabsTrigger>
        </TabsList>

        {sections.data?.map((s) => (
          <TabsContent key={s.key} value={s.key}>
            {s.key === 'identity' ? (
              <IdentitySection section={s} value={value} onChange={setDraft} onSaved={invalidate} scopeComplexId={complexId} />
            ) : (
              <div className="glass rounded-lg border p-4 space-y-4 max-w-3xl">
                {s.key === 'export' && s.exportColumns ? (
                  <ExportSection section={s} value={value} disabled={!canManage} onChange={setDraft} />
                ) : (
                  Object.entries(s.effective).map(([k, v]) => (
                    <SettingInput key={`${complexId}-${k}`} name={k} value={v} rule={s.rules[k]} disabled={!canManage}
                      isDefault={JSON.stringify(s.defaults[k]) === JSON.stringify(v)}
                      onChange={(nv) => { setDraft({ ...value, [k]: nv }); setPreviewInfo(null); }} />
                  ))
                )}
                {previewInfo ? (
                  <div className="rounded-md border bg-muted/40 p-3 text-sm" role="status">
                    <p className="font-semibold mb-1">القيم الفعالة بعد الحفظ (معاينة — لم يُحفظ شيء بعد):</p>
                    <ul className="space-y-0.5">
                      {Object.entries(previewInfo).map(([k, v]) => (
                        <li key={k}><span className="text-muted-foreground">{SETTING_LABELS[k] ?? k}:</span> {String(v)}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  <Button variant="outline" onClick={() => preview.run()} disabled={!canManage || busy || !dirty}>
                    <Eye className="size-4" aria-hidden /> معاينة قبل الحفظ
                  </Button>
                  <Button className="bg-brand hover:bg-brand-strong" onClick={() => save.run()} disabled={busy || !canManage || !dirty}>
                    <Save className="size-4" aria-hidden /> حفظ
                  </Button>
                  <Button variant="ghost" onClick={() => reset.run()} disabled={busy || !canManage}>
                    <RotateCcw className="size-4" aria-hidden /> استرجاع الافتراضي
                  </Button>
                  {dirty ? (
                    <Button variant="ghost" onClick={clearDraft} disabled={busy}>
                      <Undo2 className="size-4" aria-hidden /> تراجع عن التعديلات
                    </Button>
                  ) : null}
                  {!canManage ? <p className="text-xs text-muted-foreground self-center">{MANAGE_ONLY}</p> : null}
                </div>
              </div>
            )}
          </TabsContent>
        ))}

        <TabsContent value="fields">
          <FieldsConfigSection data={fields.data} complexId={complexId} reload={invalidate} canEdit={canManage} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SettingInput({ name, value, rule, isDefault, disabled, onChange }: {
  name: string; value: unknown; rule?: Rule; isDefault: boolean; disabled: boolean; onChange: (v: unknown) => void;
}) {
  const label = SETTING_LABELS[name] ?? name;
  const isBool = typeof value === 'boolean';
  const isNum = typeof value === 'number';
  // نص رقمي محلي: يسمح بمسح الحقل والكتابة تدريجياً — فرض Number فوراً كان يحوّل المسح إلى 0 مرفوض.
  // عند تغيّر القيمة المحفوظة من الخارج (حفظ/تراجع/استرجاع) يُضبط النص أثناء الرسم بلا تأثير
  const [numText, setNumText] = useState(String(value));
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setNumText(String(value));
  }
  const options = rule?.oneOf;
  const hint = rule && rule.min != null ? `من ${rule.min} إلى ${rule.max}` : '';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <Label htmlFor={`st-${name}`}>{label}</Label>
        {!isDefault ? <span className="text-xs text-warn-ink ms-2">استثناء (يخالف الافتراضي)</span> : null}
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {isBool ? (
        <Switch id={`st-${name}`} checked={value as boolean} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
      ) : options ? (
        <select id={`st-${name}`} value={String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-56" aria-label={label}>
          {options.map((o) => <option key={o} value={o}>{OPTION_LABELS[name]?.[o] ?? o}</option>)}
        </select>
      ) : (
        <Input id={`st-${name}`} className="w-full sm:w-56" type={isNum ? 'number' : 'text'} dir={isNum ? 'ltr' : undefined}
          min={rule?.min} max={rule?.max} step={isNum ? 1 : undefined} maxLength={isNum ? undefined : 500} disabled={disabled}
          value={isNum ? numText : String(value)}
          onChange={(e) => {
            const raw = e.target.value;
            if (!isNum) { onChange(raw); return; }
            setNumText(raw);
            const n = Number(raw);
            if (raw.trim() !== '' && Number.isFinite(n)) onChange(n);
          }} />
      )}
    </div>
  );
}

/** قسم التصدير: قوائم اختيار لأعمدة كل كيان من دليل الخادم نفسه — كان القسم معروضاً ولا طريق إليه */
function ExportSection({ section, value, disabled, onChange }: {
  section: SectionData; value: Record<string, unknown>; disabled: boolean; onChange: (v: Record<string, unknown>) => void;
}) {
  const cols = section.exportColumns;
  if (!cols) return null;
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        حدد الأعمدة الظاهرة عند تصدير كل كيان إلى CSV — يُطبَّق في تصدير شاشة التقارير وشاشة البيانات. لا يقل التصدير عن عمود واحد.
      </p>
      {Object.entries(cols).map(([entity, list]) => {
        const selected = Array.isArray(value[entity]) ? (value[entity] as string[]) : [];
        const allSelected = list.every((c) => selected.includes(c.key));
        const setAll = (keys: string[]) => onChange({ ...value, [entity]: keys });
        const toggle = (key: string) =>
          onChange({ ...value, [entity]: selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key] });
        return (
          <fieldset key={entity} className="space-y-2" disabled={disabled}>
            <legend className="text-sm font-semibold">
              {EXPORT_ENTITY_LABELS[entity]}
              <span className="text-xs font-normal text-muted-foreground"> ({selected.length} من {list.length} أعمدة)</span>
            </legend>
            <button type="button" className="text-xs text-brand underline underline-offset-4 disabled:opacity-50"
              onClick={() => setAll(allSelected ? (section.defaults[entity] as string[]) : list.map((c) => c.key))}>
              {allSelected ? 'إعادة الافتراضي' : 'تحديد الكل'}
            </button>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {list.map((c) => (
                <label key={c.key} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" checked={selected.includes(c.key)} onChange={() => toggle(c.key)} />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/** ضغط الصور النقطية الكبيرة: تصغير إلى 256px + ترميز WebP/PNG الأصغر — يجعل أي صورة قابلة للتخزين كشعار */
async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر تجهيز الضغط');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const webp = canvas.toDataURL('image/webp', 0.9);
  const png = canvas.toDataURL('image/png');
  return webp.length < png.length ? webp : png;
}

/** الهوية والتخصيص: الثيم والشعار على المستوى العام أو كاستثناء لمجمع محدد، مع معاينة حية قبل الحفظ */
function IdentitySection({ section, value, onChange, onSaved, scopeComplexId }: {
  section: SectionData;
  value: Record<string, unknown>;
  onChange: (v: Record<string, unknown> | null) => void;
  onSaved: () => void;
  scopeComplexId: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { confirm, element } = useConfirm();
  const sessionComplexId = useAuthStore((s) => s.session?.scope.complexId ?? null);
  const effectiveTheme = String(section.effective.theme ?? 'emerald');
  const effectiveLogo = String(section.effective.logoUrl ?? '');
  const current = String(value.theme ?? effectiveTheme);
  const currentLogo = String(value.logoUrl ?? effectiveLogo);
  const effectivePrintFont = String(section.effective.printFont ?? 'hazm');
  const effectivePrintAccent = String(section.effective.printAccent ?? '');
  const currentPrintFont = String(value.printFont ?? effectivePrintFont);
  const currentPrintAccent = String(value.printAccent ?? effectivePrintAccent);
  const pick = (key: string) => {
    // معاينة حية: تُطبق فوراً على النظام كله، ولا تُحفظ إلا بزر الحفظ
    applyBrandTheme(key);
    onChange({ ...value, theme: key });
  };
  const setLogo = (logoUrl: string) => onChange({ ...value, logoUrl });
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('الملف ليس صورة — المسموح PNG أو JPG أو SVG'); return; }
    try {
      if (file.type === 'image/svg+xml') {
        // SVG نص متجهي — يُقبل كما هو حتى الحد المسموح
        if (file.size > 200 * 1024) { toast.error(`حجم SVG ${(file.size / 1024).toFixed(0)}KB — الحد 200KB`); return; }
        setLogo(await file.text().then((t) => 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(t)))));
      } else if (file.size <= 100 * 1024) {
        // صغيرة أصلاً — تخزن بلا معالجة
        setLogo(await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result ?? ''));
          r.onerror = () => rej(new Error('تعذرت قراءة الملف'));
          r.readAsDataURL(file);
        }));
      } else {
        // كبيرة — تضغط تلقائياً إلى 256px فتصبح ضمن الحد بلا تفكير من المستخدم
        toast.message('جارٍ ضغط الشعار تلقائياً…');
        setLogo(await compressImage(file));
        toast.success('ضُغط الشعار وضُبط (256px)');
      }
    } catch (e) {
      toast.error((e as Error).message || 'تعذرت معالجة الصورة');
    }
  };
  const dirty = current !== effectiveTheme || currentLogo !== effectiveLogo
    || currentPrintFont !== effectivePrintFont || currentPrintAccent !== effectivePrintAccent;
  const scopeLabel = scopeComplexId ? 'لمجمع محدد' : 'على النظام كله';
  const save = useAction(async () =>
    api<{ effective?: { theme?: string } }>('/api/settings', { method: 'PUT', body: { section: 'identity', complexId: scopeComplexId || null, value } }),
    {
      onSuccess: (d) => {
        const theme = String(d.effective?.theme ?? current);
        // الثيم يُطبق فوراً إن كان النطاق المحفوظ هو نطاق الجلسة النشط (أو حفظ عام)
        if (!scopeComplexId || scopeComplexId === sessionComplexId) applyBrandTheme(theme);
        toast.success(`طُبقت الهوية ${scopeLabel} (السمة والشعار)`);
        onChange(null);
        onSaved();
      },
    });
  const reset = useAction(async () => {
    const ok = await confirm('حذف استثناء الهوية',
      scopeComplexId ? 'سيُحذف استثناء هوية هذا المجمع (السمة والشعار) ويرث هوية النظام العام. لا يمكن التراجع.'
        : 'سيُحذف ما عُدِّل في هوية النظام ويعود الافتراضي (زمردي بلا شعار). لا يمكن التراجع.',
      true, scopeComplexId ? 'حذف الاستثناء' : 'استرجاع الافتراضي');
    if (!ok) return CANCELLED;
    await api('/api/settings?action=reset', { method: 'PUT', body: { section: 'identity', complexId: scopeComplexId || null } });
    if (!scopeComplexId || scopeComplexId === sessionComplexId) applyBrandTheme('emerald');
    toast.success(scopeComplexId ? 'حُذف استثناء المجمع — سيَرث العام' : 'استُرجع الافتراضي (زمردي بلا شعار)');
    onChange(null);
    onSaved();
  });
  // المدير العام يدير كل الهوية؛ ومدير المجمع يخصص هوية مجمعه فقط (settings:identity)
  const perms = useAuthStore((s) => s.session?.permissions ?? []);
  const identityAllowed = perms.includes('*') || perms.includes('settings:manage')
    || (!!scopeComplexId && perms.includes('settings:identity'));
  const identityHint = !identityAllowed
    ? 'تخصيص الهوية للمشرف العام أو مدير المجمع ضمن نطاقه.'
    : !scopeComplexId && !perms.includes('*') && !perms.includes('settings:manage')
      ? 'اختر مجمعاً من أعلى الصفحة لتخصص هوية خاصة به.'
      : null;
  const busy = save.pending || reset.pending;
  return (
    <div className="glass rounded-lg border p-4 space-y-4 max-w-3xl">
      {element}
      <div>
        <Label>{scopeComplexId ? 'سمة اللون الخاصة بهذا المجمع' : 'سمة اللون المطبقة على النظام كله'}</Label>
        <p className="text-xs text-muted-foreground mt-1">المعاينة تنطبق فوراً على هذه الجلسة، وبعد الحفظ تراها كل الشاشات والمستخدمون على الهاتف والحاسوب.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="سمة اللون">
        {BRAND_THEMES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={current === t.key} disabled={!identityAllowed}
            onClick={() => pick(t.key)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors disabled:opacity-60 ${
              current === t.key ? 'border-brand bg-brand-softer font-semibold' : 'border-border bg-background hover:border-brand-border'}`}>
            <span className="size-4 rounded-full border" style={{ backgroundColor: t.swatch }} aria-hidden />
            {t.label}
            {current === t.key ? <Check className="size-4 text-brand" aria-hidden /> : null}
          </button>
        ))}
      </div>
      <div className="border-t pt-4 space-y-3">
        <Label>شعار المجمع</Label>
        <p className="text-xs text-muted-foreground -mt-2">يظهر في الشريط العلوي وشاشة الدخول وصفحة الشهادات بعد الحفظ. صورة مربعة بخلفية شفافة تعطي أفضل نتيجة — الصور الكبيرة تُضغط تلقائياً إلى 256px.</p>
        <div className="flex flex-wrap items-center gap-3">
          {currentLogo ? (
            <img src={currentLogo} alt="شعار المجمع" className="size-14 rounded-lg border bg-white object-contain p-1" />
          ) : (
            <span className="flex size-14 items-center justify-center rounded-lg border border-dashed text-muted-foreground" aria-hidden>
              <ImageUp className="size-5" />
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={!identityAllowed}>
              <ImageUp className="size-4" aria-hidden /> {currentLogo ? 'تغيير الشعار' : 'رفع شعار'}
            </Button>
            {currentLogo ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setLogo('')} disabled={!identityAllowed}>إزالة</Button>
            ) : null}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-hidden disabled={!identityAllowed}
            onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </div>
      <div className="border-t pt-4 space-y-3">
        <Label>هوية الطباعة الرسمية الموحدة</Label>
        <p className="text-xs text-muted-foreground -mt-2">
          توحَّد بها كل مستندات المنصة المطبوعة (الشهادات والتقارير وخطط الطلاب وكشوف النتائج) — ويمكن لكل قسم تجاوزها من تبويبه الخاص في هذه الشاشة.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="id-print-font">خط الطباعة</Label>
            <select id="id-print-font" value={currentPrintFont} disabled={!identityAllowed}
              onChange={(e) => onChange({ ...value, printFont: e.target.value })}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" aria-label="خط الطباعة الرسمي">
              <option value="hazm">خط المنصة (حزم)</option>
              <option value="amiri">رسمي (أميري)</option>
              <option value="sans">حديث بلا زخرفة</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="id-print-accent">لون الطباعة</Label>
            <div className="flex items-center gap-2">
              <input id="id-print-accent" type="color" value={currentPrintAccent || PRINT_ACCENT_FALLBACK} disabled={!identityAllowed}
                onChange={(e) => onChange({ ...value, printAccent: e.target.value })}
                className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1" aria-label="لون الطباعة الرسمي" />
              {currentPrintAccent ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...value, printAccent: '' })} disabled={!identityAllowed}>
                  إزالة
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">فارغ = لون السمة الحالية</span>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button className="bg-brand hover:bg-brand-strong" onClick={() => save.run()} disabled={busy || !dirty || !identityAllowed}>
          <Save className="size-4" aria-hidden /> حفظ وتطبيق
        </Button>
        <Button variant="ghost" onClick={() => reset.run()} disabled={busy || !identityAllowed}>
          <RotateCcw className="size-4" aria-hidden /> {scopeComplexId ? 'حذف استثناء المجمع' : 'استرجاع الافتراضي'}
        </Button>
        {identityHint ? <p className="text-xs text-muted-foreground self-center">{identityHint}</p> : null}
      </div>
    </div>
  );
}

const FIELD_TARGET_LABELS: Record<string, string> = { STUDENT: 'الطلاب', TEACHER: 'المعلمون' };

function FieldsConfigSection({ data, complexId, reload, canEdit }: {
  data?: { global: FieldConfigRow[]; complexOverrides: FieldConfigRow[] };
  complexId: string;
  reload: () => void;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<FieldConfigRow | null>(null);
  const [creating, setCreating] = useState(false);
  const rows = complexId ? [...(data?.global ?? []), ...(data?.complexOverrides ?? [])] : data?.global ?? [];
  return (
    <div className="glass rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
        <div>
          <h2 className="font-semibold">حقول الطلاب والمعلمين المخصصة</h2>
          <p className="text-xs text-muted-foreground mt-0.5">إظهار/إخفاء، مطلوب/اختياري، النوع، الترتيب — أنواع آمنة فقط (نص، رقم، تاريخ، قائمة، مربع اختيار) دون أي شيفرة.</p>
        </div>
        <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)} disabled={!canEdit}>
          <Plus className="size-4" aria-hidden /> حقل جديد
        </Button>
      </div>
      {!canEdit ? (
        <p className="px-4 pt-3 text-xs text-muted-foreground">تعديل الحقول المخصصة لمدير النظام (صلاحية settings:manage) — يمكنك الاطلاع فقط.</p>
      ) : null}
      <ul className="divide-y">
        {rows.map((f) => (
          <li
            key={`${f.id}-${f.complexId ?? 'g'}`}
            className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${canEdit ? 'cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/50' : ''}`}
            onClick={(e) => {
              if (!canEdit || (e.target as HTMLElement).closest('button')) return;
              setEditing(f);
            }}
            onKeyDown={(e) => {
              if (!canEdit || e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditing(f); }
            }}
            tabIndex={canEdit ? 0 : undefined}
            title={canEdit ? 'انقر لتعديل الحقل' : undefined}
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{f.label} <span className="font-mono text-xs text-muted-foreground" dir="ltr">({f.fieldKey})</span></p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {FIELD_TARGET_LABELS[f.target]} · {FIELD_TYPE_LABELS[f.fieldType]}
                {f.required ? ' · مطلوب' : ''} · ترتيب {f.orderIndex}
                {f.complexId ? ' · استثناء مجمع' : ''}
                {!f.visible ? ' · مخفي' : ''}
                {f.options?.length ? ` · خيارات: ${f.options.join('، ')}` : ''}
              </p>
            </div>
            <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setEditing(f)} disabled={!canEdit}>
              <Pencil className="size-3.5" aria-hidden /> تعديل
            </Button>
          </li>
        ))}
        {rows.length === 0 ? <li className="px-4 py-6 text-sm text-muted-foreground">لا توجد حقول مخصصة — الحقول الافتراضية تعمل عند غياب التخصيص.</li> : null}
      </ul>
      <FieldFormDialog open={creating || !!editing} value={editing} complexId={complexId}
        onClose={() => { setCreating(false); setEditing(null); }} onSaved={reload} />
    </div>
  );
}

function FieldFormDialog({ open, value, complexId, onClose, onSaved }: {
  open: boolean;
  value: FieldConfigRow | null;
  complexId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    target: 'STUDENT', fieldKey: '', label: '', fieldType: 'TEXT',
    required: false, visible: true, orderIndex: 0, options: '',
  });
  const [key, setKey] = useState<string>('');
  if (open && key !== (value?.id ?? 'new')) {
    setForm({
      target: value?.target ?? 'STUDENT', fieldKey: value?.fieldKey ?? '', label: value?.label ?? '',
      fieldType: value?.fieldType ?? 'TEXT', required: value?.required ?? false, visible: value?.visible ?? true,
      orderIndex: value?.orderIndex ?? 0, options: value?.options?.join('، ') ?? '',
    });
    setKey(value?.id ?? 'new');
  }
  const save = useAction(async () => {
    const payload = {
      complexId: complexId || null,
      entries: [{
        target: form.target, fieldKey: form.fieldKey, label: form.label, fieldType: form.fieldType,
        required: form.required, visible: form.visible, orderIndex: form.orderIndex,
        options: form.fieldType === 'SELECT' ? form.options.split('،').map((s) => s.trim()).filter(Boolean) : null,
      }],
    };
    await api('/api/settings?action=fields', { method: 'PUT', body: payload });
  }, { successMessage: 'تم حفظ الحقل', onSuccess: () => { onSaved(); onClose(); } });
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'تعديل حقل مخصص' : 'حقل مخصص جديد'}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField id="f-target" label="الهدف" value={form.target}
              onChange={(v) => setForm({ ...form, target: v })}>
              <option value="STUDENT">الطلاب</option>
              <option value="TEACHER">المعلمون</option>
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="f-key">المفتاح (إنجليزي)</Label>
              <Input id="f-key" dir="ltr" className="text-left" value={form.fieldKey} onChange={(e) => setForm({ ...form, fieldKey: e.target.value })} required pattern="[a-zA-Z][a-zA-Z0-9_]*" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-label">التسمية العربية</Label>
            <Input id="f-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required maxLength={80} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField id="f-type" label="نوع الحقل" value={form.fieldType}
              onChange={(v) => setForm({ ...form, fieldType: v })}>
              {Object.entries(FIELD_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="f-order">الترتيب</Label>
              <Input id="f-order" type="number" min={0} max={999} value={form.orderIndex} onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })} />
            </div>
          </div>
          {form.fieldType === 'SELECT' ? (
            <div className="space-y-1.5">
              <Label htmlFor="f-options">الخيارات (مفصولة بفاصلة عربية)</Label>
              <Input id="f-options" value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} required />
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex min-h-10 items-center gap-2 text-sm" htmlFor="f-required">
              <input id="f-required" type="checkbox" className="size-4" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />
              مطلوب
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm" htmlFor="f-visible">
              <input id="f-visible" type="checkbox" className="size-4" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} />
              ظاهر
            </label>
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending}>حفظ</Button>
            <Button type="button" variant="outline" onClick={onClose} disabled={save.pending}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
