'use client';

// شاشة التقارير: تقدم الطلاب + تقرير الحضور + توزيع التقييمات + تصدير
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useDebounced, useUrlState } from '@/lib/hooks';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { GRADE_LABELS, dateAr } from '@/lib/format';
import { useLang, tr } from '@/lib/i18n';
import { getLang } from '@/lib/lang-state';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore, BRAND_THEMES } from '@/lib/store';
import { StudentDetailSheet, type StudentDetail } from '@/components/screens/student-detail';
import { StudentFormDialog, type StudentRow } from '@/components/screens/students';
import { toast } from 'sonner';
import { Download, Loader2, Pencil, Printer } from 'lucide-react';

const PAGE_SIZE = 20;

interface PrintOptions {
  title: string; period: string;
  logoUrl?: string; headerText: string; subHeaderText: string; footerText: string;
  accent?: string;
  columns: string[]; rows: (string | number)[][];
}

/** مستند طباعة A4 بترويسة الهوية الرسمية: الشعار + نصوص الرأس من الإعدادات + الجدول + التذييل.
    نافذة الطباعة مستقلة بلا رموز المشروع، فننسخ قيم ورق التقارير من :root وقت الإنشاء */
function openPrintWindow(o: PrintOptions) {
  const esc = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const tok = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const paperVars = `:root{--paper-ink:${tok('--paper-ink')};--paper-muted:${tok('--paper-muted')};--paper-line:${tok('--paper-line')};--paper-head:${tok('--paper-head')};--paper-zebra:${tok('--paper-zebra')};--paper-accent:${tok('--brand-strong')}}`;
  const accent = o.accent ?? 'var(--paper-accent)';
  const __lang = getLang();
  const __dir = __lang === 'en' ? 'ltr' : 'rtl';
  const html = `<!doctype html><html dir="${__dir}" lang="${__lang}"><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>
${paperVars}
body{font-family:'Segoe UI',Tahoma,sans-serif;margin:24px;color:var(--paper-ink)}
.hd{text-align:center;border-bottom:2px solid ${accent};padding-bottom:12px}
.hd img{width:64px;height:64px;object-fit:contain;margin-bottom:6px}
.hd h1{font-size:18px;margin:0}
.hd p{font-size:13px;color:var(--paper-muted);margin:2px 0 0}
.hd .title{font-size:15px;font-weight:700;color:${accent};margin-top:10px}
table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12.5px}
th,td{border:1px solid var(--paper-line);padding:6px 8px;text-align:center}
th{background:var(--paper-head);color:${accent}}
tr:nth-child(even) td{background:var(--paper-zebra)}
.ft{margin-top:18px;border-top:1px solid var(--paper-line);padding-top:8px;font-size:11.5px;color:var(--paper-muted);display:flex;justify-content:space-between}
@media print{body{margin:8mm}@page{size:A4;margin:8mm}}
</style></head><body>
<div class="hd">
  ${o.logoUrl ? `<img src="${esc(o.logoUrl)}" alt="">` : ''}
  <h1>${esc(o.headerText)}</h1>
  <p>${esc(o.subHeaderText)}</p>
  <p class="title">${esc(o.title)}${o.period ? ` — ${esc(o.period)}` : ''}</p>
</div>
<table><thead><tr>${o.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
<tbody>${o.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
<div class="ft"><span>${esc(o.footerText)}</span><span>${tr('تاريخ الطباعة: ')}${dateAr(new Date())}</span></div>
</body></html>`;
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(html);
  win.document.close();
  // مهلة قصيرة حتى يُحمَّل الشعار المضمّن قبل أمر الطباعة
  setTimeout(() => { win.focus(); win.print(); }, 350);
}

