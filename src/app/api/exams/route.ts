// مسارات الاختبارات: قائمة مع ملخص + تسجيل اختبار
import { NextRequest } from 'next/server';
import { handle, json, parseJson, assertMutationAllowed, dateParam, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { parseListArgs } from '@/server/modules/list';
import { listExams, createExam } from '@/server/modules/exams';
import { examSchema } from '@/server/modules/schemas';
import { logAudit } from '@/server/audit';
import { ExamKind } from '@prisma/client';

const EXAM_KINDS = ['MONTHLY', 'FINAL', 'PLACEMENT'] as const satisfies readonly ExamKind[];

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'exams:read');
    const url = req.nextUrl;
    return json(await listExams(ctx, {
      ...parseListArgs(url, ['date', 'createdAt']),
      studentId: url.searchParams.get('studentId') || undefined,
      halaqahId: url.searchParams.get('halaqahId') || undefined,
      kind: enumParam(url, 'kind', EXAM_KINDS),
      from: dateParam(url, 'from'),
      to: dateParam(url, 'to'),
    }));
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'exams:manage');
    const input = await parseJson(req, examSchema);
    const row = await createExam(ctx, input);
    await logAudit({
      actorId: ctx.userId, actorName: ctx.name, role: ctx.role,
      action: 'exam.create', entity: 'exam', entityId: row.id,
      mosqueId: row.mosqueId, complexId: row.complexId,
      summary: `تسجيل ${input.kind === 'FINAL' ? 'اختبار نهائي' : input.kind === 'PLACEMENT' ? 'اختبار تحديد مستوى' : 'اختبار شهري'}${input.score != null ? ` — الدرجة ${input.score}/100` : ''}`,
    });
    return json(row, { status: 201 });
  });
}
