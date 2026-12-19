// نموذج TLA-ts (بعد الإصلاح): دورة رموز بوابة ولي الأمر.
// rotateToken أصبحت معاملة واحدة: حجز شرطي (revokedAt = null) + إلغاء الجلسات + إنشاء البديل.
// دخول البوابة يحجز الرمز داخل نفس معاملة إنشاء الجلسة. المراجع: tokens.ts و api/portal/route.ts.
// الحدود: رمز أصلي واحد، فاعلان (A/B)، ولا يُنمذج انتهاء الصلاحية الزمني.
import { clampTokenTtlDays, MAX_TOKEN_DAYS } from '../src/server/policies/tokens.ts';

let token: 'active' | 'revoked' = 'active';
let childA: 'none' | 'active' = 'none';
let childB: 'none' | 'active' = 'none';
let portalSession: boolean = false;
let issuedTtl: number = 90;

// ── rotateToken(A): المعاملة الذرّية — لا يقدر تدوير آخر أن يقتحم بين الحجز والإنشاء ──
export const rotateA = () => {
  if (token !== 'active') return;
  token = 'revoked';
  portalSession = false;
  childA = 'active';
};

// ── rotateToken(B): المسار نفسه؛ بعد حجز A يصبح الرمز ملغى فيُرفض B ──
export const rotateB = () => {
  if (token !== 'active') return;
  token = 'revoked';
  portalSession = false;
  childB = 'active';
};

// ── POST /api/portal: حجز الرمز (updateMany حيث revokedAt = null) وإنشاء الجلسة في معاملة واحدة ──
export const portalLogin = () => {
  if (token !== 'active' || portalSession) return;
  portalSession = true;
};

// ── الإصدار: clampTokenTtlDays هو نفسه المستخدم في createToken ──
export const setTtl = (requested: -5 | 0 | 1 | 30 | 365 | 400 | 1000) => {
  issuedTtl = clampTokenTtlDays(requested, 90);
};

// ── الثوابت ──
// إعادة تدوير الرمز نفسه لا تنتج بديلين نشطين (الحجز الشرطي يمنع الثاني)
export const oneSuccessorPerToken = () => !(childA === 'active' && childB === 'active');
// الرمز الملغى لا تبقى له جلسة بوابة حية
export const revokedTokenHasNoPortalSession = () => token === 'active' || !portalSession;
// صلاحية الرمز المصدر تبقى داخل [1, MAX_TOKEN_DAYS]
export const ttlWithinPolicy = () => issuedTtl >= 1 && issuedTtl <= MAX_TOKEN_DAYS;
