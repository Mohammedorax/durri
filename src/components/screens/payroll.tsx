'use client';

// شاشة الرواتب: ملخص شهري لرواتب المعلمين مع اعتماد الصرف
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAction, CANCELLED } from '@/lib/hooks';
import { Column, DataTable, PageHeader, SearchBar, SelectField, StatCard, StatusBadge, useConfirm } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BadgeCheck, CircleDollarSign, Plus, RotateCcw, Wallet } from 'lucide-react';
import { dateTimeAr, moneyAr, monthLabelAr, PAYROLL_STATUS_LABELS } from '@/lib/format';
import { useCan } from '@/lib/permissions';

interface PayrollRow {
  id: string; year: number; month: number;
  teacherId: string; teacherName: string; employeeNo: string | null;
  baseAmount: number; bonus: number; deduction: number; net: number;
  status: 'PENDING' | 'PAID'; paidAt: string | null; paidMethod: string | null; note: string | null;
}

interface PayrollResponse {
  items: PayrollRow[]; total: number; page: number; pageSize: number;
  summary: { count: number; expected: number; paid: number; paidCount: number };
}

interface TeacherOption { id: string; name: string; employeeNo: string | null }

const PAGE_SIZE = 20;
const now = new Date();

export function PayrollScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const canManage = useCan('payroll:manage');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PayrollRow | null>(null);
  const [paying, setPaying] = useState<PayrollRow | null>(null);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['payroll'] });

  const list = useQuery({
    queryKey: ['payroll', year, month, q, page],
    queryFn: () => api<PayrollResponse>(`/api/payroll?year=${year}&month=${month}&q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}`),
  });

  const revert = useAction(async (r: PayrollRow) => {
    const ok = await confirm('إرجاع سطر الراتب', `سيعود راتب «${r.teacherName}» لشهر ${monthLabelAr(r.year, r.month)} إلى حالة «مستحق» ويمكن تعديله.`);
    if (!ok) return CANCELLED;
    await api(`/api/payroll/${r.id}`, { method: 'PATCH', body: { status: 'PENDING' } });
    invalidate();
  }, { successMessage: 'أُرجع السطر إلى «مستحق»' });

  const columns: Column<PayrollRow>[] = [
    { key: 'teacher', label: 'المعلم', render: (r) => <span className="font-medium">{r.teacherName}{r.employeeNo ? <span className="font-mono text-xs text-muted-foreground" dir="ltr"> · {r.employeeNo}</span> : null}</span> },
    { key: 'baseAmount', label: 'الأساسي', render: (r) => moneyAr(r.baseAmount) },
    { key: 'bonus', label: 'المكافأة', render: (r) => r.bonus ? <span className="text-brand">{moneyAr(r.bonus)}</span> : '—' },
    { key: 'deduction', label: 'الخصم', render: (r) => r.deduction ? <span className="text-destructive">{moneyAr(r.deduction)}</span> : '—' },
    { key: 'net', label: 'الصافي', render: (r) => <b>{moneyAr(r.net)}</b> },
    {
      key: 'status', label: 'الحالة',
      render: (r) => r.status === 'PAID'
        ? <StatusBadge variant="success">{PAYROLL_STATUS_LABELS.PAID}</StatusBadge>
        : <StatusBadge variant="warn">{PAYROLL_STATUS_LABELS.PENDING}</StatusBadge>,
    },
    { key: 'paidAt', label: 'تاريخ الصرف', render: (r) => <span className="text-xs">{r.paidAt ? `${dateTimeAr(r.paidAt)}${r.paidMethod ? ` · ${r.paidMethod}` : ''}` : '—'}</span> },
    {
      key: 'actions', label: 'إجراءات',
      render: (r) => !canManage ? null : (
        <div className="flex gap-1">
          {r.status === 'PENDING' ? (
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setPaying(r)}
              aria-label={`صرف راتب ${r.teacherName}`}><BadgeCheck className="size-4" aria-hidden /> صرف</Button>
          ) : (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => revert.run(r)} disabled={revert.pending}
              aria-label={`إرجاع راتب ${r.teacherName}`}><RotateCcw className="size-4" /></Button>
          )}
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => setEditing(r)}
            aria-label={`تعديل راتب ${r.teacherName}`}><Wallet className="size-4" /></Button>
        </div>
      ),
    },
  ];

  const s = list.data?.summary;
  return (
    <div>
      {element}
      <PageHeader title="رواتب المعلمين" subtitle={`مسير شهر ${monthLabelAr(year, month)} داخل نطاقك`} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="إجمالي المستحق" value={moneyAr(s?.expected ?? 0)} hint={`${s?.count ?? 0} سطر`} />
        <StatCard label="المصروف" value={moneyAr(s?.paid ?? 0)} hint={`${s?.paidCount ?? 0} سطر معتمد`} />
        <StatCard label="المتبقي" value={moneyAr(Math.max(0, (s?.expected ?? 0) - (s?.paid ?? 0)))} />
        <StatCard label="الشهر" value={monthLabelAr(year, month)} />
      </div>
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage="لا توجد سطور رواتب لهذا الشهر — أضف أول سطر بزر «سطر راتب»"
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="بحث باسم المعلم" />
            <select value={String(year)} onChange={(e) => { setYear(Number(e.target.value)); setPage(1); }} aria-label="السنة"
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              {Array.from({ length: 7 }, (_, i) => now.getFullYear() - 3 + i).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={String(month)} onChange={(e) => { setMonth(Number(e.target.value)); setPage(1); }} aria-label="الشهر"
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{monthLabelAr(year, m)}</option>)}
            </select>
            {canManage ? (
              <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden /> سطر راتب
              </Button>
            ) : null}
          </div>
        }
      />
      <PayrollFormDialog
        open={creating || !!editing} row={editing}
        knownRows={list.data?.items ?? []}
        defaultYear={year} defaultMonth={month}
        onClose={() => { setCreating(false); setEditing(null); }}
        onSaved={invalidate} />
      <PayDialog row={paying} onClose={() => setPaying(null)} onSaved={invalidate} />
    </div>
  );
}

