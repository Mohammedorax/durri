'use client';
import { tr, uiDir } from '@/lib/i18n';
import { getLang } from '@/lib/lang-state';

// شاشة خطط الطلاب: إصدار خطة من قالب لطالب أو لحلقة كاملة، ومتابعة التنفيذ بنداً بنداً
// كل خطة صورة ثابتة من القالب وقت الإصدار — تعديل القالب لاحقاً لا يغيّرها
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, qs } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, SelectField, StatusBadge, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, CANCELLED } from '@/lib/hooks';
import { useCan } from '@/lib/permissions';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArchiveRestore, CheckCircle2, ChevronDown, ChevronLeft, Eye, Plus, Printer, Trash2 } from 'lucide-react';
import {
  PLAN_FREQUENCY_LABELS, PLAN_TEMPLATE_KIND_LABELS, STUDENT_PLAN_STATUS_LABELS,
  STUDENT_PLAN_STATUS_VARIANT, dateAr,
} from '@/lib/format';

interface PlanListItem {
  id: string; templateName: string; startDate: string; endDate: string | null; status: string; notes: string | null;
  student: { id: string; name: string; studentCode: string; halaqah: { name: string } | null };
  _count: { rows: number };
}
interface PlanEntryFieldRow { id: string; columnId: string; value: string; column: { id: string; label: string; type: string }; }
interface PlanEntryRow { id: string; date: string; note: string | null; fields: PlanEntryFieldRow[]; }
interface PlanRowDetail {
  id: string; orderIndex: number; title: string; kind: string; target: string | null; frequency: string; required: boolean;
  entries: PlanEntryRow[];
}
interface PlanColumnDetail { id: string; orderIndex: number; label: string; type: string; required: boolean; }
interface PlanDetail {
  id: string; templateName: string; startDate: string; endDate: string | null; status: string; notes: string | null;
  student: { id: string; name: string; studentCode: string; halaqah: { name: string } | null };
  rows: PlanRowDetail[]; columns: PlanColumnDetail[];
}
interface TemplateOption { id: string; name: string; _count: { rows: number; columns: number; studentPlans: number }; }

const PAGE_SIZE = 20;
const today = () => new Date().toISOString().slice(0, 10);

