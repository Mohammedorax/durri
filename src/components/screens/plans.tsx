'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة الخطط الفردية: قائمة/إنشاء/تحديث الحالة/حذف — داخل نطاق المعلم أو الإدارة
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SelectField, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, CANCELLED } from '@/lib/hooks';
import { invalidateStudents } from '@/lib/cache';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CheckCircle2, CirclePlay, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PLAN_STATUS_LABELS, dateAr, surahName } from '@/lib/format';

interface PlanRow {
  id: string; studentId: string; studentName: string; studentCode: string;
  kind: string; surahNumber: number; fromAyah: number | null; toAyah: number | null;
  targetDate: string | null; status: string; notes: string | null;
}

const PAGE_SIZE = 20;
const STATUS_FLOW: Record<string, string | null> = { PENDING: 'IN_PROGRESS', IN_PROGRESS: 'DONE', DONE: null };

export function PlansScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [studentId, setStudentId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const list = useQuery({
    queryKey: ['plans', studentId, status, page],
    queryFn: () => api<{ items: PlanRow[]; total: number }>(
      `/api/plans${qs({ page, pageSize: PAGE_SIZE, studentId, status })}`),
    // الصفحة السابقة تبقى ظاهرة أثناء جلب التالية: لا وميض جدول فارغ عند كل تنقل
    placeholderData: keepPreviousData,
  });

  // الإبطال المشترك: الخطة تغيّر تقدم الطالب فيُبطل كاش الطلاب مع بقية المفاتيح المشتقة
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['plans'] });
    invalidateStudents(qc);
  };

  const advance = useAction(async (r: PlanRow) => {
    await api(`/api/plans?id=${r.id}`, { method: 'PATCH', body: { status: STATUS_FLOW[r.status] } });
    invalidate();
  });

  // التراجع عن إنجاز خاطئ: يعود البند إلى قيد التنفيذ ويُمسح وقت الإتمام في الخادم (M5)
  const revert = useAction(async (r: PlanRow) => {
    await api(`/api/plans?id=${r.id}`, { method: 'PATCH', body: { status: 'IN_PROGRESS' } });
    invalidate();
  }, { successMessage: tr('أُرجع البند إلى قيد التنفيذ') });

  const remove = useAction(async (r: PlanRow) => {
    const ok = await confirm(tr('حذف بند الخطة'), tr("حذف بند «{v0}» للطالب {v1}؟", { v0: surahName(r.surahNumber), v1: r.studentName }), true, tr('حذف'));
    if (!ok) return CANCELLED;
    await api(`/api/plans?id=${r.id}`, { method: 'DELETE' });
    invalidate();
  }, { successMessage: tr('تم الحذف') });

  const columns: Column<PlanRow>[] = [
    { key: 'studentName', label: tr('الطالب'), render: (r) => <span className="font-medium">{r.studentName}</span> },
    {
      key: 'kind', label: tr('النوع'),
      render: (r) => r.kind === 'MEMORIZE' ? tr('حفظ') : tr('مراجعة'),
    },
    {
      key: 'passage', label: tr('النص المطلوب'),
      render: (r) => tr("سورة {v0}{v1}", { v0: surahName(r.surahNumber), v1: r.fromAyah && r.toAyah ? tr(" (الآيات {v0}–{v1})", { v0: r.fromAyah, v1: r.toAyah }) : '' }),
    },
    { key: 'targetDate', label: tr('الموعد المستهدف'), render: (r) => dateAr(r.targetDate) },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => (
        <span className={
          r.status === 'DONE' ? 'text-xs text-brand' : r.status === 'IN_PROGRESS' ? 'text-xs text-warn-ink' : 'text-xs text-muted-foreground'
        }>
          {PLAN_STATUS_LABELS[r.status]}
        </span>
      ),
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => (
        <div className="flex gap-1">
          {STATUS_FLOW[r.status] ? (
            <Button variant="ghost" size="sm" onClick={() => advance.run(r)} disabled={advance.pending}>
              {r.status === 'PENDING' ? <CirclePlay className="size-4" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
              {r.status === 'PENDING' ? tr('بدء') : tr('إنجاز')}
            </Button>
          ) : null}
          {r.status === 'DONE' ? (
            <Button variant="ghost" size="sm" onClick={() => revert.run(r)} disabled={revert.pending}>
              <RotateCcw className="size-4" aria-hidden />{' '}{tr("تراجع")}</Button>
          ) : null}
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => remove.run(r)} disabled={remove.pending}
            aria-label={tr("حذف البند")}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("الخطط الفردية")} subtitle={tr("مخصصات الحفظ والمراجعة لكل طالب")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد بنود خطة")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            {/* بحث خادمي بدل قائمة منسدلة مقصورة على أول مئة طالب */}
            <div className="w-56">
              <StudentPicker id="plans-filter-student" value={studentId}
                placeholder={tr("تصفية بالطالب — ابحث بالاسم أو الرقم")}
                onChange={(id) => { setStudentId(id); setPage(1); }} />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالحالة")}>
              <option value="">{tr("كل الحالات")}</option>
              {Object.entries(PLAN_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />{' '}{tr("بند جديد")}</Button>
          </div>
        }
      />
      <PlanFormDialog open={creating} defaultStudentId={studentId}
        onClose={() => setCreating(false)} onSaved={invalidate} />
    </div>
  );
}

function PlanFormDialog({ open, defaultStudentId, onClose, onSaved }: {
  open: boolean;
  defaultStudentId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [studentId, setStudentId] = useState('');
  const [kind, setKind] = useState('MEMORIZE');
  const [surah, setSurah] = useState('');
  const [fromAyah, setFromAyah] = useState('');
  const [toAyah, setToAyah] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [key, setKey] = useState('');
  // تصفير بالمفتاح: الحقول تُهيأ من الهدف عند كل فتح — كانت تبقى من فتح سابق فتُسجَّل بنود مكررة
  if (!open && key !== '') setKey('');
  if (open && key !== 'new') {
    setKey('new');
    setStudentId(defaultStudentId);
    setKind('MEMORIZE');
    setSurah('');
    setFromAyah('');
    setToAyah('');
    setTargetDate('');
    setNotes('');
  }

  const save = useAction(async () => {
    // targetDate يومي (YYYY-MM-DD) ومخطط الخادم يقبل اليوم فقط
    await api('/api/plans', {
      method: 'POST',
      body: {
        studentId, kind,
        surahNumber: Number(surah),
        fromAyah: fromAyah ? Number(fromAyah) : null,
        toAyah: toAyah ? Number(toAyah) : null,
        targetDate: targetDate || null,
        notes: notes || null,
      },
    });
  }, { successMessage: tr('أُضيف بند الخطة'), onSuccess: () => { onSaved(); onClose(); } });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("بند خطة جديد")}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          {/* بحث خادمي بدل قائمة منسدلة مقصورة على أول مئة طالب */}
          <StudentPicker id="p-student" label={tr("الطالب")} value={studentId} onChange={setStudentId} required />
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="p-kind" label={tr("النوع")} value={kind} onChange={setKind}>
              <option value="MEMORIZE">{tr("حفظ")}</option>
              <option value="REVIEW">{tr("مراجعة")}</option>
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="p-surah">{tr("رقم السورة")}</Label>
              <Input id="p-surah" type="number" min={1} max={114} value={surah} onChange={(e) => setSurah(e.target.value)} required />
              {surah && Number(surah) >= 1 && Number(surah) <= 114 ? (
                <p className="text-xs text-muted-foreground">{tr("سورة")}{' '}{surahName(Number(surah))}</p>
              ) : null}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-from">{tr("من آية")}</Label>
              <Input id="p-from" type="number" min={1} value={fromAyah} onChange={(e) => setFromAyah(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-to">{tr("إلى آية")}</Label>
              <Input id="p-to" type="number" min={1} value={toAyah} onChange={(e) => setToAyah(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-date">{tr("الموعد")}</Label>
              <Input id="p-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-notes">{tr("ملاحظات")}</Label>
            <Input id="p-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
