'use client';

// شاشة إدارة المستخدمين: بحث/تصفية/ترتيب/ترقيم + تعيين الأدوار والنطاقات + إيقاف/أرشفة/استرجاع
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { useAction, CANCELLED } from '@/lib/hooks';
import { useDropdowns } from '@/lib/use-dropdowns';
import { Column, DataTable, PageHeader, SearchBar, SelectField, PasswordField, useConfirm, StatusBadge } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Ban, Copy, KeyRound, Pencil, Plus, UserCheck, UserX } from 'lucide-react';
import { ROLE_LABELS, dateTimeAr } from '@/lib/format';
import { useCan } from '@/lib/permissions';
import { copyText } from '@/lib/clipboard';

interface Assignment { id: string; role: string; complexId: string | null; complexName: string | null; mosqueId: string | null; mosqueName: string | null }
interface UserRow {
  id: string; username: string; name: string; phone: string | null; email: string | null;
  isActive: boolean; archivedAt: string | null; lastActiveAt: string | null; assignments: Assignment[];
}
/** ناتج POST /api/users/{id}/password: كلمة مؤقتة تُعرض مرة واحدة فقط */
interface PasswordResetResult { temporary: boolean; password: string }

const PAGE_SIZE = 20;
const ROLES = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'GUARDIAN'] as const;
/** أدوار التعيين اليدوي: بلا GUARDIAN — حسابات أولياء الأمور تُنشأ وترتبط من شاشة الطلاب ويرفضها الخادم هنا */
const ASSIGNMENT_ROLES = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT'] as const;

