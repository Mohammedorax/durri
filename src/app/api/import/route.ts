import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handle, json, assertMutationAllowed, parseJson, readBodyLimited, readBodyBytesLimited, drainBody } from '@/server/api';
import { ApiError } from '@/server/errors';
import { requireAuth, requirePermission } from '@/server/rbac';
import { previewImport, commitImport, getImportReport, IMPORT_ENTITIES, ImportEntity } from '@/server/modules/import';
import { logAudit } from '@/server/audit';
import { requestLang, translateServerMessage } from '@/server/lang';

/** ترجمة حقول السبب/التسميات في استجابات الاستيراد عند لغة الواجهة الإنجليزية */
function localizeImportPayload<T extends object>(payload: T, en: boolean): T {
  if (!en) return payload;
  const loc = (s: string) => translateServerMessage(s, 'en');
  const out: Record<string, unknown> = { ...(payload as Record<string, unknown>) };
  if (Array.isArray(out.sample)) {
    out.sample = (out.sample as Record<string, unknown>[]).map((r) => (typeof r.reason === 'string' ? { ...r, reason: loc(r.reason) } : r));
  }
  if (out.labels && typeof out.labels === 'object') {
    out.labels = Object.fromEntries(Object.entries(out.labels as Record<string, string>).map(([k, v]) => [k, loc(v)]));
  }
  if (out.report && typeof out.report === 'object') {
    const rep = out.report as Record<string, unknown>;
    if (Array.isArray(rep.rejectedAtCommit)) {
      out.report = { ...rep, rejectedAtCommit: (rep.rejectedAtCommit as Record<string, unknown>[]).map((r) => (typeof r.reason === 'string' ? { ...r, reason: loc(r.reason) } : r)) };
    }
  }
  if (Array.isArray(out.rejectedAtCommit)) {
    out.rejectedAtCommit = (out.rejectedAtCommit as Record<string, unknown>[]).map((r) => (typeof r.reason === 'string' ? { ...r, reason: loc(r.reason) } : r));
  }
  return out as T;
}

const MAX_CSV_BYTES = 2 * 1024 * 1024;
/** سقف جسم طلب الاستيراد: الملف + أعمدة نصية (حتى 4 بايتات للحرف) + هامش لأغلفة multipart */
const MAX_IMPORT_BODY = MAX_CSV_BYTES * 4 + 64 * 1024;

const commitSchema = z.object({ jobId: z.string().min(1, 'معرّف المهمة مطلوب') });

/** معاينة الاستيراد: يقبل JSON {entity, csv} أو multipart مع ملف csv */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertMutationAllowed(req);
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'imports:manage');
    const en = (await requestLang()) === 'en';
    const loc = (s: string) => (en ? translateServerMessage(s, 'en') : s);
    const url = req.nextUrl;
    if (url.searchParams.get('action') === 'commit') {
      const { jobId } = await parseJson(req, commitSchema);
      const report = await commitImport(ctx, jobId);
      await logAudit({ actorId: ctx.userId, actorName: ctx.name, role: ctx.role, action: 'import.commit', entity: 'importJob', entityId: jobId, summary: `تنفيذ استيراد: أُضيف ${report.created} سجلاً` });
      return json(localizeImportPayload(report, en));
    }
    // فحص الحجم قبل أي قراءة: الترويسة أولاً ثم قارئ بحد أثناء القراءة (طلبات chunked) —
    // والرفض بعد استهلاك الجسم (drainBody) ليبقى اتصال keep-alive صالحاً للطلب التالي
    if (Number(req.headers.get('content-length') ?? 0) > MAX_IMPORT_BODY) {
      await drainBody(req);
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم الطلب يتجاوز الحد المسموح (2MB للملف)');
    }
    const contentType = req.headers.get('content-type') ?? '';
    let entity: ImportEntity | undefined;
    let csvText: string | undefined;
    let fileName: string | undefined;
    if (contentType.includes('multipart/form-data')) {
      // قراءة متدفقة بحد بايتات فعلي قبل formData(): غياب Content-Length لا يسمح بجسم غير محدود
      const bytes = await readBodyBytesLimited(req, MAX_IMPORT_BODY);
      const parsed = new Request('http://import.local/', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body: new Blob([bytes as BlobPart], { type: contentType }),
      });
      const form = await parsed.formData();
      entity = form.get('entity') as ImportEntity | undefined;
      fileName = (form.get('fileName') as string) || undefined;
      const file = form.get('file');
      if (file && typeof file !== 'string') {
        if (file.size > MAX_CSV_BYTES) {
          throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'حجم الملف يتجاوز 2MB');
        }
        csvText = await file.text();
        fileName = fileName ?? file.name;
      } else {
        csvText = (form.get('csv') as string) || undefined;
      }
    } else {
      // قراءة بحد بدل req.json() (كان يقرأ الجسم كاملاً بأي حجم قبل فحص محتواه)
      const raw = await readBodyLimited(req, MAX_IMPORT_BODY);
      let body: { entity?: ImportEntity; csv?: string; fileName?: string } | null = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
      entity = body?.entity;
      csvText = body?.csv;
      fileName = body?.fileName;
    }
    if (!entity || !IMPORT_ENTITIES[entity]) {
      return json({ error: { code: 'BAD_REQUEST', message: loc('نوع البيانات غير معروف؛ المتاح: students، teachers') } }, { status: 400 });
    }
    // استيراد المعلمين ينشئ حساب دخول: يخضع لصلاحية إدارة المعلمين لا لصلاحية الاستيراد وحدها
    if (entity === 'teachers') requirePermission(ctx, 'teachers:manage');
    if (!csvText || csvText.length > MAX_CSV_BYTES) {
      return json({ error: { code: 'BAD_REQUEST', message: loc('محتوى CSV مطلوب (حتى 2MB)') } }, { status: 400 });
    }
    const preview = await previewImport(ctx, entity, csvText, fileName);
    return json(localizeImportPayload(preview, en));
  });
}

/** تقرير مهمة سابقة */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    requirePermission(ctx, 'imports:manage');
    const en = (await requestLang()) === 'en';
    const jobId = req.nextUrl.searchParams.get('jobId');
    if (!jobId) return json({ error: { code: 'BAD_REQUEST', message: en ? 'jobId is required' : 'jobId مطلوب' } }, { status: 400 });
    return json(localizeImportPayload(await getImportReport(ctx, jobId), en));
  });
}
