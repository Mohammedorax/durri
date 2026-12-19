'use client';
import { tr, uiDir } from '@/lib/i18n';
import { getLang } from '@/lib/lang-state';

// شاشة الشهادات: إصدار شهادات الطلاب الرسمية، إلغاؤها، وطباعتها
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, SelectField, StatCard, StatusBadge, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, useUrlState, CANCELLED } from '@/lib/hooks';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Award, Printer, Undo2 } from 'lucide-react';
import { CERTIFICATE_KIND_LABELS, dateAr, dateTimeAr, EXAM_KIND_LABELS, GRADE_LABELS } from '@/lib/format';
import { useCan } from '@/lib/permissions';

interface CertificateRow {
  id: string; serial: string; kind: 'COMPLETION' | 'JUZ' | 'EXCELLENCE' | 'APPRECIATION';
  title: string | null; studentId: string; studentName: string; studentCode: string;
  juzCount: number | null; grade: string | null; note: string | null;
  examId: string | null; examDate: string | null; issuedAt: string; cancelledAt: string | null;
}

interface CertificateResponse {
  items: CertificateRow[]; total: number; page: number; pageSize: number;
  summary: Record<string, number>;
}

const PAGE_SIZE = 20;
const KINDS = Object.entries(CERTIFICATE_KIND_LABELS);

export function CertificatesScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const canManage = useCan('certificates:manage');
  const [url, setUrl] = useUrlState({ q: '', page: '1', kind: '', cancelled: '', sort: 'issuedAt', order: 'desc' });
  const q = url.q;
  const page = Math.max(1, Number(url.page) || 1);
  const showCancelled = url.cancelled === '1';
  // الفرز في الرابط: تاريخ الإصدار افتراضياً (الأحدث أولاً) كما كان سلوك الخادم
  const sort = url.sort || 'issuedAt';
  const order = url.order === 'asc' ? 'asc' : 'desc';
  const [creating, setCreating] = useState(false);

  const list = useQuery({
    queryKey: ['certificates', q, page, url.kind, showCancelled, sort, order],
    queryFn: () => api<CertificateResponse>(`/api/certificates${qs({ q, page, pageSize: PAGE_SIZE, kind: url.kind, cancelled: showCancelled, sort, order })}`),
    placeholderData: keepPreviousData,
  });

  const cancel = useAction(async (r: CertificateRow) => {
    const ok = await confirm(tr('إلغاء الشهادة'),
      tr("سيُعلَّم الإصدار رقم «{v0}» الصادر للطالب «{v1}» ملغياً. يبقى الرقم محجوزاً ولا يُعاد استخدامه، وتُطبع الشهادة بعلامة «ملغاة». لا يمكن التراجع.", { v0: r.serial, v1: r.studentName }),
      true, tr('إلغاء الشهادة'));
    if (!ok) return CANCELLED;
    await api(`/api/certificates/${r.id}`, { method: 'DELETE' });
    qc.invalidateQueries({ queryKey: ['certificates'] });
  }, { successMessage: tr('أُلغيت الشهادة — يظهر أثرها عند تفعيل «عرض الملغاة»') });

  const columns: Column<CertificateRow>[] = [
    { key: 'serial', label: tr('الرقم التسلسلي'), render: (r) => <span className="font-mono text-xs" dir="ltr">{r.serial}</span> },
    { key: 'student', label: tr('الطالب'), render: (r) => <span className="font-medium">{r.studentName} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{r.studentCode}</span></span> },
    { key: 'kind', label: tr('النوع'), render: (r) => CERTIFICATE_KIND_LABELS[r.kind] ?? r.kind },
    { key: 'juzCount', label: tr('الأجزاء'), render: (r) => r.juzCount ?? '—' },
    { key: 'grade', label: tr('التقدير'), render: (r) => r.grade ? GRADE_LABELS[r.grade] ?? r.grade : '—' },
    { key: 'issuedAt', label: tr('تاريخ الإصدار'), sortable: true, render: (r) => dateAr(r.issuedAt) },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.cancelledAt
        ? <span className="inline-flex flex-col"><StatusBadge variant="danger">{tr("ملغاة")}</StatusBadge><span className="text-[11px] text-muted-foreground">{dateTimeAr(r.cancelledAt)}</span></span>
        : <StatusBadge variant="success">{tr("سارية")}</StatusBadge>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => (
        <div className="flex gap-1">
          {/* asChild: رابط واحد قابل للنقر — لا زر داخل رابط (عنصران تفاعليان متداخلان) */}
          <Button asChild variant="ghost" size="icon" className="size-10 p-1">
            <a href={`/certificates/${r.id}${getLang() === 'en' ? '?lang=en' : ''}`} target="_blank" rel="noopener noreferrer" aria-label={tr("عرض وطباعة شهادة {v0}", { v0: r.studentName })}>
              <Printer className="size-4" aria-hidden />
            </a>
          </Button>
          {canManage && !r.cancelledAt ? (
            <Button variant="ghost" size="icon" className="size-10 p-1 text-destructive" onClick={() => cancel.run(r)} disabled={cancel.pending}
              aria-label={tr("إلغاء شهادة {v0}", { v0: r.studentName })}><Undo2 className="size-4" /></Button>
          ) : null}
        </div>
      ),
    },
  ];

  const s = list.data?.summary ?? {};
  return (
    <div>
      {element}
      <PageHeader title={tr("الشهادات")} subtitle={tr("الشهادات الرسمية الصادرة للطلاب — قابلة للطباعة برقم تسلسلي فريد لا يُعاد استخدامه")} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tr("إتمام الحفظ")} value={s.COMPLETION ?? 0} />
        <StatCard label={tr("إتمام أجزاء")} value={s.JUZ ?? 0} />
        <StatCard label={tr("تفوق وتميز")} value={s.EXCELLENCE ?? 0} />
        <StatCard label={tr("شكر وتقدير")} value={s.APPRECIATION ?? 0} />
      </div>
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={(p) => setUrl({ page: String(p) })}
        sort={sort} order={order} onSort={(k) => setUrl({ sort: k, order: order === 'asc' ? 'desc' : 'asc', page: '1' })}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={q || url.kind ? tr('لا شهادات مطابقة للبحث') : canManage ? tr('لا شهادات سارية — أصدر أول شهادة بزر «إصدار شهادة»') : tr('لا شهادات سارية')}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => setUrl({ q: v, page: '1' })} placeholder={tr("بحث باسم الطالب أو الرقم")} />
            <select value={url.kind} onChange={(e) => setUrl({ kind: e.target.value, page: '1' })} aria-label={tr("نوع الشهادة")}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">{tr("كل الأنواع")}</option>
              {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={showCancelled} onChange={(e) => setUrl({ cancelled: e.target.checked ? '1' : '', page: '1' })}
                className="size-4" aria-label={tr("عرض الشهادات الملغاة")} />{tr("عرض الملغاة")}</label>
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Award className="size-4" aria-hidden />{' '}{tr("إصدار شهادة")}</Button>
            ) : null}
          </div>
        }
      />
      <IssueDialog
        open={creating} onClose={() => setCreating(false)}
        onSaved={() => qc.invalidateQueries({ queryKey: ['certificates'] })} />
    </div>
  );
}

function IssueDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [studentId, setStudentId] = useState('');
  const [kind, setKind] = useState('COMPLETION');
  const [title, setTitle] = useState('');
  const [juzCount, setJuzCount] = useState('');
  const [grade, setGrade] = useState('');
  const [note, setNote] = useState('');
  const [examId, setExamId] = useState('');
  const [key, setKey] = useState('');
  if (open && key !== 'new') {
    setKey('new');
    setStudentId(''); setKind('COMPLETION'); setTitle(''); setJuzCount(''); setGrade(''); setNote(''); setExamId('');
  }

  // الاختبارات المرجعية للطالب المختار: الشهادة قد تستند إلى اختبار نهائي/شهري موثّق
  const exams = useQuery({
    queryKey: ['exams', 'certificate-ref', studentId],
    queryFn: () => api<{ items: { id: string; kind: string; date: string; score: number | null }[] }>(
      `/api/exams?studentId=${encodeURIComponent(studentId)}&pageSize=20`),
    enabled: open && !!studentId,
    staleTime: 30_000,
  });

  const save = useAction(async () => {
    const r = await api<{ serial: string }>('/api/certificates', {
      method: 'POST',
      body: {
        studentId, kind,
        title: title || null,
        juzCount: kind === 'JUZ' && juzCount ? Number(juzCount) : null,
        grade: grade || null,
        note: note || null,
        // لا يُرسل اختيار فارغ: null صريح يعني «بلا اختبار مرجعي»
        examId: examId || null,
      },
    });
    onSaved();
    return r.serial;
  }, {
    // الرقم يُولَّد على الخادم: رسالة النجاح تذكره ليُدوَّن قبل إغلاق الحوار
    onSuccess: (serial) => { toast.success(tr("صدرت الشهادة برقم {v0}", { v0: serial })); onClose(); },
  });

  const body = (
    <>
      <StudentPicker id="ct-student" label={tr("الطالب")} value={studentId} onChange={(id) => { setStudentId(id); setExamId(''); }} required />
      <SelectField id="ct-kind" label={tr("نوع الشهادة")} value={kind} onChange={setKind} required>
        {KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </SelectField>
      {kind === 'JUZ' ? (
        <div className="space-y-1.5">
          <label htmlFor="ct-juz" className="text-sm font-medium">{tr("عدد الأجزاء المكتملة")}</label>
          <Input id="ct-juz" type="number" min={1} max={30} dir="ltr" className="text-left" value={juzCount} onChange={(e) => setJuzCount(e.target.value)} required />
        </div>
      ) : null}
      {exams.data?.items.length ? (
        <SelectField id="ct-exam" label={tr("اختبار مرجعي (اختياري)")} value={examId} onChange={setExamId}>
          <option value="">{tr("بدون اختبار مرجعي")}</option>
          {exams.data.items.map((x) => (
            <option key={x.id} value={x.id}>{EXAM_KIND_LABELS[x.kind] ?? x.kind} · {dateAr(x.date)}{x.score != null ? ` · ${x.score}°` : ''}</option>
          ))}
        </SelectField>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="ct-title" className="text-sm font-medium">{tr("عنوان مخصص")}</label>
          <Input id="ct-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={tr("اختياري — يتجاوز الافتراضي")} />
        </div>
        <SelectField id="ct-grade" label={tr("التقدير")} value={grade} onChange={setGrade}>
          <option value="">{tr("بدون تقدير")}</option>
          {Object.entries(GRADE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </SelectField>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="ct-note" className="text-sm font-medium">{tr("ملاحظة داخلية")}</label>
        <Input id="ct-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={tr("اختياري")} />
      </div>
      <p className="text-xs text-muted-foreground">{tr("يولّد الخادم رقمًا تسلسليًا فريدًا لكل شهادة ولا يُعيد استخدام رقم ملغى، وتُطبع على ورق A4 عرضي.")}</p>
      <DialogFooter className="flex-row justify-start gap-2">
        <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending || !studentId}>{tr("إصدار")}</Button>
        <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
      </DialogFooter>
    </>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("إصدار شهادة جديدة")}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>{body}</form>
      </DialogContent>
    </Dialog>
  );
}
