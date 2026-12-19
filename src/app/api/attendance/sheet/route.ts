import { NextRequest } from 'next/server';
import { handle, json, dateParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { getAttendanceSheet } from '@/server/modules/learning';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'attendance:read');
    const url = req.nextUrl;
    const halaqahId = url.searchParams.get('halaqahId');
    // التاريخ مطلوب وصالح (YYYY-MM-DD حقيقي): «2026-02-31» كان يرجع جدول يوم 03-03 بصمت
    const date = dateParam(url, 'date');
    if (!halaqahId || !date) {
      return json({ error: { code: 'BAD_REQUEST', message: 'halaqahId وdate مطلوبان' } }, { status: 400 });
    }
    return json(await getAttendanceSheet(ctx, halaqahId, date));
  });
}
