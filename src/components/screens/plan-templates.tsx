'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة قوالب الخطط: الإدارة تصمم القالب من صفوف (حفظ/مراجعة/تراكمي/أخرى) وأعمدة متابعة حرة
// خطة الطالب تُنسخ من القالب كصورة ثابتة — تعديل القالب لاحقاً لا يغيّر الخطط الصادرة عنه
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, SelectField, useConfirm } from '@/components/shared';
import { useAction, CANCELLED } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, LayoutTemplate, Pencil, Plus, Trash2 } from 'lucide-react';
import { PLAN_COLUMN_TYPE_LABELS, PLAN_FREQUENCY_LABELS, PLAN_TEMPLATE_KIND_LABELS, dateAr } from '@/lib/format';

interface TemplateListItem {
  id: string; name: string; description: string | null; archivedAt: string | null; createdAt: string;
  _count: { rows: number; columns: number; studentPlans: number };
}
interface TemplateDetailRow { id: string; orderIndex: number; title: string; kind: string; target: string | null; frequency: string; required: boolean; }
interface TemplateDetailColumn { id: string; orderIndex: number; label: string; type: string; required: boolean; }
interface TemplateDetail {
  id: string; name: string; description: string | null;
  rows: TemplateDetailRow[]; columns: TemplateDetailColumn[];
  _count: { studentPlans: number };
}

interface RowForm { title: string; kind: string; target: string; frequency: string; required: boolean; }
interface ColForm { label: string; type: string; required: boolean; }

const PAGE_SIZE = 20;
const emptyRow = (): RowForm => ({ title: '', kind: 'MEMORIZE', target: '', frequency: 'DAILY', required: true });

export function PlanTemplatesScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const canManage = useCan('plan-templates:manage');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [archived, setArchived] = useState('');
  const [designerId, setDesignerId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const list = useQuery({
    queryKey: ['plan-templates', q, page, archived],
    queryFn: () => api<{ items: TemplateListItem[]; total: number }>(
      `/api/plan-templates${qs({ q, page, pageSize: PAGE_SIZE, archived: archived === '1' || undefined })}`),
    placeholderData: keepPreviousData,
  });

  const toggleArchive = useAction(async (t: TemplateListItem) => {
    await api(`/api/plan-templates/${t.id}?archived=${t.archivedAt ? '0' : '1'}`, { method: 'PATCH' });
    qc.invalidateQueries({ queryKey: ['plan-templates'] });
  }, { successMessage: null });

  const remove = useAction(async (t: TemplateListItem) => {
    const ok = await confirm(tr('حذف القالب'), tr("سيُحذف قالب «{v0}» نهائياً. الخطط الصادرة عنه تبقى بصورها دون تغيير.", { v0: t.name }), true, tr('حذف'));
    if (!ok) return CANCELLED;
    await api(`/api/plan-templates/${t.id}`, { method: 'DELETE' });
    qc.invalidateQueries({ queryKey: ['plan-templates'] });
  }, { successMessage: tr('حُذف القالب') });

  const columns: Column<TemplateListItem>[] = [
    { key: 'name', label: tr('القالب'), render: (t) => (
      <span className="inline-flex items-center gap-2 font-medium">
        <LayoutTemplate className="size-4 text-brand" aria-hidden />
        {t.name}
        {t.archivedAt ? <span className="text-xs text-warn-ink">{tr("مؤرشف")}</span> : null}
      </span>
    ) },
    { key: 'description', label: tr('الوصف'), render: (t) => <span className="text-sm text-muted-foreground">{t.description ?? '—'}</span> },
    { key: 'rows', label: tr('البنود'), className: 'tabular-nums', render: (t) => tr("{v0} بنداً", { v0: t._count.rows }) },
    { key: 'columns', label: tr('أعمدة المتابعة'), className: 'tabular-nums', render: (t) => tr("{v0} عموداً", { v0: t._count.columns }) },
    { key: 'plans', label: tr('خطط صادرة'), className: 'tabular-nums', render: (t) => tr("{v0} خطة", { v0: t._count.studentPlans }) },
    { key: 'createdAt', label: tr('أُنشئ'), render: (t) => <span className="text-xs">{dateAr(t.createdAt)}</span> },
    { key: 'actions', label: tr('إجراءات'), render: (t) => !canManage ? null : (
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={() => setDesignerId(t.id)}><Pencil className="size-4" aria-hidden />{' '}{tr("تصميم")}</Button>
        <Button variant="ghost" size="icon" className="size-10 p-1"
          onClick={() => toggleArchive.run(t)} disabled={toggleArchive.pending}
          aria-label={t.archivedAt ? tr("استرجاع قالب {v0}", { v0: t.name }) : tr("أرشفة قالب {v0}", { v0: t.name })}>
          {t.archivedAt ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
        </Button>
        <Button variant="ghost" size="icon" className="size-10 p-1 text-destructive" onClick={() => remove.run(t)} disabled={remove.pending}
          aria-label={tr("حذف قالب {v0}", { v0: t.name })}><Trash2 className="size-4" /></Button>
      </div>
    ) },
  ];

  return (
    <div>
      {element}
      <PageHeader
        title={tr("قوالب الخطط")}
        subtitle={tr("تصميم خطط الحفظ: صفوف (حفظ/مراجعة/تراكمي/أخرى) وأعمدة متابعة حرة — تُصدر عنها خطط لطالب أو لحلقة كاملة")}
        actions={canManage ? <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />{' '}{tr("قالب جديد")}</Button> : null}
      />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد قوالب — صمّم أول قالب بزر «قالب جديد»")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث بالاسم أو الوصف")} />
            <SelectField id="tpl-archived" label="" ariaLabel={tr("تصفية القوالب المؤرشفة")} value={archived} onChange={(v) => { setArchived(v); setPage(1); }} className="w-40">
              <option value="">{tr("النشطة")}</option>
              <option value="1">{tr("الكل (مع المؤرشفة)")}</option>
            </SelectField>
          </div>
        }
      />
      <TemplateDesigner
        open={creating || !!designerId}
        editingId={designerId}
        onClose={() => { setCreating(false); setDesignerId(null); }}
        onSaved={() => { setCreating(false); setDesignerId(null); qc.invalidateQueries({ queryKey: ['plan-templates'] }); }}
      />
    </div>
  );
}

