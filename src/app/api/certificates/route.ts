// مسارات الشهادات: القائمة + إصدار شهادة جديدة برقم تسلسلي
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listCertificates, issueCertificate } from '@/server/modules/certificates';
import { certificateSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { CertificateKind } from '@prisma/client';

const CERTIFICATE_KINDS = ['COMPLETION', 'JUZ', 'EXCELLENCE', 'APPRECIATION'] as const satisfies readonly CertificateKind[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'certificates:read');
    const url = req.nextUrl;
    const base = parseListArgs(url, ['issuedAt', 'createdAt']);
    return json(await listCertificates(ctx, {
      ...base,
      studentId: url.searchParams.get('studentId') || undefined,
      kind: enumParam(url, 'kind', CERTIFICATE_KINDS),
      // الشهادات الملغاة تُعرض فقط بطلب صريح
      includeCancelled: url.searchParams.get('cancelled') === '1',
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'certificates:manage');
    const input = await parseJson(req, certificateSchema);
    const row = await issueCertificate(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'certificate.issue', entity: 'certificate', entityId: row.id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `إصدار شهادة برقم ${row.serial}`,
    });
    return json(row, { status: 201 });
  });
}
