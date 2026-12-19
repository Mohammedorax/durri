// الصلاحيات على أساس الدور والنطاق — يتحقق الخادم منها في كل قراءة وتعديل
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { Prisma, Role } from '@prisma/client';
import { unauthorized, forbidden } from './errors';
import { STAFF_COOKIE } from './config';

export type ScopeType = 'global' | 'complex' | 'mosque';

export interface AuthContext {
  sessionId: string;
  userId: string;
  username: string;
  name: string;
  role: Role;
  scopeType: ScopeType;
  complexId: string | null;
  mosqueId: string | null;
  assignmentId: string | null;
  permissions: string[];
  teacherId: string | null;
  studentId: string | null;
}

/** قائمة الصلاحيات المعتمدة مع شرح عربي لكل منها (تستخدمها شاشة الصلاحيات) */
export const ALL_PERMISSIONS: { key: string; group: string; label: string }[] = [
  { key: 'users:read', group: 'المستخدمون', label: 'عرض المستخدمين وأدوارهم' },
  { key: 'users:manage', group: 'المستخدمون', label: 'إنشاء المستخدمين وتعديلهم وإيقافهم وأرشفتهم' },
  { key: 'assignments:manage', group: 'المستخدمون', label: 'تعيين الأدوار والنطاقات وإلغاؤها' },
  { key: 'complexes:read', group: 'الهيكل', label: 'عرض المجمعات' },
  { key: 'complexes:manage', group: 'الهيكل', label: 'إنشاء المجمعات وتعديلها وأرشفتها' },
  { key: 'mosques:read', group: 'الهيكل', label: 'عرض المساجد' },
  { key: 'mosques:manage', group: 'الهيكل', label: 'إنشاء المساجد وتعديلها وأرشفتها' },
  { key: 'teachers:read', group: 'الأشخاص', label: 'عرض المعلمين' },
  { key: 'teachers:manage', group: 'الأشخاص', label: 'إنشاء المعلمين وتعديلهم وأرشفتهم' },
  { key: 'students:read', group: 'الأشخاص', label: 'عرض الطلاب' },
  { key: 'students:manage', group: 'الأشخاص', label: 'إنشاء الطلاب وتعديلهم وأرشفتهم ونقلهم' },
  { key: 'halaqat:read', group: 'الحلقات', label: 'عرض حلقات التحفيظ' },
  { key: 'halaqat:manage', group: 'الحلقات', label: 'إنشاء الحلقات وتعديلها وأرشفتها وإسناد المعلمين' },
  { key: 'levels:read', group: 'الحلقات', label: 'عرض المستويات التعليمية' },
  { key: 'levels:manage', group: 'الحلقات', label: 'إدارة خيارات المستويات' },
  { key: 'sessions:read', group: 'التحفيظ', label: 'عرض جلسات التسميع والحفظ والمراجعة' },
  { key: 'sessions:manage', group: 'التحفيظ', label: 'تسجيل جلسات التسميع وتعديلها' },
  { key: 'attendance:read', group: 'التحفيظ', label: 'عرض سجلات الحضور' },
  { key: 'attendance:manage', group: 'التحفيظ', label: 'تسجيل الحضور والغياب والتأخر' },
  { key: 'plans:read', group: 'التحفيظ', label: 'عرض الخطط الفردية' },
  { key: 'plans:manage', group: 'التحفيظ', label: 'إدارة بنود الخطط الفردية' },
  { key: 'plan-templates:read', group: 'التحفيظ', label: 'عرض قوالب الخطط' },
  { key: 'plan-templates:manage', group: 'التحفيظ', label: 'تصميم قوالب الخطط وإدارتها' },
  { key: 'activities:read', group: 'الأنشطة', label: 'عرض الأنشطة والمسابقات والفعاليات' },
  { key: 'activities:manage', group: 'الأنشطة', label: 'إنشاء الأنشطة وإدارة المشاركين' },
  { key: 'exams:read', group: 'الاختبارات', label: 'عرض اختبارات الطلاب ونتائجها' },
  { key: 'exams:manage', group: 'الاختبارات', label: 'تسجيل الاختبارات ورصد الدرجات وحذفها' },
  { key: 'payroll:read', group: 'المالية', label: 'عرض رواتب المعلمين وملخصاتها الشهرية' },
  { key: 'payroll:manage', group: 'المالية', label: 'تسجيل الرواتب والمكافآت والخصومات واعتماد الصرف' },
  { key: 'certificates:read', group: 'الشهادات', label: 'عرض الشهادات الصادرة وطباعتها' },
  { key: 'certificates:manage', group: 'الشهادات', label: 'إصدار الشهادات وإلغاؤها' },
  { key: 'settings:read', group: 'الإعدادات', label: 'عرض الإعدادات العامة والخاصة بالمجمع' },
  { key: 'settings:manage', group: 'الإعدادات', label: 'تعديل الإعدادات وتخصيص الحقول' },
  { key: 'settings:identity', group: 'الإعدادات', label: 'تخصيص هوية المجمع (السمة اللونية والشعار) ضمن نطاقه' },
  { key: 'reports:read', group: 'التقارير', label: 'عرض التقارير والملخصات داخل النطاق' },
  { key: 'audit:read', group: 'الأمان', label: 'قراءة سجل التدقيق والأحداث الأمنية' },
  { key: 'imports:manage', group: 'البيانات', label: 'استيراد CSV وعرض تقاريره' },
  { key: 'tokens:manage', group: 'بوابة ولي الأمر', label: 'إصدار رموز أولياء الأمور وتدويرها وإلغائها' },
];

