import { NextRequest } from 'next/server';
import { handle, json, dateParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { dashboardSummary, studentsProgressReport, attendanceReport, gradesBreakdown, dailyFollowup, mosquesReport } from '@/server/modules/reports';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'reports:read');
    const url = req.nextUrl;
    const type = url.searchParams.get('type') ?? 'summary';
    // تواريخ حقيقية بصيغة YYYY-MM-DD فقط (تاريخ غير صالح كان يمر إلى استعلامات التجميع فيرمّي 500)
    const from = dateParam(url, 'from');
    const to = dateParam(url, 'to');
    switch (type) {
      case 'summary':
        return json(await dashboardSummary(ctx, { from, to }));
      case 'students': {
        const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20) || 20));
        return json(await studentsProgressReport(ctx, {
          halaqahId: url.searchParams.get('halaqahId') ?? undefined,
          from, to, page, pageSize,
        }));
      }
      case 'attendance':
        return json(await attendanceReport(ctx, { from, to }));
      case 'grades':
        return json(await gradesBreakdown(ctx, { from, to }));
      case 'mosques':
        return json(await mosquesReport(ctx, { from, to }));
      case 'followup':
        return json(await dailyFollowup(ctx));
      default:
        return json({ error: { code: 'BAD_REQUEST', message: 'نوع تقرير غير معروف' } }, { status: 400 });
    }
  });
}
