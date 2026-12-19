// رموز بوابة ولي الأمر: عشوائية عالية، تُخزَّن مجزأة فقط، تُعرض مرة واحدة، قابلة للتدوير والإلغاء
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope } from '@/server/rbac';
import { createHash, randomBytes } from 'node:crypto';
import { APP_SECRET, TOKEN_ALPHABET, TOKEN_LENGTH } from '@/server/config';
import { portalLimits } from '@/server/modules/settings';

/** سقف صلاحية الرمز: الرمز الأبدي أو طويل الأمد خطر أمني — قيمة الإعداد لا تتجاوزه */
export const MAX_TOKEN_DAYS = 365;

export function hashToken(token: string): string {
  return createHash('sha256').update(`${token}:${APP_SECRET}`).digest('hex');
}

function generateToken(): string {
  const bytes = randomBytes(TOKEN_LENGTH);
  let out = '';
  for (let i = 0; i < TOKEN_LENGTH; i++) out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4, 10)}-${out.slice(10, 16)}-${out.slice(16, 22)}-${out.slice(22)}`;
}

export interface TokenView {
  id: string;
  studentId: string;
  studentName: string;
  label: string | null;
  createdAt: Date;
  revokedAt: Date | null;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  activeSessions: number;
}

/** قائمة الرموز — بدون أي تجزئة أو معلومات حساسة */
export async function listTokens(ctx: AuthContext, studentId?: string): Promise<TokenView[]> {
  const tokens = await db.guardianToken.findMany({
    where: {
      revokedAt: null,
      ...(studentId ? { studentId } : {}),
      // فلترة النطاق في الاستعلام نفسه حتى لا تُقتطع النتيجة عند 200 قبل الفلترة
      student: ctx.scopeType === 'mosque'
        ? { mosque: { id: ctx.mosqueId! } }
        : ctx.scopeType === 'complex'
          ? { mosque: { complexId: ctx.complexId! } }
          : undefined,
    },
    include: {
      student: {
        select: { id: true, name: true, mosqueId: true, complexId: true, mosque: { select: { complexId: true } } },
      },
      sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return tokens.map((t) => ({
    id: t.id,
    studentId: t.studentId,
    studentName: t.student.name,
    label: t.label,
    createdAt: t.createdAt,
    revokedAt: t.revokedAt,
    expiresAt: t.expiresAt,
    lastUsedAt: t.lastUsedAt,
    activeSessions: t.sessions.length,
  }));
}

export interface CreateTokenInput {
  studentId: string;
  label?: string | null;
  expiresInDays?: number | null;
}

/** إصدار رمز جديد — يُعاد الرمز الخام مرة واحدة فقط ولا يمكن استرجاعه لاحقاً */
export async function createToken(ctx: AuthContext, input: CreateTokenInput): Promise<{ token: string; view: TokenView }> {
  const student = await db.student.findUnique({ where: { id: input.studentId }, include: { mosque: true } });
  if (!student || student.archivedAt) throw notFound('الطالب غير موجود');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  const raw = generateToken();
  // المدة: اختيار المستخدم وإلا الافتراضية من الإعدادات («صلاحية الرمز»)، وسقف 365 يوماً لا يُتجاوز
  const days = Math.min(Math.max(input.expiresInDays ?? (await portalLimits()).tokenTtlDays, 1), MAX_TOKEN_DAYS);
  const token = await db.guardianToken.create({
    data: {
      tokenHash: hashToken(raw),
      studentId: student.id,
      label: input.label ?? null,
      createdBy: ctx.userId,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
    },
  });
  return {
    token: raw,
    view: { id: token.id, studentId: student.id, studentName: student.name, label: token.label, createdAt: token.createdAt, revokedAt: null, expiresAt: token.expiresAt, lastUsedAt: null, activeSessions: 0 },
  };
}

/** تدوير الرمز: إلغاء القديم وجلسته وإصدار بديل مرتبط بنفس الطالب */
export async function rotateToken(ctx: AuthContext, tokenId: string): Promise<{ token: string; view: TokenView }> {
  const old = await db.guardianToken.findUnique({
    where: { id: tokenId },
    include: { student: { include: { mosque: true } } },
  });
  if (!old || old.revokedAt) throw notFound('الرمز غير موجود أو ملغى');
  assertInScope(ctx, { complexId: old.student.complexId, mosqueId: old.student.mosqueId });
  // الإلغاء أولاً: يضمن ألا يوجد أكثر من رمز نشط واحد حتى لو فشل خطوة لاحقة (قابل للاسترداد بإصدار رمز جديد)
  await db.$transaction([
    db.guardianToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } }),
    db.guardianSession.updateMany({ where: { tokenId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  const created = await createToken(ctx, { studentId: old.studentId, label: old.label, expiresInDays: null });
  await db.guardianToken.update({ where: { id: created.view.id }, data: { rotatedFromId: tokenId } });
  return created;
}

export async function revokeToken(ctx: AuthContext, tokenId: string) {
  const token = await db.guardianToken.findUnique({
    where: { id: tokenId },
    include: { student: { include: { mosque: true } } },
  });
  if (!token || token.revokedAt) throw notFound('الرمز غير موجود أو ملغى مسبقاً');
  assertInScope(ctx, { complexId: token.student.complexId, mosqueId: token.student.mosqueId });
  // الإلغاء وجلساته في معاملة واحدة: لا حالة وسطية برمز ملغى وجلسة حية
  await db.$transaction([
    db.guardianToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } }),
    db.guardianSession.updateMany({ where: { tokenId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  return { ok: true };
}
