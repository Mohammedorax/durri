// مسار شهادة: إلغاء إصدار (حذف ناعم: يبقى الرقم التسلسلي محجوزاً ولا يُعاد استخدامه)
import { NextRequest } from 'next/server';
import { handle, json, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { cancelCertificate } from '@/server/modules/certificates';
import { logAudit } from '@/server/audit';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'certificates:manage');
    const { id } = await params;
    const result = await cancelCertificate(ctx, id);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'certificate.cancel', entity: 'certificate', entityId: id,
      summary: `إلغاء شهادة برقم ${result.serial}`,
    });
    return json({ ok: true, ...result });
  });
}
