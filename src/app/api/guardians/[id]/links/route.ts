import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { linkGuardian, unlinkGuardian } from '@/server/modules/people';
import { logAudit } from '@/server/audit';

const linkSchema = z.object({
  studentId: z.string().min(1, 'الطالب مطلوب'),
  relation: z.string().max(40).optional().nullable(),
});

/** ربط ولي أمر بطالب داخل النطاق (يوسع نطاق حسابه عند الحاجة) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const { id } = await params;
    const { studentId, relation } = await parseJson(req, linkSchema);
    const link = await linkGuardian(ctx, id, studentId, relation);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'guardian.link', entity: 'guardianStudent', entityId: link.id,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `ربط ولي أمر بطالب (${studentId})`,
    });
    return json(link, { status: 201 });
  });
}

/** فصل الربط عن طالب */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const { id } = await params;
    const studentId = req.nextUrl.searchParams.get('studentId');
    if (!studentId) {
      return json({ error: { code: 'BAD_REQUEST', message: 'studentId مطلوب' } }, { status: 400 });
    }
    await unlinkGuardian(ctx, id, studentId);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'guardian.unlink', entity: 'guardianStudent',
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `فصل ربط ولي أمر عن الطالب (${studentId})`,
    });
    return json({ ok: true });
  });
}
