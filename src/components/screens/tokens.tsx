'use client';
import { tr, uiDir } from '@/lib/i18n';

// شاشة رموز بوابة ولي الأمر: إصدار (يُعرض مرة واحدة) + تدوير + إلغاء
import { useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, StatusBadge, useConfirm } from '@/components/shared';
import { StudentPicker } from '@/components/student-picker';
import { useAction, CANCELLED } from '@/lib/hooks';
import { copyText } from '@/lib/clipboard';
import { invalidateStudents } from '@/lib/cache';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KeyRound, RefreshCw, Ban } from 'lucide-react';
import { dateTimeAr } from '@/lib/format';

/** الشكل الذي يعيده الخادم: مصفوفة مباشرة (لا {items,total}) — القراءة كقائمة صفحات كانت تُظهر فراغاً دائماً */
export interface TokenRow {
  id: string; studentId: string; studentName: string; label: string | null;
  createdAt: string; revokedAt: string | null; expiresAt: string | null; lastUsedAt: string | null; activeSessions: number;
}

const PAGE_SIZE = 25;
const EXPIRY_OPTIONS = [
  { days: 30, label: '30 يوماً' },
  { days: 90, label: '90 يوماً' },
  { days: 180, label: '180 يوماً' },
  { days: 365, label: 'سنة كاملة' },
];

