'use client';

// شاشة الأنشطة والمسابقات والفعاليات + المشاركون والنتائج
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, SelectField, ColorDot, StatusBadge, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, useUrlState, CANCELLED } from '@/lib/hooks';
import { fromLocalInput, toLocalInput } from '@/lib/dates';
import { hasPermission } from '@/lib/permissions';
import { useAuthStore } from '@/lib/store';
import { useDropdowns } from '@/lib/use-dropdowns';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import { ACTIVITY_STATUS_LABELS, ACTIVITY_TYPE_LABELS, dateTimeAr, ENTITY_COLORS } from '@/lib/format';

interface ActivityRow {
  id: string; title: string; description: string | null; color: string | null; type: string; status: string;
  startsAt: string; endsAt: string | null; complexName: string; mosqueName: string | null;
  participantsCount: number; archivedAt: string | null;
  complexId: string; mosqueId: string | null;
}

interface ParticipantRow {
  id: string; studentId: string; studentName: string; studentCode?: string | null;
  score: number | null; rank: number | null; notes: string | null;
}

const PAGE_SIZE = 20;

const STATUS_VARIANT: Record<string, 'success' | 'warn' | 'danger' | 'muted'> = {
  ONGOING: 'success', PLANNED: 'warn', COMPLETED: 'muted', CANCELLED: 'danger',
};

export function ActivitiesScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const session = useAuthStore((s) => s.session);
  // بوابة الصلاحية: أزرار الإنشاء/التعديل/النتائج تظهر فقط لمن يملك activities:manage
  const canManage = hasPermission(session?.permissions, 'activities:manage');
  const { dropdowns } = useDropdowns();
  const [url, setUrl] = useUrlState({ q: '', page: '1', type: '', mosqueId: '', sort: 'startsAt', order: 'desc' });
  const q = url.q;
  const page = Math.max(1, Number(url.page) || 1);
  // الفرز في الرابط: الموعد افتراضياً (الأحدث أولاً) كما كان سلوك الخادم
  const sort = url.sort || 'startsAt';
  const order = url.order === 'asc' ? 'asc' : 'desc';
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ActivityRow | null>(null);
  const [participants, setParticipants] = useState<ActivityRow | null>(null);

  const list = useQuery({
    queryKey: ['activities', q, page, url.type, url.mosqueId, sort, order],
    queryFn: () => api<{ items: ActivityRow[]; total: number }>(
      `/api/activities${qs({ q, page, pageSize: PAGE_SIZE, type: url.type, mosqueId: url.mosqueId, sort, order, archived: true })}`),
    // الصفحة السابقة تبقى ظاهرة أثناء جلب التالية: لا وميض جدول فارغ عند كل تنقل
    placeholderData: keepPreviousData,
  });

  const archive = useAction(async (r: ActivityRow, target: boolean) => {
    const ok = await confirm(target ? 'أرشفة النشاط' : 'استرجاع النشاط',
      target ? `أرشفة «${r.title}»؟ تبقى نتائج المشاركين محفوظة.` : `استرجاع «${r.title}»؟`,
      target, target ? 'أرشفة' : 'استرجاع');
    if (!ok) return CANCELLED;
    await api(`/api/activities/${r.id}/manage`, { method: 'POST', body: { archive: target } });
    qc.invalidateQueries({ queryKey: ['activities'] });
  }, { successMessage: null });

  const columns: Column<ActivityRow>[] = [
    { key: 'title', label: 'العنوان', sortable: true, render: (r) => <span className="inline-flex items-center gap-2 font-medium"><ColorDot color={r.color} />{r.title}</span> },
    { key: 'type', label: 'النوع', render: (r) => ACTIVITY_TYPE_LABELS[r.type] ?? r.type },
    { key: 'startsAt', label: 'الموعد', sortable: true, render: (r) => dateTimeAr(r.startsAt) },
    { key: 'mosqueName', label: 'النطاق', render: (r) => r.mosqueName ?? `${r.complexName} (المجمع)` },
    { key: 'participantsCount', label: 'المشاركون', className: 'tabular-nums' },
    {
      key: 'status', label: 'الحالة',
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <StatusBadge variant={STATUS_VARIANT[r.status] ?? 'muted'}>{ACTIVITY_STATUS_LABELS[r.status] ?? r.status}</StatusBadge>
          {r.archivedAt ? <span className="text-xs text-muted-foreground">مؤرشف</span> : null}
        </span>
      ),
    },
    {
      key: 'actions', label: 'إجراءات',
      render: (r) => !r.archivedAt ? (
        <div className="flex gap-1">
          {canManage ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setParticipants(r)}><Trophy className="size-4" aria-hidden /> النتائج</Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)} aria-label={`تعديل ${r.title}`}><Pencil className="size-4" /></Button>
              <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive.run(r, true)} aria-label={`أرشفة ${r.title}`}><Archive className="size-4" /></Button>
            </>
          ) : null}
        </div>
      ) : canManage ? (
        <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => archive.run(r, false)} aria-label={`استرجاع ${r.title}`}><ArchiveRestore className="size-4" /></Button>
      ) : null,
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title="الأنشطة والمسابقات" subtitle="الفعاليات والمسابقات ونتائج المشاركين" />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={(p) => setUrl({ page: String(p) })}
        sort={sort} order={order} onSort={(k) => setUrl({ sort: k, order: order === 'asc' ? 'desc' : 'asc', page: '1' })}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={url.mosqueId || url.type || q ? 'لا توجد أنشطة مطابقة للفلتر' : 'لا توجد أنشطة بعد' + (canManage ? ' — ابدأ بـ«نشاط جديد»' : '')}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => setUrl({ q: v, page: '1' })} placeholder="بحث بالعنوان" />
            <select value={url.type} onChange={(e) => setUrl({ type: e.target.value, page: '1' })}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label="تصفية بالنوع">
              <option value="">كل الأنواع</option>
              {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {dropdowns && dropdowns.mosques.length > 1 ? (
              <select value={url.mosqueId} onChange={(e) => setUrl({ mosqueId: e.target.value, page: '1' })}
                className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label="تصفية بالمسجد">
                <option value="">كل المساجد والمجمعات</option>
                {dropdowns.mosques.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            ) : null}
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden /> نشاط جديد
              </Button>
            ) : null}
          </div>
        }
      />
      <ActivityFormDialog open={creating || !!editing} value={editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={() => qc.invalidateQueries({ queryKey: ['activities'] })} />
      {participants ? <ParticipantsDialog activity={participants} onClose={() => setParticipants(null)} /> : null}
    </div>
  );
}

