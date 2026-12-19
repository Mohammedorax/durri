// قسم الخطط — خطط الطلاب: نسخة ثابتة (snapshot) من قالب الإدارة يسير عليها الطالب
// (حفظ/مراجعة/تراكمي) مع تسجيل التنفيذ بقيم أعمدة المتابعة — النطاق كجلسات التسميع:
// المعلم طلاب حلقاته، والمشرف نطاق مسجده/مجمعه، والإدارة الكل
import { Prisma, StudentPlanStatus } from '@prisma/client';
import { db } from '@/lib/db';
import { AuthContext, requireTeacherProfile } from '@/server/rbac';
import { badRequest, notFound } from '@/server/errors';
import { ListArgs } from './list';

const PLAN_STATUSES: StudentPlanStatus[] = ['ACTIVE', 'COMPLETED', 'ARCHIVED'];

/** نطاق الطلاب المشترك لكل استعلامات الخطط (المسجد/المجمع + حلقات المعلم) */
function studentScopeWhere(ctx: AuthContext): Prisma.StudentWhereInput {
  const scope: Prisma.StudentWhereInput = {};
  if (ctx.scopeType === 'mosque') scope.mosqueId = ctx.mosqueId!;
  else if (ctx.scopeType === 'complex') scope.complexId = ctx.complexId!;
  if (ctx.role === 'TEACHER') scope.halaqah = { teacherId: requireTeacherProfile(ctx) };
  return scope;
}

export interface StudentPlansListArgs extends ListArgs {
  studentId?: string;
  halaqahId?: string;
  status?: StudentPlanStatus;
}

export async function listPlans(ctx: AuthContext, args: StudentPlansListArgs) {
  const scope = studentScopeWhere(ctx);
  const where: Prisma.StudentPlanWhereInput = {
    student: {
      ...scope,
      ...(args.halaqahId ? { halaqahId: args.halaqahId } : {}),
    },
    ...(args.studentId ? { studentId: args.studentId } : {}),
    ...(args.status ? { status: args.status } : {}),
    ...(args.q
      ? { OR: [{ templateName: { contains: args.q, mode: 'insensitive' } }, { student: { name: { contains: args.q, mode: 'insensitive' } } }] }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.studentPlan.findMany({
      where,
      // الفرز الخادمي: تاريخ البدء أو الأحدث (المسار يقيد المفاتيح)
      orderBy: args.sort ? ({ [args.sort]: args.order ?? 'desc' } as Prisma.StudentPlanOrderByWithRelationInput) : { startDate: 'desc' },
      skip: args.skip, take: args.take,
      include: {
        student: { select: { id: true, name: true, studentCode: true, halaqah: { select: { name: true } } } },
        _count: { select: { rows: true } },
      },
    }),
    db.studentPlan.count({ where }),
  ]);
  return { items, total };
}

export interface CreatePlansInput {
  templateId: string;
  studentId?: string;
  halaqahId?: string;
  startDate: string;
  endDate?: string | null;
  notes?: string | null;
}

