import { NextRequest } from 'next/server';
import { handle, json, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { db } from '@/lib/db';
import { Prisma, AuditKind } from '@prisma/client';

const AUDIT_KINDS = Object.values(AuditKind);

/** سجل التدقيق والأحداث الأمنية — قراءة فقط، لا تعديل ولا حذف عبر أي مسار */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'audit:read');
    const url = req.nextUrl;
    const page = Math.max(1, Number(url.searchParams.get('page') || 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 30) || 30));
    // قيمة غريبة ترمي 400 بدل خطأ Prisma داخلي
    const kind = enumParam(url, 'kind', AUDIT_KINDS);
    const q = url.searchParams.get('q')?.trim();
    const where: Prisma.AuditLogWhereInput = {
      kind,
      OR: q ? [
        { summary: { contains: q, mode: 'insensitive' } },
        { action: { contains: q, mode: 'insensitive' } },
        { actorName: { contains: q, mode: 'insensitive' } },
      ] : undefined,
    };
    const [items, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize, take: pageSize,
      }),
      db.auditLog.count({ where }),
    ]);
    return json({ items, total, page, pageSize });
  });
}
