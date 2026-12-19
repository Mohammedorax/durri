'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة الطلاب: بحث/فلاتر/ترتيب/ترقيم + إنشاء/تعديل/نقل/أرشفة + حقول مخصصة
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useUrlState } from '@/lib/hooks';
import { invalidateStudents } from '@/lib/cache';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SearchBar, SelectField, PasswordField, ColorDot, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StudentDetailButton, StudentDetailSheet } from '@/components/screens/student-detail';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, ArrowLeftRight, Pencil, Plus } from 'lucide-react';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/lib/store';
import { dateAr } from '@/lib/format';

export interface StudentRow {
  id: string; name: string; studentCode: string; gender: string | null; birthDate: string | null;
  mosqueName: string; halaqahName: string | null; halaqahColor: string | null; levelName: string | null; notes: string | null;
  archivedAt: string | null; customFields: Record<string, unknown> | null;
  mosqueId: string; halaqahId: string | null; levelId: string | null; complexId: string;
}

const PAGE_SIZE = 20;

/** قيمة حقل مخصص كما تُخزَّن وتُرسَل: نص/رقم/منطقي حقيقي (لا نص 'true'/'false')/فارغ */
type CustomFieldValue = string | number | boolean | null;

export function StudentsScreen() {
  const qc = useQueryClient();
  // بوابة الصلاحية التفاعلية: تتبع الجلسة الحية (تبديل النطاق/الدور) بدل لقطة ثابتة
  const session = useAuthStore((s) => s.session);
  const canManage = hasPermission(session?.permissions ?? [], 'students:manage');
  const { confirm, element } = useConfirm();
  const { dropdowns } = useDropdowns();
  // حالة الشاشة كلها في الرابط: البحث والصفحة والفلاتر ومعرّف التفاصيل المعروض —
  // #/students?view=ID يفتح التفاصيل بعد تحديث الصفحة ويمكن مشاركته
  const [url, setUrl] = useUrlState({ q: '', page: '1', mosqueId: '', halaqahId: '', view: '', sort: 'name', order: 'asc' });
  const q = url.q;
  const page = Math.max(1, Number(url.page) || 1);
  const mosqueId = url.mosqueId;
  const halaqahId = url.halaqahId;
  const viewingId = url.view || null;
  // الفرز في الرابط أيضاً: أعمدة الاسم والرقم قابلة للفرز خادمياً (L1)
  const sort = url.sort || 'name';
  const order = url.order === 'desc' ? 'desc' : 'asc';
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<StudentRow | null>(null);
  const [transferring, setTransferring] = useState<StudentRow | null>(null);

  const list = useQuery({
    queryKey: ['students', q, page, mosqueId, halaqahId, sort, order],
    queryFn: () => api<{ items: StudentRow[]; total: number }>(
      `/api/students${qs({ q, page, pageSize: PAGE_SIZE, mosqueId, halaqahId, sort, order, archived: true })}`),
    // الصفحة السابقة تبقى ظاهرة أثناء جلب التالية: لا وميض جدول فارغ عند كل تنقل
    placeholderData: keepPreviousData,
  });

  // إبطال كل المشتقات المرتبطة بالطلاب: القائمة، التفاصيل، لوحة الأوامر، طلاب الحلقة
  const invalidate = () => invalidateStudents(qc);

  const archive = async (r: StudentRow, target: boolean) => {
    const ok = await confirm(target ? tr('أرشفة الطالب') : tr('استرجاع الطالب'),
      target ? tr("سيتم أرشفة «{v0}» وإخراجه من الحلقة. سجلاته (جلسات/حضور) تبقى محفوظة.", { v0: r.name }) : tr("سيتم استرجاع «{v0}».", { v0: r.name }));
    if (!ok) return;
    try {
      await api(`/api/students/${r.id}/archive`, { method: 'POST', body: { archive: target } });
      toast.success(target ? tr('تمت الأرشفة') : tr('تم الاسترجاع'));
      invalidate();
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<StudentRow>[] = [
    { key: 'name', label: tr('الاسم'), sortable: true, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'studentCode', label: tr('الرقم'), sortable: true, className: 'font-mono', render: (r) => <span dir="ltr">{r.studentCode}</span> },
    { key: 'mosqueName', label: tr('المسجد') },
    { key: 'halaqahName', label: tr('الحلقة'), render: (r) => <span className="inline-flex items-center gap-2"><ColorDot color={r.halaqahColor} />{r.halaqahName ?? '—'}</span> },
    { key: 'levelName', label: tr('المستوى') },
    { key: 'gender', label: tr('الجنس'), render: (r) => r.gender === 'MALE' ? tr('ذكر') : r.gender === 'FEMALE' ? tr('أنثى') : '—' },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.archivedAt ? <span className="text-xs text-muted-foreground">{tr("مؤرشف")}</span> : <span className="text-xs text-brand dark:text-brand-soft">{tr("نشط")}</span>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => !r.archivedAt ? (
        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setUrl({ view: r.id })} />
          {canManage ? (
            <>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setTransferring(r)} aria-label={tr("نقل {v0}", { v0: r.name })}><ArrowLeftRight className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, true)} aria-label={tr("أرشفة {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
            </>
          ) : null}
        </div>
      ) : (
        <div className="flex gap-1">
          <StudentDetailButton studentId={r.id} name={r.name} onOpen={() => setUrl({ view: r.id })} />
          {canManage ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, false)} aria-label={tr("استرجاع {v0}", { v0: r.name })}><ArchiveRestore className="size-4" /></Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("الطلاب")} subtitle={tr("سجلات الطلاب داخل نطاقك")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={(p) => setUrl({ page: String(p) })}
        sort={sort} order={order} onSort={(k) => setUrl({ sort: k, order: order === 'asc' ? 'desc' : 'asc', page: '1' })}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا يوجد طلاب مطابقون")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => setUrl({ q: v, page: '1' })} placeholder={tr("بحث بالاسم أو الرقم")} />
            <select value={mosqueId} onChange={(e) => setUrl({ mosqueId: e.target.value, halaqahId: '', page: '1' })}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالمسجد")}>
              <option value="">{tr("كل المساجد")}</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={halaqahId} onChange={(e) => setUrl({ halaqahId: e.target.value, page: '1' })}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالحلقة")}>
              <option value="">{tr("كل الحلقات")}</option>
              {dropdowns?.halaqat.filter((h) => !mosqueId || h.mosqueId === mosqueId).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            {/* بوابة الصلاحية: زر الإضافة يظهر فقط لمن يملك students:manage — والخادم يفرضها دائماً */}
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden />{' '}{tr("طالب جديد")}</Button>
            ) : null}
          </div>
        }
      />
      <StudentFormDialog open={creating || !!editing} student={editing} dropdowns={dropdowns}
        onClose={() => { setCreating(false); setEditing(null); }} onSaved={invalidate} />
      <TransferDialog student={transferring} dropdowns={dropdowns}
        onClose={() => setTransferring(null)} onSaved={invalidate} />
      <StudentDetailSheet studentId={viewingId} onClose={() => setUrl({ view: '' })} />
    </div>
  );
}

