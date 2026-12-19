import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { listActivities, createActivity } from '@/server/modules/activities';
import { activitySchema } from '@/server/modules/schemas';
import { parseListArgs } from '@/server/modules/list';
import { logAudit } from '@/server/audit';
import { ActivityStatus, ActivityType } from '@prisma/client';

const ACTIVITY_TYPES = ['ACTIVITY', 'COMPETITION', 'EVENT'] as const satisfies readonly ActivityType[];
const ACTIVITY_STATUSES = ['PLANNED', 'ONGOING', 'COMPLETED', 'CANCELLED'] as const satisfies readonly ActivityStatus[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:read');
    const url = req.nextUrl;
    return json(await listActivities(ctx, {
      ...parseListArgs(url, ['startsAt', 'title', 'createdAt']),
      complexId: url.searchParams.get('complexId') ?? undefined,
      mosqueId: url.searchParams.get('mosqueId') ?? undefined,
      type: enumParam(url, 'type', ACTIVITY_TYPES),
      status: enumParam(url, 'status', ACTIVITY_STATUSES),
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'activities:manage');
    const input = await parseJson(req, activitySchema);
    const created = await createActivity(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'activity.create', entity: 'activity', entityId: created.id,
      complexId: created.complexId, mosqueId: created.mosqueId,
      summary: `إنشاء ${input.type === 'COMPETITION' ? 'مسابقة' : input.type === 'EVENT' ? 'فعالية' : 'نشاط'}: ${created.title}`,
    });
    return json(created, { status: 201 });
  });
}
