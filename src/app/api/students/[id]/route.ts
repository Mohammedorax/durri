import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { updateStudent, getStudentDetail } from '@/server/modules/people';
import { studentUpdateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';

/** ملف الطالب الكامل: البيانات + أولياء الأمور + ملخصات الجلسات والحضور والخطط والأنشطة */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:read');
    const { id } = await params;
    return json(await getStudentDetail(ctx, id));
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'students:manage');
    const { id } = await params;
    const input = await parseJson(req, studentUpdateSchema);
    const updated = await updateStudent(ctx, id, input);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'student.update', entity: 'student', entityId: id, mosqueId: updated.mosqueId, summary: `تعديل بيانات الطالب: ${updated.name}` });
    return json(updated);
  });
}
