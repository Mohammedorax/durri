// وحدة الرواتب: سطور رواتب المعلمين الشهرية مع اعتماد الصرف
import { db } from '@/lib/db';
import { badRequest, forbidden, notFound } from '@/server/errors';
import { AuthContext, assertInScope, scopeFilter } from '@/server/rbac';
import { Prisma, PayrollStatus } from '@prisma/client';
import { payrollAmountsEditable, payrollUpdateAllowsStatus } from '@/server/policies/payroll';

export interface PayrollListArgs {
  year: number; month: number;
  status?: PayrollStatus;
  q?: string;
  page: number; pageSize: number; skip: number; take: number;
}

const netOf = (r: { baseAmount: number; bonus: number; deduction: number }) =>
  r.baseAmount + r.bonus - r.deduction;

export async function listPayroll(ctx: AuthContext, args: PayrollListArgs) {
  const where: Prisma.TeacherSalaryWhereInput = {
    year: args.year, month: args.month,
    ...(args.status ? { status: args.status } : {}),
    ...scopeFilter(ctx),
    ...(args.q ? { teacher: { user: { name: { contains: args.q, mode: 'insensitive' } } } } : {}),
  };
  const [items, total, agg] = await Promise.all([
    db.teacherSalary.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip: args.skip, take: args.take,
      include: {
        teacher: { select: { id: true, employeeNo: true, user: { select: { name: true } } } },
      },
    }),
    db.teacherSalary.count({ where }),
    db.teacherSalary.aggregate({
      where,
      _sum: { baseAmount: true, bonus: true, deduction: true },
      _count: { _all: true },
    }),
  ]);
  const paidAgg = await db.teacherSalary.aggregate({
    where: { ...where, status: 'PAID' },
    _sum: { baseAmount: true, bonus: true, deduction: true },
    _count: { _all: true },
  });
  const sum = (a?: { baseAmount?: number | null; bonus?: number | null; deduction?: number | null }) =>
    (a?.baseAmount ?? 0) + (a?.bonus ?? 0) - (a?.deduction ?? 0);
  return {
    items: items.map((r) => ({
      id: r.id, year: r.year, month: r.month,
      teacherId: r.teacherId, teacherName: r.teacher.user.name, employeeNo: r.teacher.employeeNo,
      baseAmount: r.baseAmount, bonus: r.bonus, deduction: r.deduction,
      net: netOf(r), status: r.status, paidAt: r.paidAt, paidMethod: r.paidMethod, note: r.note,
    })),
    total,
    page: args.page, pageSize: args.pageSize,
    summary: {
      count: agg._count._all,
      expected: sum(agg._sum),
      paid: sum(paidAgg._sum),
      paidCount: paidAgg._count._all,
    },
  };
}

/** نطاق المعلم: مسجد أول حلقة غير مؤرشفة له — الحلقة المؤرشفة لا تفتح رواتب ولا تنسب نطاقاً */
async function teacherScope(teacherId: string) {
  const t = await db.teacher.findUnique({
    where: { id: teacherId },
    include: { halaqat: { where: { archivedAt: null }, take: 1, include: { mosque: { select: { id: true, complexId: true } } } } },
  });
  if (!t) throw badRequest('المعلم غير موجود');
  const mosque = t.halaqat[0]?.mosque;
  return { teacher: t, mosqueId: mosque?.id ?? null, complexId: mosque?.complexId ?? null };
}

