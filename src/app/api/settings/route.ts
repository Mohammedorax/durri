import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, parseJson, assertMutationAllowed } from '@/server/api';
import { requireAuth, requirePermission, assertInScope, type AuthContext } from '@/server/rbac';
import { allSectionsWithMeta, previewSettingChange, saveSectionValue, resetSection, listFieldConfigs, upsertFieldConfigs, resetFieldConfigs } from '@/server/modules/settings';
import { logAudit } from '@/server/audit';

/** من يكتب الإعدادات؟ صاحب settings:manage يدير كل شيء، ومدير المجمع (settings:identity)
 *  يخصص هوية مجمعه فقط: السمة والشعار وهوية الطباعة بكل أقسامها (الشهادات/التقارير/الخطط) */
const IDENTITY_SECTIONS = new Set(['identity', 'report', 'certificatePrint', 'planPrint']);
function canWriteSettings(ctx: AuthContext, section: string, complexId: string | null): boolean {
  if (ctx.permissions.includes('*') || ctx.permissions.includes('settings:manage')) return true;
  return IDENTITY_SECTIONS.has(section) && !!complexId && ctx.permissions.includes('settings:identity');
}

/** عرض كل الأقسام مع تمييز الافتراضي عن الاستثناء، أو الحقول المخصصة عبر ?fields=1 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'settings:read');
    const url = req.nextUrl;
    const complexId = url.searchParams.get('complexId');
    // حاجز النطاق: من يملك settings:read لمجمعًا لا يقرأ إعدادات مجمع آخر عبر الاستعلام
    if (complexId) assertInScope(ctx, { complexId });
    if (url.searchParams.get('fields') === '1') {
      return json(await listFieldConfigs(ctx, complexId));
    }
    return json(await allSectionsWithMeta(ctx, complexId));
  });
}

const saveSchema = z.object({
  section: z.string().min(1),
  complexId: z.string().optional().nullable(),
  value: z.record(z.string(), z.unknown()),
});

const previewSchema = saveSchema;

const fieldsSchema = z.object({
  complexId: z.string().optional().nullable(),
  entries: z.array(z.object({
    target: z.enum(['STUDENT', 'TEACHER']),
    fieldKey: z.string().min(1).max(30),
    label: z.string().min(1).max(80),
    fieldType: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN']),
    required: z.boolean().optional(),
    visible: z.boolean().optional(),
    orderIndex: z.number().int().min(0).max(999).optional(),
    options: z.array(z.string().max(80)).max(50).optional().nullable(),
  })).max(60),
});

const resetSchema = z.object({
  section: z.string().optional(),
  complexId: z.string().optional().nullable(),
  fieldsTarget: z.enum(['STUDENT', 'TEACHER']).optional(),
});

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    const url = req.nextUrl;
    const action = url.searchParams.get('action');
    if (action === 'preview') {
      const input = await parseJson(req, previewSchema);
      // نطاق المجمع يُفرض قبل قراءة أي إعداد: مدير المجمع لا يعاين إعدادات مجمع آخر
      if (input.complexId) assertInScope(ctx, { complexId: input.complexId });
      if (!canWriteSettings(ctx, input.section, input.complexId ?? null)) {
        return json({ error: { code: 'FORBIDDEN', message: 'لا تملك صلاحية تعديل هذه الإعدادات' } }, { status: 403 });
      }
      return json(await previewSettingChange(input.section, input.complexId ?? null, input.value));
    }
    return json({ error: { code: 'BAD_REQUEST', message: 'إجراء غير معروف' } }, { status: 400 });
  });
}

export async function PUT(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    const url = req.nextUrl;
    const action = url.searchParams.get('action');
    if (action === 'fields') {
      requirePermission(ctx, 'settings:manage');
      const input = await parseJson(req, fieldsSchema);
      const result = await upsertFieldConfigs(ctx, input.complexId ?? null, input.entries);
      await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'settings.fields', entity: 'fieldConfig', summary: `تحديث ${result.saved} حقل مخصص` });
      return json(result);
    }
    if (action === 'reset') {
      const input = await parseJson(req, resetSchema);
      if (input.fieldsTarget) {
        requirePermission(ctx, 'settings:manage');
        await resetFieldConfigs(ctx, input.complexId ?? null, input.fieldsTarget);
        await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'settings.fields.reset', summary: `استرجاع الحقول الافتراضية (${input.fieldsTarget})` });
        return json({ ok: true });
      }
      if (!input.section) return json({ error: { code: 'BAD_REQUEST', message: 'القسم مطلوب' } }, { status: 400 });
      if (!canWriteSettings(ctx, input.section, input.complexId ?? null)) {
        return json({ error: { code: 'FORBIDDEN', message: 'لا تملك صلاحية تعديل هذه الإعدادات' } }, { status: 403 });
      }
      const result = await resetSection(ctx, input.section, input.complexId ?? null);
      await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'settings.section.reset', entity: 'setting', summary: `استرجاع افتراضي القسم ${input.section}` });
      return json(result);
    }
    // حفظ قسم عادي
    const input = await parseJson(req, saveSchema);
    if (!canWriteSettings(ctx, input.section, input.complexId ?? null)) {
      return json({ error: { code: 'FORBIDDEN', message: 'لا تملك صلاحية تعديل هذه الإعدادات — تخصيص الهوية يتم ضمن نطاق مجمعك فقط' } }, { status: 403 });
    }
    const result = await saveSectionValue(ctx, input.section, input.complexId ?? null, input.value);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'settings.section.save', entity: 'setting', entityId: input.section,
      complexId: input.complexId ?? undefined,
      summary: `حفظ إعدادات القسم ${input.section}${result.savedAsOverride ? ' (استثناء مجمع)' : ''}`,
    });
    return json(result);
  });
}