function TemplateDesigner({ open, editingId, onClose, onSaved }: {
  open: boolean; editingId: string | null; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState<RowForm[]>([emptyRow()]);
  const [cols, setCols] = useState<ColForm[]>([]);

  const detail = useQuery({
    queryKey: ['plan-template', editingId],
    queryFn: () => api<TemplateDetail>(`/api/plan-templates/${editingId}`),
    enabled: open && !!editingId,
  });

  // تعبئة النموذج في طور الرسم بمفتاح مزامنة (نمط حوارات التعديل في المنصة) — لا setState داخل useEffect
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  const loadedId = open && editingId ? detail.data?.id ?? null : null;
  const desiredKey = editingId ? (loadedId ?? 'loading') : 'new';
  if (open && desiredKey !== 'loading' && syncedKey !== desiredKey) {
    if (editingId && detail.data) {
      setName(detail.data.name);
      setDescription(detail.data.description ?? '');
      setRows(detail.data.rows.map((r) => ({ title: r.title, kind: r.kind, target: r.target ?? '', frequency: r.frequency, required: r.required })));
      setCols(detail.data.columns.map((c) => ({ label: c.label, type: c.type, required: c.required })));
    } else if (!editingId) {
      setName(''); setDescription(''); setRows([emptyRow()]); setCols([]);
    }
    setSyncedKey(desiredKey);
  }

  const save = useAction(async () => {
    if (!name.trim()) throw new Error(tr('اسم القالب مطلوب'));
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      rows: rows.map((r) => ({ title: r.title.trim(), kind: r.kind, target: r.target.trim() || null, frequency: r.frequency, required: r.required })),
      columns: cols.map((c) => ({ label: c.label.trim(), type: c.type, required: c.required })),
    };
    if (editingId) await api(`/api/plan-templates/${editingId}`, { method: 'PATCH', body: payload });
    else await api('/api/plan-templates', { method: 'POST', body: payload });
    onSaved();
  });

  const moveRow = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const moveCol = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= cols.length) return;
    const next = [...cols];
    [next[i], next[j]] = [next[j], next[i]];
    setCols(next);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingId ? tr('تصميم القالب — تعديل لا يمس الخطط الصادرة') : tr('قالب خطة جديد')}</DialogTitle>
        </DialogHeader>
        {detail.isLoading ? <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p> : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-name">{tr("اسم القالب")}</Label>
                <Input id="tpl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("مثال: خطة الحفظ الأسبوعية")} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-desc">{tr("الوصف")}</Label>
                <Input id="tpl-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tr("شرح موجز يظهر في القائمة")} />
              </div>
            </div>

            {/* الصفوف: بنود الخطة */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{tr("بنود الخطة (الصفوف)")}</Label>
                <Button variant="outline" size="sm" onClick={() => setRows([...rows, emptyRow()])}><Plus className="size-4" aria-hidden />{' '}{tr("إضافة بند")}</Button>
              </div>
              <p className="text-xs text-muted-foreground">{tr("الترتيب هنا هو ترتيب البنود في خطة الطالب — رتّب بالأسهم.")}</p>
              <ul className="space-y-2">
                {rows.map((r, i) => (
                  <li key={i} className="rounded-md border p-3 space-y-2">
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                      <Input value={r.title} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, title: e.target.value } : x))}
                        placeholder={tr("عنوان البند {v0} — مثل: حفظ 5 أوجه من سورة البقرة", { v0: i + 1 })} aria-label={tr("عنوان البند {v0}", { v0: i + 1 })} />
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="size-9" onClick={() => moveRow(i, -1)} disabled={i === 0} aria-label={tr("تحريك البند {v0} لأعلى", { v0: i + 1 })}><ArrowUp className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-9" onClick={() => moveRow(i, 1)} disabled={i === rows.length - 1} aria-label={tr("تحريك البند {v0} لأسفل", { v0: i + 1 })}><ArrowDown className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-9 text-destructive" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1} aria-label={tr("حذف البند {v0}", { v0: i + 1 })}><Trash2 className="size-4" /></Button>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-4">
                      <SelectField id={`row-kind-${i}`} label={tr("النوع")} value={r.kind} onChange={(v) => setRows(rows.map((x, j) => j === i ? { ...x, kind: v } : x))}>
                        {Object.entries(PLAN_TEMPLATE_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </SelectField>
                      <SelectField id={`row-freq-${i}`} label={tr("التكرار")} value={r.frequency} onChange={(v) => setRows(rows.map((x, j) => j === i ? { ...x, frequency: v } : x))}>
                        {Object.entries(PLAN_FREQUENCY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </SelectField>
                      <div className="space-y-1.5">
                        <Label htmlFor={`row-target-${i}`}>{tr("المقدار المستهدف")}</Label>
                        <Input id={`row-target-${i}`} value={r.target} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, target: e.target.value } : x))}
                          placeholder={tr("مثال: صفحتان يومياً")} />
                      </div>
                      <label className="flex items-end gap-2 pb-2 text-sm">
                        <Checkbox checked={r.required} onCheckedChange={(v) => setRows(rows.map((x, j) => j === i ? { ...x, required: v === true } : x))} aria-label={tr("البند {v0} إلزامي", { v0: i + 1 })} />{tr("بند إلزامي")}</label>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* الأعمدة: حقول متابعة تُملأ عند كل تسجيل تنفيذ */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{tr("أعمدة المتابعة (تُملأ عند تسجيل التنفيذ)")}</Label>
                <Button variant="outline" size="sm" onClick={() => setCols([...cols, { label: '', type: 'TEXT', required: false }])} disabled={cols.length >= 12}><Plus className="size-4" aria-hidden />{' '}{tr("إضافة عمود")}</Button>
              </div>
              {cols.length === 0 ? <p className="text-xs text-muted-foreground">{tr("بلا أعمدة إضافية — يكفي تاريخ التنفيذ والملاحظة الافتراضية.")}</p> : null}
              <ul className="space-y-2">
                {cols.map((c, i) => (
                  <li key={i} className="rounded-md border p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] items-end">
                      <Input value={c.label} onChange={(e) => setCols(cols.map((x, j) => j === i ? { ...x, label: e.target.value } : x))}
                        placeholder={tr("تسمية العمود {v0} — مثل: المقدار المنجز", { v0: i + 1 })} aria-label={tr("تسمية العمود {v0}", { v0: i + 1 })} />
                      <SelectField id={`col-type-${i}`} label={tr("النوع")} value={c.type} onChange={(v) => setCols(cols.map((x, j) => j === i ? { ...x, type: v } : x))}>
                        {Object.entries(PLAN_COLUMN_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </SelectField>
                      <div className="flex items-center gap-2 pb-1">
                        <label className="flex items-center gap-1.5 text-sm">
                          <Checkbox checked={c.required} onCheckedChange={(v) => setCols(cols.map((x, j) => j === i ? { ...x, required: v === true } : x))} aria-label={tr("العمود {v0} مطلوب", { v0: i + 1 })} />{tr("مطلوب")}</label>
                        <Button variant="ghost" size="icon" className="size-9" onClick={() => moveCol(i, -1)} disabled={i === 0} aria-label={tr("تحريك العمود {v0} لأعلى", { v0: i + 1 })}><ArrowUp className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-9" onClick={() => moveCol(i, 1)} disabled={i === cols.length - 1} aria-label={tr("تحريك العمود {v0} لأسفل", { v0: i + 1 })}><ArrowDown className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-9 text-destructive" onClick={() => setCols(cols.filter((_, j) => j !== i))} aria-label={tr("حذف العمود {v0}", { v0: i + 1 })}><Trash2 className="size-4" /></Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          <Button onClick={() => save.run()} disabled={save.pending}>{save.pending ? tr('جارٍ الحفظ…') : tr('حفظ القالب')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