export function UsersScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const isAdmin = useCan('users:manage');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  // معرّف صاحب حوار التعيينات: بيانات الحوار تُشتق من بيانات الاستعلام المحدثة لا من كائن مأخوذ عند الفتح
  const [managingId, setManagingId] = useState<string | null>(null);
  const [pwResult, setPwResult] = useState<{ name: string; password: string } | null>(null);

  // المربع يرسل archived=1 (يُفسَّر خادمياً كـ includeArchived) — وتصفية «مؤرشف» تفعله تلقائياً
  const includeArchived = showArchived || statusFilter === 'archived';

  const list = useQuery({
    queryKey: ['users', q, page, sort, order, roleFilter, statusFilter, includeArchived],
    queryFn: () => api<{ items: UserRow[]; total: number }>(
      `/api/users${qs({ q, page, pageSize: PAGE_SIZE, sort, order, role: roleFilter, status: statusFilter, archived: includeArchived })}`),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] });
  const managing = managingId ? list.data?.items.find((u) => u.id === managingId) ?? null : null;

  const toggleStatus = useAction(async (r: UserRow) => {
    await api(`/api/users/${r.id}/status`, { method: 'POST', body: { isActive: !r.isActive } });
    invalidate();
  }, { successMessage: 'تم تحديث حالة الحساب' });

  const archive = useAction(async (r: UserRow) => {
    const ok = await confirm('أرشفة المستخدم', `سيتم أرشفة «${r.name}» وإلغاء كل جلساته النشطة. السجل يبقى في قاعدة البيانات.`);
    if (!ok) return CANCELLED;
    await api(`/api/users/${r.id}/archive`, { method: 'POST' });
    invalidate();
  }, { successMessage: 'تمت الأرشفة' });

  const restore = useAction(async (r: UserRow) => {
    const ok = await confirm('استرجاع مستخدم مؤرشف', `سيُسترجع «${r.name}» إلى حالة نشطة ويمكنه الدخول من جديد، وتُنشأ جلساته عند التسجيل.`, false, 'استرجاع');
    if (!ok) return CANCELLED;
    await api(`/api/users/${r.id}/restore`, { method: 'POST' });
    invalidate();
  }, { successMessage: 'تم استرجاع المستخدم' });

  const resetPassword = useAction(async (r: UserRow) => {
    const ok = await confirm('إعادة تعيين كلمة المرور',
      `سيتم توليد كلمة مرور مؤقتة جديدة لـ«${r.name}» (${r.username}) وإبطال كل جلساته النشطة.`, true, 'إعادة التعيين');
    if (!ok) return CANCELLED;
    const res = await api<PasswordResetResult>(`/api/users/${r.id}/password`, { method: 'POST', body: {} });
    setPwResult({ name: r.name, password: res.password });
    return res;
  }, { successMessage: null });

  const columns: Column<UserRow>[] = [
    { key: 'name', label: 'الاسم', sortable: true, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'username', label: 'المستخدم', sortable: true, className: 'font-mono', render: (r) => <span dir="ltr">{r.username}</span> },
    {
      key: 'assignments', label: 'الدور والنطاق',
      render: (r) => (
        <div className="space-y-1">
          {r.assignments.length === 0 ? <StatusBadge variant="danger">بلا دور</StatusBadge> : r.assignments.map((a) => (
            <div key={a.id} className="text-xs">
              <span className="font-medium">{ROLE_LABELS[a.role]}</span>
              {a.mosqueName ? ` · ${a.mosqueName}` : a.complexName ? ` · ${a.complexName}` : a.role === 'ADMIN' ? ' · عام' : ''}
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'isActive', label: 'الحالة',
      render: (r) => r.archivedAt
        ? <StatusBadge variant="muted">مؤرشف</StatusBadge>
        : r.isActive ? <StatusBadge variant="success">نشط</StatusBadge> : <StatusBadge variant="warn">موقوف</StatusBadge>,
    },
    { key: 'lastActiveAt', label: 'آخر نشاط', sortable: true, render: (r) => <span className="text-xs">{dateTimeAr(r.lastActiveAt)}</span> },
    {
      key: 'actions', label: 'إجراءات',
      render: (r) => !isAdmin ? null : (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setManagingId(r.id)} aria-label={`الأدوار والنطاقات لـ${r.name}`}><Ban className="size-4" /></Button>
          {r.archivedAt ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => restore.run(r)} disabled={restore.pending}
              aria-label={`استرجاع ${r.name}`}><ArchiveRestore className="size-4" /></Button>
          ) : (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => toggleStatus.run(r)} disabled={toggleStatus.pending}
              aria-label={r.isActive ? `إيقاف ${r.name}` : `تفعيل ${r.name}`}>
              {r.isActive ? <UserX className="size-4" /> : <UserCheck className="size-4" />}
            </Button>
          )}
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => resetPassword.run(r)} disabled={resetPassword.pending}
            aria-label={`إعادة تعيين كلمة مرور ${r.name}`}><KeyRound className="size-4" /></Button>
          {!r.archivedAt ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive.run(r)} disabled={archive.pending}
              aria-label={`أرشفة ${r.name}`}><Archive className="size-4" /></Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title="المستخدمون والصلاحيات" subtitle="إدارة الحسابات وتعيين الأدوار والنطاقات" />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage="لا يوجد مستخدمون مطابقون"
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="بحث بالاسم أو المستخدم" />
            <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label="تصفية بالدور">
              <option value="">كل الأدوار</option>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label="تصفية بالحالة">
              <option value="">كل الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">موقوف</option>
              <option value="archived">مؤرشف</option>
            </select>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={showArchived} onChange={(e) => { setShowArchived(e.target.checked); setPage(1); }}
                className="size-4" aria-label="عرض المؤرشفين" />
              عرض المؤرشفين
            </label>
            {isAdmin ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden /> مستخدم جديد
              </Button>
            ) : null}
          </div>
        }
      />
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} onCreated={invalidate} />
      <EditUserDialog user={editing} onClose={() => setEditing(null)} onSaved={invalidate} />
      {managing ? <AssignmentsDialog user={managing} onClose={() => { setManagingId(null); invalidate(); }} /> : null}
      <PasswordResultDialog result={pwResult} onClose={() => setPwResult(null)} />
    </div>
  );
}

