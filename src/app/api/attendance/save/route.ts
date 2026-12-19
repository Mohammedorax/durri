import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { saveAttendance } from '@/server/modules/learning';
import { isoDay } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

const schema = z.object({
  halaqahId: z.string().min(1),
  // يوم تقويمي صالح فقط: يوم غير حقيقي (2026-02-31) كان يُمرَّر ويُخزَّن في يوم آخر بعد تصحيحه
  date: isoDay('تاريخ الحضور يجب أن يكون بصيغة YYYY-MM-DD'),
  records: z.array(z.object({
    studentId: z.string(),
    status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
    note: z.string().max(200).optional().nullable(),
  })).min(1).max(200),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'attendance:manage');
    const input = await parseJson(req, schema);
    const result = await saveAttendance(ctx, input.halaqahId, input.date, input.records);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'attendance.save', entity: 'attendance', entityId: input.halaqahId,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `حفظ حضور ${result.saved} طالباً بتاريخ ${input.date}`,
    });
    return json(result);
  });
}
