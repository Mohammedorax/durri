'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة حلقات التحفيظ + تسجيل الطلاب في الحلقة
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SearchBar, SelectField, ColorDot, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Archive, Pencil, Plus, Users } from 'lucide-react';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/lib/store';
import { ENTITY_COLORS } from '@/lib/format';

interface HalaqahRow {
  id: string; name: string; mosqueId: string; mosqueName: string; capacity: number | null;
  teacherId: string | null; teacherName: string | null; levelId: string | null; levelName: string | null;
  gender: string | null; color: string | null; notes: string | null; archivedAt: string | null; studentsCount: number;
}

const PAGE_SIZE = 20;

export function HalaqatScreen() {
  const qc = useQueryClient();
  // بوابة الصلاحية التفاعلية: تتبع الجلسة الحية بدل لقطة ثابتة
  const session = useAuthStore((s) => s.session);
  const canManage = hasPermission(session?.permissions ?? [], 'halaqat:manage');
  const { confirm, element } = useConfirm();
  const { dropdowns } = useDropdowns();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [mosqueId, setMosqueId] = useState('');
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<HalaqahRow | null>(null);
  const [enrolling, setEnrolling] = useState<HalaqahRow | null>(null);

  const list = useQuery({
    queryKey: ['halaqat', q, page, mosqueId, sort, order],
    queryFn: () => api<{ items: HalaqahRow[]; total: number }>(
      `/api/halaqat?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}&sort=${sort}&order=${order}${mosqueId ? `&mosqueId=${mosqueId}` : ''}&archived=1`),
  });

  const archive = async (r: HalaqahRow, target: boolean) => {
    const ok = await confirm(target ? tr('أرشفة الحلقة') : tr('استرجاع الحلقة'),
      target ? tr("سيتم أرشفة «{v0}». لا يمكن الأرشفة إذا كان بها طلاب نشطون.", { v0: r.name }) : tr("سيتم استرجاع «{v0}».", { v0: r.name }));
    if (!ok) return;
    try {
      await api(`/api/halaqat/${r.id}/archive`, { method: 'POST', body: { archive: target } });
      toast.success(target ? tr('تمت الأرشفة') : tr('تم الاسترجاع'));
      qc.invalidateQueries({ queryKey: ['halaqat'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<HalaqahRow>[] = [
    { key: 'name', label: tr('الحلقة'), sortable: true, render: (r) => <span className="inline-flex items-center gap-2 font-medium"><ColorDot color={r.color} />{r.name}</span> },
    { key: 'mosqueName', label: tr('المسجد') },
    { key: 'teacherName', label: tr('المعلم'), render: (r) => r.teacherName ?? <span className="text-muted-foreground">{tr("غير مسند")}</span> },
    { key: 'levelName', label: tr('المستوى'), render: (r) => r.levelName ?? '—' },
    { key: 'studentsCount', label: tr('الطلاب'), render: (r) => `${r.studentsCount}${r.capacity ? ` / ${r.capacity}` : ''}` },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.archivedAt ? <span className="text-xs text-muted-foreground">{tr("مؤرشف")}</span> : <span className="text-xs text-brand dark:text-brand-soft">{tr("نشطة")}</span>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => !r.archivedAt ? (
        <div className="flex gap-1">
          {canManage ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setEnrolling(r)}><Users className="size-4" aria-hidden />{' '}{tr("الطلاب")}</Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, true)} aria-label={tr("أرشفة {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
            </>
          ) : null}
        </div>
      ) : canManage ? (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, false)} aria-label={tr("استرجاع {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
      ) : null,
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("حلقات التحفيظ")} subtitle={tr("الحلقات ونسب إشغالها داخل نطاقك")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); setPage(1); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد حلقات")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث باسم الحلقة")} />
            <select value={mosqueId} onChange={(e) => { setMosqueId(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("تصفية بالمسجد")}>
              <option value="">{tr("كل المساجد")}</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {/* بوابة الصلاحية: زر الإضافة يظهر فقط لمن يملك halaqat:manage — والخادم يفرضها دائماً */}
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden />{' '}{tr("حلقة جديدة")}</Button>
            ) : null}
          </div>
        }
      />
      <HalaqahFormDialog open={creating || !!editing} value={editing} dropdowns={dropdowns}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={() => { qc.invalidateQueries({ queryKey: ['halaqat'] }); qc.invalidateQueries({ queryKey: ['dropdowns'] }); }} />
      {enrolling ? <EnrollDialog halaqah={enrolling} onClose={() => { setEnrolling(null); qc.invalidateQueries({ queryKey: ['halaqat'] }); }} /> : null}
    </div>
  );
}

