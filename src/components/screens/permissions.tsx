'use client';
import { tr } from '@/lib/i18n';

// شاشة شرح الصلاحيات: ما يستطيع كل دور قراءته وتعديله (مصدرها نفس مصفوفة الخادم)
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { PageHeader, LoadingView, ErrorView } from '@/components/shared';
import { Check, Minus } from 'lucide-react';

interface PermissionsData {
  permissions: { key: string; group: string; label: string }[];
  roles: { role: string; label: string; permissions: string[] }[];
}

const ROLE_ORDER = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN'];
const ROLE_SHORT: Record<string, string> = {
  ADMIN: 'مدير النظام', COMPLEX_MANAGER: 'مدير مجمع', MOSQUE_SUPERVISOR: 'مشرف مسجد',
  TEACHER: 'معلم', STUDENT: 'طالب', GUARDIAN: 'ولي أمر',
};

export function PermissionsScreen() {
  const { data, isLoading, error, refetch } = useQuery<PermissionsData>({
    queryKey: ['permissions-matrix'],
    queryFn: () => api('/api/permissions'),
  });
  if (isLoading) return <LoadingView />;
  if (error || !data) return <ErrorView message={tr("تعذر تحميل مصفوفة الصلاحيات")} onRetry={() => refetch()} />;

  const byRole = Object.fromEntries(data.roles.map((r) => [r.role, r.permissions]));
  const groups = [...new Set(data.permissions.map((p) => p.group))];

  return (
    <div>
      <PageHeader title={tr("شرح الصلاحيات")} subtitle={tr("التحقق يتم على الخادم عند كل قراءة أو تعديل — هذا الجدول توثيقي وينعكس فوراً من نفس المصدر")} />
      <div className="glass rounded-lg border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50">
                <th className="text-right px-3 py-2 border-b">{tr("الصلاحية")}</th>
                {ROLE_ORDER.map((r) => (
                  <th key={r} className="text-center px-2 py-2 border-b whitespace-nowrap">{tr(ROLE_SHORT[r] ?? r)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <>
                  <tr key={`g-${g}`} className="bg-muted/30">
                    <td colSpan={7} className="px-3 py-1.5 font-semibold text-xs text-muted-foreground">{g}</td>
                  </tr>
                  {data.permissions.filter((p) => p.group === g).map((p) => (
                    <tr key={p.key} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-3 py-2">
                        <span className="font-medium">{p.label}</span>
                        <span className="text-xs text-muted-foreground block font-mono" dir="ltr">{p.key}</span>
                      </td>
                      {ROLE_ORDER.map((r) => {
                        const perms = byRole[r] ?? [];
                        const has = perms.includes('*') || perms.includes(p.key);
                        return (
                          <td key={r} className="text-center px-2 py-2">
                            {has ? <Check className="size-4 text-brand inline" aria-label={tr("مسموح")} /> : <Minus className="size-4 text-muted-foreground/40 inline" aria-label={tr("غير مسموح")} />}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-muted-foreground mt-3">{tr("نطاق البيانات: مدير المجمع يرى بيانات مجمعه فقط، ومشرف المسجد والمعلم بيانات مساجدهم/حلقاتهم فقط — حتى عبر استدعاء API مباشر.")}</p>
    </div>
  );
}