export async function upsertPayroll(ctx: AuthContext, input: {
  teacherId: string; year: number; month: number;
  baseAmount: number; bonus: number; deduction: number; note?: string | null;
}) {
  const { mosqueId, complexId } = await teacherScope(input.teacherId);
  assertInScope(ctx, { mosqueId, complexId });
  if (!mosqueId) throw badRequest('المعلم غير منسند لأي حلقة — لا يمكن فتح راتب قبل إسناده');
  const existing = await db.teacherSalary.findUnique({
    where: { teacherId_year_month: { teacherId: input.teacherId, year: input.year, month: input.month } },
  });
  if (existing) {
    if (existing.status === 'PAID') throw forbidden('لا يمكن تعديل راتب معتمد الصرف — أرجعه إلى «مستحق» أولاً');
    // كتابة مشروطة ذرّية: اعتماد الصرف بين القراءة والكتابة لا يُتجاوز (count = 0 → رفض)
    const written = await db.teacherSalary.updateMany({
      where: { id: existing.id, status: { not: 'PAID' } },
      data: { baseAmount: input.baseAmount, bonus: input.bonus ?? 0, deduction: input.deduction ?? 0, note: input.note ?? undefined },
    });
    if (written.count === 0) throw forbidden('لا يمكن تعديل راتب معتمد الصرف — أرجعه إلى «مستحق» أولاً');
    return db.teacherSalary.findUniqueOrThrow({ where: { id: existing.id } });
  }
  return db.teacherSalary.create({
    data: {
      teacherId: input.teacherId, year: input.year, month: input.month,
      baseAmount: input.baseAmount, bonus: input.bonus ?? 0, deduction: input.deduction ?? 0,
      note: input.note ?? undefined,
      mosqueId, complexId,
    },
  });
}

export async function getPayrollOrThrow(ctx: AuthContext, id: string) {
  const row = await db.teacherSalary.findUnique({
    where: { id },
    include: { teacher: { include: { halaqat: { where: { archivedAt: null }, take: 1, include: { mosque: { select: { id: true, complexId: true } } } } } } },
  });
  if (!row) throw notFound('سطر الراتب غير موجود');
  const mosque = row.teacher.halaqat[0]?.mosque;
  assertInScope(ctx, { mosqueId: mosque?.id ?? row.mosqueId, complexId: mosque?.complexId ?? row.complexId });
  return row;
}

export async function markPaid(ctx: AuthContext, id: string, paidMethod: string | null) {
  const row = await getPayrollOrThrow(ctx, id);
  // تحديث شرطي ذرّي: طلبان متزامنان لا يصرفان مرتين — كان فحص الحالة ثم التحديث يسمح بعبور الطلبين معاً
  const res = await db.teacherSalary.updateMany({
    where: { id: row.id, status: { not: 'PAID' } },
    data: { status: 'PAID', paidAt: new Date(), paidMethod: paidMethod ?? undefined },
  });
  if (res.count === 0) throw forbidden('هذا السطر معتمد الصرف مسبقاً');
  return db.teacherSalary.findUniqueOrThrow({ where: { id: row.id } });
}

export async function updatePayroll(ctx: AuthContext, id: string, input: {
  baseAmount?: number; bonus?: number; deduction?: number; note?: string | null; status?: PayrollStatus;
}) {
  const row = await getPayrollOrThrow(ctx, id);
  // الاعتماد (PAID) حصري لمسار الصرف markPaid الذي يضبط paidAt؛ مسار التحديث العام لا يرفع الحالة
  if (!payrollUpdateAllowsStatus(input.status)) {
    throw forbidden('اعتماد الصرف يتم عبر مسار الصرف المخصص؛ لا يمكن رفع الحالة من هنا');
  }
  const amountsProvided = input.baseAmount !== undefined || input.bonus !== undefined || input.deduction !== undefined;
  if (amountsProvided && !payrollAmountsEditable(row.status, input.status)) {
    throw forbidden('لا يمكن تعديل مبالغ راتب معتمد الصرف — أرجعه إلى «مستحق» أولاً');
  }
  const reverting = input.status === 'PENDING' && row.status === 'PAID';
  // تحديث ذرّي مشروط بالحالة المقروءة: اعتماد/إرجاع متزامن بين القراءة والكتابة لا يُستبدل صامتاً
  const written = await db.teacherSalary.updateMany({
    where: { id: row.id, status: row.status },
    data: {
      baseAmount: input.baseAmount, bonus: input.bonus, deduction: input.deduction,
      note: input.note === undefined ? undefined : (input.note ?? undefined),
      ...(reverting ? { status: 'PENDING' as PayrollStatus, paidAt: null, paidMethod: null } : {}),
    },
  });
  if (written.count === 0) throw forbidden('تغيّرت حالة السطر أثناء التعديل — أعد المحاولة');
  return db.teacherSalary.findUniqueOrThrow({ where: { id: row.id } });
}