const STAFF_MATRIX: Record<string, string[]> = {
  ADMIN: ['*'],
  COMPLEX_MANAGER: [
    'users:read', 'complexes:read', 'mosques:read', 'mosques:manage',
    'teachers:read', 'teachers:manage', 'students:read', 'students:manage',
    'halaqat:read', 'halaqat:manage', 'levels:read', 'levels:manage',
    'sessions:read', 'sessions:manage', 'attendance:read', 'attendance:manage',
    'plans:read', 'plans:manage', 'plan-templates:read', 'plan-templates:manage', 'activities:read', 'activities:manage',
    'exams:read', 'exams:manage', 'payroll:read', 'payroll:manage',
    'certificates:read', 'certificates:manage',
    'settings:read', 'settings:identity', 'reports:read', 'imports:manage', 'tokens:manage',
  ],
  MOSQUE_SUPERVISOR: [
    'mosques:read', 'teachers:read', 'students:read', 'students:manage',
    'halaqat:read', 'halaqat:manage', 'levels:read',
    'sessions:read', 'sessions:manage', 'attendance:read', 'attendance:manage',
    'plans:read', 'plans:manage', 'plan-templates:read', 'plan-templates:manage', 'activities:read', 'activities:manage',
    'exams:read', 'exams:manage', 'payroll:read',
    'certificates:read', 'certificates:manage',
    'reports:read', 'imports:manage', 'tokens:manage',
  ],
  TEACHER: [
    'students:read', 'halaqat:read',
    'sessions:read', 'sessions:manage', 'attendance:read', 'attendance:manage',
    'plans:read', 'plans:manage', 'plan-templates:read', 'reports:read',
    'exams:read', 'exams:manage', 'certificates:read',
  ],
  STUDENT: [],
  GUARDIAN: [],
};

export function permissionsFor(role: Role): string[] {
  return STAFF_MATRIX[role] ?? [];
}

export function can(ctx: AuthContext, permission: string): boolean {
  if (ctx.permissions.includes('*')) return true;
  return ctx.permissions.includes(permission);
}

export function requirePermission(ctx: AuthContext, permission: string): void {
  if (!can(ctx, permission)) {
    throw forbidden('لا تملك صلاحية تنفيذ هذا الإجراء بدورك الحالي');
  }
}

/** يحل جلسة الموظف من الكوكي إلى سياق مصادقة كامل، أو null إذا لا جلسة سارية */
export async function getSessionContext(req: NextRequest): Promise<AuthContext | null> {
  const sessionId = req.cookies.get(STAFF_COOKIE)?.value;
  if (!sessionId) return null;
  const session = await db.staffSession.findUnique({
    where: { id: sessionId },
    include: {
      user: { include: { teacherProfile: true, studentProfile: true } },
      // مجمع المسجد يُجلب مع التعيين: صاحب نطاق مسجد يرث إعدادات هوية مجمعه ومستوياته
      activeAssignment: { include: { mosque: { select: { complexId: true } } } },
    },
  });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;
  if (!session.user.isActive || session.user.archivedAt) return null;

  // فشل مغلق: جلسة بلا تعيين نشط لا تُمنح أي نطاق (كانت تتحول إلى نطاق عام صراحةً)
  const assignment = session.activeAssignment;
  if (!assignment || !assignment.isActive) return null;
  const role: Role = assignment.role;
  const scopeType: ScopeType = role === 'ADMIN' ? 'global' : assignment.mosqueId ? 'mosque' : assignment.complexId ? 'complex' : 'mosque';

  // تحديث آخر نشاط بحد أدنى دقيقة لتقليل الكتابة
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    await db.$transaction([
      db.staffSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }),
      db.user.update({ where: { id: session.userId }, data: { lastActiveAt: new Date() } }),
    ]).catch(() => {});
  }

  return {
    sessionId: session.id,
    userId: session.userId,
    username: session.user.username,
    name: session.user.name,
    role,
    scopeType,
    complexId: assignment.complexId ?? assignment.mosque?.complexId ?? null,
    mosqueId: assignment?.mosqueId ?? null,
    assignmentId: assignment?.id ?? null,
    permissions: permissionsFor(role),
    teacherId: session.user.teacherProfile?.id ?? null,
    studentId: session.user.studentProfile?.id ?? null,
  };
}

