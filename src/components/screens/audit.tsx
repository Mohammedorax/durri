'use client';
import { tr } from '@/lib/i18n';

// شاشة سجل التدقيق والأحداث الأمنية — قراءة فقط
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Column, DataTable, PageHeader, SearchBar, StatusBadge } from '@/components/shared';
import { dateTimeAr } from '@/lib/format';

interface AuditRow {
  id: string; kind: string; actorName: string | null; action: string; entity: string | null;
  summary: string; ip: string | null; createdAt: string;
}

const PAGE_SIZE = 30;

export function AuditScreen() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState('');

  const list = useQuery({
    queryKey: ['audit', q, page, kind],
    queryFn: () => api<{ items: AuditRow[]; total: number }>(
      `/api/audit?q=${encodeURIComponent(q)}&page=${page}&pageSize=${PAGE_SIZE}${kind ? `&kind=${kind}` : ''}`),
  });

  const columns: Column<AuditRow>[] = [
    { key: 'createdAt', label: tr('الوقت'), render: (r) => <span className="text-xs whitespace-nowrap">{dateTimeAr(r.createdAt)}</span> },
    {
      key: 'kind', label: tr('النوع'),
      render: (r) => r.kind === 'SECURITY' ? <StatusBadge variant="warn">{tr("أمني")}</StatusBadge> : <StatusBadge variant="muted">{tr("إداري")}</StatusBadge>,
    },
    { key: 'actorName', label: tr('الفاعل'), render: (r) => r.actorName ?? '—' },
    { key: 'action', label: tr('الإجراء'), className: 'font-mono', render: (r) => <span dir="ltr" className="text-xs">{r.action}</span> },
    { key: 'summary', label: tr('الملخص') },
    { key: 'ip', label: 'IP', render: (r) => <span dir="ltr" className="text-xs">{r.ip ?? '—'}</span> },
  ];

  return (
    <div>
      <PageHeader title={tr("سجل التدقيق")} subtitle={tr("سجل غير قابل للتعديل من الواجهة — يوثّق التعديلات الإدارية والأحداث الأمنية")} />
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={page} pageSize={PAGE_SIZE} onPage={setPage}
        loading={list.isLoading}
        error={list.error as Error | null}
        onRetry={() => list.refetch()}
        emptyMessage={tr("السجل فارغ")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={tr("بحث في الملخص أو الفاعل")} />
            <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}
              className="rounded-md border border-input bg-background px-2 py-2 text-sm" aria-label={tr("النوع")}>
              <option value="">{tr("الكل")}</option>
              <option value="AUDIT">{tr("إداري")}</option>
              <option value="SECURITY">{tr("أمني")}</option>
            </select>
          </div>
        }
      />
    </div>
  );
}
