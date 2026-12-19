import { NextRequest } from 'next/server';
import { handle, json, dateParam, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listAttendance } from '@/server/modules/learning';
import { AttendanceStatus } from '@prisma/client';

const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const satisfies readonly AttendanceStatus[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'attendance:read');
    const url = req.nextUrl;
    return json(await listAttendance(ctx, {
      ...parseListArgs(url, ['date']),
      halaqahId: url.searchParams.get('halaqahId') ?? undefined,
      studentId: url.searchParams.get('studentId') ?? undefined,
      // قيمة غريبة ترمي 400 بدل خطأ Prisma داخلي
      status: enumParam(url, 'status', ATTENDANCE_STATUSES),
      from: dateParam(url, 'from'),
      to: dateParam(url, 'to'),
    }));
  });
}