export function ReportsScreen() {
  const { dir } = useLang();
  const { dropdowns } = useDropdowns();
  const qc = useQueryClient();
  // صفحة تقرير التقدم في رابط الشاشة: تعمل مع pager وتصلح مع الرابط المشترك
  const [url, setUrl] = useUrlState({ page: '1' });
  const page = Math.max(1, Number(url.page) || 1);
  const [halaqahId, setHalaqahId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState('students');
  // النقر على صف طالب يعرض بياناته كاملة، وقلم الصف يفتح نموذج التعديل
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [editLoadingId, setEditLoadingId] = useState<string | null>(null);
  // التواريخ متأخرة 300ms: كل ضغطة لا تضرب الخادم
  const debouncedFrom = useDebounced(from);
  const debouncedTo = useDebounced(to);
  const session = useAuthStore((s) => s.session);
  // نصوص الترويسة والتذييل من إعدادات «رؤوس التقارير» — فعالة حسب نطاق الجلسة
  const settingsQ = useQuery<{ key: string; effective: Record<string, unknown> }[]>({
    queryKey: ['settings-report'],
    queryFn: () => api('/api/settings'),
  });
  const reportCfg = (settingsQ.data?.find((s) => s.key === 'report')?.effective ?? {}) as {
    headerText?: string; subHeaderText?: string; footerText?: string; showLogo?: boolean;
  };

  const printCurrent = () => {
    const period = from || to ? `${from ? dateAr(from) : '…'} — ${to ? dateAr(to) : '…'}` : tr('كل الفترات');
    const base = {
      logoUrl: reportCfg.showLogo === false ? undefined : session?.identity?.logoUrl,
      headerText: String(reportCfg.headerText ?? tr('مركز تحفيظ القرآن الكريم')),
      subHeaderText: String(reportCfg.subHeaderText ?? tr('إدارة التعليم والتحفيظ')),
      footerText: String(reportCfg.footerText ?? tr('هذا التقرير صدر آلياً من منصة إدارة التحفيظ')),
      period,
      // لون الترويسة يتبع سمة الهوية الفعالة للجلسة (نيلي لمجمع النور، زمردی للعام…)
      accent: BRAND_THEMES.find((t) => t.key === session?.identity?.theme)?.swatch as string | undefined,
    };
    if (tab === 'students') {
      openPrintWindow({ ...base, title: tr('تقرير تقدم الطلاب'),
        columns: [tr('الطالب'), tr('الرقم'), tr('الحلقة'), tr('المستوى'), tr('الجلسات'), tr('مجموع الآيات'), tr('الأخطاء')],
        rows: (students.data?.rows ?? []).map((r) => [r.name, r.studentCode, r.halaqahName ?? '—', r.levelName ?? '—', r.sessionsCount, r.ayahsSum, r.mistakesSum]) });
    } else if (tab === 'attendance') {
      openPrintWindow({ ...base, title: tr('تقرير الحضور'),
        columns: [tr('الحلقة'), tr('المسجد'), tr('حاضر'), tr('متأخر'), tr('غائب'), tr('بعذر'), tr('النسبة %')],
        rows: (attendance.data?.rows ?? []).map((r) => [r.halaqahName, r.mosqueName, r.present, r.late, r.absent, r.excused, r.rate ?? '—']) });
    } else if (tab === 'mosques') {
      openPrintWindow({ ...base, title: tr('تقرير مقارنة المساجد'),
        columns: [tr('المسجد'), tr('المجمع'), tr('الطلاب'), tr('الحلقات'), tr('الجلسات'), tr('الآيات'), tr('نسبة الحضور %'), tr('الاختبارات'), tr('متوسط الاختبارات')],
        rows: (mosques.data?.rows ?? []).map((r) => [r.mosqueName, r.complexName, r.students, r.halaqat, r.sessions, r.ayahs, r.attendanceRate ?? '—', r.examsCount, r.examAvg ?? '—']) });
    } else {
      openPrintWindow({ ...base, title: tr('توزيع التقييمات'),
        columns: [tr('التقييم'), tr('عدد الجلسات'), tr('النسبة %')],
        rows: (grades.data ?? []).map((g) => [GRADE_LABELS[g.grade], g.count, gradeTotal ? Math.round((g.count / gradeTotal) * 100) : 0]) });
    }
  };

  const students = useQuery<{ rows: StudentProgressRow[]; total: number }>({
    queryKey: ['report-students', halaqahId, debouncedFrom, debouncedTo, page],
    queryFn: () => api(`/api/reports?type=students&pageSize=${PAGE_SIZE}&page=${page}${halaqahId ? `&halaqahId=${halaqahId}` : ''}${debouncedFrom ? `&from=${debouncedFrom}` : ''}${debouncedTo ? `&to=${debouncedTo}` : ''}`),
    placeholderData: keepPreviousData,
  });

  const attendance = useQuery<{ rows: AttendanceRow[]; from: string; to: string }>({
    queryKey: ['report-attendance', debouncedFrom, debouncedTo],
    queryFn: () => api(`/api/reports?type=attendance${debouncedFrom ? `&from=${debouncedFrom}` : ''}${debouncedTo ? `&to=${debouncedTo}` : ''}`),
    placeholderData: keepPreviousData,
  });

  const grades = useQuery<{ grade: string; count: number }[]>({
    queryKey: ['report-grades', debouncedFrom, debouncedTo],
    queryFn: () => api(`/api/reports?type=grades${debouncedFrom ? `&from=${debouncedFrom}` : ''}${debouncedTo ? `&to=${debouncedTo}` : ''}`),
    placeholderData: keepPreviousData,
  });
  const mosques = useQuery<{ rows: MosqueReportRow[]; from: string; to: string }>({
    queryKey: ['report-mosques', debouncedFrom, debouncedTo],
    queryFn: () => api(`/api/reports?type=mosques${debouncedFrom ? `&from=${debouncedFrom}` : ''}${debouncedTo ? `&to=${debouncedTo}` : ''}`),
    placeholderData: keepPreviousData,
  });

  const canEditStudents = hasPermission(session?.permissions ?? [], 'students:manage');
  const invalidateReports = () => {
    qc.invalidateQueries({ queryKey: ['report-students'] });
    qc.invalidateQueries({ queryKey: ['report-attendance'] });
    qc.invalidateQueries({ queryKey: ['report-grades'] });
    qc.invalidateQueries({ queryKey: ['student-detail'] });
  };
  const openEditStudent = async (studentId: string) => {
    if (editLoadingId) return;
    setEditLoadingId(studentId);
    try {
      // النموذج يحتاج الصف كاملاً (المسجد/الحلقة/المستوى) — يُجلب من ملف الطالب الموحد
      const d = await api<StudentDetail>(`/api/students/${studentId}`);
      setEditingStudent({
        id: d.id, name: d.name, studentCode: d.studentCode, gender: d.gender, birthDate: d.birthDate,
        mosqueName: d.mosqueName, halaqahName: d.halaqahName, halaqahColor: d.halaqahColor,
        levelName: d.levelName, notes: d.notes, archivedAt: d.archivedAt, customFields: d.customFields,
        mosqueId: d.mosqueId, halaqahId: d.halaqahId, levelId: d.levelId, complexId: d.complexId ?? '',
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEditLoadingId(null);
    }
  };

  const studentColumns: Column<StudentProgressRow>[] = [
    { key: 'name', label: tr('الطالب'), render: (r) => (
      <span className="flex items-center gap-1.5">
        <span className="font-medium">{r.name}</span>
        {canEditStudents ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-10 p-1"
            onClick={(e) => { e.stopPropagation(); openEditStudent(r.studentId); }}
            disabled={editLoadingId === r.studentId}
            aria-label={tr("تعديل بيانات {v0}", { v0: r.name })}
            title={tr("تعديل بيانات الطالب")}
          >
            {editLoadingId === r.studentId
              ? <Loader2 className="size-4 animate-spin" aria-hidden />
              : <Pencil className="size-4" aria-hidden />}
          </Button>
        ) : null}
      </span>
    ) },
    { key: 'studentCode', label: tr('الرقم'), className: 'font-mono', render: (r) => <span dir="ltr">{r.studentCode}</span> },
    { key: 'halaqahName', label: tr('الحلقة'), className: 'hidden lg:table-cell', render: (r) => r.halaqahName ?? '—' },
    { key: 'levelName', label: tr('المستوى'), className: 'hidden lg:table-cell', render: (r) => r.levelName ?? '—' },
    { key: 'sessionsCount', label: tr('الجلسات') },
    { key: 'ayahsSum', label: tr('مجموع الآيات') },
    { key: 'mistakesSum', label: tr('الأخطاء') },
  ];

  const mosqueColumns: Column<MosqueReportRow>[] = [
    { key: 'mosqueName', label: tr('المسجد'), render: (r) => <span className="font-medium">{r.mosqueName}</span> },
    { key: 'complexName', label: tr('المجمع'), className: 'hidden lg:table-cell' },
    { key: 'students', label: tr('الطلاب') },
    { key: 'halaqat', label: tr('الحلقات'), className: 'hidden sm:table-cell' },
    { key: 'sessions', label: tr('الجلسات') },
    { key: 'ayahs', label: tr('الآيات'), className: 'hidden lg:table-cell' },
    { key: 'attendanceRate', label: tr('نسبة الحضور'), render: (r) => r.attendanceRate !== null ? `${r.attendanceRate}%` : '—' },
    { key: 'examsCount', label: tr('الاختبارات'), className: 'hidden sm:table-cell' },
    { key: 'examAvg', label: tr('متوسط الاختبارات'), render: (r) => r.examAvg !== null ? r.examAvg : '—' },
  ];

  const attendanceColumns: Column<AttendanceRow>[] = [
    { key: 'halaqahName', label: tr('الحلقة'), render: (r) => <span className="font-medium">{r.halaqahName}</span> },
    { key: 'mosqueName', label: tr('المسجد') },
    { key: 'present', label: tr('حاضر') },
    { key: 'late', label: tr('متأخر') },
    { key: 'absent', label: tr('غائب') },
    { key: 'excused', label: tr('بعذر') },
    { key: 'rate', label: tr('النسبة'), render: (r) => r.rate !== null ? `${r.rate}%` : '—' },
  ];

  const gradeTotal = (grades.data ?? []).reduce((s, g) => s + g.count, 0);

  return (
    <div>
      <PageHeader
        title={tr("التقارير")}
        subtitle={tr("كل التقارير محسوبة من قاعدة البيانات داخل نطاقك")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={printCurrent} aria-label={tr("طباعة التقرير الحالي")}>
              <Printer className="size-4" aria-hidden />{' '}{tr("طباعة التقرير")}</Button>
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setUrl({ page: '1' }); }} className="w-36" aria-label={tr("من تاريخ")} />
            <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setUrl({ page: '1' }); }} className="w-36" aria-label={tr("إلى تاريخ")} />
            {/* قائمة الحلقات تخص تبويب تقدم الطلاب فقط: تقارير الحضور والتقييمات تُحسب خادمياً لكل الحلقات ولا تقبل halaqahId */}
            {tab === 'students' ? (
              <select value={halaqahId} onChange={(e) => { setHalaqahId(e.target.value); setUrl({ page: '1' }); }}
                className="h-10 rounded-md border border-input bg-background px-2.5 text-sm max-w-40" aria-label={tr("الحلقة")}>
                <option value="">{tr("كل الحلقات")}</option>
                {dropdowns?.halaqat.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            ) : null}
          </div>
        }
      />
      <Tabs dir={dir} value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="students">{tr("تقدم الطلاب")}</TabsTrigger>
          <TabsTrigger value="attendance">{tr("الحضور")}</TabsTrigger>
          <TabsTrigger value="mosques">{tr("مقارنة المساجد")}</TabsTrigger>
          <TabsTrigger value="grades">{tr("التقييمات")}</TabsTrigger>
        </TabsList>
        <TabsContent value="students">
          <DataTable
            columns={studentColumns}
            rows={students.data?.rows ?? []}
            total={students.data?.total ?? 0}
            page={page} pageSize={PAGE_SIZE} onPage={(p) => setUrl({ page: String(p) })}
            loading={students.isLoading}
            error={students.error as Error | null}
            onRetry={() => students.refetch()}
            emptyMessage={tr("لا توجد بيانات في الفترة المحددة")}
            onRowClick={(r) => setViewingStudentId(r.studentId)}
            rowTitle={(r) => tr("عرض بيانات {v0}", { v0: r.name })}
          />
        </TabsContent>
        <TabsContent value="attendance">
          <DataTable
            columns={attendanceColumns}
            rows={attendance.data?.rows ?? []}
            total={attendance.data?.rows.length ?? 0}
            page={1} pageSize={50} onPage={() => {}}
            loading={attendance.isLoading}
            error={attendance.error as Error | null}
            onRetry={() => attendance.refetch()}
            emptyMessage={tr("لا توجد سجلات حضور في الفترة")}
          />
        </TabsContent>
        <TabsContent value="mosques">
          <DataTable
            columns={mosqueColumns}
            rows={mosques.data?.rows ?? []}
            total={mosques.data?.rows.length ?? 0}
            page={1} pageSize={100} onPage={() => {}}
            loading={mosques.isLoading}
            error={mosques.error as Error | null}
            onRetry={() => mosques.refetch()}
            emptyMessage={tr("لا توجد مساجد ضمن نطاقك لعرض المقارنة")}
          />
        </TabsContent>
        <TabsContent value="grades">
          <div className="glass rounded-lg border max-w-xl">
            <h2 className="font-semibold px-4 py-3 border-b">{tr("توزيع التقييمات (")}{gradeTotal}{' '}{tr("جلسة)")}</h2>
            {(grades.data ?? []).length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">{tr("لا توجد جلسات مقيّمة في الفترة.")}</p>
            ) : (
              <ul className="divide-y">
                {(grades.data ?? []).map((g) => (
                  <li key={g.grade} className="px-4 py-2.5 flex items-center justify-between text-sm">
                    <span>{GRADE_LABELS[g.grade]}</span>
                    <span className="font-medium">{g.count} <span className="text-muted-foreground">({Math.round((g.count / gradeTotal) * 100)}%)</span></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>
      <StudentDetailSheet
        studentId={viewingStudentId}
        onClose={() => setViewingStudentId(null)}
        onEdit={canEditStudents ? (d) => { setViewingStudentId(null); openEditStudent(d.id); } : undefined}
      />
      <StudentFormDialog
        open={!!editingStudent}
        student={editingStudent}
        dropdowns={dropdowns}
        onClose={() => setEditingStudent(null)}
        onSaved={invalidateReports}
      />
    </div>
  );
}

interface StudentProgressRow {
  studentId: string; name: string; studentCode: string; halaqahName: string | null; levelName: string | null;
  sessionsCount: number; ayahsSum: number; mistakesSum: number;
}
interface AttendanceRow {
  halaqahId: string; halaqahName: string; mosqueName: string;
  present: number; late: number; absent: number; excused: number; total: number; rate: number | null;
}
interface MosqueReportRow {
  mosqueId: string; mosqueName: string; complexName: string;
  students: number; halaqat: number; sessions: number; ayahs: number;
  present: number; late: number; absent: number; excused: number; attendanceTotal: number;
  attendanceRate: number | null; examsCount: number; examAvg: number | null;
}

/** أزرار التصدير تُستخدم في شاشة البيانات */
export function ExportButtons({ halaqahId, from, to }: { halaqahId?: string; from?: string; to?: string }) {
  const params = new URLSearchParams();
  if (halaqahId) params.set('halaqahId', halaqahId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const p = params.toString();
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`/api/export?entity=students${p ? `&${p}` : ''}`} download>
        <Button variant="outline" size="sm"><Download className="size-4" aria-hidden />{' '}{tr("الطلاب CSV")}</Button>
      </a>
      <a href={`/api/export?entity=sessions${p ? `&${p}` : ''}`} download>
        <Button variant="outline" size="sm"><Download className="size-4" aria-hidden />{' '}{tr("الجلسات CSV")}</Button>
      </a>
      <a href={`/api/export?entity=attendance${p ? `&${p}` : ''}`} download>
        <Button variant="outline" size="sm"><Download className="size-4" aria-hidden />{' '}{tr("الحضور CSV")}</Button>
      </a>
      <a href={`/api/export?entity=teachers${p ? `&${p}` : ''}`} download>
        <Button variant="outline" size="sm"><Download className="size-4" aria-hidden />{' '}{tr("المعلمون CSV")}</Button>
      </a>
      <a href={`/api/export?entity=exam-results${p ? `&${p}` : ''}`} download>
        <Button variant="outline" size="sm"><Download className="size-4" aria-hidden />{' '}{tr("نتائج الاختبارات CSV")}</Button>
      </a>
    </div>
  );
}
