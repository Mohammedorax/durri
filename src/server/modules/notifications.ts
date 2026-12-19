// نظام الإشعارات الموحد: مدير → معلم محدد / كل المعلمين / كل الموظفين / أولياء الأمور
// + تذكيرات مجدولة تظهر للمستلم عند استحقاقها + محرك آلي يذكّر بحلقات لم تسجل حضور اليوم
// كل ذلك مجاني 100% بلا خدمات خارجية — التوزيع بالنسخ لكل مستلم فيمنح قراءة مستقلة
import { db } from '@/lib/db';
import { ApiError } from '@/server/errors';
import type { AuthContext } from '@/server/rbac';
import { Prisma } from '@prisma/client';

/** هل يملك هذا السياق حق الإرسال؟ الإدارة بأدوارها أو من يملك إدارة المستخدمين */
export function canSendNotifications(ctx: AuthContext): boolean {
  return ctx.role === 'ADMIN' || ctx.role === 'COMPLEX_MANAGER' || ctx.role === 'MOSQUE_SUPERVISOR'
    || ctx.permissions.includes('users:manage');
}

/** نطاق المساجد للسياق الحالي — null يعني الكل (نطاق عام) */
function mosqueScope(ctx: AuthContext): Prisma.MosqueWhereInput | null {
  if (ctx.scopeType === 'mosque') return { id: ctx.mosqueId! };
  if (ctx.scopeType === 'complex') return { complexId: ctx.complexId! };
  return null;
}

export interface SendInput {
  title: string; body: string;
  targetType: 'user' | 'teachers' | 'staff' | 'guardians';
  targetUserId?: string;
  remindAt?: string;
}

/** الإرسال: يوزع فوراً لكل مستلم — التذكير المجدول يُنشر مسبقاً لكنه لا يظهر إلا عند استحقاقه */
export async function sendNotification(ctx: AuthContext, input: SendInput) {
  if (!canSendNotifications(ctx)) throw new ApiError(403, 'FORBIDDEN', 'لا تملك صلاحية إرسال الإشعارات');
  const remindAt = input.remindAt ? new Date(input.remindAt) : null;
  if (remindAt && (Number.isNaN(remindAt.getTime()) || remindAt.getTime() <= Date.now())) {
    throw new ApiError(400, 'BAD_REQUEST', 'وقت التذكير يجب أن يكون في المستقبل');
  }

  // ── أولياء الأمور: إشعار بوابة يُنشر لنطاق المسجد (أو لكل مساجد المجمع، أو عام) ──
  if (input.targetType === 'guardians') {
    if (ctx.scopeType === 'mosque') {
      const n = await db.guardianNotice.create({ data: { mosqueId: ctx.mosqueId!, title: input.title, body: input.body } });
      return { sent: 1, scheduled: false, guardianNotices: n ? 1 : 0 };
    }
    const mosques = await db.mosque.findMany({
      where: { archivedAt: null, ...(ctx.scopeType === 'complex' ? { complexId: ctx.complexId! } : {}) },
      select: { id: true },
    });
    await db.guardianNotice.createMany({ data: mosques.map((m) => ({ mosqueId: m.id, title: input.title, body: input.body })) });
    return { sent: mosques.length, scheduled: false, guardianNotices: mosques.length };
  }

  // ── تحديد المستلمين حسب الهدف ──
  let userIds: string[] = [];
  if (input.targetType === 'user') {
    const u = await db.user.findUnique({
      where: { id: input.targetUserId! },
      select: { id: true, isActive: true, archivedAt: true, assignments: { where: { isActive: true }, select: { complexId: true, mosqueId: true, mosque: { select: { complexId: true } } } } },
    });
    if (!u || !u.isActive || u.archivedAt) throw new ApiError(404, 'NOT_FOUND', 'المستلم غير موجود أو غير نشط');
    // حاجز النطاق: لا بثٍّ لمستخدمٍ خارج نطاق المرسل — فحص كامل التعيينات (المباشرة وعبر المسجد)
    if (ctx.scopeType !== 'global') {
      const inScope = u.assignments.some((a) =>
        ctx.scopeType === 'complex'
          ? a.complexId === ctx.complexId || a.mosque?.complexId === ctx.complexId
          : a.mosqueId === ctx.mosqueId,
      );
      if (!inScope) throw new ApiError(403, 'FORBIDDEN', 'المستلم خارج نطاقك — لا يمكن إشعاره');
    }
    userIds = [u.id];
  } else if (input.targetType === 'teachers') {
    const scope = mosqueScope(ctx);
    const rows = await db.teacher.findMany({
      where: {
        archivedAt: null,
        user: { isActive: true, archivedAt: null },
        // معلمو مساجد النطاق (عبر حلقاتهم) — النطاق العام يشمل الجميع
        ...(scope ? { halaqat: { some: { archivedAt: null, mosque: scope } } } : {}),
      },
      select: { userId: true },
    });
    userIds = [...new Set(rows.map((r) => r.userId))];
  } else {
    const scopeAssign: Prisma.RoleAssignmentWhereInput =
      ctx.scopeType === 'mosque' ? { mosqueId: ctx.mosqueId! }
        : ctx.scopeType === 'complex' ? { OR: [{ complexId: ctx.complexId! }, { mosque: { complexId: ctx.complexId! } }] }
        : {};
    const rows = await db.roleAssignment.findMany({
      where: { isActive: true, ...scopeAssign, user: { isActive: true, archivedAt: null } },
      select: { userId: true },
      distinct: ['userId'],
    });
    userIds = rows.map((r) => r.userId);
  }

  if (userIds.length === 0) return { sent: 0, scheduled: Boolean(remindAt), guardianNotices: 0 };
  await db.notification.createMany({
    data: userIds.map((userId) => ({
      userId, senderId: ctx.userId, title: input.title, body: input.body,
      kind: remindAt ? 'REMINDER' : 'NOTICE', remindAt,
    })),
  });
  return { sent: userIds.length, scheduled: Boolean(remindAt), guardianNotices: 0 };
}

