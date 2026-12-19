import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth } from '@/server/rbac';
import { listMyNotifications, markAllNotificationsRead, markNotificationRead, sendNotification, ensureScheduler } from '@/server/modules/notifications';

const sendSchema = z.object({
  title: z.string().min(2).max(120),
  body: z.string().min(1).max(2000),
  targetType: z.enum(['user', 'teachers', 'staff', 'guardians']),
  targetUserId: z.string().optional(),
  remindAt: z.string().optional(),
}).refine((v) => v.targetType !== 'user' || Boolean(v.targetUserId), { message: 'حدد المستلم المقصود' });

const patchSchema = z.object({ id: z.string().optional(), all: z.boolean().optional() });

/** صندوق وارد المستلم + عدّاد غير المقروء — قراءته يشغّل محرك التذكيرات الآلية */
export async function GET(req: NextRequest) {
  return handle(async () => {
    // نبضة المحرك: قراءة الصندوق تشغّل محرك التذكيرات الآلية فلا حاجة لcron خارجي
    ensureScheduler();
    const ctx = await requireAuth(req);
    return json(await listMyNotifications(ctx, {
      page: Math.max(1, Number(req.nextUrl.searchParams.get('page') || 1) || 1),
      pageSize: 30,
    }));
  });
}

/** إرسال إشعار: معلم محدد / كل المعلمين / كل الموظفين / أولياء الأمور — للإدارة فقط */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    const input = await parseJson(req, sendSchema);
    return json(await sendNotification(ctx, input), { status: 201 });
  });
}

/** تعليم مقروءاً: إشعاراً واحداً أو الصندوق كله */
export async function PATCH(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    const input = await parseJson(req, patchSchema);
    if (!input.all && !input.id) return json({ ok: false, error: 'حدد إشعاراً واحداً أو علّم الكل مقروءاً' }, { status: 400 });
    return json(input.all ? await markAllNotificationsRead(ctx) : await markNotificationRead(ctx, input.id!));
  });
}
