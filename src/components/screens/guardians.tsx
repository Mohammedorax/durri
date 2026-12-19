'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة أولياء الأمور: إنشاء حسابات + ربط/فصل بالطلاب داخل النطاق
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useAction, CANCELLED } from '@/lib/hooks';
import { Column, DataTable, PageHeader, SearchBar, PasswordField, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Link2, Pencil, Plus, Unlink } from 'lucide-react';
import { dateTimeAr } from '@/lib/format';
import { StudentPicker } from '@/components/student-picker';

interface GuardianRow {
  id: string; name: string; username: string; phone: string | null;
  isActive: boolean; lastActiveAt: string | null;
  students: { studentId: string; name: string; studentCode: string; relation: string | null }[];
}

const PAGE_SIZE = 20;

export function GuardiansScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  // الفرز الخادمي بالاسم (المسار يسمح name/createdAt) — الافتراضي تصاعدي كما كان
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<GuardianRow | null>(null);
  // معرّف صاحب حوار الربط: بيانات الحوار تُشتق من بيانات القائمة المحدثة بعد كل ربط/فصل
  const [managingId, setManagingId] = useState<string | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['guardians'] });

  const list = useQuery({
    queryKey: ['guardians', q, page, sort, order],
    queryFn: () => api<{ items: GuardianRow[]; total: number }>(`/api/guardians?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}&sort=${sort}&order=${order}`),
  });

  const managing = managingId ? list.data?.items.find((g) => g.id === managingId) ?? null : null;

  const columns: Column<GuardianRow>[] = [
    { key: 'name', label: tr('الاسم'), sortable: true, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'username', label: tr('المستخدم'), className: 'font-mono', render: (r) => <span dir="ltr">{r.username}</span> },
    { key: 'phone', label: tr('الهاتف'), render: (r) => <span dir="ltr">{r.phone ?? '—'}</span> },
    {
      key: 'students', label: tr('الأبناء المرتبطون'),
      render: (r) => r.students.length
        ? r.students.map((s) => `${s.name}${s.relation ? ` (${s.relation})` : ''}`).join(tr('، '))
        : <span className="text-muted-foreground">{tr("لا ربط")}</span>,
    },
    {
      key: 'isActive', label: tr('الحالة'),
      render: (r) => r.isActive ? <span className="text-xs text-brand dark:text-brand-soft">{tr("نشط")}</span> : <span className="text-xs text-warn-ink">{tr("موقوف")}</span>,
    },
    { key: 'lastActiveAt', label: tr('آخر نشاط'), render: (r) => <span className="text-xs">{dateTimeAr(r.lastActiveAt)}</span> },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => (
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => setManagingId(r.id)}><Link2 className="size-4" aria-hidden />{' '}{tr("الربط")}</Button>
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}><Pencil className="size-4" /></Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("أولياء الأمور")} subtitle={tr("حسابات أولياء الأمور وربطها بالطلاب — البوابة تعرض بيانات الأبناء المرتبطين فقط")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); setPage(1); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا يوجد أولياء أمور")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث بالاسم أو الهاتف")} />
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />{' '}{tr("ولي أمر جديد")}</Button>
          </div>
        }
      />
      <GuardianFormDialog open={creating || !!editing} value={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={invalidate} />
      {managing ? <LinksDialog guardian={managing} onClose={() => { setManagingId(null); invalidate(); }} /> : null}
    </div>
  );
}

