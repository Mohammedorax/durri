// قسم الخطط — قوالب الإدارة: تصميم صفوف (حفظ/مراجعة/تراكمي/أخرى) وأعمدة متابعة حرة
// القوالب أصول إدارية عامة: القراءة لكل الموظفين، والتصميم للإدارة (plan-templates:manage)
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { AuthContext } from '@/server/rbac';
import { badRequest, notFound } from '@/server/errors';
import { ListArgs } from './list';

export const MAX_TEMPLATE_ROWS = 50;
export const MAX_TEMPLATE_COLUMNS = 12;

export interface TemplateRowInput {
  title: string;
  kind: 'MEMORIZE' | 'REVIEW' | 'CUMULATIVE' | 'OTHER';
  target?: string | null;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'ONCE';
  required: boolean;
}

export interface TemplateColumnInput {
  label: string;
  type: 'TEXT' | 'NUMBER' | 'DATE';
  required: boolean;
}

export interface TemplateInput {
  name: string;
  description?: string | null;
  rows: TemplateRowInput[];
  columns: TemplateColumnInput[];
}

export async function listTemplates(ctx: AuthContext, args: ListArgs) {
  const where: Prisma.PlanTemplateWhereInput = {
    ...(args.includeArchived ? {} : { archivedAt: null }),
    ...(args.q
      ? { OR: [{ name: { contains: args.q, mode: 'insensitive' } }, { description: { contains: args.q, mode: 'insensitive' } }] }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.planTemplate.findMany({
      where,
      // الفرز الخادمي: الاسم أو الأحدث (المسار يقيد المفاتيح)
      orderBy: args.sort ? ({ [args.sort]: args.order ?? 'desc' } as Prisma.PlanTemplateOrderByWithRelationInput) : { createdAt: 'desc' },
      skip: args.skip, take: args.take,
      include: { _count: { select: { rows: true, columns: true, studentPlans: true } } },
    }),
    db.planTemplate.count({ where }),
  ]);
  return { items, total };
}

export async function getTemplate(ctx: AuthContext, id: string) {
  const template = await db.planTemplate.findUnique({
    where: { id },
    include: {
      rows: { orderBy: { orderIndex: 'asc' } },
      columns: { orderBy: { orderIndex: 'asc' } },
      _count: { select: { studentPlans: true } },
    },
  });
  if (!template) throw notFound('القالب غير موجود');
  return template;
}

export async function createTemplate(ctx: AuthContext, input: TemplateInput) {
  if (!input.rows.length) throw badRequest('القالب يحتاج بنداً واحداً على الأقل');
  return db.planTemplate.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      rows: {
        create: input.rows.map((r, i) => ({
          orderIndex: i, title: r.title, kind: r.kind,
          target: r.target ?? null, frequency: r.frequency, required: r.required,
        })),
      },
      columns: {
        create: input.columns.map((c, i) => ({
          orderIndex: i, label: c.label, type: c.type, required: c.required,
        })),
      },
    },
    include: { rows: { orderBy: { orderIndex: 'asc' } }, columns: { orderBy: { orderIndex: 'asc' } } },
  });
}

export async function updateTemplate(ctx: AuthContext, id: string, input: TemplateInput) {
  if (!input.rows.length) throw badRequest('القالب يحتاج بنداً واحداً على الأقل');
  const existing = await db.planTemplate.findUnique({ where: { id } });
  if (!existing) throw notFound('القالب غير موجود');
  // استبدال الصفوف والأعمدة كلياً — خطط الطلاب الحالية صور ثابتة فلا تتأثر بتعديل القالب
  return db.$transaction(async (tx) => {
    await Promise.all([
      tx.planTemplateRow.deleteMany({ where: { templateId: id } }),
      tx.planTemplateColumn.deleteMany({ where: { templateId: id } }),
    ]);
    return tx.planTemplate.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description ?? null,
        rows: {
          create: input.rows.map((r, i) => ({
            orderIndex: i, title: r.title, kind: r.kind,
            target: r.target ?? null, frequency: r.frequency, required: r.required,
          })),
        },
        columns: {
          create: input.columns.map((c, i) => ({
            orderIndex: i, label: c.label, type: c.type, required: c.required,
          })),
        },
      },
      include: { rows: { orderBy: { orderIndex: 'asc' } }, columns: { orderBy: { orderIndex: 'asc' } } },
    });
  });
}

export async function setTemplateArchived(ctx: AuthContext, id: string, archived: boolean) {
  const existing = await db.planTemplate.findUnique({ where: { id } });
  if (!existing) throw notFound('القالب غير موجود');
  return db.planTemplate.update({
    where: { id },
    data: { archivedAt: archived ? new Date() : null },
  });
}

export async function deleteTemplate(ctx: AuthContext, id: string) {
  const existing = await db.planTemplate.findUnique({ where: { id } });
  if (!existing) throw notFound('القالب غير موجود');
  // الخطط الصادرة عن القالب تبقى بصورها (templateId SetNull) — لا فقدان للبيانات
  await db.planTemplate.delete({ where: { id } });
  return { ok: true };
}