export type Dropdowns = ReturnType<typeof useDropdowns>['dropdowns'];

export function StudentFormDialog({ open, student, dropdowns, onClose, onSaved }: {
  open: boolean;
  student: StudentRow | null;
  dropdowns: Dropdowns;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [mosqueId, setMosqueId] = useState('');
  const [halaqahId, setHalaqahId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState('');
  const [notes, setNotes] = useState('');
  const [custom, setCustom] = useState<Record<string, CustomFieldValue>>({});
  const [key, setKey] = useState<string>('');
  const [withAccount, setWithAccount] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  if (open && key !== (student?.id ?? 'new')) {
    setName(student?.name ?? ''); setMosqueId(student?.mosqueId ?? ''); setHalaqahId(student?.halaqahId ?? '');
    setLevelId(student?.levelId ?? ''); setBirthDate(student?.birthDate?.slice(0, 10) ?? '');
    setGender(student?.gender ?? ''); setNotes(student?.notes ?? '');
    setCustom((student?.customFields as Record<string, CustomFieldValue>) ?? {});
    setKey(student?.id ?? 'new');
  }

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name, mosqueId: mosqueId || undefined,
        halaqahId: halaqahId || null, levelId: levelId || null,
        birthDate: birthDate || null, gender: gender || null, notes: notes || null,
        customFields: Object.keys(custom).length ? custom : undefined,
        ...(withAccount && username && password ? { account: { username, password } } : {}),
      };
      return student?.id
        ? api(`/api/students/${student.id}`, { method: 'PATCH', body })
        : api('/api/students', { method: 'POST', body });
    },
    onSuccess: () => { toast.success(tr('تم الحفظ')); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const filteredHalaqat = dropdowns?.halaqat.filter((h) => !mosqueId || h.mosqueId === mosqueId) ?? [];

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{student ? tr("تعديل: {v0}", { v0: student.name }) : tr('طالب جديد')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="s-name">{tr("الاسم")}</Label>
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField id="s-mosque" label={tr("المسجد {v0}", { v0: student ? tr('(ثابت — عبر النقل)') : '' })} value={mosqueId}
              onChange={(v) => { setMosqueId(v); setHalaqahId(''); }} required={!student} disabled={!!student}>
              <option value="">{tr("اختر المسجد")}</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
            </SelectField>
            <SelectField id="s-halaqah" label={tr("الحلقة")} value={halaqahId} onChange={setHalaqahId}>
              <option value="">{tr("بدون حلقة")}</option>
              {filteredHalaqat.map((h) => <option key={h.id} value={h.id}>{h.name}{h.capacity ? ` (${h.capacity})` : ''}</option>)}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField id="s-level" label={tr("المستوى")} value={levelId} onChange={setLevelId}>
              <option value="">{tr("بدون مستوى")}</option>
              {dropdowns?.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </SelectField>
            <SelectField id="s-gender" label={tr("الجنس")} value={gender} onChange={setGender}>
              <option value="">{tr("غير محدد")}</option>
              <option value="MALE">{tr("ذكر")}</option>
              <option value="FEMALE">{tr("أنثى")}</option>
            </SelectField>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-birth">{tr("تاريخ الميلاد")}</Label>
            <Input id="s-birth" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-notes">{tr("ملاحظات")}</Label>
            <Input id="s-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          {/* حقول مخصصة معتمدة من الإعدادات */}
          {dropdowns && (
            <CustomFieldsSection values={custom} onChange={setCustom} />
          )}

          {!student ? (
            <div className="rounded-md border p-3 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium" htmlFor="s-account">
                <input id="s-account" type="checkbox" checked={withAccount} onChange={(e) => setWithAccount(e.target.checked)} className="size-4" />{tr("إنشاء حساب دخول للطالب")}</label>
              {withAccount ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-username">{tr("اسم المستخدم (إنجليزي)")}</Label>
                    <Input id="s-username" dir="ltr" className="text-left" value={username} onChange={(e) => setUsername(e.target.value)} required={withAccount} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-password">{tr("كلمة المرور")}</Label>
                    <PasswordField id="s-password" value={password} onChange={setPassword} required={withAccount} minLength={8} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.isPending || (!student && !mosqueId)}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** يجلب تعريفات الحقول المخصصة من الإعدادات ويرسمها بأمان حسب النوع */
function CustomFieldsSection({ values, onChange }: {
  values: Record<string, CustomFieldValue>;
  onChange: (v: Record<string, CustomFieldValue>) => void;
}) {
  const { data } = useQuery<{ global: FieldDef[]; complexOverrides: FieldDef[] }>({
    queryKey: ['field-configs'],
    queryFn: () => api('/api/settings?fields=1'),
    staleTime: 60_000,
  });
  const defs = (data?.global ?? []).filter((d) => d.target === 'STUDENT' && d.visible);
  if (defs.length === 0) return null;
  const setVal = (k: string, v: CustomFieldValue) => onChange({ ...values, [k]: v });
  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
      <p className="text-sm font-medium">{tr("حقول إضافية")}</p>
      {defs.map((d) => (
        <div key={d.fieldKey} className="space-y-1">
          <Label htmlFor={`cf-${d.fieldKey}`}>{d.label}{d.required ? ' *' : ''}</Label>
          {d.fieldType === 'TEXT' ? (
            <Input id={`cf-${d.fieldKey}`} value={String(values[d.fieldKey] ?? '')} onChange={(e) => setVal(d.fieldKey, e.target.value)} required={d.required} />
          ) : d.fieldType === 'NUMBER' ? (
            <Input id={`cf-${d.fieldKey}`} type="number" value={String(values[d.fieldKey] ?? '')} onChange={(e) => setVal(d.fieldKey, e.target.value)} required={d.required} />
          ) : d.fieldType === 'DATE' ? (
            <Input id={`cf-${d.fieldKey}`} type="date" value={String(values[d.fieldKey] ?? '')} onChange={(e) => setVal(d.fieldKey, e.target.value)} required={d.required} />
          ) : d.fieldType === 'SELECT' ? (
            <select id={`cf-${d.fieldKey}`} value={String(values[d.fieldKey] ?? '')} onChange={(e) => setVal(d.fieldKey, e.target.value)} required={d.required}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" aria-label={d.label}>
              <option value="">—</option>
              {(d.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            // BOOLEAN: مربع اختيار حقيقي يرسل قيمة منطقية (true/false) لا نصاً
            <label className="flex items-center gap-2 text-sm" htmlFor={`cf-${d.fieldKey}`}>
              <input id={`cf-${d.fieldKey}`} type="checkbox" checked={values[d.fieldKey] === true || values[d.fieldKey] === 'true'}
                onChange={(e) => setVal(d.fieldKey, e.target.checked)} className="size-4" />{tr("نعم")}</label>
          )}
        </div>
      ))}
    </div>
  );
}

interface FieldDef {
  target: 'STUDENT' | 'TEACHER'; fieldKey: string; label: string; fieldType: string;
  required: boolean; visible: boolean; orderIndex: number; options: string[] | null;
}

function TransferDialog({ student, dropdowns, onClose, onSaved }: {
  student: StudentRow | null;
  dropdowns: Dropdowns;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [mosqueId, setMosqueId] = useState('');
  const [halaqahId, setHalaqahId] = useState('');
  const [key, setKey] = useState<string>('');
  if (student && key !== student.id) { setMosqueId(student.mosqueId); setHalaqahId(student.halaqahId ?? ''); setKey(student.id); }
  const move = useMutation({
    mutationFn: () => api(`/api/students/${student!.id}/transfer`, { method: 'POST', body: { mosqueId, halaqahId: halaqahId || null } }),
    onSuccess: () => { toast.success(tr('تم النقل وسُجل التاريخ في سجل الالتحاق')); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={!!student} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("نقل:")}{' '}{student?.name}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{tr("سيتم تسجيل الخروج من الحلقة الحالية والالتحاق بالجديدة مع تاريخ الانتقال.")}</p>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); move.mutate(); }}>
          <SelectField id="t-mosque" label={tr("المسجد الجديد")} value={mosqueId}
            onChange={(v) => { setMosqueId(v); setHalaqahId(''); }}>
            {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
          </SelectField>
          <SelectField id="t-halaqah" label={tr("الحلقة الجديدة")} value={halaqahId} onChange={setHalaqahId}>
            <option value="">{tr("بدون حلقة")}</option>
            {dropdowns?.halaqat.filter((h) => h.mosqueId === mosqueId).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </SelectField>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={move.isPending}>{tr("تنفيذ النقل")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
