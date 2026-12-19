// قوالب الخطط: القائمة والإنشاء — القراءة للموظفين، والتصميم للإدارة (plan-templates:manage)
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { createTemplate, listTemplates } from '@/server/modules/plan-templates';
import { logAudit } from '@/server/audit';

const KINDS = ['MEMORIZE', 'REVIEW', 'CUMULATIVE', 'OTHER'] as const;
const FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY', 'ONCE'] as const;
const COLUMN_TYPES = ['TEXT', 'NUMBER', 'DATE'] as const;

const rowSchema = z.object({
  title: z.string().min(1, 'عنوان البند مطلوب').max(200),
  kind: z.enum(KINDS),
  target: z.string().max(200).optional().nullable(),
  frequency: z.enum(FREQUENCIES),
  required: z.boolean().default(true),
});

const columnSchema = z.object({
  label: z.string().min(1, 'تسمية العمود مطلوبة').max(120),
  type: z.enum(COLUMN_TYPES),
  required: z.boolean().default(false),
});

export const templateSchema = z.object({
  name: z.string().min(2, 'اسم القالب مطلوب').max(120),
  description: z.string().max(500).optional().nullable(),
  rows: z.array(rowSchema).min(1, 'القالب يحتاج بنداً واحداً على الأقل').max(50),
  columns: z.array(columnSchema).max(12).default([]),
});

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plan-templates:read');
    return json(await listTemplates(ctx, parseListArgs(req.nextUrl, ['name', 'createdAt'])));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'plan-templates:manage');
    const input = await parseJson(req, templateSchema);
    const created = await createTemplate(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'planTemplate.create', entity: 'planTemplate', entityId: created.id,
      summary: `تصميم قالب خطة «${input.name}» بـ${input.rows.length} بنداً و${input.columns.length} عموداً`,
    });
    return json(created, { status: 201 });
  });
}
