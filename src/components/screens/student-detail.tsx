'use client';
import { tr, uiDir } from '@/lib/i18n';
import { getLang } from '@/lib/lang-state';

// درج تفاصيل الطالب: نظرة عامة (حقول مخصصة + أولياء أمور) + جلسات + حضور + خطط
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ColorDot } from '@/components/shared';
import { ATTENDANCE_LABELS, GRADE_LABELS, PLAN_STATUS_LABELS, SESSION_TYPE_LABELS, STUDENT_PLAN_STATUS_LABELS, dateAr, surahName } from '@/lib/format';
import { Eye, Pencil, Printer } from 'lucide-react';

export interface StudentDetail {
  id: string; name: string; studentCode: string; gender: string | null; birthDate: string | null;
  notes: string | null; customFields: Record<string, unknown> | null; archivedAt: string | null;
  mosqueId: string; halaqahId: string | null; levelId: string | null;
  mosqueName: string; halaqahName: string | null; halaqahColor: string | null; levelName: string | null;
  accountUsername: string | null; complexId: string | null;
  guardians: { name: string; phone: string | null; relation: string | null }[];
  counts: {
    sessions: number;
    attendance: Record<string, number>;
    plans: Record<string, number>;
    activityParticipations: number;
  };
}

interface SessionRow { id: string; date: string; type: string; surahNumber: number | null; fromAyah: number | null; toAyah: number | null; grade: string | null; mistakesCount: number | null; halaqahName: string; teacherName: string | null }
interface AttendanceRow { id: string; date: string; status: string; halaqahName: string }
interface PlanRow { id: string; kind: string; surahNumber: number; fromAyah: number | null; toAyah: number | null; targetDate: string | null; status: string }

export function StudentDetailButton({ studentId, name, onOpen }: { studentId: string; name: string; onOpen: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="size-10 p-1" onClick={onOpen} aria-label={tr("تفاصيل {v0}", { v0: name })}>
      <Eye className="size-4" />
    </Button>
  );
}

const TABS = [
  { key: 'overview', label: 'نظرة عامة' },
  { key: 'sessions', label: 'الجلسات' },
  { key: 'attendance', label: 'الحضور' },
  { key: 'plans', label: 'الخطط' },
] as const;

export function StudentDetailSheet({ studentId, onClose, onEdit }: {
  studentId: string | null; onClose: () => void; onEdit?: (d: StudentDetail) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('overview');

  const detail = useQuery({
    queryKey: ['student-detail', studentId],
    queryFn: () => api<StudentDetail>(`/api/students/${studentId}`),
    enabled: !!studentId,
  });

  return (
    <Sheet open={!!studentId} onOpenChange={(v) => { if (!v) onClose(); }}>
      <SheetContent dir={uiDir()} side="left" className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader className="flex flex-row items-center justify-between gap-3 pe-16 text-start">
          <SheetTitle className="min-w-0">{detail.data ? `${detail.data.name} — ${detail.data.studentCode}` : tr('تفاصيل الطالب')}</SheetTitle>
          {detail.data && onEdit ? (
            <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => onEdit(detail.data as StudentDetail)}>
              <Pencil className="size-4" aria-hidden />{' '}{tr("تعديل")}</Button>
          ) : null}
        </SheetHeader>
        {detail.isLoading ? <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p> : null}
        {detail.error ? (
          <div className="text-sm">
            <p className="text-destructive">{(detail.error as Error).message}</p>
            <Button variant="outline" size="sm" onClick={() => detail.refetch()}>{tr("إعادة المحاولة")}</Button>
          </div>
        ) : null}
        {detail.data ? (
          <div className="space-y-4 px-1">
            <div role="tablist" aria-label={tr("أقسام التفاصيل")} className="flex flex-wrap gap-1 border-b pb-2">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={`rounded-md px-3 py-1.5 text-sm ${tab === t.key ? 'bg-brand text-white' : 'hover:bg-muted'}`}>
                  {tr(t.label)}
                </button>
              ))}
            </div>
            {tab === 'overview' ? <OverviewTab d={detail.data} /> : null}
            {tab === 'sessions' ? <SessionsTab studentId={studentId!} /> : null}
            {tab === 'attendance' ? <AttendanceTab studentId={studentId!} counts={detail.data.counts.attendance} /> : null}
            {tab === 'plans' ? <PlansTab studentId={studentId!} counts={detail.data.counts.plans} /> : null}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium">{value ?? '—'}</span>
    </div>
  );
}

