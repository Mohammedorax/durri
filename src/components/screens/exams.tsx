'use client';
import { tr, uiDir } from '@/lib/i18n';
import { getLang } from '@/lib/lang-state';

// شاشة الاختبارات: اختبارات الطلاب الشهرية والنهائية وتحديد المستوى مع رصد الدرجات
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SearchBar, SelectField, StatCard, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, CANCELLED } from '@/lib/hooks';
import { localDay } from '@/lib/dates';
import { invalidateStudents } from '@/lib/cache';
import { useAuthStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ClipboardCheck, Download, Pencil, Printer, Trash2 } from 'lucide-react';
import { dateAr, EXAM_KIND_LABELS, GRADE_LABELS, SURAH_NAMES, surahName } from '@/lib/format';
import { useCan } from '@/lib/permissions';

interface ExamRow {
  id: string; kind: 'MONTHLY' | 'FINAL' | 'PLACEMENT'; date: string;
  studentId: string; studentName: string; studentCode: string;
  halaqahName: string | null; examinerName: string | null;
  fromSurah: number | null; toSurah: number | null; juzCount: number | null;
  score: number | null; notes: string | null;
}

interface ExamResponse {
  items: ExamRow[]; total: number; page: number; pageSize: number;
  summary: { count: number; graded: number; avgScore: number | null; passRate: number | null };
}

interface PersonOption { id: string; name: string; }

const PAGE_SIZE = 20;

function scopeText(r: Pick<ExamRow, 'fromSurah' | 'toSurah' | 'juzCount'>): string {
  if (r.juzCount) return tr("{v0} جزء", { v0: r.juzCount });
  if (r.fromSurah && r.toSurah) return `${surahName(r.fromSurah)} ← ${surahName(r.toSurah)}`;
  if (r.fromSurah) return surahName(r.fromSurah);
  return '—';
}

function gradeOf(score: number | null): string | null {
  if (score == null) return null;
  if (score >= 90) return 'EXCELLENT';
  if (score >= 80) return 'VERY_GOOD';
  if (score >= 65) return 'GOOD';
  if (score >= 60) return 'FAIR';
  return 'NEEDS_WORK';
}