export function StudentPlansScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const canManage = useCan('plans:manage');
  const { dropdowns } = useDropdowns();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [printHalaqahId, setPrintHalaqahId] = useState('');

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['student-plans'] });
    if (viewingId) qc.invalidateQueries({ queryKey: ['student-plan', viewingId] });
  };

  const list = useQuery({
    queryKey: ['student-plans', q, page, status],
    queryFn: () => api<{ items: PlanListItem[]; total: number }>(
      `/api/student-plans${qs({ q, page, pageSize: PAGE_SIZE, status: status || undefined })}`),
    placeholderData: keepPreviousData,
  });

  const setStatusOf = useAction(async (p: PlanListItem, next: 'ACTIVE' | 'COMPLETED' | 'ARCHIVED') => {
    await api(`/api/student-plans/${p.id}`, { method: 'PATCH', body: { status: next } });
    invalidate();
  }, { successMessage: null });

  const remove = useAction(async (p: PlanListItem) => {
    const ok = await confirm(tr('حذف الخطة'), tr("سيُحذف نظام «{v0}» للطالب «{v1}» مع كل تسجيلات التنفيذ نهائياً.", { v0: p.templateName, v1: p.student.name }), true, tr('حذف'));
    if (!ok) return CANCELLED;
    await api(`/api/student-plans/${p.id}`, { method: 'DELETE' });
    if (viewingId === p.id) setViewingId(null);
    invalidate();
  }, { successMessage: tr('حُذفت الخطة') });

  const columns: Column<PlanListItem>[] = [
    { key: 'student', label: tr('الطالب'), render: (p) => (
      <span className="font-medium">{p.student.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{p.student.studentCode}</span></span>
    ) },
    { key: 'halaqah', label: tr('الحلقة'), render: (p) => p.student.halaqah?.name ?? '—' },
    { key: 'template', label: tr('القالب'), render: (p) => p.templateName },
    { key: 'period', label: tr('الفترة'), render: (p) => (
      <span className="text-xs">{dateAr(p.startDate)}{p.endDate ? ` ← ${dateAr(p.endDate)}` : ''}</span>
    ) },
    { key: 'rows', label: tr('البنود'), className: 'tabular-nums', render: (p) => tr("{v0} بنداً", { v0: p._count.rows }) },
    { key: 'status', label: tr('الحالة'), render: (p) => (
      <StatusBadge variant={STUDENT_PLAN_STATUS_VARIANT[p.status] ?? 'muted'}>{STUDENT_PLAN_STATUS_LABELS[p.status] ?? p.status}</StatusBadge>
    ) },
    { key: 'actions', label: tr('إجراءات'), render: (p) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" onClick={() => setViewingId(viewingId === p.id ? null : p.id)}>
          <Eye className="size-4" aria-hidden /> {viewingId === p.id ? tr('إخفاء') : tr('المتابعة')}
        </Button>
        {canManage ? (
          <>
            {p.status === 'ACTIVE' ? (
              <Button variant="ghost" size="sm" onClick={() => setStatusOf.run(p, 'COMPLETED')} disabled={setStatusOf.pending} aria-label={tr("إكمال خطة {v0}", { v0: p.student.name })}>
                <CheckCircle2 className="size-4" aria-hidden />{' '}{tr("إكمال")}</Button>
            ) : (
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setStatusOf.run(p, 'ACTIVE')} disabled={setStatusOf.pending}
                aria-label={tr("استرجاع خطة {v0}", { v0: p.student.name })}><ArchiveRestore className="size-4" /></Button>
            )}
            {p.status !== 'ARCHIVED' ? (
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setStatusOf.run(p, 'ARCHIVED')} disabled={setStatusOf.pending}
                aria-label={tr("أرشفة خطة {v0}", { v0: p.student.name })}><Archive className="size-4" /></Button>
            ) : null}
            <Button variant="ghost" size="icon" className="size-10 p-1 text-destructive" onClick={() => remove.run(p)} disabled={remove.pending}
              aria-label={tr("حذف خطة {v0}", { v0: p.student.name })}><Trash2 className="size-4" /></Button>
          </>
        ) : null}
      </div>
    ) },
  ];

  return (
    <div>
      {element}
      <PageHeader
        title={tr("خطط الطلاب")}
        subtitle={tr("خطط منظمة صادرة عن قوالب الإدارة — الطالب يسير عليها بنداً بنداً: حفظ ومراجعة وتراكمي، مع تسجيل التنفيذ")}
        actions={canManage ? <Button onClick={() => setCreating(true)}><Plus className="size-4" aria-hidden />{' '}{tr("إصدار خطة من قالب")}</Button> : null}
      />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={q || status ? tr('لا خطط مطابقة للفلتر') : tr('لا خطط صادرة — أصدر أول خطة من قالب')}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث باسم الطالب أو القالب")} />
            <SelectField id="sp-status" label="" ariaLabel={tr("تصفية حسب حالة الخطة")} value={status} onChange={(v) => { setStatus(v); setPage(1); }} className="w-44">
              <option value="">{tr("كل الحالات")}</option>
              {Object.entries(STUDENT_PLAN_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </SelectField>
            {/* التوزيع: طباعة خطط كل طلاب الحلقة دفعة واحدة — ورقة لكل طالب تُقطَّع وتوزَّع */}
            <SelectField id="sp-print-halaqah" label="" ariaLabel={tr("حلقة طباعة خطط الطلاب")} value={printHalaqahId} onChange={setPrintHalaqahId} className="w-48">
              <option value="">{tr("توزيع الخطط: اختر حلقة")}</option>
              {(dropdowns?.halaqat ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </SelectField>
            <Button variant="outline" size="sm" onClick={() => window.open(`/print/plans?halaqahId=${printHalaqahId}${getLang() === 'en' ? '&lang=en' : ''}`, '_blank')} disabled={!printHalaqahId}>
              <Printer className="size-4" aria-hidden />{' '}{tr("طباعة خطط الحلقة")}</Button>
          </div>
        }
      />
      {viewingId ? <PlanDetailPanel planId={viewingId} canManage={canManage} onChanged={invalidate} onClosed={() => setViewingId(null)} /> : null}
      <CreatePlanDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

/** حوار الإصدار: قالب + طالب أو حلقة + فترة — الطلاب المتخطى يظهر عددهم بعد الحفظ */
function CreatePlanDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [templateId, setTemplateId] = useState('');
  const [mode, setMode] = useState<'student' | 'halaqah'>('student');
  const [studentId, setStudentId] = useState('');
  const [halaqahId, setHalaqahId] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const { dropdowns } = useDropdowns();

  const templates = useQuery({
    queryKey: ['plan-templates', '', 1, ''],
    queryFn: () => api<{ items: TemplateOption[]; total: number }>('/api/plan-templates?pageSize=100'),
    enabled: open,
  });

  const create = useAction(async () => {
    if (!templateId) throw new Error(tr('اختر القالب أولاً'));
    const result = await api<{ createdCount: number; skippedCount: number }>('/api/student-plans', {
      method: 'POST',
      body: {
        templateId,
        ...(mode === 'student' ? { studentId } : { halaqahId }),
        startDate,
        endDate: endDate || null,
        notes: notes.trim() || null,
      },
    });
    toast.success(result.createdCount
      ? tr("صدرت {v0} خطة{v1}", { v0: result.createdCount, v1: result.skippedCount ? tr(" وتخطي {v0} لهم خطة نشطة من القالب نفسه", { v0: result.skippedCount }) : '' })
      : tr(`لا خطط جديدة — الطلاب المستهدفون لديهم خطة نشطة من القالب نفسه`));
    onClose();
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-xl">
        <DialogHeader><DialogTitle>{tr("إصدار خطة من قالب")}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <SelectField id="sp-template" label={tr("القالب")} value={templateId} onChange={setTemplateId} required>
            <option value="">{tr("اختر القالب")}</option>
            {(templates.data?.items ?? []).map((t) => (
              <option key={t.id} value={t.id}>{t.name} — {t._count.rows}{' '}{tr("بنداً /")}{' '}{t._count.columns}{' '}{tr("عموداً")}</option>
            ))}
          </SelectField>
          <SelectField id="sp-mode" label={tr("التطبيق على")} value={mode} onChange={(v) => setMode(v === 'halaqah' ? 'halaqah' : 'student')}>
            <option value="student">{tr("طالب واحد")}</option>
            <option value="halaqah">{tr("حلقة كاملة (خطة لكل طالب)")}</option>
          </SelectField>
          {mode === 'student' ? (
            <StudentPicker id="sp-student" label={tr("الطالب")} value={studentId} onChange={(id) => setStudentId(id)} required />
          ) : (
            <SelectField id="sp-halaqah" label={tr("الحلقة")} value={halaqahId} onChange={setHalaqahId} required>
              <option value="">{tr("اختر الحلقة")}</option>
              {(dropdowns?.halaqat ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </SelectField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sp-start">{tr("تاريخ البدء")}</Label>
              <Input id="sp-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sp-end">{tr("تاريخ الانتهاء (اختياري)")}</Label>
              <Input id="sp-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp-notes">{tr("ملاحظات (اختياري)")}</Label>
            <Input id="sp-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr("توجيهات خاصة بهذه الخطة")} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          <Button onClick={() => create.run()} disabled={create.pending}>{create.pending ? tr('جارٍ الإصدار…') : tr('إصدار')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** لوحة متابعة الخطة: بنودها بترتيبها وتسجيلات التنفيذ وتسجيل جديد بأعمدة القالب */
function PlanDetailPanel({ planId, canManage, onChanged, onClosed }: {
  planId: string; canManage: boolean; onChanged: () => void; onClosed: () => void;
}) {
  const { confirm, element } = useConfirm();
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: ['student-plan', planId],
    queryFn: () => api<PlanDetail>(`/api/student-plans/${planId}`),
  });

  const removeEntry = useAction(async (e: PlanEntryRow) => {
    const ok = await confirm(tr('حذف التسجيل'), tr("سيُحذف تسجيل التنفيذ بتاريخ {v0}.", { v0: dateAr(e.date) }), true, tr('حذف'));
    if (!ok) return CANCELLED;
    await api(`/api/student-plans/${planId}/entries?entryId=${e.id}`, { method: 'DELETE' });
    onChanged();
  }, { successMessage: tr('حُذف التسجيل') });

  if (detail.isLoading) return <p className="mt-4 text-sm text-muted-foreground">{tr("جارٍ تحميل الخطة…")}</p>;
  if (detail.error) return (
    <div className="mt-4 text-sm">
      <p className="text-destructive">{(detail.error as Error).message}</p>
      <Button variant="outline" size="sm" onClick={() => detail.refetch()}>{tr("إعادة المحاولة")}</Button>
    </div>
  );
  const plan = detail.data;
  if (!plan) return null;

  return (
    <section aria-label={tr("متابعة خطة {v0}", { v0: plan.templateName })} className="mt-4 rounded-lg border p-4 space-y-4">
      {element}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">{plan.templateName}</h3>
          <p className="text-xs text-muted-foreground">
            {plan.student.name} · {plan.student.halaqah?.name ?? tr('بلا حلقة')} · {dateAr(plan.startDate)}{plan.endDate ? ` ← ${dateAr(plan.endDate)}` : ''}
            {plan.notes ? ` · ${plan.notes}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge variant={STUDENT_PLAN_STATUS_VARIANT[plan.status] ?? 'muted'}>{STUDENT_PLAN_STATUS_LABELS[plan.status] ?? plan.status}</StatusBadge>
          <Button variant="outline" size="sm" onClick={() => window.open(`/print/plan/${plan.id}${getLang() === 'en' ? '?lang=en' : ''}`, '_blank')}>
            <Printer className="size-4" aria-hidden />{' '}{tr("طباعة الخطة")}</Button>
          <Button variant="ghost" size="sm" onClick={onClosed}>{tr("إغلاق")}</Button>
        </div>
      </div>

      <ul className="space-y-2">
        {plan.rows.map((r, i) => (
          <li key={r.id} className="rounded-md border">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  <span className="text-muted-foreground tabular-nums">{i + 1}. </span>{r.title}
                  <span className="mr-2 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{PLAN_TEMPLATE_KIND_LABELS[r.kind] ?? r.kind}</span>
                  {r.required ? <span className="mr-1 text-xs text-warn-ink">{tr("إلزامي")}</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.target ? tr("المقدار: {v0} · ", { v0: r.target }) : ''}{tr("التكرار:")}{' '}{PLAN_FREQUENCY_LABELS[r.frequency] ?? r.frequency} · {r.entries.length}{' '}{tr("تسجيل")}</p>
              </div>
              <div className="flex gap-1">
                {canManage ? (
                  <Button variant="ghost" size="sm" onClick={() => setExpandedRowId(expandedRowId === r.id ? null : r.id)}>
                    <Plus className="size-4" aria-hidden />{' '}{tr("تسجيل تنفيذ")}</Button>
                ) : null}
                <Button variant="ghost" size="icon" className="size-9" onClick={() => setExpandedRowId(expandedRowId === r.id ? null : r.id)}
                  aria-label={tr("عرض تسجيلات البند {v0}", { v0: i + 1 })}>
                  {expandedRowId === r.id ? <ChevronDown className="size-4" /> : <ChevronLeft className="size-4" />}
                </Button>
              </div>
            </div>

            {expandedRowId === r.id && canManage ? (
              <EntryForm plan={plan} row={r} onSaved={onChanged} />
            ) : null}

            {expandedRowId === r.id ? (
              r.entries.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground border-t">{tr("لا تسجيلات تنفيذ بعد.")}</p>
              ) : (
                <ul className="border-t">
                  {r.entries.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <span className="font-mono text-xs" dir="ltr">{dateAr(e.date)}</span>
                        {e.fields.length ? (
                          <span className="mr-2 text-xs">
                            {e.fields.map((f) => `${f.column.label}: ${f.column.type === 'DATE' ? dateAr(f.value) : f.value}`).join(' · ')}
                          </span>
                        ) : null}
                        {e.note ? <span className="mr-2 text-xs text-muted-foreground">{e.note}</span> : null}
                      </div>
                      {canManage ? (
                        <Button variant="ghost" size="icon" className="size-8 p-1 text-destructive" onClick={() => removeEntry.run(e)} disabled={removeEntry.pending}
                          aria-label={tr("حذف تسجيل {v0}", { v0: dateAr(e.date) })}><Trash2 className="size-3.5" /></Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** نموذج تسجيل تنفيذ: التاريخ + أعمدة القالب الحرة + ملاحظة */
function EntryForm({ plan, row, onSaved }: { plan: PlanDetail; row: PlanRowDetail; onSaved: () => void }) {
  const [date, setDate] = useState(today());
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');

  const save = useAction(async () => {
    await api(`/api/student-plans/${plan.id}/entries`, {
      method: 'POST',
      body: {
        rowId: row.id,
        date,
        note: note.trim() || null,
        fields: plan.columns.map((c) => ({ columnId: c.id, value: values[c.id] ?? '' })),
      },
    });
    setValues({}); setNote('');
    onSaved();
  }, { successMessage: tr('سُجل التنفيذ') });

  return (
    <form className="border-t bg-muted/40 p-3 space-y-3"
      onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor={`entry-date-${row.id}`}>{tr("تاريخ التنفيذ")}</Label>
          <Input id={`entry-date-${row.id}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        {plan.columns.map((c) => (
          <div key={c.id} className="space-y-1.5">
            <Label htmlFor={`entry-${row.id}-${c.id}`}>{c.label}{c.required ? ' *' : ''}</Label>
            <Input
              id={`entry-${row.id}-${c.id}`}
              type={c.type === 'NUMBER' ? 'number' : c.type === 'DATE' ? 'date' : 'text'}
              value={values[c.id] ?? ''}
              onChange={(e) => setValues({ ...values, [c.id]: e.target.value })}
              required={c.required}
              step={c.type === 'NUMBER' ? 'any' : undefined}
            />
          </div>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`entry-note-${row.id}`}>{tr("ملاحظة")}</Label>
        <Input id={`entry-note-${row.id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("ملاحظة المعلم عن التنفيذ")} />
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={save.pending}>{save.pending ? tr('جارٍ الحفظ…') : tr('حفظ التسجيل')}</Button>
      </div>
    </form>
  );
}
