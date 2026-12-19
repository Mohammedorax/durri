'use client';
import { tr } from '@/lib/i18n';

// شاشة الحضور: كشف يومي لكل حلقة مع حفظ جماعي
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { PageHeader, LoadingView, ErrorView, useConfirm } from '@/components/shared';
import { useAction, CANCELLED } from '@/lib/hooks';
import { localDay } from '@/lib/dates';
import { invalidateStudents } from '@/lib/cache';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { ATTENDANCE_LABELS } from '@/lib/format';
import { Eraser, Save } from 'lucide-react';

interface Sheet {
  halaqah: { id: string; name: string };
  date: string;
  rows: { studentId: string; name: string; studentCode: string; status: string | null; note: string | null }[];
}

const STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

export function AttendanceScreen() {
  const { dropdowns } = useDropdowns();
  const [halaqahId, setHalaqahId] = useState('');
  // اليوم بتوقيت المتصفح لا UTC: toISOString كانت تنزاح الكشف يوماً بعد منتصف الليل المحلي
  const [date, setDate] = useState(localDay());
  const { confirm, element } = useConfirm();
  const qc = useQueryClient();

  const sheet = useQuery<Sheet>({
    queryKey: ['attendance-sheet', halaqahId, date],
    queryFn: () => api(`/api/attendance/sheet${qs({ halaqahId, date })}`),
    enabled: !!halaqahId,
  });

  // الاشتقاق بدل المزامنة: القاعدة من الخادم، والمسودة تعديلات المستخدم فوقها (تُمسح عند تغيير الكشف)
  const [draft, setDraft] = useState<{ key: string; values: Record<string, string> }>({ key: '', values: {} });
  const sheetKey = sheet.data ? `${sheet.data.halaqah.id}|${sheet.data.date}` : '';
  const statuses = useMemo(() => {
    const out: Record<string, string> = {};
    if (sheet.data) for (const r of sheet.data.rows) out[r.studentId] = r.status ?? '';
    if (sheet.data && draft.key === sheetKey) Object.assign(out, draft.values);
    return out;
  }, [sheet.data, draft, sheetKey]);

  const setStatus = (studentId: string, status: string) =>
    setDraft((d) => ({ key: sheetKey, values: { ...d.values, [studentId]: status } }));

  const resetDraft = () => setDraft({ key: '', values: {} });

  /** زر «مسح المسودة»: يطلب تأكيداً قبل فقد التحديدات غير المحفوظة — المسح دون حفظ فقد بيانات */
  const clearDraft = useAction(async () => {
    const hasUnsaved = draft.key === sheetKey && Object.values(draft.values).some(Boolean);
    if (hasUnsaved) {
      const ok = await confirm(tr('مسح المسودة'), tr('ستُمسح كل التحديدات غير المحفوظة في هذا الكشف ولا يمكن التراجع. متابعة؟'), true, tr('مسح'));
      if (!ok) return CANCELLED;
    }
    resetDraft();
  });

  const save = useAction(async () => {
    // لقطة عند بدء الإجراء: ما يُدخله المستخدم أثناء الحفظ لا يُمسح ولا يُهمل
    const snapshot = { ...statuses };
    const records = Object.entries(snapshot)
      .filter(([, s]) => s !== '')
      .map(([studentId, status]) => ({ studentId, status }));
    if (records.length === 0) {
      toast.error(tr('لا تحديدات لحفظها — اختر حالة طالب واحد على الأقل'));
      return CANCELLED;
    }
    const ok = await confirm(tr('حفظ الحضور'), tr("حفظ حالات {v0} طالباً بتاريخ {v1}؟", { v0: records.length, v1: date }));
    if (!ok) return CANCELLED;
    await api('/api/attendance/save', { method: 'POST', body: { halaqahId, date, records } });
    // يُمسح من المسودة ما حُفظ فقط: تعديلات أُدخلت أثناء الحفظ تبقى بانتظار حفظ لاحق
    setDraft((d) => {
      const values = { ...d.values };
      for (const [sid, st] of Object.entries(snapshot)) if (values[sid] === st) delete values[sid];
      return { key: Object.keys(values).length ? d.key : '', values };
    });
    qc.invalidateQueries({ queryKey: ['attendance-sheet'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['followup'] });
    // الحضور يغيّر تقدم الطالب فتُبطل مفاتيح الطلاب المشتقة أيضاً
    invalidateStudents(qc);
  }, { successMessage: tr('تم حفظ الحضور') });

  const setStatusAll = (status: string) => {
    if (!sheet.data) return;
    const values: Record<string, string> = {};
    for (const r of sheet.data.rows) values[r.studentId] = status;
    setDraft({ key: sheetKey, values });
  };

  return (
    <div>
      {element}
      <PageHeader
        title={tr("الحضور والغياب")}
        subtitle={tr("سجل الحضور اليومي لكل حلقة")}
        actions={
          <div className="flex flex-wrap gap-2">
            <select value={halaqahId} onChange={(e) => { setHalaqahId(e.target.value); resetDraft(); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("الحلقة")}>
              <option value="">{tr("اختر الحلقة")}</option>
              {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            <Input type="date" value={date} onChange={(e) => { setDate(e.target.value); resetDraft(); }} className="w-36" aria-label={tr("التاريخ")} />
          </div>
        }
      />

      {!halaqahId ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{tr("اختر الحلقة والتاريخ لعرض كشف الحضور.")}</p>
      ) : sheet.isLoading ? (
        <LoadingView />
      ) : sheet.error ? (
        <ErrorView message={(sheet.error as Error).message} onRetry={() => sheet.refetch()} />
      ) : sheet.data && sheet.data.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{tr("لا يوجد طلاب في هذه الحلقة.")}</p>
      ) : sheet.data ? (
        <div className="glass rounded-lg border overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b bg-muted/40">
            <span className="text-sm text-muted-foreground">{tr("تعيين جماعي:")}</span>
            {STATUSES.map((s) => (
              <Button key={s} variant="outline" size="sm" onClick={() => setStatusAll(s)} disabled={save.pending}>{ATTENDANCE_LABELS[s]}</Button>
            ))}
            <Button variant="outline" size="sm" onClick={() => clearDraft.run()} disabled={clearDraft.pending}>
              <Eraser className="size-4" aria-hidden />{' '}{tr("مسح المسودة")}</Button>
            <Button size="sm" className="bg-brand hover:bg-brand-strong ms-auto" onClick={() => save.run()} disabled={save.pending}>
              <Save className="size-4" aria-hidden />{' '}{tr("حفظ الكشف")}</Button>
          </div>
          <ul className="divide-y">
            {sheet.data.rows.map((r) => (
              <li key={r.studentId} className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{r.name}</p>
                  <p className="text-xs text-muted-foreground" dir="ltr">{r.studentCode}</p>
                </div>
                <div className="flex gap-1" role="group" aria-label={tr("حالة {v0}", { v0: r.name })}>
                  {STATUSES.map((s) => (
                    <button key={s} type="button"
                      onClick={() => setStatus(r.studentId, s)}
                      disabled={save.pending}
                      aria-pressed={statuses[r.studentId] === s}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 disabled:pointer-events-none ${
                        statuses[r.studentId] === s
                          ? s === 'PRESENT' ? 'bg-brand text-brand-contrast border-brand-strong'
                            : s === 'ABSENT' ? 'bg-danger-strong text-danger-contrast border-danger-strong'
                            : s === 'LATE' ? 'bg-warn-strong text-warn-contrast border-warn-strong'
                            : 'bg-secondary text-secondary-foreground border-border'
                          : 'bg-background hover:bg-muted'
                      }`}>
                      {ATTENDANCE_LABELS[s]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