export function TokensScreen() {
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [studentId, setStudentId] = useState('');
  const [label, setLabel] = useState('');
  // null = المدة الافتراضية للمنظمة (إعداد «صلاحية رمز ولي الأمر») يحددها الخادم
  const [expiresInDays, setExpiresInDays] = useState<number | null>(null);
  const [issued, setIssued] = useState<{ token: string; studentName: string; expiresAt: string | null } | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const list = useQuery<TokenRow[]>({
    queryKey: ['tokens'],
    queryFn: () => api('/api/tokens'),
    placeholderData: keepPreviousData,
  });

  // المدة الافتراضية من إعدادات البوابة — تُعرض بجانب الخيار الافتراضي ليعرف المشغّل ما سيطبَّق
  const defaults = useQuery({
    queryKey: ['token-defaults'],
    queryFn: () => api<{ defaultExpiryDays: number }>('/api/tokens?defaults=1'),
    staleTime: 300_000,
  });

  const create = useAction(async () => {
    const d = await api<{ token: string; view: TokenRow }>('/api/tokens', {
      method: 'POST', body: { studentId, label: label || null, expiresInDays: expiresInDays ?? undefined },
    });
    setIssued({ token: d.token, studentName: d.view.studentName, expiresAt: d.view.expiresAt });
    qc.invalidateQueries({ queryKey: ['tokens'] });
  }, { successMessage: null });

  const rotate = useAction(async (r: TokenRow) => {
    const ok = await confirm(tr('تدوير الرمز'), tr("سيتم إلغاء رمز الطالب «{v0}» وجميع جلساته وإصدار رمز بديل بمدة المنظمة الافتراضية يُعرض مرة واحدة.", { v0: r.studentName }), true, tr('تدوير'));
    if (!ok) return CANCELLED;
    const d = await api<{ token: string; view: TokenRow }>('/api/tokens?action=rotate', { method: 'POST', body: { tokenId: r.id } });
    setIssued({ token: d.token, studentName: d.view.studentName, expiresAt: d.view.expiresAt });
    qc.invalidateQueries({ queryKey: ['tokens'] });
  }, { successMessage: tr('تم التدوير — انسخ الرمز الجديد الآن') });

  const revoke = useAction(async (r: TokenRow) => {
    const ok = await confirm(tr('إلغاء الرمز'), tr("سيتم إلغاء رمز الطالب «{v0}» وجلسته فوراً.", { v0: r.studentName }), true, tr('إلغاء الرمز'));
    if (!ok) return CANCELLED;
    await api('/api/tokens', { method: 'DELETE', body: { tokenId: r.id } });
    qc.invalidateQueries({ queryKey: ['tokens'] });
  }, { successMessage: tr('تم إلغاء الرمز وجلساته') });

  const now = Date.now();
  const all = list.data ?? [];
  const filtered = q.trim() ? all.filter((t) => `${t.studentName} ${t.label ?? ''}`.includes(q.trim())) : all;
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const columns: Column<TokenRow>[] = [
    { key: 'studentName', label: tr('الطالب'), render: (r) => <span className="font-medium">{r.studentName}</span> },
    { key: 'label', label: tr('الوصف'), render: (r) => r.label ?? '—' },
    { key: 'createdAt', label: tr('أُنشئ'), render: (r) => dateTimeAr(r.createdAt) },
    { key: 'lastUsedAt', label: tr('آخر استخدام'), render: (r) => r.lastUsedAt ? dateTimeAr(r.lastUsedAt) : <span className="text-muted-foreground">{tr("لم يُستخدم")}</span> },
    { key: 'expiresAt', label: tr('الانتهاء'), render: (r) => r.expiresAt ? dateTimeAr(r.expiresAt) : <span className="text-muted-foreground">—</span> },
    { key: 'activeSessions', label: tr('جلسات نشطة'), className: 'tabular-nums' },
    {
      key: 'status', label: tr('الحالة'),
      render: (r) => r.revokedAt
        ? <StatusBadge variant="danger">{tr("ملغى")}</StatusBadge>
        : r.expiresAt && new Date(r.expiresAt).getTime() < now
          ? <StatusBadge variant="muted">{tr("منتهٍ")}</StatusBadge>
          : <StatusBadge variant="success">{tr("ساري")}</StatusBadge>,
    },
    {
      key: 'actions', label: tr('إجراءات'),
      render: (r) => r.revokedAt ? null : (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => rotate.run(r)} disabled={rotate.pending} aria-label={tr("تدوير رمز {v0}", { v0: r.studentName })}><RefreshCw className="size-4" /></Button>
          {!(r.expiresAt && new Date(r.expiresAt).getTime() < now) ? (
            <Button variant="ghost" size="icon" className="size-10 p-1" onClick={() => revoke.run(r)} disabled={revoke.pending} aria-label={tr("إلغاء رمز {v0}", { v0: r.studentName })}><Ban className="size-4" /></Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div>
      {element}
      <PageHeader title={tr("رموز بوابة ولي الأمر")} subtitle={tr("تُخزَّن تجزئة الرمز فقط — الرمز الخام يُعرض مرة واحدة عند الإصدار أو التدوير")} />
      <DataTable
        columns={columns}
        rows={rows}
        total={filtered.length}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={q ? tr('لا رموز مطابقة للبحث') : tr('لا رموز سارية — اصدر رمزاً لولي أمر من الشريط أعلاه')}
        toolbar={
          <div className="flex flex-wrap items-end gap-2 w-full">
            <div className="min-w-56 flex-1">
              <StudentPicker id="token-student" label={tr("الطالب")} value={studentId} onChange={setStudentId} />
            </div>
            <div className="w-44">
              <Label htmlFor="token-label">{tr("وصف (اختياري)")}</Label>
              <Input id="token-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder={tr("ولي الأمر")} />
            </div>
            <div className="w-44">
              <Label htmlFor="token-expiry">{tr("مدة الصلاحية")}</Label>
              <select id="token-expiry" value={expiresInDays ?? ''}
                onChange={(e) => setExpiresInDays(e.target.value ? Number(e.target.value) : null)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">{tr("المدة الافتراضية")}{defaults.data ? tr(" ({v0} يوماً)", { v0: defaults.data.defaultExpiryDays }) : ''}</option>
                {EXPIRY_OPTIONS.map((o) => <option key={o.days} value={o.days}>{tr(o.label)}</option>)}
              </select>
            </div>
            <Button size="sm" className="bg-brand hover:bg-brand-strong" onClick={() => create.run()} disabled={!studentId || create.pending}>
              <KeyRound className="size-4" aria-hidden />{' '}{tr("إصدار رمز")}</Button>
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث بالطالب أو الوصف")} />
          </div>
        }
      />
      <IssuedDialog issued={issued} onClose={() => {
        // نموذج الإصدار يُصفَّر بعد إغلاق حوار الرمز: لا يُعاد إصدار رمز ثانٍ بنقرة متكررة على نفس الطالب
        setIssued(null); setStudentId(''); setLabel('');
        invalidateStudents(qc);
      }} />
    </div>
  );
}

function IssuedDialog({ issued, onClose }: { issued: { token: string; studentName: string; expiresAt: string | null } | null; onClose: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  if (!issued) return null;
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir={uiDir()} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("رمز الطالب:")}{' '}{issued.studentName}</DialogTitle>
          <DialogDescription>{tr("انسخ الرمز الآن وسلّمه لولي الأمر — هذه آخر مرة يُعرض فيها؛ لا يمكن استرجاعه من النظام مرة أخرى.")}{issued.expiresAt ? tr(" ينتهي في {v0}.", { v0: dateTimeAr(issued.expiresAt) }) : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-md border bg-muted/40 p-3 font-mono text-center text-lg tracking-widest break-all select-all" dir="ltr">
          {issued.token}
        </div>
        <DialogFooter className="flex-row justify-start gap-2">
          <Button className="bg-brand hover:bg-brand-strong" onClick={async () => {
            setCopied((await copyText(issued.token)) ? 'yes' : 'no');
          }}>
            {copied === 'yes' ? tr('تم النسخ ✓') : tr('نسخ الرمز')}
          </Button>
          <Button variant="outline" onClick={onClose}>{tr("إغلاق")}</Button>
        </DialogFooter>
        {copied === 'no' ? (
          <p className="text-xs text-muted-foreground">{tr("تعذر النسخ التلقائي في هذا المتصفح — حدّد الرمز يدوياً وانسخه.")}</p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