export function ExamsScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const canManage = useCan('exams:manage');
  const { dropdowns } = useDropdowns();
  const session = useAuthStore((s) => s.session);
  // دور المعلم: الحذف مخفي دائماً والتعديل محصور باختبارات حلقاته — الخادم يرفض الخارج برسالة عربية
  const isTeacher = session?.user.role === 'TEACHER';
  const teacherId = isTeacher ? session?.user.teacherId ?? null : null;
  // حلقات المعلم الحالية من القوائم المنسدلة (كل حلقة تحمل معرّف معلمها)
  const myHalaqahIds = teacherId && dropdowns
    ? new Set(dropdowns.halaqat.filter((h) => h.teacherId === teacherId).map((h) => h.id))
    : null;
  /** هل الاختبار داخل حلقات المعلم؟ يُحكم بالاسم بعد تحميل القوائم، وغير القابل للحسم يبقى ظاهراً (الخادم حصّن) */
  const inTeacherScope = (r: ExamRow): boolean => {
    if (!myHalaqahIds || !dropdowns) return true;
    const id = r.halaqahName ? dropdowns.halaqat.find((h) => h.name === r.halaqahName)?.id : null;
    return !!id && myHalaqahIds.has(id);
  };
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState('');
  const [halaqahId, setHalaqahId] = useState('');
  // الفرز الخادمي على التاريخ (المسار يسمح date/createdAt) — الافتراضي الأحدث أولاً كالسابق
  const [sort, setSort] = useState('date');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ExamRow | null>(null);

  const list = useQuery({
    queryKey: ['exams', q, page, kind, halaqahId, sort, order],
    queryFn: () => api<ExamResponse>(`/api/exams${qs({ q, page, pageSize: PAGE_SIZE, kind, halaqahId, sort, order })}`),
    // الصفحة السابقة تبقى ظاهرة أثناء جلب التالية: لا وميض جدول فارغ عند كل تنقل
    placeholderData: keepPreviousData,
  });

  const remove = useAction(async (r: ExamRow) => {
    const ok = await confirm(tr('حذف الاختبار'), tr("سيُحذف اختبار «{v0}» بتاريخ {v1} نهائيًا. الشهادات المرتبطة تبقى دون مرجع الاختبار.", { v0: r.studentName, v1: dateAr(r.date) }), true, tr('حذف'));
    if (!ok) return CANCELLED;
    await api(`/api/exams/${r.id}`, { method: 'DELETE' });
    qc.invalidateQueries({ queryKey: ['exams'] });
    // الاختبار يغيّر تقدم الطالب فتُبطل مفاتيح الطلاب المشتقة أيضاً
    invalidateStudents(qc);
  }, { successMessage: tr('حُذف الاختبار') });

  const columns: Column<ExamRow>[] = [
    { key: 'date', label: tr('التاريخ'), sortable: true, render: (r) => dateAr(r.date) },
    { key: 'student', label: tr('الطالب'), render: (r) => <span className="font-medium">{r.studentName} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{r.studentCode}</span></span> },
    { key: 'halaqah', label: tr('الحلقة'), render: (r) => r.halaqahName ?? '—' },
    { key: 'kind', label: tr('النوع'), render: (r) => EXAM_KIND_LABELS[r.kind] },
    { key: 'scope', label: tr('النطاق'), render: (r) => scopeText(r) },
    {
      key: 'score', label: tr('الدرجة'),
      render: (r) => r.score == null ? <span className="text-xs text-muted-foreground">{tr("لم تُرصد")}</span> : (
        <span className="inline-flex items-baseline gap-1"><b className="text-base">{r.score}</b><span className="text-xs text-muted-foreground">/ 100</span>
          <span className="text-xs text-brand">{GRADE_LABELS[gradeOf(r.score) ?? '']}</span>
        </span>
      ),
    },
    { key: 'examiner', label: tr('الممتحن'), render: (r) => r.examinerName ?? '—' },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => !canManage ? null : (
        <div className="flex gap-1">
          {/* المعلم: التعديل لاختبارات حلقاته فقط */}
          {inTeacherScope(r) ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل اختبار {v0}", { v0: r.studentName })}><Pencil className="size-4" /></Button>
          ) : null}
          {/* المعلم: زر الحذف مخفي كلياً */}
          {!isTeacher ? (
            <Button variant="ghost" size="icon" className="size-10 p-1 text-destructive" onClick={() => remove.run(r)} disabled={remove.pending} aria-label={tr("حذف اختبار {v0}", { v0: r.studentName })}><Trash2 className="size-4" /></Button>
          ) : null}
        </div>
      ),
    },
  ];

  const s = list.data?.summary;
  return (
    <div>
      {element}
      <PageHeader
        title={tr("اختبارات الطلاب")}
        subtitle={tr("الاختبارات الشهرية والنهائية وتحديد المستوى داخل نطاقك")}
        actions={
          <div className="flex flex-wrap gap-2">
            {/* التصدير والطباعة بفلاتر الشاشة الحالية (الحلقة والنوع) — هوية التقرير الموحدة من الإعدادات */}
            <Button variant="outline" size="sm"
              onClick={() => window.open(`/api/export?entity=exam-results${qs({ halaqahId: halaqahId || undefined, kind: kind || undefined, lang: getLang() === 'en' ? 'en' : undefined })}`, '_blank')}>
              <Download className="size-4" aria-hidden />{' '}{tr("تصدير النتائج CSV")}</Button>
            <Button variant="outline" size="sm"
              onClick={() => window.open(`/print/exam-results${qs({ halaqahId: halaqahId || undefined, kind: kind || undefined, lang: getLang() === 'en' ? 'en' : undefined })}`, '_blank')}>
              <Printer className="size-4" aria-hidden />{' '}{tr("طباعة النتائج")}</Button>
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={tr("عدد الاختبارات")} value={s?.count ?? 0} hint={tr("{v0} برصد درجة", { v0: s?.graded ?? 0 })} />
        <StatCard label={tr("متوسط الدرجات")} value={s?.avgScore != null ? `${s.avgScore} / 100` : '—'} />
        <StatCard label={tr("نسبة النجاح")} value={s?.passRate != null ? tr("{v0}٪", { v0: s.passRate }) : '—'} hint={tr("درجة 60 فأكثر")} />
        <StatCard label={tr("الأنواع")} value={Object.keys(EXAM_KIND_LABELS).length} hint={tr("شهري، نهائي، تحديد مستوى")} />
      </div>
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); setPage(1); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد اختبارات مسجلة — سجّل أول اختبار بزر «اختبار جديد»")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث باسم الطالب")} />
            <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} aria-label={tr("نوع الاختبار")}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">{tr("كل الأنواع")}</option>
              {Object.entries(EXAM_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <select value={halaqahId} onChange={(e) => { setHalaqahId(e.target.value); setPage(1); }} aria-label={tr("الحلقة")}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">{tr("كل الحلقات")}</option>
              {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <ClipboardCheck className="size-4" aria-hidden />{' '}{tr("اختبار جديد")}</Button>
            ) : null}
          </div>
        }
      />
      <ExamFormDialog
        open={creating || !!editing} row={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={() => { qc.invalidateQueries({ queryKey: ['exams'] }); invalidateStudents(qc); }} />
    </div>
  );
}