/** عرض كلمة المرور المؤقتة الناتجة عن إعادة التعيين — تُعرض مرة واحدة فقط ولا تُخزَّن في النظام */
function PasswordResultDialog({ result, onClose }: { result: { name: string; password: string } | null; onClose: () => void }) {
  const copy = async () => {
    if (!result) return;
    const ok = await copyText(result.password);
    if (ok) toast.success('تم النسخ إلى الحافظة');
    else toast.error('تعذر النسخ تلقائياً — انسخ النص يدوياً');
  };
  return (
    <Dialog open={!!result} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>كلمة المرور المؤقتة — {result?.name}</DialogTitle></DialogHeader>
        {result ? (
          <div className="space-y-3">
            <p className="rounded-md border bg-muted/40 px-3 py-3 text-center font-mono text-lg tracking-wide" dir="ltr">{result.password}</p>
            <p className="text-xs font-medium text-warn-ink">ستُعرض مرة واحدة — انسخها الآن وشاركها مع المستخدم بأمان، ولا يمكن استرجاعها من النظام لاحقاً.</p>
            <DialogFooter className="flex-row justify-start gap-2">
              <Button type="button" className="bg-brand hover:bg-brand-strong" onClick={copy}>
                <Copy className="size-4" aria-hidden /> نسخ الكلمة
              </Button>
              <Button type="button" variant="outline" onClick={onClose}>إغلاق</Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateUserDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ username: '', name: '', password: '', phone: '', email: '', role: 'TEACHER', complexId: '', mosqueId: '' });
  const { dropdowns } = useDropdowns();
  const isComplexRole = form.role === 'COMPLEX_MANAGER';
  const isMosqueRole = ['MOSQUE_SUPERVISOR', 'TEACHER', 'GUARDIAN'].includes(form.role);
  const isStaffRole = !['MOSQUE_SUPERVISOR', 'TEACHER', 'GUARDIAN'].includes(form.role) && form.role !== 'ADMIN';

  const create = useMutation({
    mutationFn: () => api('/api/users', {
      method: 'POST',
      body: {
        username: form.username, name: form.name, password: form.password,
        phone: form.phone || null, email: form.email || null, role: form.role,
        complexId: isComplexRole || (isStaffRole && !isMosqueRole && form.role === 'ADMIN' === false) ? form.complexId || null : null,
        mosqueId: isMosqueRole ? form.mosqueId : null,
      },
    }),
    onSuccess: () => { toast.success('تم إنشاء المستخدم'); onCreated(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>مستخدم جديد</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="u-name">الاسم</Label>
              <Input id="u-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-username">اسم المستخدم (إنجليزي)</Label>
              <Input id="u-username" dir="ltr" className="text-left" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-password">كلمة المرور (8 أحرف على الأقل)</Label>
            <PasswordField id="u-password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} required minLength={8} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="u-phone">الهاتف (اختياري)</Label>
              <Input id="u-phone" dir="ltr" className="text-left" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-email">البريد (اختياري)</Label>
              <Input id="u-email" type="email" dir="ltr" className="text-left" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <SelectField id="u-role" label="الدور" value={form.role}
            onChange={(v) => setForm({ ...form, role: v, complexId: '', mosqueId: '' })}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </SelectField>
          {isComplexRole ? (
            <SelectField id="u-complex" label="المجمع (إلزامي لهذا الدور)" value={form.complexId}
              onChange={(v) => setForm({ ...form, complexId: v })} required>
              <option value="">اختر المجمع</option>
              {dropdowns?.complexes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          ) : null}
          {isMosqueRole ? (
            <SelectField id="u-mosque" label="المسجد (إلزامي لهذا الدور)" value={form.mosqueId}
              onChange={(v) => setForm({ ...form, mosqueId: v })} required>
              <option value="">اختر المسجد</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
            </SelectField>
          ) : null}
          <p className="text-xs text-muted-foreground">حسابات الطلاب تُنشأ من شاشة الطلاب لضمان الربط الصحيح.</p>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={create.isPending}>حفظ</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [key, setKey] = useState<string>('');
  if (user && key !== user.id) { setName(user.name); setPhone(user.phone ?? ''); setEmail(user.email ?? ''); setKey(user.id); }
  const save = useMutation({
    mutationFn: () => api(`/api/users/${user!.id}`, { method: 'PATCH', body: { name, phone: phone || null, email: email || null } }),
    onSuccess: () => { toast.success('تم الحفظ'); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={!!user} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>تعديل بيانات: {user?.username}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="eu-name">الاسم</Label>
            <Input id="eu-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eu-phone">الهاتف</Label>
            <Input id="eu-phone" dir="ltr" className="text-left" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eu-email">البريد</Label>
            <Input id="eu-email" type="email" dir="ltr" className="text-left" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.isPending}>حفظ</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** إدارة تعيينات مستخدم: إضافة دور + نطاق، إلغاء تعيين — البيانات تُشتق من الاستعلام المحدث بعد كل عملية */
function AssignmentsDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const { dropdowns } = useDropdowns();
  const [role, setRole] = useState('MOSQUE_SUPERVISOR');
  const [complexId, setComplexId] = useState('');
  const [mosqueId, setMosqueId] = useState('');
  const isComplexRole = role === 'COMPLEX_MANAGER';
  const isMosqueRole = ['MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT'].includes(role);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] });

  const add = useAction(async () => {
    await api(`/api/users/${user.id}/assignments`, {
      method: 'POST',
      body: { role, complexId: isComplexRole ? complexId : null, mosqueId: isMosqueRole ? mosqueId : null },
    });
    setComplexId(''); setMosqueId('');
    invalidate();
  }, { successMessage: 'تم إضافة التعيين' });

  const remove = useAction(async (a: Assignment) => {
    const ok = await confirm('إلغاء تعيين', `سيتم إلغاء دور «${ROLE_LABELS[a.role]}»${a.mosqueName ? ` على ${a.mosqueName}` : ''} وستُلغى الجلسات المعتمدة عليه.`);
    if (!ok) return CANCELLED;
    await api(`/api/assignments/${a.id}`, { method: 'DELETE' });
    invalidate();
  }, { successMessage: 'تم الإلغاء' });

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>الأدوار والنطاقات — {user.name}</DialogTitle></DialogHeader>
        {element}
        <ul className="space-y-2">
          {user.assignments.length === 0 ? <li className="text-sm text-muted-foreground">لا توجد تعيينات نشطة.</li> : user.assignments.map((a) => (
            <li key={a.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{ROLE_LABELS[a.role]}</span>
                {a.mosqueName ? ` · مسجد: ${a.mosqueName}` : a.complexName ? ` · مجمع: ${a.complexName}` : ' · نطاق عام'}
              </span>
              <Button variant="ghost" size="sm" onClick={() => remove.run(a)} disabled={remove.pending}>إلغاء التعيين</Button>
            </li>
          ))}
        </ul>
        <form className="space-y-3 border-t pt-3" onSubmit={(e) => { e.preventDefault(); add.run(); }}>
          <SelectField id="a-role" label="إضافة دور" value={role}
            onChange={(v) => { setRole(v); setComplexId(''); setMosqueId(''); }}>
            {ASSIGNMENT_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </SelectField>
          {isComplexRole ? (
            <SelectField id="a-complex" label="المجمع" value={complexId} onChange={setComplexId} required>
              <option value="">اختر المجمع</option>
              {dropdowns?.complexes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
          ) : null}
          {isMosqueRole ? (
            <SelectField id="a-mosque" label="المسجد" value={mosqueId} onChange={setMosqueId} required>
              <option value="">اختر المسجد</option>
              {dropdowns?.mosques.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.complex.name}</option>)}
            </SelectField>
          ) : null}
          {role === 'ADMIN' ? <p className="text-xs text-muted-foreground">دور مدير النظام بنطاق عام ولا يُقيّد بمجمع أو مسجد.</p> : null}
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={add.pending}>إضافة التعيين</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