function GuardianFormDialog({ open, value, onClose, onSaved }: {
  open: boolean;
  value: GuardianRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [studentId, setStudentId] = useState('');
  const [relation, setRelation] = useState('');
  const [key, setKey] = useState<string>('');
  if (open && key !== (value?.id ?? 'new')) {
    setName(value?.name ?? ''); setUsername(''); setPassword(''); setPhone(value?.phone ?? '');
    setStudentId(''); setRelation('');
    setKey(value?.id ?? 'new');
  }

  const save = useAction(async () => {
    if (value?.id) {
      // التعديل على مسار أولياء الأمور بمعرّف سجل ولي الأمر نفسه (guardian.id) لا معرّف المستخدم
      await api(`/api/guardians/${value.id}`, { method: 'PATCH', body: { name, phone: phone || null } });
    } else {
      await api('/api/guardians', {
        method: 'POST',
        body: { name, username, password, phone: phone || null, studentId: studentId || null, relation: relation || null },
      });
    }
    onSaved();
    onClose();
  }, { successMessage: tr('تم الحفظ') });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? tr("تعديل: {v0}", { v0: value.name }) : tr('ولي أمر جديد')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="g-name">{tr("الاسم")}</Label>
            <Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          {!value ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="g-username">{tr("اسم المستخدم (إنجليزي)")}</Label>
                <Input id="g-username" dir="ltr" className="text-left" value={username} onChange={(e) => setUsername(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="g-password">{tr("كلمة المرور")}</Label>
                <PasswordField id="g-password" value={password} onChange={setPassword} required minLength={8} />
              </div>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="g-phone">{tr("الهاتف")}</Label>
            <Input id="g-phone" dir="ltr" className="text-left" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          {!value ? (
            <div className="rounded-md border bg-muted/30 p-3 space-y-3">
              <p className="text-sm font-medium">{tr("ربط أولي (اختياري)")}</p>
              <StudentPicker id="g-student" label={tr("الطالب")} value={studentId} onChange={(id) => setStudentId(id)} />
              <div className="space-y-1.5">
                <Label htmlFor="g-relation">{tr("صلة القرابة")}</Label>
                <Input id="g-relation" value={relation} onChange={(e) => setRelation(e.target.value)} placeholder={tr("أب / أم / وصي")} />
              </div>
              <p className="text-xs text-muted-foreground">{tr("يمكن أيضاً دخول ولي الأمر بالبوابة عبر رمز مرتبط بطالب من شاشة الرموز.")}</p>
            </div>
          ) : null}
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** ربط/فصل الأبناء — بيانات ولي الأمر تصل محدثة من القائمة بعد كل عملية */
function LinksDialog({ guardian, onClose }: { guardian: GuardianRow; onClose: () => void }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [studentId, setStudentId] = useState('');
  const [relation, setRelation] = useState('');

  const invalidate = () => qc.invalidateQueries({ queryKey: ['guardians'] });

  const link = useAction(async () => {
    await api(`/api/guardians/${guardian.id}/links`, { method: 'POST', body: { studentId, relation: relation || null } });
    setStudentId(''); setRelation('');
    invalidate();
  }, { successMessage: tr('تم الربط') });

  const unlink = useAction(async (s: { studentId: string; name: string }) => {
    const ok = await confirm(tr('فصل الربط'), tr("لن يرى ولي الأمر بيانات «{v0}» في البوابة بعد الفصل.", { v0: s.name }));
    if (!ok) return CANCELLED;
    await api(`/api/guardians/${guardian.id}/links${qs({ studentId: s.studentId })}`, { method: 'DELETE' });
    invalidate();
  }, { successMessage: tr('تم الفصل') });

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("ربط الأبناء —")}{' '}{guardian.name}</DialogTitle></DialogHeader>
        {element}
        <ul className="space-y-2">
          {guardian.students.map((s) => (
            <li key={s.studentId} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
              <span>{s.name} <span className="font-mono text-xs text-muted-foreground" dir="ltr">{s.studentCode}</span>{s.relation ? ` · ${s.relation}` : ''}</span>
              <Button variant="ghost" size="sm" onClick={() => unlink.run(s)} disabled={unlink.pending}>
                <Unlink className="size-4" aria-hidden />{' '}{tr("فصل")}</Button>
            </li>
          ))}
          {guardian.students.length === 0 ? <li className="text-sm text-muted-foreground">{tr("لا يوجد ربط بعد.")}</li> : null}
        </ul>
        <form className="space-y-3 border-t pt-3" onSubmit={(e) => { e.preventDefault(); link.run(); }}>
          <StudentPicker id="l-student" label={tr("ربط بطالب")} value={studentId} onChange={(id) => setStudentId(id)}
            excludeIds={guardian.students.map((s) => s.studentId)} />
          <div className="space-y-1.5">
            <Label htmlFor="l-relation">{tr("صلة القرابة")}</Label>
            <Input id="l-relation" value={relation} onChange={(e) => setRelation(e.target.value)} placeholder={tr("أب / أم / وصي")} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={link.pending || !studentId}>{tr("ربط")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
