// رموز بوابة ولي الأمر: عشوائية عالية، تُخزَّن مجزأة فقط، تُعرض مرة واحدة، قابلة للتدوير والإلغاء
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope } from '@/server/rbac';
import { createHash, randomBytes } from 'node:crypto';
import { APP_SECRET, TOKEN_ALPHABET, TOKEN_LENGTH } from '@/server/config';
import { portalLimits } from '@/server/modules/settings';
import { clampTokenTtlDays, MAX_TOKEN_DAYS } from '@/server/policies/tokens';

export { MAX_TOKEN_DAYS };
const DAY_MS = 24 * 60 * 60 * 1000;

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
  const days = clampTokenTtlDays(input.expiresInDays, (await portalLimits()).tokenTtlDays);
  const token = await db.guardianToken.create({
    data: {
      tokenHash: hashToken(raw),
      studentId: student.id,
      label: input.label ?? null,
      createdBy: ctx.userId,
      expiresAt: new Date(Date.now() + days * DAY_MS),
    },
  });
  return {
    token: raw,
    view: { id: token.id, studentId: student.id, studentName: student.name, label: token.label, createdAt: token.createdAt, revokedAt: null, expiresAt: token.expiresAt, lastUsedAt: null, activeSessions: 0 },
  };
}

/**
 * تدوير الرمز: إلغاء القديم وجلساته وإصدار البديل في معاملة واحدة.
 * الحجز الشرطي (revokedAt = null) هو نقطة التسلسل: من يخسر السباق بين تدويرين متزامنين
 * يرى count = 0 فيُرفض بدل أن ينشئ بديلاً ثانياً — لا يوجد أكثر من بديل نشط للرمز الواحد.
 */
export async function rotateToken(ctx: AuthContext, tokenId: string): Promise<{ token: string; view: TokenView }> {
  const defaultDays = (await portalLimits()).tokenTtlDays;
  return db.$transaction(async (tx) => {
    const old = await tx.guardianToken.findUnique({
      where: { id: tokenId },
      include: { student: { include: { mosque: true } } },
    });
    if (!old || old.revokedAt) throw notFound('الرمز غير موجود أو ملغى');
    assertInScope(ctx, { complexId: old.student.complexId, mosqueId: old.student.mosqueId });
    const now = new Date();
    const claimed = await tx.guardianToken.updateMany({
      where: { id: tokenId, revokedAt: null },
      data: { revokedAt: now },
    });
    if (claimed.count === 0) throw notFound('الرمز غير موجود أو ملغى');
    await tx.guardianSession.updateMany({
      where: { tokenId, revokedAt: null },
      data: { revokedAt: now },
    });
    const raw = generateToken();
    const days = clampTokenTtlDays(null, defaultDays);
    const created = await tx.guardianToken.create({
      data: {
        tokenHash: hashToken(raw),
        studentId: old.studentId,
        label: old.label,
        createdBy: ctx.userId,
        expiresAt: new Date(now.getTime() + days * DAY_MS),
        rotatedFromId: tokenId,
      },
    });
    return {
      token: raw,
      view: {
        id: created.id, studentId: old.studentId, studentName: old.student.name, label: created.label,
        createdAt: created.createdAt, revokedAt: null, expiresAt: created.expiresAt, lastUsedAt: null, activeSessions: 0,
      },
    };
  });
}

export async function revokeToken(ctx: AuthContext, tokenId: string) {
  return db.$transaction(async (tx) => {
    const token = await tx.guardianToken.findUnique({
      where: { id: tokenId },
      include: { student: { include: { mosque: true } } },
    });
    if (!token || token.revokedAt) throw notFound('الرمز غير موجود أو ملغى مسبقاً');
    assertInScope(ctx, { complexId: token.student.complexId, mosqueId: token.student.mosqueId });
    const now = new Date();
    // الإلغاء وجلساته في معاملة واحدة بشرط ذرّي: إلغاءان متزامنان لا يمران معاً
    const claimed = await tx.guardianToken.updateMany({
      where: { id: tokenId, revokedAt: null },
      data: { revokedAt: now },
    });
    if (claimed.count === 0) throw notFound('الرمز غير موجود أو ملغى مسبقاً');
    await tx.guardianSession.updateMany({
      where: { tokenId, revokedAt: null },
      data: { revokedAt: now },
    });
    return { ok: true };
  });
}
