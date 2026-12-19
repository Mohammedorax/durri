// سجل التدقيق والأحداث الأمنية — إضافة فقط، لا تعديل أو حذف من أي واجهة
import { db } from '@/lib/db';
import { AuditKind } from '@prisma/client';

interface AuditInput {
  kind?: AuditKind;
  actorId?: string | null;
  actorName?: string | null;
  role?: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  complexId?: string | null;
  mosqueId?: string | null;
  summary: string;
  meta?: Record<string, unknown> | null;
  ip?: string | null;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        kind: input.kind ?? 'AUDIT',
        actorId: input.actorId ?? undefined,
        actorName: input.actorName ?? undefined,
        role: input.role ?? undefined,
        action: input.action,
        entity: input.entity ?? undefined,
        entityId: input.entityId ?? undefined,
        complexId: input.complexId ?? undefined,
        mosqueId: input.mosqueId ?? undefined,
        summary: input.summary,
        meta: (input.meta ?? undefined) as never,
        ip: input.ip ?? undefined,
      },
    });
  } catch (err) {
    // فشل التدقيق لا يوقف العملية الأساسية لكن يُسجَّل في سجل الخادم
    console.error('[audit] failed to write audit log', err);
  }
}
