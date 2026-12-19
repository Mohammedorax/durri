'use client';

// شاشة الهيكل التنظيمي: تبويب المجمعات + تبويب المساجد
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, SelectField, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLang, tr, uiDir } from '@/lib/i18n';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, Pencil, Plus } from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { useCan } from '@/lib/permissions';

interface Complex { id: string; name: string; code: string; address: string | null; phone: string | null; isActive: boolean; archivedAt: string | null; mosquesCount: number }
interface Mosque { id: string; name: string; complexId: string; complexName: string; address: string | null; isActive: boolean; archivedAt: string | null; halaqatCount: number; studentsCount: number }

const PAGE_SIZE = 20;

export function OrgScreen() {
  const { dir } = useLang();
  const canManage = useCan('complexes:manage');
  const canManageMosques = useCan('mosques:manage');
  const globalScope = useAuthStore((s) => s.session?.scope.scopeType === 'global');

  return (
    <div>
      <PageHeader title={tr("الهيكل التنظيمي")} subtitle={tr("إدارة المجمعات والمساجد المرتبطة بها")} />
      <Tabs dir={dir} defaultValue="mosques">
        <TabsList>
          <TabsTrigger value="mosques">{tr("المساجد")}</TabsTrigger>
          {globalScope ? <TabsTrigger value="complexes">{tr("المجمعات")}</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="mosques">
          <MosquesTab canManage={canManageMosques} />
        </TabsContent>
        <TabsContent value="complexes">
          <ComplexesTab canManage={canManage} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ComplexesTab({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('name');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');
  const [editing, setEditing] = useState<Partial<Complex> | null>(null);

  const list = useQuery({
    queryKey: ['complexes', q, page, sort, order],
    queryFn: () => api<{ items: Complex[]; total: number }>(`/api/complexes?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}&sort=${sort}&order=${order}&archived=1`),
  });

  const save = useMutation({
    mutationFn: (input: { name: string; code: string; address: string; phone: string } & { id?: string }) =>
      input.id ? api(`/api/complexes/${input.id}`, { method: 'PATCH', body: input }) : api('/api/complexes', { method: 'POST', body: input }),
    onSuccess: () => { toast.success(tr('تم حفظ المجمع')); setEditing(null); qc.invalidateQueries({ queryKey: ['complexes'] }); qc.invalidateQueries({ queryKey: ['dropdowns'] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = async (row: Complex, target: boolean) => {
    const ok = await confirm(target ? tr('أرشفة المجمع') : tr('استرجاع المجمع'),
      target ? tr("سيتم أرشفة «{v0}» — السجل يبقى في قاعدة البيانات ويمكن استرجاعه لاحقاً. لا يمكن الأرشفة قبل أرشفة مساجده.", { v0: row.name }) : tr("سيتم استرجاع «{v0}».", { v0: row.name }));
    if (!ok) return;
    try {
      await api(`/api/complexes/${row.id}/archive`, { method: 'POST', body: { archive: target } });
      toast.success(target ? tr('تمت الأرشفة') : tr('تم الاسترجاع'));
      qc.invalidateQueries({ queryKey: ['complexes'] });
      // اسم المجمع يظهر في قوائم الاختيار (المساجد والمعلمون والطلاب) — بطّل الكاش المشترك
      qc.invalidateQueries({ queryKey: ['dropdowns'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<Complex>[] = [
    { key: 'name', label: tr('اسم المجمع'), sortable: true },
    { key: 'code', label: tr('الرمز'), sortable: true, className: 'font-mono' },
    { key: 'mosquesCount', label: tr('المساجد') },
    { key: 'phone', label: tr('الهاتف') },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.archivedAt ? <span className="text-xs text-muted-foreground">{tr("مؤرشف")}</span> : r.isActive ? <span className="text-xs text-brand dark:text-brand-soft">{tr("نشط")}</span> : <span className="text-xs text-warn-ink">{tr("موقوف")}</span>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => (
        <div className="flex gap-1">
          {canManage && !r.archivedAt ? (
            <>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}>
                <Pencil className="size-4" />
              </Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, true)} aria-label={tr("أرشفة {v0}", { v0: r.name })}>
                <Archive className="size-4" />
              </Button>
            </>
          ) : canManage && r.archivedAt ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, false)} aria-label={tr("استرجاع {v0}", { v0: r.name })}>
              <ArchiveRestore className="size-4" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        sort={sort} order={order} onSort={(k) => { setSort(k); setOrder(order === 'asc' ? 'desc' : 'asc'); }}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد مجمعات — أضف أول مجمع")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث بالاسم أو الرمز")} />
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setEditing({})}>
                <Plus className="size-4" aria-hidden />{' '}{tr("مجمع جديد")}</Button>
            ) : null}
          </div>
        }
      />
      <ComplexDialog open={!!editing} value={editing} busy={save.isPending}
        onClose={() => setEditing(null)}
        onSubmit={(v) => save.mutate({ ...v, id: editing?.id })} />
    </div>
  );
}

function ComplexDialog({ open, value, onClose, onSubmit, busy }: {
  open: boolean;
  value: Partial<Complex> | null;
  onClose: () => void;
  onSubmit: (v: { name: string; code: string; address: string; phone: string }) => void;
  busy: boolean;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [key, setKey] = useState<string>('');
  // إعادة تهيئة الحقول عند فتح الحوار
  if (open && key !== (value?.id ?? 'new')) {
    setName(value?.name ?? ''); setCode(value?.code ?? ''); setAddress(value?.address ?? ''); setPhone(value?.phone ?? '');
    setKey(value?.id ?? 'new');
  }
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{value?.id ? tr('تعديل مجمع') : tr('مجمع جديد')}</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ name, code, address, phone }); }}>
          <div className="space-y-1.5">
            <Label htmlFor="c-name">{tr("اسم المجمع")}</Label>
            <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-code">{tr("الرمز")}</Label>
            <Input id="c-code" value={code} onChange={(e) => setCode(e.target.value)} required dir="ltr" className="text-left" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-address">{tr("العنوان (اختياري)")}</Label>
            <Textarea id="c-address" value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-phone">{tr("الهاتف (اختياري)")}</Label>
            <Input id="c-phone" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" className="text-left" />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={busy}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MosquesTab({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<(Partial<Mosque> & { complexId?: string }) | null>(null);

  const complexes = useQuery({
    queryKey: ['dropdowns'],
    queryFn: () => api<{ complexes: { id: string; name: string }[]; mosques: unknown[]; levels: unknown[]; halaqat: unknown[] }>('/api/dropdowns'),
  });

  const list = useQuery({
    queryKey: ['mosques', q, page],
    queryFn: () => api<{ items: Mosque[]; total: number }>(`/api/mosques?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}&archived=1`),
  });

  const save = useMutation({
    mutationFn: (input: { complexId: string; name: string; address: string } & { id?: string }) =>
      input.id ? api(`/api/mosques/${input.id}`, { method: 'PATCH', body: input }) : api('/api/mosques', { method: 'POST', body: input }),
    onSuccess: () => { toast.success(tr('تم حفظ المسجد')); setEditing(null); qc.invalidateQueries({ queryKey: ['mosques'] }); qc.invalidateQueries({ queryKey: ['dropdowns'] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = async (row: Mosque, target: boolean) => {
    const ok = await confirm(target ? tr('أرشفة المسجد') : tr('استرجاع المسجد'),
      target ? tr("سيتم أرشفة «{v0}» — لا يمكن الأرشفة إذا كانت به حلقات أو طلاب نشطون.", { v0: row.name }) : tr("سيتم استرجاع «{v0}».", { v0: row.name }));
    if (!ok) return;
    try {
      await api(`/api/mosques/${row.id}/archive`, { method: 'POST', body: { archive: target } });
      toast.success(target ? tr('تمت الأرشفة') : tr('تم الاسترجاع'));
      qc.invalidateQueries({ queryKey: ['mosques'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const columns: Column<Mosque>[] = [
    { key: 'name', label: tr('اسم المسجد'), sortable: true },
    { key: 'complexName', label: tr('المجمع') },
    { key: 'halaqatCount', label: tr('الحلقات') },
    { key: 'studentsCount', label: tr('الطلاب') },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.archivedAt ? <span className="text-xs text-muted-foreground">{tr("مؤرشف")}</span> : r.isActive ? <span className="text-xs text-brand dark:text-brand-soft">{tr("نشط")}</span> : <span className="text-xs text-warn-ink">{tr("موقوف")}</span>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => canManage && !r.archivedAt ? (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={tr("تعديل {v0}", { v0: r.name })}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, true)} aria-label={tr("أرشفة {v0}", { v0: r.name })}><Archive className="size-4" /></Button>
        </div>
      ) : r.archivedAt && canManage ? (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r, false)} aria-label={tr("استرجاع {v0}", { v0: r.name })}><ArchiveRestore className="size-4" /></Button>
      ) : null,
    },
  ];

  return (
    <div>
      {element}
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("لا توجد مساجد — أضف أول مسجد")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث باسم المسجد")} />
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setEditing({})}>
                <Plus className="size-4" aria-hidden />{' '}{tr("مسجد جديد")}</Button>
            ) : null}
          </div>
        }
      />
      <MosqueDialog open={!!editing} value={editing} complexes={complexes.data?.complexes ?? []} busy={save.isPending}
        onClose={() => setEditing(null)}
        onSubmit={(v) => save.mutate({ ...v, id: editing?.id })} />
    </div>
  );
}

function MosqueDialog({ open, value, complexes, onClose, onSubmit, busy }: {
  open: boolean;
  value: (Partial<Mosque> & { complexId?: string }) | null;
  complexes: { id: string; name: string }[];
  onClose: () => void;
  onSubmit: (v: { complexId: string; name: string; address: string }) => void;
  busy: boolean;
}) {
  const [complexId, setComplexId] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [key, setKey] = useState<string>('');
  if (open && key !== (value?.id ?? 'new')) {
    setComplexId(value?.complexId ?? ''); setName(value?.name ?? ''); setAddress(value?.address ?? '');
    setKey(value?.id ?? 'new');
  }
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value?.id ? tr('تعديل مسجد') : tr('مسجد جديد')}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ complexId, name, address }); }}>
          <SelectField id="m-complex" label={tr("المجمع")} value={complexId} onChange={setComplexId} required>
            <option value="">{tr("اختر المجمع")}</option>
            {complexes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <div className="space-y-1.5">
            <Label htmlFor="m-name">{tr("اسم المسجد")}</Label>
            <Input id="m-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-address">{tr("العنوان (اختياري)")}</Label>
            <Textarea id="m-address" value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={busy || !complexId}>{tr("حفظ")}</Button>
            <Button type="button" variant="outline" onClick={onClose}>{tr("إلغاء")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