/** صندوق وارد المستلم: غير المقروء أولاً زمنياً + عدّاد غير المقروء (المجدول المخفي لا يُحسب) */
export async function listMyNotifications(ctx: AuthContext, args: { page: number; pageSize: number }) {
  const now = new Date();
  const visible: Prisma.NotificationWhereInput = { OR: [{ remindAt: null }, { remindAt: { lte: now } }] };
  const page = Math.max(1, args.page);
  const take = Math.min(50, Math.max(1, args.pageSize));
  const [items, unread, scheduled] = await Promise.all([
    db.notification.findMany({
      where: { userId: ctx.userId, ...visible },
      // غير المقروء (readAt NULL) أولاً: ASC كان يضع NULLs آخراً في PostgreSQL — معكوس تماماً
      orderBy: [{ readAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      skip: (page - 1) * take, take,
      select: {
        id: true, title: true, body: true, kind: true, readAt: true, createdAt: true, remindAt: true,
        sender: { select: { name: true } },
      },
    }),
    db.notification.count({ where: { userId: ctx.userId, readAt: null, ...visible } }),
    db.notification.count({ where: { userId: ctx.userId, kind: 'REMINDER', readAt: null, remindAt: { gt: now } } }),
  ]);
  return { items: items.map((n) => ({ ...n, senderName: n.sender?.name ?? null, sender: undefined })), unread, scheduled, page };
}

/** تعليم مقروءاً: صف واحد بشرط ملكية المستلم — لا يمكن تعليم إشعار غيرك */
export async function markNotificationRead(ctx: AuthContext, id: string) {
  const r = await db.notification.updateMany({ where: { id, userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
  return { ok: true, updated: r.count };
}

export async function markAllNotificationsRead(ctx: AuthContext) {
  const r = await db.notification.updateMany({ where: { userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
  return { ok: true, updated: r.count };
}

// ─── المحرك الآلي: تذكير يومي بحلقات لم تسجل حضورها — مجاني بلا cron خارجي ───
// يعمل داخل عملية الخادم: نبضة كل دقيقة، وبعد الساعة 15:00 UTC (~18:00 السعودية) مرة واحدة يومياً
const SCHED_GLOBAL = '__tahfiz_auto_reminder_date__';

async function autoAttendanceReminders(): Promise<void> {
  const g = globalThis as { [SCHED_GLOBAL]?: string };
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (now.getUTCHours() < 15 || g[SCHED_GLOBAL] === today) return;
  g[SCHED_GLOBAL] = today;

  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const [withStudents, withAttendance, halaqat] = await Promise.all([
    db.enrollment.groupBy({ by: ['halaqahId'], where: { leftAt: null }, _count: { _all: true } }),
    db.attendanceRecord.groupBy({ by: ['halaqahId'], where: { date: { gte: dayStart, lt: dayEnd } }, _count: { _all: true } }),
    db.halaqah.findMany({ where: { archivedAt: null }, select: { id: true, name: true, mosqueId: true, schedule: true, mosque: { select: { name: true } } } }),
  ]);
  const hasStudents = new Set(withStudents.map((e) => e.halaqahId));
  const hasAttendance = new Set(withAttendance.map((e) => e.halaqahId));
  // احترام جدول الحلقة: لا تذكير في يوم ليس من أيام انعقادها (schedule.days بصيغة 0=الأحد..6=السبت
  // كما تتحقق منها واجهة الحلقات). حدود اليوم بالتوقيت العالمي لأن سجلات الحضور تُخزَّن بنفس التقويم
  // (attendanceDay) — والمحرك يعمل بعد 15:00UTC حيث يتطابق تاريخ UTC مع التاريخ المحلي لمنطقة +3
  const weekday = now.getUTCDay();
  const missing = halaqat.filter((h) => {
    if (!hasStudents.has(h.id) || hasAttendance.has(h.id)) return false;
    const days = (h.schedule as { days?: unknown } | null)?.days;
    if (!Array.isArray(days) || days.length === 0) return true; // بلا جدول = تنعقد يومياً
    return days.some((d) => d === weekday);
  });
  if (missing.length === 0) return;

  for (const h of missing) {
    // المستلمون: مشرفو مسجد الحلقة، وإن لم يوجد فالمدراء العامون
    let recipients = await db.roleAssignment.findMany({
      where: { isActive: true, role: 'MOSQUE_SUPERVISOR', mosqueId: h.mosqueId, user: { isActive: true, archivedAt: null } },
      select: { userId: true }, distinct: ['userId'],
    });
    if (recipients.length === 0) {
      recipients = await db.roleAssignment.findMany({
        where: { isActive: true, role: 'ADMIN', user: { isActive: true, archivedAt: null } },
        select: { userId: true }, distinct: ['userId'],
      });
    }
    if (recipients.length === 0) continue;
    await db.notification.createMany({
      data: recipients.map((r) => ({
        userId: r.userId, title: `تذكير آلي: حلقة ${h.name} لم تسجل حضور اليوم`,
        body: `حلقة «${h.name}» في ${h.mosque.name} لم يُسجّل حضورها لهذا اليوم. افتح «متابعة اليوم» لإكمال التسجيل.`,
        kind: 'AUTO',
      })),
    });
  }
}

let schedulerStarted = false;
/** تشغيل المحرك مرة واحدة لكل عملية خادم — يُستدعى من قراءة الصندوق فلا يعتمد على cron خارجي */
export function ensureScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  setInterval(() => { autoAttendanceReminders().catch(() => { /* فشل صامت — يسمح للتطبيق بالعمل */ }); }, 60_000);
}
