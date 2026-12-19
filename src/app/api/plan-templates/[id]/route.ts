// قالب خطة: التفاصيل (الصفوف والأعمدة) والتعديل والأرشفة والحذف
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { getTemplate, updateTemplate, setTemplateArchived, deleteTemplate } from '@/server/modules/plan-templates';
import { logAudit } from '@/server/audit';
import { templateSchema } from '../route';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plan-templates:read');
    const { id } = await params;
    return json(await getTemplate(ctx, id));
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plan-templates:manage');
    const { id } = await params;
    const url = req.nextUrl;
    // أرشفة/استرجاع سريع دون إرسال الجسم الكامل
    if (url.searchParams.get('archived') === '1' || url.searchParams.get('archived') === '0') {
      const updated = await setTemplateArchived(ctx, id, url.searchParams.get('archived') === '1');
      await logAudit({
        actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
        action: 'planTemplate.archive', entity: 'planTemplate', entityId: id,
        summary: url.searchParams.get('archived') === '1' ? 'أرشفة قالب خطة' : 'استرجاع قالب خطة',
      });
      return json(updated);
    }
    const input = await parseJson(req, templateSchema);
    const updated = await updateTemplate(ctx, id, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'planTemplate.update', entity: 'planTemplate', entityId: id,
      summary: `تعديل قالب خطة «${input.name}» — الخطط الصادرة عنه بقيت بصورها`,
    });
    return json(updated);
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plan-templates:manage');
    const { id } = await params;
    await deleteTemplate(ctx, id);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'planTemplate.delete', entity: 'planTemplate', entityId: id,
      summary: 'حذف قالب خطة — الخطط الصادرة عنه بقيت بصورها',
    });
    return json({ ok: true });
  });
}
