'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة جلسات التسميع: قائمة + تسجيل جلسة جديدة + أرشفة
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SelectField, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, CANCELLED } from '@/lib/hooks';
import { localDay } from '@/lib/dates';
import { invalidateStudents } from '@/lib/cache';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArchiveRestore, Plus } from 'lucide-react';
import { GRADE_LABELS, SESSION_TYPE_LABELS, dateAr, surahName } from '@/lib/format';

interface SessionRow {
  id: string; date: string; type: string; surahNumber: number | null; fromAyah: number | null; toAyah: number | null;
  ayahCount: number | null; grade: string | null; mistakesCount: number | null; notes: string | null;
  archivedAt: string | null;
  studentName: string; studentCode: string; halaqahName: string; teacherName: string | null; studentId: string; halaqahId: string;
}

const PAGE_SIZE = 20;

export function SessionsScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const { dropdowns } = useDropdowns();
  const [page, setPage] = useState(1);
  const [halaqahId, setHalaqahId] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  // عرض المؤرشفة لمراجعتها واسترجاعها — افتراضياً النشطة فقط
  const [archived, setArchived] = useState(false);
  // التاريخ هو عمود الفرز الوحيد خادمياً — النقر يقلب التصاعدي/التنازلي
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [creating, setCreating] = useState(false);

  const list = useQuery({
    queryKey: ['sessions', page, halaqahId, type, from, to, archived, order],
    queryFn: () => api<{ items: SessionRow[]; total: number }>(
      `/api/sessions${qs({ page, pageSize: PAGE_SIZE, sort: 'date', order, halaqahId, type, from, to, archived: archived || undefined })}`),
    // الصفحة السابقة تبقى ظاهرة أثناء جلب التالية: لا وميض جدول فارغ عند كل تنقل
    placeholderData: keepPreviousData,
  });

  // الإبطال المشترك: الجلسة تغيّر تقدم الطالب فيُبطل كاش الطلاب مع بقية المفاتيح المشتقة
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['sessions'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['followup'] });
    invalidateStudents(qc);
  };

  const archive = useAction(async (r: SessionRow) => {
    const ok = await confirm(tr('أرشفة الجلسة'), tr('سيتم أرشفة الجلسة منطقياً مع بقائها في قاعدة البيانات.'), true, tr('أرشفة'));
    if (!ok) return CANCELLED;
    await api(`/api/sessions/${r.id}/archive`, { method: 'POST' });
    invalidate();
  }, { successMessage: tr('تمت الأرشفة') });

  // استرجاع جلسة أُرشفت بالخطأ: تعود للقوليات وتُحتسب في التقدم (M5)
  const restore = useAction(async (r: SessionRow) => {
    const ok = await confirm(tr('استرجاع الجلسة'), tr('تعود الجلسة إلى القائمة وتُحتسب في تقدم الطالب من جديد.'), false, tr('استرجاع'));
    if (!ok) return CANCELLED;
    await api(`/api/sessions/${r.id}/archive`, { method: 'POST', body: { archive: false } });
    invalidate();
  }, { successMessage: tr('تم الاسترجاع') });

  const columns: Column<SessionRow>[] = [
    { key: 'date', label: tr('التاريخ'), sortable: true, render: (r) => dateAr(r.date) },
    { key: 'studentName', label: tr('الطالب'), render: (r) => (
      <div>
        <span className="font-medium">{r.studentName}</span>
        <span className="text-xs text-muted-foreground block" dir="ltr">{r.studentCode}</span>
      </div>
    ) },
    { key: 'halaqahName', label: tr('الحلقة') },
    { key: 'type', label: tr('النوع'), render: (r) => SESSION_TYPE_LABELS[r.type] },
    { key: 'passage', label: tr('النص'), render: (r) => r.surahNumber ? `${surahName(r.surahNumber)}${r.fromAyah && r.toAyah ? ` (${r.fromAyah}–${r.toAyah})` : ''}` : '—' },
    { key: 'ayahCount', label: tr('الآيات') },
    { key: 'grade', label: tr('التقييم'), render: (r) => r.grade ? GRADE_LABELS[r.grade] : '—' },
    { key: 'mistakesCount', label: tr('الأخطاء'), render: (r) => r.mistakesCount ?? '—' },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => r.archivedAt ? (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => restore.run(r)} disabled={restore.pending}
          aria-label={tr("استرجاع الجلسة")}>
          <ArchiveRestore className="size-4" />
        </Button>
      ) : (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive.run(r)} disabled={archive.pending}
          aria-label={tr("أرشفة الجلسة")}>
          <Archive className="size-4" />
        </Button>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("جلسات التسميع")} subtitle={tr("الحفظ والمراجعة والتلقين")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort="date" order={order} onSort={() => setOrder(order === 'asc' ? 'desc' : 'asc')}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد جلسات مسجلة")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <select value={halaqahId} onChange={(e) => { setHalaqahId(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالحلقة")}>
              <option value="">{tr("كل الحلقات")}</option>
              {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالنوع")}>
              <option value="">{tr("كل الأنواع")}</option>
              {Object.entries(SESSION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="w-36" aria-label={tr("من تاريخ")} />
            <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="w-36" aria-label={tr("إلى تاريخ")} />
            <label className="flex min-h-10 cursor-pointer items-center gap-1.5 text-sm text-muted-foreground">
              <input type="checkbox" checked={archived} onChange={(e) => { setArchived(e.target.checked); setPage(1); }}
                className="size-4 accent-brand" aria-label={tr("عرض المؤرشفة")} />{tr("المؤرشفة")}</label>
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />{' '}{tr("جلسة جديدة")}</Button>
          </div>
        }
      />
      <SessionFormDialog open={creating} dropdowns={dropdowns} defaultHalaqahId={halaqahId}
        onClose={() => setCreating(false)} onSaved={invalidate} />
    </div>
  );
}