/** إنشاء خطة/خطط من قالب: لطالب واحد أو لكل طلاب حلقة — مع منع ازدواج الخطة النشطة */
export async function createPlansFromTemplate(ctx: AuthContext, input: CreatePlansInput) {
  const template = await db.planTemplate.findFirst({
    where: { id: input.templateId, archivedAt: null },
    include: {
      rows: { orderBy: { orderIndex: 'asc' } },
      columns: { orderBy: { orderIndex: 'asc' } },
    },
  });
  if (!template) throw notFound('القالب غير موجود أو مؤرشف');
  if (!template.rows.length) throw badRequest('القالب بلا صفوف — أكمله قبل إصدار الخطط');

  let students: { id: string }[];
  if (input.studentId) {
    students = await db.student.findMany({
      where: { id: input.studentId, archivedAt: null, ...studentScopeWhere(ctx) },
      select: { id: true },
    });
    if (!students.length) throw notFound('الطالب غير موجود أو خارج نطاقك');
  } else if (input.halaqahId) {
    students = await db.student.findMany({
      where: { halaqahId: input.halaqahId, archivedAt: null, ...studentScopeWhere(ctx) },
      select: { id: true },
      orderBy: { name: 'asc' },
    });
    if (!students.length) throw badRequest('لا طلاب نشطين في هذه الحلقة داخل نطاقك');
  } else {
    throw badRequest('حدد طالباً أو حلقة لصدور الخطة');
  }

  // منع الازدواج ذرّياً تحت قفل لكل قالب: الفحص والإنشاء في معاملة واحدة + فهرس فريد جزئي للخطط النشطة
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('student-plan-create'), hashtext(${input.templateId}))`;
    const existing = await tx.studentPlan.findMany({
      where: { templateId: template.id, status: 'ACTIVE', studentId: { in: students.map((s) => s.id) } },
      select: { studentId: true },
    });
    const existingIds = new Set(existing.map((e) => e.studentId));
    const targets = students.filter((s) => !existingIds.has(s.id));
    if (!targets.length) return { createdCount: 0, skippedCount: students.length, planIds: [] as string[] };

    const rowsData = template.rows.map((r) => ({
      orderIndex: r.orderIndex, title: r.title, kind: r.kind,
      target: r.target, frequency: r.frequency, required: r.required,
    }));
    const columnsData = template.columns.map((c) => ({
      orderIndex: c.orderIndex, label: c.label, type: c.type, required: c.required,
    }));

    const planIds: string[] = [];
    for (const s of targets) {
      const plan = await tx.studentPlan.create({
        data: {
          studentId: s.id,
          templateId: template.id,
          templateName: template.name,
          startDate: new Date(input.startDate),
          endDate: input.endDate ? new Date(input.endDate) : null,
          notes: input.notes ?? null,
          rows: { create: rowsData },
          columns: { create: columnsData },
        },
        select: { id: true },
      });
      planIds.push(plan.id);
    }
    return { createdCount: planIds.length, skippedCount: students.length - targets.length, planIds };
  });
}

export async function getPlan(ctx: AuthContext, id: string) {
  const plan = await db.studentPlan.findFirst({
    where: { id, student: studentScopeWhere(ctx) },
    include: {
      student: { select: { id: true, name: true, studentCode: true, halaqah: { select: { name: true } } } },
      rows: {
        orderBy: { orderIndex: 'asc' },
        include: {
          entries: {
            orderBy: { date: 'desc' },
            include: { fields: { include: { column: { select: { id: true, label: true, type: true } } } } },
          },
        },
      },
      columns: { orderBy: { orderIndex: 'asc' } },
    },
  });
  if (!plan) throw notFound('الخطة غير موجودة أو خارج نطاقك');
  return plan;
}

export interface UpdatePlanInput {
  status?: StudentPlanStatus;
  endDate?: string | null;
  notes?: string | null;
}

export async function updatePlan(ctx: AuthContext, id: string, input: UpdatePlanInput) {
  const existing = await db.studentPlan.findFirst({ where: { id, student: studentScopeWhere(ctx) } });
  if (!existing) throw notFound('الخطة غير موجودة أو خارج نطاقك');
  return db.studentPlan.update({
    where: { id },
    data: {
      ...(input.status ? { status: input.status } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate ? new Date(input.endDate) : null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });
}

export async function deletePlan(ctx: AuthContext, id: string) {
  const existing = await db.studentPlan.findFirst({ where: { id, student: studentScopeWhere(ctx) } });
  if (!existing) throw notFound('الخطة غير موجودة أو خارج نطاقك');
  await db.studentPlan.delete({ where: { id } });
  return { ok: true };
}

export interface EntryFieldInput { columnId: string; value: string; }

export interface AddEntryInput {
  rowId: string;
  date: string;
  note?: string | null;
  fields?: EntryFieldInput[];
}

/** تسجيل تنفيذ بند: تاريخ + قيم أعمدة المتابعة + ملاحظة — الأعمدة المطلوبة تُفرض */
export async function addEntry(ctx: AuthContext, input: AddEntryInput) {
  const row = await db.studentPlanRow.findFirst({
    where: { id: input.rowId, plan: { student: studentScopeWhere(ctx) } },
    include: {
      plan: {
        select: { id: true, columns: { orderBy: { orderIndex: 'asc' } } },
      },
    },
  });
  if (!row) throw notFound('بند الخطة غير موجود أو خارج نطاقك');
  const columns = row.plan.columns;
  const fields = input.fields ?? [];
  const byId = new Map(fields.map((f) => [f.columnId, f.value]));
  for (const f of fields) {
    const col = columns.find((c) => c.id === f.columnId);
    if (!col) throw badRequest('عمود متابعة لا يتبع هذه الخطة');
    if (col.type === 'NUMBER' && Number.isNaN(Number(f.value))) throw badRequest(`قيمة العمود «${col.label}» يجب أن تكون رقماً`);
    if (col.type === 'DATE' && !/^\d{4}-\d{2}-\d{2}$/.test(f.value)) throw badRequest(`قيمة العمود «${col.label}» يجب أن تكون تاريخاً بصيغة YYYY-MM-DD`);
  }
  for (const col of columns.filter((c) => c.required)) {
    const v = byId.get(col.id);
    if (v == null || v === '') throw badRequest(`عمود «${col.label}» مطلوب في التسجيل`);
  }
  return db.planEntry.create({
    data: {
      rowId: row.id,
      date: new Date(input.date),
      note: input.note ?? null,
      fields: { create: fields.map((f) => ({ columnId: f.columnId, value: f.value })) },
    },
    include: { fields: true },
  });
}

export async function deleteEntry(ctx: AuthContext, entryId: string) {
  const entry = await db.planEntry.findFirst({
    where: { id: entryId, row: { plan: { student: studentScopeWhere(ctx) } } },
    select: { id: true },
  });
  if (!entry) throw notFound('التسجيل غير موجود أو خارج نطاقك');
  await db.planEntry.delete({ where: { id: entry.id } });
  return { ok: true };
}

export { PLAN_STATUSES };
