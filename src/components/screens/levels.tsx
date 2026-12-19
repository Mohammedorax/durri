'use client';

// شاشة المستويات التعليمية
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Column, DataTable, PageHeader, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Pencil, Plus, Archive } from 'lucide-react';
import { useCan } from '@/lib/permissions';

interface LevelRow {
  id: string; name: string; orderIndex: number; description: string | null;
  complexId: string | null; complexName: string | null; studentsCount: number;
}

export function LevelsScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  // المشرف يقرأ المستويات فقط (levels:read) — أزرار الإدارة تظهر لمن يملك levels:manage وإلا 403 لكل ضغطة
  const canManage = useCan('levels:manage');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<LevelRow | null>(null);
  const [creating, setCreating] = useState(false);

  const list = useQuery<{ items: LevelRow[]; total: number }>({
    queryKey: ['levels'],
    queryFn: () => api('/api/levels'),
  });

  const archive = async (r: LevelRow) => {
    const ok = await confirm('إيقاف المستوى', `سيتم إيقاف «${r.name}». لا يمكن الإيقاف إذا كان مرتبطاً بطلاب.`);
    if (!ok) return;
    try {
      await api(`/api/levels/${r.id}/archive`, { method: 'POST' });
      toast.success('تم الإيقاف');
      qc.invalidateQueries({ queryKey: ['levels'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  const rows = (list.data ?? []) as unknown as LevelRow[];

  const columns: Column<LevelRow>[] = [
    { key: 'orderIndex', label: 'الترتيب' },
    { key: 'name', label: 'اسم المستوى', render: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'complexName', label: 'النطاق', render: (r) => r.complexName ?? <span className="text-xs text-brand">عام (كل المجمعات)</span> },
    { key: 'description', label: 'الوصف', render: (r) => r.description ?? '—' },
    { key: 'studentsCount', label: 'الطلاب المرتبطون' },
    {
      key: 'actions', label: 'إجراءات',
      render: (r) => canManage ? (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={`تعديل ${r.name}`}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive(r)} aria-label={`إيقاف ${r.name}`}><Archive className="size-4" /></Button>
        </div>
      ) : null,
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title="المستويات التعليمية" subtitle="خيارات المستويات العامة والخاصة بالمجمعات" />
      <DataTable
        columns={columns}
        rows={rows}
        total={rows.length}
        page={page} pageSize={50} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage="لا توجد مستويات"
        toolbar={
          canManage ? (
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden /> مستوى جديد
            </Button>
          ) : null
        }
      />
      <LevelFormDialog open={creating || !!editing} value={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={() => qc.invalidateQueries({ queryKey: ['levels'] })} />
    </div>
  );
}

function LevelFormDialog({ open, value, onClose, onSaved }: {
  open: boolean;
  value: LevelRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [orderIndex, setOrderIndex] = useState('');
  const [description, setDescription] = useState('');
  const [key, setKey] = useState<string>('');
  if (open && key !== (value?.id ?? 'new')) {
    setName(value?.name ?? ''); setOrderIndex(value?.orderIndex?.toString() ?? ''); setDescription(value?.description ?? '');
    setKey(value?.id ?? 'new');
  }
  const save = useMutation({
    mutationFn: () => value?.id
      ? api(`/api/levels/${value.id}`, { method: 'PATCH', body: { name, orderIndex: orderIndex ? Number(orderIndex) : 0, description: description || null } })
      : api('/api/levels', { method: 'POST', body: { name, orderIndex: orderIndex ? Number(orderIndex) : 0, description: description || null } }),
    onSuccess: () => { toast.success('تم الحفظ'); onSaved(); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'تعديل مستوى' : 'مستوى جديد'}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="l-name">الاسم</Label>
            <Input id="l-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="l-order">ترتيب العرض</Label>
            <Input id="l-order" type="number" min={0} value={orderIndex} onChange={(e) => setOrderIndex(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="l-desc">الوصف</Label>
            <Input id="l-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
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
