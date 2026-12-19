import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { listTokens, createToken, rotateToken, revokeToken, MAX_TOKEN_DAYS } from '@/server/modules/tokens';
import { portalLimits } from '@/server/modules/settings';
import { logAudit } from '@/server/audit';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    // ?defaults=1: المدة الافتراضية للإصدار — ليختارها مشغّل الرموز دون الحاجة لصلاحية الإعدادات
    if (req.nextUrl.searchParams.get('defaults') === '1') {
      return json({ defaultExpiryDays: (await portalLimits()).tokenTtlDays });
    }
    const studentId = req.nextUrl.searchParams.get('studentId') ?? undefined;
    return json(await listTokens(ctx, studentId));
  });
}

const createSchema = z.object({
  studentId: z.string().min(1),
  label: z.string().max(120).optional().nullable(),
  expiresInDays: z.number().int().min(1).max(MAX_TOKEN_DAYS).optional().nullable(),
});

const actionSchema = z.object({ tokenId: z.string().min(1) });

/** POST: إنشاء رمز (يُعاد خاماً مرة واحدة)؛ مع action=rotate إعادة تدوير */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const url = req.nextUrl;
    const action = url.searchParams.get('action');
    if (action === 'rotate') {
      const { tokenId } = await parseJson(req, actionSchema);
      const result = await rotateToken(ctx, tokenId);
      await logAudit({
        actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
        action: 'token.rotate', entity: 'guardianToken', entityId: result.view.id,
        mosqueId: ctx.mosqueId, complexId: ctx.complexId,
        summary: `تدوير رمز ولي أمر للطالب ${result.view.studentName}؛ أُلغيت الجلسات المرتبطة`,
      });
      return json({ token: result.token, view: result.view });
    }
    const input = await parseJson(req, createSchema);
    const result = await createToken(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'token.create', entity: 'guardianToken', entityId: result.view.id,
      mosqueId: ctx.mosqueId, complexId: ctx.complexId,
      summary: `إصدار رمز بوابة ولي الأمر للطالب ${result.view.studentName}`,
    });
    return json({ token: result.token, view: result.view }, { status: 201 });
  });
}

/** DELETE مع جسم {tokenId} — إلغاء الرمز وجميع جلساته */
export async function DELETE(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'tokens:manage');
    const { tokenId } = await parseJson(req, actionSchema);
    await revokeToken(ctx, tokenId);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'token.revoke', entity: 'guardianToken', entityId: tokenId,
      summary: 'إلغاء رمز بوابة ولي الأمر وجلسته',
    });
    return json({ ok: true });
  });
}