function PayrollFormDialog({ open, row, knownRows, defaultYear, defaultMonth, onClose, onSaved }: {
  open: boolean; row: PayrollRow | null; knownRows: PayrollRow[]; defaultYear: number; defaultMonth: number;
  onClose: () => void; onSaved: () => void;
}) {
  const { confirm, element } = useConfirm();
  const [teacherId, setTeacherId] = useState('');
  const [year, setYear] = useState(String(defaultYear));
  const [month, setMonth] = useState(String(defaultMonth));
  const [base, setBase] = useState('');
  const [bonus, setBonus] = useState('0');
  const [deduction, setDeduction] = useState('0');
  const [note, setNote] = useState('');
  const [key, setKey] = useState('');
  if (open && key !== (row?.id ?? 'new')) {
    setKey(row?.id ?? 'new');
    setTeacherId(''); setNote('');
    setYear(String(row?.year ?? defaultYear)); setMonth(String(row?.month ?? defaultMonth));
    setBase(String(row?.baseAmount ?? '')); setBonus(String(row?.bonus ?? 0)); setDeduction(String(row?.deduction ?? 0));
  }
  const teachers = useQuery({
    queryKey: ['teachers-options'],
    queryFn: () => api<{ items: TeacherOption[] }>('/api/teachers?pageSize=100'),
    enabled: open,
  });

  // سطر «مستحق» موجود لنفس المعلم/الشهر: التعديل الحالي نفسه، أو مسودة مرئية للإنشاء داخل نطاق الشهر المعروض
  const target = row
    ?? (teacherId
      ? knownRows.find((d) => d.teacherId === teacherId && d.year === Number(year) && d.month === Number(month) && d.status === 'PENDING') ?? null
      : null);
  const amountsChanged = target
    ? Number(base) !== target.baseAmount || (Number(bonus) || 0) !== target.bonus || (Number(deduction) || 0) !== target.deduction
    : false;

  const save = useAction(async () => {
    if (target && amountsChanged) {
      const ok = await confirm('تحديث مسودة موجودة',
        `يوجد سطر «مستحق» للمعلم «${target.teacherName}» لشهر ${monthLabelAr(Number(year), Number(month))} بالقيم الحالية — ستُحدَّث مسودة موجودة بالقيم الجديدة.`,
        true, 'تحديث المسودة');
      if (!ok) return CANCELLED;
    }
    await api('/api/payroll', {
      method: 'POST',
      body: {
        teacherId: row?.teacherId ?? teacherId, year: Number(year), month: Number(month),
        baseAmount: Number(base), bonus: Number(bonus) || 0, deduction: Number(deduction) || 0,
        note: note || null,
      },
    });
    // مسح الملاحظة ومفتاح التهيئة: فتح الحوار من جديد يبدأ بياناته من الصفر
    setNote(''); setKey('');
    onSaved();
    onClose();
  }, { successMessage: 'تم حفظ سطر الراتب' });

  const nums = [Number(base), Number(bonus) || 0, Number(deduction) || 0];
  const valid = row ? nums.every((n) => Number.isFinite(n)) : (teacherId && Number(base) >= 0 && Number.isFinite(Number(base)));
  // سطر معتمد الصرف: مبالغه مقفلة حتى الإرجاع إلى «مستحق»
  const paid = row?.status === 'PAID';
  const amountHint = 'أرجعه إلى مستحق أولاً قبل تعديل المبالغ';

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{row ? `تعديل راتب: ${row.teacherName}` : 'سطر راتب جديد'}</DialogTitle></DialogHeader>
        {element}
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
          {!row ? (
            <SelectField id="pr-teacher" label="المعلم" value={teacherId} onChange={setTeacherId} required>
              <option value="">اختر المعلم</option>
              {teachers.data?.items.map((t) => <option key={t.id} value={t.id}>{t.name}{t.employeeNo ? ` — ${t.employeeNo}` : ''}</option>)}
            </SelectField>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <SelectField id="pr-f-year" label="السنة" value={year} onChange={setYear} required disabled={!!row}>
              {Array.from({ length: 7 }, (_, i) => now.getFullYear() - 3 + i).map((y) => <option key={y} value={y}>{y}</option>)}
            </SelectField>
            <SelectField id="pr-f-month" label="الشهر" value={month} onChange={setMonth} required disabled={!!row}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{monthLabelAr(Number(year), m)}</option>)}
            </SelectField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pr-base">الأساسي (ريال)</Label>
              <Input id="pr-base" type="number" min={0} step={1} dir="ltr" className="text-left" value={base}
                onChange={(e) => setBase(e.target.value)} required disabled={paid} title={paid ? amountHint : undefined} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-bonus">المكافأة</Label>
              <Input id="pr-bonus" type="number" min={0} step={1} dir="ltr" className="text-left" value={bonus}
                onChange={(e) => setBonus(e.target.value)} disabled={paid} title={paid ? amountHint : undefined} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-deduction">الخصم</Label>
              <Input id="pr-deduction" type="number" min={0} step={1} dir="ltr" className="text-left" value={deduction}
                onChange={(e) => setDeduction(e.target.value)} disabled={paid} title={paid ? amountHint : undefined} />
            </div>
          </div>
          {paid ? <p className="text-xs font-medium text-warn-ink">{amountHint}.</p> : null}
          <div className="space-y-1.5">
            <Label htmlFor="pr-note">ملاحظة</Label>
            <Input id="pr-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختياري" />
          </div>
          <DialogFooter className="flex-row justify-start gap-2">
            <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={save.pending || !valid || paid}>حفظ</Button>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ row, onClose, onSaved }: { row: PayrollRow | null; onClose: () => void; onSaved: () => void }) {
  const [method, setMethod] = useState('');
  const [key, setKey] = useState('');
  if (row && key !== row.id) { setKey(row.id); setMethod(''); }
  const pay = useAction(async () => {
    if (!row) return CANCELLED;
    await api(`/api/payroll/${row.id}/pay`, { method: 'POST', body: { paidMethod: method || null } });
    onSaved();
    onClose();
  }, { successMessage: 'تم اعتماد الصرف' });
  return (
    <Dialog open={!!row} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>اعتماد صرف الراتب</DialogTitle></DialogHeader>
        {row ? (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); pay.run(); }}>
            <p className="text-sm text-muted-foreground">صافي راتب «{row.teacherName}» لشهر {monthLabelAr(row.year, row.month)}: <b className="text-foreground">{moneyAr(row.net)}</b></p>
            <SelectField id="pr-method" label="وسيلة الدفع" value={method} onChange={setMethod}>
              <option value="">بدون تحديد</option>
              <option value="نقدي">نقدي</option>
              <option value="تحويل بنكي">تحويل بنكي</option>
              <option value="محفظة إلكترونية">محفظة إلكترونية</option>
            </SelectField>
            <DialogFooter className="flex-row justify-start gap-2">
              <Button type="submit" className="bg-brand hover:bg-brand-strong" disabled={pay.pending}><CircleDollarSign className="size-4" aria-hidden /> اعتماد الصرف</Button>
              <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