type Dropdowns = ReturnType<typeof useDropdowns>['dropdowns'];

/** رد مسار التسجيل: المقبولون بمعرفاتهم والمرفوضون مع سبب كل رفض */
interface EnrollResult { enrolled: string[]; rejected: { id: string; reason: string }[] }

function HalaqahFormDialog({ open, value, dropdowns, onClose, onSaved }: {
  open: boolean;
  value: HalaqahRow | null;
  dropdowns: Dropdowns;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [mosqueId, setMosqueId] = useState('');
  const [capacity, setCapacity] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [levelId, setLevelId] = useState('');
  const [gender, setGender] = useState('');
  const [color, setColor] = useState('');
  const [notes, setNotes] = useState('');
  const [key, setKey] = useState<string>('');

  if (open && key !== (value?.id ?? 'new')) {
    setName(value?.name ?? ''); setMosqueId(value?.mosqueId ?? ''); setCapacity(value?.capacity?.toString() ?? '');
    setTeacherId(value?.teacherId ?? ''); setLevelId(value?.levelId ?? ''); setGender(value?.gender ?? '');
    setColor(value?.color ?? ''); setNotes(value?.notes ?? '');
    setKey(value?.id ?? 'new');
  }

  // المعلمون ليسوا في useDropdowns: تُجلب خيارات المعلمين مقيدة بالمسجد المختار في الحوار،
  // ويعاد الجلب عند تغيّر المسجد مع إبقاء القائمة السابقة ظاهرة أثناء التحميل
  const teachers = useQuery<{ items: { id: string; name: string; halaqat: { id: string; name: string }[] }[]; total: number }>({
    queryKey: ['teachers-options', mosqueId],
    queryFn: () => api(`/api/teachers${qs({ mosqueId: mosqueId || undefined, pageSize: 100 })}`),
    enabled: !!mosqueId,
    placeholderData: keepPreviousData,
  });

  const mosqueComplexId = dropdowns?.mosques.find((m) => m.id === mosqueId)?.complexId ?? null;
  // المستويات: العامة بلا مجمع + مستويات مجمع المسجد المختار فقط
  const levelItems = (dropdowns?.levels ?? []).filter((l) => !l.complexId || l.complexId === mosqueComplexId);
  // حلقات المسجد المختار لاستنتاج انتماء المعلم محلياً: قائمة المعلمين لا تحمل mosqueId،
  // فنُبقي بلا حلقات (تعيينه لم ينعكس بعد) ونُبقي من له حلقة في هذا المسجد ونستبعد من يتبع مسجداً آخر
  const mosqueHalaqahIds = new Set((dropdowns?.halaqat ?? []).filter((h) => h.mosqueId === mosqueId).map((h) => h.id));
  const teacherItems = (teachers.data?.items ?? []).filter((t) =>
    t.halaqat.length === 0 || t.halaqat.some((h) => mosqueHalaqahIds.has(h.id)));

  const save = useMutation({
    mutationFn: () => {
      const body = {
        mosqueId, name,
        capacity: capacity ? Number(capacity) : null,
        teacherId: teacherId || null, levelId: levelId || null,
        gender: gender || null, color: color || null, notes: notes || null,
      };
      return value?.id
        ? api(`/api/halaqat/${value.id}`, { method: 'PATCH', body })
        : api('/api/halaqat', { method: 'POST', body });
    },
    onSuccess: () => { toast.success(tr('تم الحفظ')); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? tr("تعديل: {v0}", { v0: value.name }) : tr('حلقة جديدة')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="h-name">{tr("اسم الحلقة")}</Label>
            <Input id="h-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <SelectField id="h-mosque" label={tr("المسجد")} value={mosqueId}
            onChange={(v) => { setMosqueId(v); setTeacherId(''); setLevelId(''); }} required>
            <option value="">{tr("اختر المسجد")}</option>
            {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="h-teacher" label={tr("المعلم")} value={teacherId} onChange={setTeacherId}>
              <option value="">{tr("بدون معلم")}</option>
              {teacherItems.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>
            <div className="space-y-1.5">
              <Label htmlFor="h-capacity">{tr("السعة")}</Label>
              <Input id="h-capacity" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="h-level" label={tr("المستوى")} value={levelId} onChange={setLevelId}>
              <option value="">{tr("بدون مستوى")}</option>
              {levelItems.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </SelectField>
            <SelectField id="h-gender" label={tr("النوع")} value={gender} onChange={setGender}>
              <option value="">{tr("غير محدد")}</option>
              <option value="MALE">{tr("طلاب")}</option>
              <option value="FEMALE">{tr("طالبات")}</option>
            </SelectField>
          </div>
          <SelectField id="h-color" label={tr("اللون المميز")} value={color} onChange={setColor}>
            <option value="">{tr("بلا لون")}</option>
            {ENTITY_COLORS.map((c) => <option key={c.hex} value={c.hex}>{c.label}</option>)}
          </SelectField>
          <div className="space-y-1.5">
            <Label htmlFor="h-notes">{tr("ملاحظات")}</Label>
            <Input id="h-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.isPending}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EnrollDialog({ halaqah, onClose }: { halaqah: HalaqahRow; onClose: () => void }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // المرفوضون من آخر عملية تسجيل: يُعرض سبب الرفض لكل طالب بدل ابتلاعه
  const [rejects, setRejects] = useState<{ id: string; name: string; reason: string }[]>([]);
  const page = 1;
  const pageSize = 50;

  const candidates = useQuery({
    // نص البحث ضمن المفتاح: كل ضغطة تعيد الجلب بالنتائج المطابقة لا الكاش القديم
    queryKey: ['students-unassigned', halaqah.mosqueId, q],
    queryFn: () => api<{ items: { id: string; name: string; studentCode: string; halaqahName: string | null }[]; total: number }>(
      `/api/students?mosqueId=${halaqah.mosqueId}&pageSize=${pageSize}&page=${page}&q=${encodeURIComponent(q)}`),
    placeholderData: keepPreviousData,
  });

  const enrolled = useQuery({
    queryKey: ['halaqah-students', halaqah.id],
    queryFn: () => api<{ items: { id: string; name: string; studentCode: string }[]; total: number }>(`/api/halaqat/${halaqah.id}/students?pageSize=100`),
  });

  const enroll = useMutation({
    mutationFn: () => api<EnrollResult>(`/api/halaqat/${halaqah.id}/students`, { method: 'POST', body: { studentIds: [...selected] } }),
    onSuccess: (res) => {
      // أسماء المرفوضين من قائمتي المرشحين والمسجلين — والمعرف بديل إن لم يُعثر على الاسم
      const names = new Map<string, string>();
      for (const s of [...(candidates.data?.items ?? []), ...(enrolled.data?.items ?? [])]) names.set(s.id, s.name);
      const rejected = res.rejected.map((r) => ({ id: r.id, name: names.get(r.id) ?? r.id, reason: r.reason }));
      setRejects(rejected);
      if (res.enrolled.length) toast.success(tr("تم تسجيل {v0} طالباً", { v0: res.enrolled.length }));
      if (rejected.length) {
        toast.error(tr("لم يُسجَّل {v0} طالباً: {v1}", { v0: rejected.length, v1: rejected.map((r) => `${r.name}: ${r.reason}`).join(tr('؛ ')) }));
      }
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ['halaqah-students'] });
      qc.invalidateQueries({ queryKey: ['halaqat'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const unenroll = async (id: string, name: string) => {
    const ok = await confirm(tr('إخراج من الحلقة'), tr("سيتم إخراج «{v0}» من الحلقة مع الاحتفاظ بسجل الالتحاق.", { v0: name }));
    if (!ok) return;
    try {
      await api(`/api/halaqat/${halaqah.id}/students/${id}`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['halaqah-students'] });
      qc.invalidateQueries({ queryKey: ['halaqat'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const rows = candidates.data?.items ?? [];

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("طلاب حلقة:")}{' '}{halaqah.name}</DialogTitle></DialogHeader>
        {element}
        <section aria-label={tr("المسجلون حالياً")}>
          <h3 className="text-sm font-semibold mb-2">{tr("المسجلون حالياً (")}{enrolled.data?.total ?? 0})</h3>
          <ul className="space-y-1 mb-4 max-h-40 overflow-y-auto">
            {enrolled.data?.items.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded border px-3 py-1.5 text-sm">
                <span>{s.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{s.studentCode}</span></span>
                <Button variant="ghost" size="sm" onClick={() => unenroll(s.id, s.name)}>{tr("إخراج")}</Button>
              </li>
            ))}
            {(enrolled.data?.items.length ?? 0) === 0 ? <li className="text-sm text-muted-foreground">{tr("لا يوجد طلاب مسجلون.")}</li> : null}
          </ul>
        </section>
        <section aria-label={tr("إضافة طلاب")}>
          <h3 className="text-sm font-semibold mb-2">{tr("إضافة طلاب من نفس المسجد")}</h3>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("بحث بالاسم أو الرقم")} className="mb-2" aria-label={tr("بحث")} />
          <div className="max-h-60 overflow-y-auto rounded border divide-y">
            {rows.map((s) => (
              <label key={s.id} className="flex items-center justify-between px-3 py-2 text-sm cursor-pointer hover:bg-muted/50">
                <span className="flex items-center gap-2">
                  <input type="checkbox" className="size-4" checked={selected.has(s.id)}
                    onChange={(e) => {
                      const next = new Set(selected);
                      if (e.target.checked) next.add(s.id); else next.delete(s.id);
                      setSelected(next);
                    }} aria-label={tr("تسجيل {v0}", { v0: s.name })} />
                  {s.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{s.studentCode}</span>
                </span>
                {s.halaqahName ? <span className="text-xs text-muted-foreground">{tr("حالياً:")}{' '}{s.halaqahName}</span> : null}
              </label>
            ))}
            {rows.length === 0 ? <p className="px-3 py-4 text-sm text-muted-foreground">{tr("لا يوجد طلاب مطابقون.")}</p> : null}
          </div>
          {rejects.length ? (
            <div className="mt-3 rounded-md border border-danger-line bg-danger-soft p-2.5" role="alert">
              <p className="mb-1 text-sm font-semibold text-danger-ink">{tr("طلاب لم يتم تسجيلهم (")}{rejects.length})</p>
              <ul className="list-disc space-y-0.5 ps-5 text-xs text-danger-ink">
                {rejects.map((r) => <li key={r.id}>{r.name}: {r.reason}</li>)}
              </ul>
            </div>
          ) : null}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{tr("المحدد:")}{' '}{selected.size}{halaqah.capacity ? tr(" / السعة {v0}", { v0: halaqah.capacity }) : ''}</span>
            <Button size="sm" className="bg-brand hover:bg-brand-strong" disabled={selected.size === 0 || enroll.isPending} onClick={() => enroll.mutate()}>{tr("تسجيل المحددين")}</Button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