function ActivityFormDialog({ open, value, onClose, onSaved }: {
  open: boolean;
  value: ActivityRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const session = useAuthStore((s) => s.session);
  const { dropdowns } = useDropdowns();
  const scopeType = session?.scope.scopeType ?? 'mosque';
  const fixedMosqueId = scopeType === 'mosque' ? (session?.scope.mosqueId ?? '') : '';
  const [title, setTitle] = useState('');
  const [type, setType] = useState('ACTIVITY');
  const [status, setStatus] = useState('PLANNED');
  const [color, setColor] = useState('');
  const [complexId, setComplexId] = useState('');
  const [mosqueId, setMosqueId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [description, setDescription] = useState('');
  const [key, setKey] = useState<string | null>(null);
  if (open && key !== (value?.id ?? 'new')) {
    setTitle(value?.title ?? ''); setType(value?.type ?? 'ACTIVITY'); setStatus(value?.status ?? 'PLANNED');
    setColor(value?.color ?? '');
    setComplexId(value?.complexId ?? '');
    setMosqueId(fixedMosqueId || value?.mosqueId || '');
    // توقيت المتصفح لا UTC: slice(0,16) كانت تعرض ساعة الخادم فتُحفظ كل تعديلة بمنطقة زمنية منزاحة
    setStartsAt(toLocalInput(value?.startsAt)); setEndsAt(toLocalInput(value?.endsAt));
    setDescription(value?.description ?? '');
    setKey(value?.id ?? 'new');
  }

  const mosques = (dropdowns?.mosques ?? []).filter((m) => scopeType !== 'complex' || m.complexId === session?.scope.complexId)
    .filter((m) => !complexId || m.complexId === complexId);

  // المدير العام يلزمه مجمع (الخادم يرفض النشاط بلا مجمع بعد الآن)؛ ونطاق المسجد ثابت
  const missingComplex = scopeType === 'global' && !mosqueId && !complexId;
  const startsIso = fromLocalInput(startsAt);
  const endsIso = endsAt ? fromLocalInput(endsAt) : '';

  const save = useAction(async () => {
    if (endsIso && startsIso && endsIso < startsIso) {
      toast.error('وقت النهاية قبل وقت البداية', { description: 'صحّح الموعد ثم أعد الحفظ.' });
      return CANCELLED;
    }
    const body = {
      title, type, status, color: color || null,
      // لحظة ISO بمنطقة صريحة: الخادم يقبل وقتاً كاملاً فقط، وقيمة datetime-local بلا منطقة كانت تُرفض
      startsAt: startsIso, endsAt: endsIso || null,
      description: description || null,
      ...(mosqueId ? { mosqueId } : {}),
      // المجمع يُرسل عند الإنشاء على مستوى مجمع فقط (التعديل لا ينقل النشاط بين المجمعات)
      ...(!value && !mosqueId ? { complexId } : {}),
    };
    await (value?.id
      ? api(`/api/activities/${value.id}`, { method: 'PATCH', body })
      : api('/api/activities', { method: 'POST', body }));
  }, {
    successMessage: 'تم الحفظ',
    onSuccess: () => { onSaved(); onClose(); },
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'تعديل نشاط' : 'نشاط جديد'}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!missingComplex) save.run(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="a-title">العنوان</Label>
            <Input id="a-title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} maxLength={150} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="a-type" label="النوع" value={type} onChange={setType}>
              {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectField>
            <SelectField id="a-status" label="الحالة" value={status} onChange={setStatus}>
              {Object.entries(ACTIVITY_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </SelectField>
          </div>

          {/* نطاق النشاط حسب نطاق الجلسة: مسجد ثابت لمشرف المسجد، مجمع+مسجد اختياري لمديره، ومجمع إلزامي للمدير العام */}
          {scopeType === 'mosque' ? (
            <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
              <span className="text-muted-foreground">المسجد: </span>
              {(dropdowns?.mosques ?? []).find((m) => m.id === fixedMosqueId)?.name ?? 'مسجدك'}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {scopeType === 'global' ? (
                <SelectField id="a-complex" label="المجمع" value={complexId} onChange={(v) => { setComplexId(v); setMosqueId(''); }} required>
                  <option value="">اختر المجمع</option>
                  {(dropdowns?.complexes ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </SelectField>
              ) : null}
              <SelectField id="a-mosque" label="المسجد (اختياري)" value={mosqueId} onChange={setMosqueId} disabled={scopeType === 'global' && !complexId}>
                <option value="">على مستوى المجمع — كل المساجد</option>
                {mosques.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </SelectField>
            </div>
          )}

          <SelectField id="a-color" label="اللون المميز" value={color} onChange={setColor}>
            <option value="">بلا لون</option>
            {ENTITY_COLORS.map((c) => <option key={c.hex} value={c.hex}>{c.label}</option>)}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="a-starts">البداية</Label>
              <Input id="a-starts" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a-ends">النهاية (اختياري)</Label>
              <Input id="a-ends" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)}
                min={startsAt || undefined} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-desc">الوصف</Label>
            <textarea id="a-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending || missingComplex}>حفظ</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Entry = { score: string; rank: string; notes: string };

function ParticipantsDialog({ activity, onClose }: { activity: ActivityRow; onClose: () => void }) {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [key, setKey] = useState<string | null>(null);

  const current = useQuery<ParticipantRow[]>({
    queryKey: ['activity-participants', activity.id],
    queryFn: () => api(`/api/activities/${activity.id}/manage`),
  });

  // تُهيَّأ من الخادم مرة واحدة بعد التحميل: التعديل يُبنى على القائمة الكاملة
  // (إرسال القائمة الجزئية كان يمسح كل من لم يُعدَّل — الخادم يحذف من لم يُذكر)
  if (current.data && key !== activity.id) {
    const e: Record<string, Entry> = {};
    const n: Record<string, string> = {};
    for (const p of current.data) {
      e[p.studentId] = { score: p.score == null ? '' : String(p.score), rank: p.rank == null ? '' : String(p.rank), notes: p.notes ?? '' };
      n[p.studentId] = p.studentName;
    }
    setEntries(e);
    setNames(n);
    setKey(activity.id);
  }

  const setField = (sid: string, field: keyof Entry, v: string) =>
    setEntries((prev) => ({ ...prev, [sid]: { ...(prev[sid] ?? { score: '', rank: '', notes: '' }), [field]: v } }));
  const remove = (sid: string) =>
    setEntries((prev) => { const next = { ...prev }; delete next[sid]; return next; });

  const save = useAction(async () => {
    const list = Object.entries(entries).map(([studentId, e]) => ({
      studentId,
      score: e.score === '' ? null : Number(e.score),
      rank: e.rank === '' ? null : Number(e.rank),
      notes: e.notes || null,
    }));
    if (list.some((x) => (x.score !== null && Number.isNaN(x.score)) || (x.rank !== null && Number.isNaN(x.rank)))) {
      toast.error('النقاط والمركز يجب أن يكونا رقمين');
      return CANCELLED;
    }
    await api(`/api/activities/${activity.id}/manage`, { method: 'PUT', body: { entries: list } });
    qc.invalidateQueries({ queryKey: ['activity-participants'] });
    qc.invalidateQueries({ queryKey: ['activities'] });
  }, { successMessage: 'تم حفظ المشاركين والنتائج' });

  const clearAll = useAction(async () => {
    const ok = await confirm('إفراغ المشاركين', `حذف كل مشاركي «${activity.title}» ونتائجهم نهائياً؟ لا يمكن التراجع.`, true, 'حذف الكل');
    if (!ok) return CANCELLED;
    await api(`/api/activities/${activity.id}/manage`, { method: 'PUT', body: { entries: [], clear: true } });
    setEntries({}); setNames({});
    qc.invalidateQueries({ queryKey: ['activities'] });
  }, { successMessage: 'تم حذف كل المشاركين' });

  const rows = Object.entries(entries);

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-xl max-h-[90vh] overflow-y-auto">
        {element}
        <DialogHeader><DialogTitle>المشاركون — {activity.title}</DialogTitle></DialogHeader>
        {current.isLoading ? <p className="text-sm text-muted-foreground">جارٍ التحميل…</p> : null}
        {current.error ? <p className="text-sm text-destructive">{(current.error as Error).message}</p> : null}
        <ul className="space-y-2">
          {rows.map(([sid, e]) => (
            <li key={sid} className="rounded border px-3 py-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{names[sid] ?? sid}</p>
                <Button variant="ghost" size="icon" className="size-9 p-1 text-muted-foreground hover:text-destructive" onClick={() => remove(sid)}
                  aria-label={`إزالة ${names[sid] ?? ''} من المشاركين`}><Trash2 className="size-4" aria-hidden /></Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input placeholder="النقاط" type="number" aria-label={`نقاط ${names[sid] ?? ''}`} value={e.score}
                  onChange={(ev) => setField(sid, 'score', ev.target.value)} />
                <Input placeholder="المركز" type="number" min={1} max={9999} aria-label={`مركز ${names[sid] ?? ''}`} value={e.rank}
                  onChange={(ev) => setField(sid, 'rank', ev.target.value)} />
                <Input placeholder="ملاحظات" maxLength={300} aria-label={`ملاحظات ${names[sid] ?? ''}`} value={e.notes}
                  onChange={(ev) => setField(sid, 'notes', ev.target.value)} />
              </div>
            </li>
          ))}
          {rows.length === 0 && !current.isLoading ? <li className="text-sm text-muted-foreground">لا مشاركون بعد — أضف طالباً من الأسفل ثم احفظ.</li> : null}
        </ul>
        <div className="border-t pt-3">
          <StudentPicker id="add-participant" label="إضافة مشارك" value="" excludeIds={rows.map(([sid]) => sid)} mosqueId={activity.mosqueId ?? undefined}
            onChange={(id, s) => {
              if (!id || !s) return;
              setNames((n) => ({ ...n, [id]: s.name }));
              setEntries((prev) => ({ ...prev, [id]: { score: '', rank: '', notes: '' } }));
            }} />
        </div>
        <DialogFooter className="flex-row justify-start gap-2">
          <Button className="bg-brand hover:bg-brand-strong" onClick={() => save.run()} disabled={save.pending || current.isLoading || rows.length === 0}>حفظ النتائج</Button>
          <Button variant="outline" className="text-destructive" onClick={() => clearAll.run()} disabled={clearAll.pending || rows.length === 0}>حذف الكل</Button>
          <Button variant="outline" onClick={onClose}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
