'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة المعلمين
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SearchBar, SelectField, PasswordField, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Archive, Pencil, Plus } from 'lucide-react';
import { dateTimeAr } from '@/lib/format';

interface TeacherRow {
  id: string; name: string; phone: string | null; employeeNo: string | null; specialization: string | null;
  isActive: boolean; archivedAt: string | null; lastActiveAt: string | null;
  halaqat: { id: string; name: string }[];
}

const PAGE_SIZE = 20;

export function TeachersScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<TeacherRow | null>(null);

  const list = useQuery({
    queryKey: ['teachers', q, page, sort, order],
    queryFn: () => api<{ items: TeacherRow[]; total: number }>(`/api/teachers?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}&sort=${sort}&order=${order}&archived=1`),
  });

  const archive = async (r: TeacherRow, target: boolean) => {
    const ok = await confirm(target ? tr('أرشفة المعلم') : tr('استرجاع المعلم'),
      target ? tr("سيتم أرشفة «{v0}» وإيقاف حسابه وجلسته. لا يمكن الأرشفة قبل نقل حلقاته.", { v0: r.name }) : tr("سيتم استرجاع «{v0}» وإعادة تفعيل حسابه.", { v0: r.name }));
    if (!ok) return;
    try {
      await api(`/api/teachers/${r.id}/archive`, { method: 'POST', body: { archive: target } });
      toast.success(target ? tr('تمت الأرشفة') : tr('تم الاسترجاع'));
      qc.invalidateQueries({ queryKey: ['teachers'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<TeacherRow>[] = [
    { key: 'name', label: tr('الاسم'), sortable: true, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'employeeNo', label: tr('الرقم الوظيفي'), className: 'font-mono', render: (r) => <span dir="ltr">{r.employeeNo ?? '—'}</span> },
    { key: 'specialization', label: tr('التخصص'), render: (r) => r.specialization ?? '—' },
    { key: 'phone', label: tr('الهاتف'), render: (r) => <span dir="ltr">{r.phone ?? '—'}</span> },
    {
      key: 'halaqat', label: tr('الحلقات'),
      render: (r) => r.halaqat.length ? r.halaqat.map((h) => h.name).join(tr('، ')) : '—',
    },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.archivedAt ? <span className="text-xs text-muted-foreground">{tr("مؤرشف")}</span> : r.isActive ? <span className="text-xs text-brand">{tr("نشط")}</span> : <span className="text-xs text-warn-ink">{tr("موقوف")}</span>,
    },
    { key: 'lastActiveAt', label: tr('آخر نشاط'), render: (r) => <span className="text-xs">{dateTimeAr(r.lastActiveAt)}</span> },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => !r.archivedAt ? (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, true)} aria-label={tr("أرشفة {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
        </div>
      ) : (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, false)} aria-label={tr("استرجاع {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("المعلمون")} subtitle={tr("معلمو حلقات التحفيظ داخل نطاقك")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); setPage(1); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا يوجد معلمون")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث بالاسم أو الهاتف")} />
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />{' '}{tr("معلم جديد")}</Button>
          </div>
        }
      />
      <TeacherFormDialog open={creating || !!editing} teacher={editing} onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={() => qc.invalidateQueries({ queryKey: ['teachers'] })} />
    </div>
  );
}

function TeacherFormDialog({ open, teacher, onClose, onSaved }: {
  open: boolean;
  teacher: TeacherRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { dropdowns } = useDropdowns();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeNo, setEmployeeNo] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [mosqueId, setMosqueId] = useState('');
  const [key, setKey] = useState<string>('');
  if (open && key !== (teacher?.id ?? 'new')) {
    setName(teacher?.name ?? ''); setPhone(teacher?.phone ?? ''); setEmployeeNo(teacher?.employeeNo ?? '');
    setSpecialization(teacher?.specialization ?? ''); setUsername(''); setPassword(''); setMosqueId('');
    setKey(teacher?.id ?? 'new');
  }
  const save = useMutation({
    mutationFn: () => teacher?.id
      ? api(`/api/teachers/${teacher.id}`, { method: 'PATCH', body: { name, phone: phone || null, employeeNo: employeeNo || null, specialization: specialization || null } })
      : api('/api/teachers', { method: 'POST', body: { name, username, password, phone: phone || null, employeeNo: employeeNo || null, specialization: specialization || null, mosqueId } }),
    onSuccess: () => { toast.success(tr('تم الحفظ')); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{teacher ? tr("تعديل: {v0}", { v0: teacher.name }) : tr('معلم جديد')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="t-name">{tr("الاسم")}</Label>
            <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          {!teacher ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="t-username">{tr("اسم المستخدم (إنجليزي)")}</Label>
                <Input id="t-username" dir="ltr" className="text-left" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-password">{tr("كلمة المرور")}</Label>
                <PasswordField id="t-password" value={password} onChange={setPassword} required minLength={8} />
              </div>
            </div>
          ) : null}
          {!teacher ? (
            <SelectField id="t-mosque" label={tr("المسجد")} value={mosqueId} onChange={setMosqueId} required>
              <option value="">{tr("اختر المسجد")}</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
            </SelectField>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="t-employee">{tr("الرقم الوظيفي")}</Label>
              <Input id="t-employee" dir="ltr" className="text-left" value={employeeNo} onChange={(e) => setEmployeeNo(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-phone">{tr("الهاتف")}</Label>
              <Input id="t-phone" dir="ltr" className="text-left" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-spec">{tr("التخصص")}</Label>
            <Input id="t-spec" value={specialization} onChange={(e) => setSpecialization(e.target.value)} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.isPending || (!teacher && !mosqueId)}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
