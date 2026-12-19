'use client';

// شاشة البيانات: استيراد CSV بمعاينة وتقرير + تصدير من قاعدة البيانات
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, apiText } from '@/lib/api-client';
import { invalidateStudents, invalidateTeachers } from '@/lib/cache';
import { Column, DataTable, PageHeader, StatusBadge } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLang, tr } from '@/lib/i18n';
import { toast } from 'sonner';
import { Download, FileUp, Loader2 } from 'lucide-react';
import { ExportButtons } from './reports';

interface PreviewRow { row: number; data: Record<string, string>; status: 'VALID' | 'DUPLICATE' | 'REJECTED'; reason?: string }
interface PreviewResult {
  jobId: string; entity: string;
  totalRows: number; valid: number; duplicates: number; rejected: number;
  sample: PreviewRow[];
}
interface CommitResult { total: number; created: number; skippedDuplicates: number; rejectedAtPreview: number; rejectedAtCommit: { row: number; reason: string }[] }

const STATUS_LABELS: Record<string, string> = { VALID: 'صالح', DUPLICATE: 'مكرر', REJECTED: 'مرفوض' };

export function DataScreen() {
  const { dir } = useLang();
  const qc = useQueryClient();
  const [entity, setEntity] = useState('students');
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [report, setReport] = useState<CommitResult | null>(null);

  const previewMut = useMutation({
    mutationFn: async (file?: File) => {
      if (file) {
        const form = new FormData();
        form.set('entity', entity);
        form.set('file', file);
        const res = await fetch('/api/import', { method: 'POST', body: form, headers: { 'x-requested-with': 'XMLHttpRequest' } });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message ?? tr('فشلت المعاينة'));
        return data as PreviewResult;
      }
      return api<PreviewResult>('/api/import', { method: 'POST', body: { entity, csv } });
    },
    onSuccess: (d) => { setPreview(d); setReport(null); toast.success(tr("المعاينة جاهزة: {v0} صالح، {v1} مكرر، {v2} مرفوض", { v0: d.valid, v1: d.duplicates, v2: d.rejected })); },
    onError: (e: Error) => toast.error(e.message),
  });

  const commit = useMutation({
    mutationFn: () => api<CommitResult>('/api/import?action=commit', { method: 'POST', body: { jobId: preview!.jobId } }),
    onSuccess: (d) => {
      setReport(d);
      toast.success(tr("تم الاستيراد: أُضيف {v0} سجلاً", { v0: d.created }));
      // إبطال كل الكاش المتأثر بالاستيراد: القوائم والقوائم المنسدلة تعاد من الخادم بعد الكتابة
      invalidateStudents(qc);
      invalidateTeachers(qc);
      qc.invalidateQueries({ queryKey: ['halaqat'] });
      qc.invalidateQueries({ queryKey: ['dropdowns'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportTemplate = async () => {
    const rows = entity === 'students'
      ? tr('name,studentCode,mosqueId,halaqahId,gender,birthDate,notes\nأحمد محمد,SC-001,<معرّف المسجد>,<معرّف الحلقة>,MALE,2012-05-14,\n')
      : tr('name,username,password,phone,employeeNo,specialization,mosqueId\nسعيد أحمد,teacher_saeed,Pass#12345,,EMP-01,تجويد,<معرّف المسجد>\n');
    const blob = new Blob(['\uFEFF' + rows], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `template-${entity}.csv`;
    a.click();
  };

  const downloadExport = async (entityName: string) => {
    try {
      const { text, fileName } = await apiText(`/api/export?entity=${entityName}`);
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName ?? `${entityName}.csv`;
      a.click();
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<PreviewRow>[] = [
    { key: 'row', label: tr('الصف'), className: 'font-mono' },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => (
        <StatusBadge variant={r.status === 'VALID' ? 'success' : r.status === 'DUPLICATE' ? 'warn' : 'danger'}>
          {tr(STATUS_LABELS[r.status] ?? r.status)}
        </StatusBadge>
      ),
    },
    { key: 'name', label: tr('الاسم'), render: (r) => r.data.name || '—' },
    { key: 'extra', label: tr('التفاصيل'), render: (r) => (
      <span className="text-xs text-muted-foreground" dir="ltr">
        {Object.entries(r.data).filter(([k]) => k !== 'name' && r.data[k]).map(([k, v]) => `${k}=${v}`).join(' · ') || '—'}
      </span>
    ) },
    { key: 'reason', label: tr('السبب'), render: (r) => r.reason ? <span className="text-xs text-destructive">{r.reason}</span> : '—' },
  ];

  return (
    <div>
      <PageHeader title={tr("الاستيراد والتصدير")} subtitle={tr("استيراد CSV مع معاينة قبل الكتابة، وتصدير من قاعدة البيانات حسب النطاق")} />
      <Tabs dir={dir} defaultValue="import">
        <TabsList>
          <TabsTrigger value="import"><FileUp className="size-4 ms-1" aria-hidden />{' '}{tr("الاستيراد")}</TabsTrigger>
          <TabsTrigger value="export"><Download className="size-4 ms-1" aria-hidden />{' '}{tr("التصدير")}</TabsTrigger>
        </TabsList>

        <TabsContent value="import">
          <div className="glass rounded-lg border p-4 space-y-4 max-w-3xl">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full space-y-1 sm:w-auto">
                <Label htmlFor="imp-entity">{tr("نوع البيانات")}</Label>
                <select id="imp-entity" value={entity} onChange={(e) => { setEntity(e.target.value); setPreview(null); setReport(null); }}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto" aria-label={tr("نوع البيانات")}>
                  <option value="students">{tr("الطلاب")}</option>
                  <option value="teachers">{tr("المعلمون")}</option>
                </select>
              </div>
              <div className="w-full space-y-1 sm:w-60">
                <Label htmlFor="imp-file">{tr("ملف CSV")}</Label>
                <Input id="imp-file" type="file" accept=".csv,text/csv" className="w-full"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFileName(f.name); previewMut.mutate(f); } }} />
              </div>
              <Button variant="ghost" onClick={exportTemplate}>{tr("تنزيل قالب")}</Button>
            </div>

            <div className="space-y-1">
              <Label htmlFor="imp-csv">{tr("أو الصق محتوى CSV مباشرة")}</Label>
              <textarea id="imp-csv" value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} dir="ltr"
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs text-left"
                placeholder={`${entity === 'students' ? 'name,studentCode,mosqueId,gender' : 'name,username,password,mosqueId'},...`} />
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => previewMut.mutate(undefined)} disabled={!csv || previewMut.isPending}>
                {previewMut.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}{tr("معاينة قبل الكتابة")}</Button>
            </div>

            {preview ? (
              <div className="space-y-3 border-t pt-4">
                <div className="grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
                  <div className="rounded border bg-brand-softer border-brand-border px-2 py-2"><p className="font-bold text-brand-strong">{preview.valid}</p><p className="text-xs text-brand">{tr("صالح")}</p></div>
                  <div className="rounded border bg-warn-soft border-warn-line px-2 py-2"><p className="font-bold text-warn-ink">{preview.duplicates}</p><p className="text-xs text-warn-ink">{tr("مكرر (تجاوز)")}</p></div>
                  <div className="rounded border bg-danger-soft border-danger-line px-2 py-2"><p className="font-bold text-danger-ink">{preview.rejected}</p><p className="text-xs text-danger-ink">{tr("مرفوض")}</p></div>
                  <div className="rounded border px-2 py-2"><p className="font-bold">{preview.totalRows}</p><p className="text-xs text-muted-foreground">{tr("إجمالي الصفوف")}</p></div>
                </div>
                <DataTable
                  columns={columns}
                  rows={preview.sample}
                  total={preview.totalRows}
                  page={1} pageSize={50} onPage={() => {}}
                  loading={false}
                  emptyMessage={tr("لا توجد صفوف")}
                />
                {!report ? (
                  <Button className="bg-brand hover:bg-brand-strong" onClick={() => commit.mutate()} disabled={commit.isPending || preview.valid === 0}>{tr("تأكيد الاستيراد (")}{preview.valid}{' '}{tr("سجلاً)")}</Button>
                ) : (
                  <div className="rounded-md border bg-muted/30 p-3 text-sm" role="status">
                    <p className="font-semibold mb-1">{tr("تقرير الاستيراد")}</p>
                    <p>{tr("أُضيف:")}{' '}{report.created}{' '}{tr("· تجاوزت مكررات:")}{' '}{report.skippedDuplicates}{' '}{tr("· مرفوضة في المعاينة:")}{' '}{report.rejectedAtPreview}{' '}{tr("· مرفوضة أثناء التنفيذ:")}{' '}{report.rejectedAtCommit.length}</p>
                    {report.rejectedAtCommit.length > 0 ? (
                      <ul className="list-disc ps-5 mt-1 text-xs text-destructive">
                        {report.rejectedAtCommit.map((r) => <li key={r.row}>{tr("صف")}{' '}{r.row}: {r.reason}</li>)}
                      </ul>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="export">
          <div className="glass rounded-lg border p-4 space-y-4 max-w-3xl">
            <p className="text-sm text-muted-foreground">{tr("التصدير يقرأ من قاعدة البيانات الآن حسب نطاقك — لا يعتمد على أي بيانات محلية في المتصفح.")}</p>
            <ExportButtons />
            <div className="border-t pt-3">
              <p className="text-xs text-muted-foreground mb-2">{tr("الحقول الظاهرة في تصدير الطلاب تحكمها إعدادات «الحقول الظاهرة في التصدير».")}</p>
              <Button variant="outline" size="sm" onClick={() => downloadExport('students')}>{tr("تحميل فوري: الطلاب")}</Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
