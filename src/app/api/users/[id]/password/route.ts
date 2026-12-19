import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { resetUserPassword } from '@/server/modules/users';
import { logAudit } from '@/server/audit';

const schema = z.object({
  newPassword: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128).optional(),
});

/** POST: إعادة تعيين كلمة المرور — بلا قيمة تُولَّد مؤقتة وتُعرض مرة واحدة، وتُبطل كل الجلسات الحية */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'users:manage');
    const { id } = await params;
    const input = await parseJson(req, schema);
    const result = await resetUserPassword(ctx, id, input.newPassword);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'user.password_reset', entity: 'user', entityId: id,
      summary: `إعادة تعيين كلمة مرور مستخدم${result.temporary ? ' (مؤقتة معروضة مرة واحدة)' : ''}`,
    });
    // كلمة المرور تُعاد هنا مرة واحدة فقط — لا تُخزَّن نصاً ولا تظهر في سجل التدقيق
    return json(result);
  });
}