/** تعريف حقل مخصص فعال بعد الدمج (افتراضي أو عام أو استثناء مجمع) */
interface FieldDef {
  fieldKey: string; label: string; fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN';
  required: boolean; visible: boolean; orderIndex?: number; options?: string[] | null;
}

interface FieldRow extends FieldDef { target: 'STUDENT' | 'TEACHER'; complexId: string | null }

/** رد /api/settings?fields=1: الصفوف العامة واستثناءات المجمع والافتراضيات الثابتة */
interface SettingsFields {
  global: FieldRow[];
  complexOverrides: FieldRow[];
  defaults: { STUDENT: FieldDef[]; TEACHER: FieldDef[] };
}

/** تنسيق قيمة حقل مخصص حسب نوعه: BOOLEAN نعم/لا، والفارغ يعرضه Field كشرطة */
function customValueDisplay(def: FieldDef | undefined, value: unknown): React.ReactNode {
  if (value === null || value === undefined || value === '') return null;
  if (def?.fieldType === 'BOOLEAN' || typeof value === 'boolean') {
    return value === true || value === 'true' ? tr('نعم') : tr('لا');
  }
  return String(value);
}

function OverviewTab({ d }: { d: StudentDetail }) {
  // فشل هذا الاستعلام لا يعطل الصفحة: تُعرض القيم المخزنة بتنسيق عام فقط
  const fields = useQuery<SettingsFields>({
    queryKey: ['field-configs'],
    queryFn: () => api('/api/settings?fields=1'),
    staleTime: 60_000,
  });
  // التعريفات الفعالة للطالب: الافتراضي ثم العام (target=STUDENT) ثم استثناء مجمع الطالب إن وجد
  const defs = useMemo(() => {
    const byKey = new Map<string, FieldDef>();
    for (const def of fields.data?.defaults?.STUDENT ?? []) byKey.set(def.fieldKey, def);
    for (const row of fields.data?.global ?? []) {
      if (row.target !== 'STUDENT') continue;
      byKey.set(row.fieldKey, { fieldKey: row.fieldKey, label: row.label, fieldType: row.fieldType, required: row.required, visible: row.visible, orderIndex: row.orderIndex, options: row.options });
    }
    if (d.complexId) {
      for (const row of fields.data?.complexOverrides ?? []) {
        if (row.target !== 'STUDENT' || row.complexId !== d.complexId) continue;
        byKey.set(row.fieldKey, { fieldKey: row.fieldKey, label: row.label, fieldType: row.fieldType, required: row.required, visible: row.visible, orderIndex: row.orderIndex, options: row.options });
      }
    }
    return [...byKey.values()];
  }, [fields.data, d.complexId]);
  const attendanceSummary = Object.entries(d.counts.attendance)
    .map(([k, v]) => `${ATTENDANCE_LABELS[k] ?? k}: ${v}`).join(' · ') || tr('لا سجلات');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Field label={tr("المسجد")} value={d.mosqueName} />
        <Field label={tr("الحلقة")} value={<span className="inline-flex items-center gap-2"><ColorDot color={d.halaqahColor} />{d.halaqahName ?? '—'}</span>} />
        <Field label={tr("المستوى")} value={d.levelName} />
        <Field label={tr("الجنس")} value={d.gender === 'MALE' ? tr('ذكر') : d.gender === 'FEMALE' ? tr('أنثى') : null} />
        <Field label={tr("تاريخ الميلاد")} value={dateAr(d.birthDate)} />
        <Field label={tr("حساب البوابة")} value={d.accountUsername ? <span dir="ltr">{d.accountUsername}</span> : '—'} />
      </div>
      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="rounded-md border px-2 py-3"><p className="text-lg font-bold">{d.counts.sessions}</p><p className="text-xs text-muted-foreground">{tr("جلسة")}</p></div>
        <div className="rounded-md border px-2 py-3"><p className="text-lg font-bold">{(d.counts.plans.DONE ?? 0)}</p><p className="text-xs text-muted-foreground">{tr("بند مُنجز")}</p></div>
        <div className="rounded-md border px-2 py-3"><p className="text-lg font-bold">{(d.counts.plans.PENDING ?? 0) + (d.counts.plans.IN_PROGRESS ?? 0)}</p><p className="text-xs text-muted-foreground">{tr("بند جارٍ")}</p></div>
        <div className="rounded-md border px-2 py-3"><p className="text-lg font-bold">{d.counts.activityParticipations}</p><p className="text-xs text-muted-foreground">{tr("مشاركة أنشطة")}</p></div>
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold">{tr("الحضور التراكمي")}</h3>
        <p className="text-sm text-muted-foreground">{attendanceSummary}</p>
      </div>
      {d.customFields && Object.keys(d.customFields).length ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{tr("الحقول المخصصة")}</h3>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(d.customFields).map(([key, value]) => {
              const def = defs.find((f) => f.fieldKey === key);
              return (
                <Field key={key} label={def?.label ?? key}
                  value={customValueDisplay(def, value)} />
              );
            })}
          </div>
        </div>
      ) : null}
      <div>
        <h3 className="mb-2 text-sm font-semibold">{tr("أولياء الأمور")}</h3>
        {d.guardians.length ? (
          <ul className="space-y-1.5">
            {d.guardians.map((g, i) => (
              <li key={i} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                <span>{g.name}{g.relation ? ` (${g.relation})` : ''}</span>
                {g.phone ? <span dir="ltr" className="text-xs text-muted-foreground">{g.phone}</span> : null}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{tr("لا ربط بأولياء أمور بعد.")}</p>}
      </div>
      {d.notes ? (
        <div>
          <h3 className="mb-1 text-sm font-semibold">{tr("ملاحظات")}</h3>
          <p className="whitespace-pre-wrap text-sm">{d.notes}</p>
        </div>
      ) : null}
    </div>
  );
}

function SessionsTab({ studentId }: { studentId: string }) {
  const list = useQuery<{ items: SessionRow[] }>({
    queryKey: ['student-sessions', studentId],
    queryFn: () => api(`/api/sessions?studentId=${studentId}&pageSize=15`),
  });
  if (list.isLoading) return <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>;
  const items = list.data?.items ?? [];
  if (!items.length) return <p className="text-sm text-muted-foreground">{tr("لا جلسات مسجلة.")}</p>;
  return (
    <ul className="space-y-2">
      {items.map((s) => (
        <li key={s.id} className="rounded-md border px-3 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium">{dateAr(s.date)} · {SESSION_TYPE_LABELS[s.type] ?? s.type}</span>
            {s.grade ? <span className="text-xs text-muted-foreground">{GRADE_LABELS[s.grade] ?? s.grade}</span> : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {s.surahNumber ? tr("سورة {v0}{v1}", { v0: surahName(s.surahNumber), v1: s.fromAyah && s.toAyah ? ` (${s.fromAyah}–${s.toAyah})` : '' }) : '—'}
            {s.mistakesCount != null ? tr(" · أخطاء: {v0}", { v0: s.mistakesCount }) : ''}
            {s.teacherName ? ` · ${s.teacherName}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}

function AttendanceTab({ studentId, counts }: { studentId: string; counts: Record<string, number> }) {
  const list = useQuery<{ items: AttendanceRow[] }>({
    queryKey: ['student-attendance', studentId],
    queryFn: () => api(`/api/attendance?studentId=${studentId}&pageSize=15`),
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {Object.entries(counts).map(([k, v]) => (
          <span key={k} className="rounded-full border px-2.5 py-0.5 text-xs">{ATTENDANCE_LABELS[k] ?? k}: {v}</span>
        ))}
      </div>
      {list.isLoading ? <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p> : null}
      {!(list.data?.items ?? []).length ? <p className="text-sm text-muted-foreground">{tr("لا سجلات حضور.")}</p> : (
        <ul className="space-y-1.5">
          {(list.data?.items ?? []).map((r) => (
            <li key={r.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
              <span>{dateAr(r.date)} <span className="text-xs text-muted-foreground">· {r.halaqahName}</span></span>
              <span className="text-xs">{ATTENDANCE_LABELS[r.status] ?? r.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlansTab({ studentId, counts }: { studentId: string; counts: Record<string, number> }) {
  const list = useQuery<{ items: PlanRow[] }>({
    queryKey: ['student-plans', studentId],
    queryFn: () => api(`/api/plans?studentId=${studentId}&pageSize=15`),
  });
  // خطط القوالب: الصور الثابتة الصادرة عن قوالب الإدارة — المتابعة التفصيلية في شاشة خطط الطلاب
  const templatePlans = useQuery<{ items: { id: string; templateName: string; startDate: string; endDate: string | null; status: string; _count: { rows: number } }[] }>({
    queryKey: ['student-template-plans', studentId],
    queryFn: () => api(`/api/student-plans?studentId=${studentId}&pageSize=10`),
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {Object.entries(counts).map(([k, v]) => (
          <span key={k} className="rounded-full border px-2.5 py-0.5 text-xs">{PLAN_STATUS_LABELS[k] ?? k}: {v}</span>
        ))}
      </div>
      {/* خطط القوالب الجارية على الطالب */}
      <div>
        <p className="text-xs font-medium text-muted-foreground mb-1.5">{tr("خطط القوالب")}</p>
        {templatePlans.isLoading ? <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p> : null}
        {!(templatePlans.data?.items ?? []).length ? (
          <p className="text-sm text-muted-foreground">{tr("لا خطط قوالب — تُصدر من شاشة «خطط الطلاب».")}</p>
        ) : (
          <ul className="space-y-1.5">
            {(templatePlans.data?.items ?? []).map((p) => (
              <li key={p.id} className="rounded-md border px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{p.templateName}</span>
                  <span className="flex items-center gap-2 text-xs">
                    {STUDENT_PLAN_STATUS_LABELS[p.status] ?? p.status}
                    <a href={`/print/plan/${p.id}${getLang() === 'en' ? '?lang=en' : ''}`} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-brand hover:underline" aria-label={tr("طباعة خطة {v0}", { v0: p.templateName })}>
                      <Printer className="size-3.5" aria-hidden />{' '}{tr("طباعة")}</a>
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {p._count.rows}{' '}{tr("بنداً ·")}{' '}{dateAr(p.startDate)}{p.endDate ? ` ← ${dateAr(p.endDate)}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.isLoading ? <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p> : null}
      {!(list.data?.items ?? []).length ? <p className="text-sm text-muted-foreground">{tr("لا بنود خطة.")}</p> : (
        <ul className="space-y-1.5">
          {(list.data?.items ?? []).map((p) => (
            <li key={p.id} className="rounded-md border px-3 py-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{p.kind === 'MEMORIZE' ? tr('حفظ') : tr('مراجعة')}{' '}{tr("· سورة")}{' '}{surahName(p.surahNumber)}</span>
                <span className="text-xs">{PLAN_STATUS_LABELS[p.status] ?? p.status}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {p.fromAyah && p.toAyah ? tr("الآيات {v0}–{v1} · ", { v0: p.fromAyah, v1: p.toAyah }) : ''}{p.targetDate ? tr("الموعد: {v0}", { v0: dateAr(p.targetDate) }) : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