type Dropdowns = ReturnType<typeof useDropdowns>['dropdowns'];

function SessionFormDialog({ open, dropdowns, defaultHalaqahId, onClose, onSaved }: {
  open: boolean;
  dropdowns: Dropdowns;
  defaultHalaqahId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [halaqahId, setHalaqahId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [type, setType] = useState('MEMORIZE');
  const [date, setDate] = useState('');
  const [surah, setSurah] = useState('');
  const [fromAyah, setFromAyah] = useState('');
  const [toAyah, setToAyah] = useState('');
  const [grade, setGrade] = useState('');
  const [mistakes, setMistakes] = useState('');
  const [notes, setNotes] = useState('');
  const [key, setKey] = useState('');
  // تصفير بالمفتاح: الحقول تُهيأ من الهدف عند كل فتح — كانت تبقى من فتح سابق فتُسجَّل قيمها القديمة
  if (!open && key !== '') setKey('');
  if (open && key !== 'new') {
    setKey('new');
    setHalaqahId(defaultHalaqahId);
    setStudentId('');
    setType('MEMORIZE');
    // اليوم بتوقيت المتصفح لا UTC: toISOString كانت تنزاح يوماً بعد منتصف الليل المحلي
    setDate(localDay());
    setSurah('');
    setFromAyah('');
    setToAyah('');
    setGrade('');
    setMistakes('');
    setNotes('');
  }

  const save = useAction(async () => {
    // حقل التاريخ يومي (YYYY-MM-DD) ومخطط الخادم يقبل اليوم فقط
    await api('/api/sessions', {
      method: 'POST',
      body: {
        studentId, halaqahId, date, type,
        surahNumber: surah ? Number(surah) : null,
        fromAyah: fromAyah ? Number(fromAyah) : null,
        toAyah: toAyah ? Number(toAyah) : null,
        grade: grade || null,
        mistakesCount: mistakes ? Number(mistakes) : null,
        notes: notes || null,
      },
    });
  }, { successMessage: tr('تم تسجيل الجلسة'), onSuccess: () => { onSaved(); onClose(); } });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("جلسة تسميع جديدة")}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          <SelectField id="ss-halaqah" label={tr("الحلقة")} value={halaqahId}
            onChange={(v) => { setHalaqahId(v); setStudentId(''); }} required>
            <option value="">{tr("اختر الحلقة")}</option>
            {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </SelectField>
          {/* بحث خادمي ضمن الحلقة المختارة بدل قائمة منسدلة مقصورة على أول مئة طالب */}
          <StudentPicker id="ss-student" label={tr("الطالب")} value={studentId} onChange={setStudentId}
            halaqahId={halaqahId || undefined} disabled={!halaqahId} required />
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="ss-type" label={tr("النوع")} value={type} onChange={setType}>
              {Object.entries(SESSION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="ss-date">{tr("التاريخ")}</Label>
              <Input id="ss-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ss-surah">{tr("السورة رقم")}</Label>
              <Input id="ss-surah" type="number" min={1} max={114} value={surah} onChange={(e) => setSurah(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ss-from">{tr("من آية")}</Label>
              <Input id="ss-from" type="number" min={1} value={fromAyah} onChange={(e) => setFromAyah(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ss-to">{tr("إلى آية")}</Label>
              <Input id="ss-to" type="number" min={1} value={toAyah} onChange={(e) => setToAyah(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="ss-grade" label={tr("التقييم")} value={grade} onChange={setGrade}>
              <option value="">—</option>
              {Object.entries(GRADE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="ss-mistakes">{tr("عدد الأخطاء")}</Label>
              <Input id="ss-mistakes" type="number" min={0} value={mistakes} onChange={(e) => setMistakes(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ss-notes">{tr("ملاحظات")}</Label>
            <Input id="ss-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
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
