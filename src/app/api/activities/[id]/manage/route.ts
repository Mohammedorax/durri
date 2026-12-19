import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { archiveActivity, listParticipants, setParticipants } from '@/server/modules/activities';
import { logAudit } from '@/server/audit';

const archiveSchema = z.object({ archive: z.boolean() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:manage');
    const { id } = await params;
    const { archive } = await parseJson(req, archiveSchema);
    await archiveActivity(ctx, id, archive);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: archive ? 'activity.archive' : 'activity.restore', entity: 'activity', entityId: id, summary: archive ? 'أرشفة نشاط' : 'استرجاع نشاط' });
    return json({ ok: true });
  });
}

/** المشاركون: GET لعرضهم، PUT لتحديث القائمة مع النتائج */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:read');
    const { id } = await params;
    return json(await listParticipants(ctx, id));
  });
}

const participantsSchema = z.object({
  entries: z.array(z.object({
    studentId: z.string(),
    score: z.number().optional().nullable(),
    rank: z.number().int().min(1).max(9999).optional().nullable(),
    notes: z.string().max(300).optional().nullable(),
  })).max(200),
  // إفراغ المشاركين كله متعمَّد فقط: قائمة فارغة بلا clear تُرفض حفاظاً على النتائج المسجّلة
  clear: z.boolean().optional(),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:manage');
    const { id } = await params;
    const { entries, clear } = await parseJson(req, participantsSchema);
    const result = await setParticipants(ctx, id, entries, clear);
    await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'activity.participants', entity: 'activity', entityId: id, summary: `تحديث مشاركين النشاط (${result.count})` });
    return json(result);
  });
}