export async function requireAuth(req: NextRequest): Promise<AuthContext> {
  const ctx = await getSessionContext(req);
  if (!ctx) throw unauthorized();
  return ctx;
}

/** مرشح النطاق الأساسي للاستعلامات: كل استعلام يجب أن يمر عبره */
export function scopeFilter(ctx: AuthContext): { complexId?: string; mosqueId?: string } {
  if (ctx.scopeType === 'mosque') return { mosqueId: ctx.mosqueId! };
  if (ctx.scopeType === 'complex') return { complexId: ctx.complexId! };
  return {};
}

/** نطاق جدول الحلقات: الحلقة لا تحمل complexId فيُعبَّر عن نطاق المجمع عبر علاقة المسجد
 *  (كان scopeFilter العام يرسل حقل complexId غير الموجود في الجدول فيسبب 500 لكل غير المدير) */
export function halaqahScopeFilter(ctx: AuthContext): Prisma.HalaqahWhereInput {
  if (ctx.scopeType === 'mosque') return { mosqueId: ctx.mosqueId! };
  if (ctx.scopeType === 'complex') return { mosque: { complexId: ctx.complexId! } };
  return {};
}

/** نطاق جدول المساجد: المسجد لا يحمل mosqueId فيُحدَّد النطاق بمعرّف المسجد نفسه */
export function mosqueScopeFilter(ctx: AuthContext): Prisma.MosqueWhereInput {
  if (ctx.scopeType === 'mosque') return { id: ctx.mosqueId! };
  if (ctx.scopeType === 'complex') return { complexId: ctx.complexId! };
  return {};
}

/** فلتر مسجد طلبه العميل يُدمج مع النطاق ولا يتجاوزه أبداً: قيمة خارج نطاق مسجد المستخدم تُرفض
 *  (كتابة mosqueId بعد ...scopeFilter كانت تستبدل قيد النطاق نفسه فتسرب بيانات مسجد آخر) */
export function scopedMosqueId(ctx: AuthContext, requested?: string | null): string | undefined {
  if (ctx.scopeType === 'mosque') {
    if (requested && requested !== ctx.mosqueId) throw forbidden('المسجد المطلوب خارج نطاقك');
    return ctx.mosqueId!;
  }
  return requested ?? undefined;
}

/** التحقق أن السجل الهدف يقع داخل نطاق المستخدم قبل الإنشاء أو التعديل — سياسة رفض افتراضي */
export function assertInScope(
  ctx: AuthContext,
  target: { complexId?: string | null; mosqueId?: string | null },
): void {
  if (ctx.scopeType === 'global') return;
  if (ctx.scopeType === 'complex') {
    // السجل يجب أن يحمل معرّف مجمع مطابقاً صراحة؛ غيابه يعني خارج النطاق
    if (!target.complexId || target.complexId !== ctx.complexId) {
      throw forbidden('السجل خارج نطاق المجمع المصرح لك');
    }
    return;
  }
  // نطاق مسجد: السجل يجب أن يحمل معرّف مسجد مطابقاً صراحة؛ غيابه يعني خارج النطاق
  if (!target.mosqueId || target.mosqueId !== ctx.mosqueId) {
    throw forbidden('السجل خارج نطاق المسجد المصرح لك');
  }
}

/** معرّف ملف المعلم للدور TEACHER — فشل مغلق: الدور بلا ملف معلم مرتبط يُرفض لا يتسرب
 *  (كان نمط «ctx.teacherId ? فلتر : بلا فلتر» يمنح الأوسع لمن يملك الدور دون ملف) */
export function requireTeacherProfile(ctx: AuthContext): string {
  if (ctx.role !== 'TEACHER') throw forbidden('هذه العملية لمعلمي الحلقات فقط');
  if (!ctx.teacherId) throw forbidden('حسابك بدور معلم بلا ملف معلم مرتبط، راجع مدير النظام');
  return ctx.teacherId;
}