function ExamFormDialog({ open, row, onClose, onSaved }: {
  open: boolean; row: ExamRow | null; onClose: () => void; onSaved: () => void;
}) {
  const { dropdowns } = useDropdowns();
  const session = useAuthStore((s) => s.session);
  const isTeacher = session?.user.role === 'TEACHER';
  const [studentId, setStudentId] = useState('');
  const [halaqahId, setHalaqahId] = useState('');
  const [examinerId, setExaminerId] = useState('');
  // قيمة الممتحن المهيأة من السجل: تفرّق «لم يغيّره» عن «أمسحه» عند البناء المشروط للجسم
  const [initialExaminerId, setInitialExaminerId] = useState('');
  const [kind, setKind] = useState('MONTHLY');
  const [date, setDate] = useState('');
  const [fromSurah, setFromSurah] = useState('');
  const [toSurah, setToSurah] = useState('');
  const [juzCount, setJuzCount] = useState('');
  const [score, setScore] = useState('');
  const [notes, setNotes] = useState('');
  const teachers = useQuery({
    queryKey: ['teachers-options'],
    queryFn: () => api<{ items: PersonOption[] }>('/api/teachers?pageSize=100'),
    // دور المعلم بلا صلاحية teachers:read: الطلب محكوم بالفشل فلا يُرسل أصلاً
    enabled: open && !isTeacher,
  });
  const [key, setKey] = useState('');
  // تصفير بالمفتاح: يُهيأ من السجل الهدف عند كل فتح، وعلى الغلق يُصفَّر المفتاح ليُعاد التهيئة في الفتح التالي
  if (!open && key !== '') setKey('');
  if (open && key !== (row?.id ?? 'new')) {
    const rec = row;
    setKey(rec?.id ?? 'new');
    setStudentId('');
    setNotes('');
    // الحلقة والممتحن يُهيآن من السجل (بالاسم عبر القوائم المشتركة — قائمة الاختبارات لا تحمل المعرّفين):
    // كان الحوار يبدئهما فارغين فكان التعديل يمسحهما في قاعدة البيانات
    const recHalaqahId = rec?.halaqahName ? (dropdowns?.halaqat ?? []).find((h) => h.name === rec.halaqahName)?.id ?? '' : '';
    const recExaminerId = rec?.examinerName ? (teachers.data?.items ?? []).find((t) => t.name === rec.examinerName)?.id ?? '' : '';
    setHalaqahId(recHalaqahId);
    setExaminerId(recExaminerId);
    setInitialExaminerId(recExaminerId);
    setKind(rec?.kind ?? 'MONTHLY');
    // يوم التاريخ خزّاناً بمنتصف ليل UTC فslice يسترجع اليوم نفسه؛ toLocalInput كان ينزاحه بحسب منطقة المتصفح
    setDate(rec ? rec.date.slice(0, 10) : localDay());
    setFromSurah(rec?.fromSurah ? String(rec.fromSurah) : '');
    setToSurah(rec?.toSurah ? String(rec.toSurah) : '');
    setJuzCount(rec?.juzCount ? String(rec.juzCount) : '');
    setScore(rec?.score != null ? String(rec.score) : '');
  }
  // وصلت قائمة المعلمين بعد الفتح: أملأ الممتحن من اسم السجل ما لم يغيّره المستخدم بعد
  // (الشرط يفشل إن غيّره: examinerId صار مخالفاً لقيمة التهيئة)
  if (open && row?.examinerName && !examinerId && examinerId === initialExaminerId && teachers.data) {
    const recExaminerId = teachers.data.items.find((t) => t.name === row.examinerName)?.id ?? '';
    setExaminerId(recExaminerId);
    setInitialExaminerId(recExaminerId);
  }

  const save = useAction(async () => {
    const base = {
      kind, date,
      fromSurah: fromSurah ? Number(fromSurah) : null, toSurah: toSurah ? Number(toSurah) : null,
      juzCount: juzCount ? Number(juzCount) : null, score: score === '' ? null : Number(score),
      notes: notes || null,
    };
    if (row?.id) {
      // دلالة الخادم في التعديل: undefined = بلا تغيير وnull = يمسح — الحقول غير المرسلة تحفظ قيمها
      await api(`/api/exams/${row.id}`, {
        method: 'PATCH',
        body: {
          ...base,
          // الحلقة تُرسل كما هي إن لم تتغير؛ إفراغ الحقل يعني «حلقة الطالب الافتراضية» عند الإنشاء فقط
          // ولا يمسح حلقة اختبار قائم بnull (كان ذلك يتيم الاختبار)
          ...(halaqahId ? { halaqahId } : {}),
          // الممتحن يُرسل كما هو إن لم يغيّره المستخدم، وتغييره إلى «بدون تحديد» يمسحه بnull صريح
          ...(examinerId !== initialExaminerId || examinerId ? { examinerId: examinerId || null } : {}),
        },
      });
    } else {
      await api('/api/exams', { method: 'POST', body: { ...base, studentId, halaqahId: halaqahId || null, examinerId: examinerId || null } });
    }
  }, { successMessage: tr('تم حفظ الاختبار'), onSuccess: () => { onSaved(); onClose(); } });

  const fromN = Number(fromSurah), toN = Number(toSurah);
  const valid = row?.id ? true : !!studentId;
  const rangeInvalid = fromSurah && toSurah && fromN && toN && fromN > toN;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{row ? tr("تعديل اختبار: {v0}", { v0: row.studentName }) : tr('اختبار جديد')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          {!row ? (
            /* بحث خادمي بدل قائمة منسدلة مقصورة على أول مئة طالب */
            <StudentPicker id="ex-student" label={tr("الطالب")} value={studentId} onChange={setStudentId} required />
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="ex-kind" label={tr("نوع الاختبار")} value={kind} onChange={setKind} required>
              {Object.entries(EXAM_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="ex-date">{tr("تاريخ الاختبار")}</Label>
              <Input id="ex-date" type="date" dir="ltr" className="text-left" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="ex-halaqah" label={tr("الحلقة")} value={halaqahId} onChange={setHalaqahId}>
              <option value="">{row ? tr('بلا تغيير — كما في السجل') : tr('افتراضيًا حلقة الطالب')}</option>
              {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </SelectField>
            <SelectField id="ex-examiner" label={tr("الممتحن")} value={examinerId} onChange={setExaminerId}>
              <option value="">{tr("بدون تحديد")}</option>
              {teachers.data?.items.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ex-from">{tr("من سورة رقم")}</Label>
              <Input id="ex-from" type="number" min={1} max={114} dir="ltr" className="text-left" value={fromSurah} onChange={(e) => setFromSurah(e.target.value)} placeholder="1-114" />
              {fromN >= 1 && fromN <= 114 ? <p className="text-[11px] text-muted-foreground">{SURAH_NAMES[fromN - 1]}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-to">{tr("إلى سورة رقم")}</Label>
              <Input id="ex-to" type="number" min={1} max={114} dir="ltr" className="text-left" value={toSurah} onChange={(e) => setToSurah(e.target.value)} placeholder="1-114" />
              {toN >= 1 && toN <= 114 ? <p className="text-[11px] text-muted-foreground">{SURAH_NAMES[toN - 1]}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-juz">{tr("عدد الأجزاء")}</Label>
              <Input id="ex-juz" type="number" min={1} max={30} dir="ltr" className="text-left" value={juzCount} onChange={(e) => setJuzCount(e.target.value)} placeholder={tr("اختياري")} />
            </div>
          </div>
          {rangeInvalid ? <p className="text-xs text-destructive">{tr("ترتيب السورتين غير صحيح — «من» تسبق «إلى».")}</p> : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ex-score">{tr("الدرجة من 100")}</Label>
              <Input id="ex-score" type="number" min={0} max={100} dir="ltr" className="text-left" value={score} onChange={(e) => setScore(e.target.value)} placeholder={tr("اتركه فارغاً لرصد الدرجة لاحقاً")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ex-notes">{tr("ملاحظات")}</Label>
              <Input id="ex-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr("اختياري")} />
            </div>
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending || !valid || Boolean(rangeInvalid)}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
