// تجزئة كلمات المرور بـ scrypt (بدون مكتبات خارجية)
// N=2^17 وفق توصية OWASP 2024 — التحقق يقرأ المعاملات من الوسم ذاتياً فالتجزئات القديمة (N=2^14) تبقى صالحة
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 131072, R = 8, P = 1, KEYLEN = 64;
// N=2^17 مع r=8 يحتاج 128·N·r ≈ 128MB ذاكرة داخلية — أكبر من maxmem الافتراضي في node:crypto (32MB)
const SCRYPT_MAXMEM = 256 * 1024 * 1024;

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, keylen, { N, r: R, p: P, maxmem: SCRYPT_MAXMEM }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

/** يُرجع بصيغة s2$N$R$P$salt$hash بالست عشري */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEYLEN);
  return `s2$${N}$${R}$${P}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

/** هل التجزئة المخزنة أضعف من معاملاتنا الحالية؟ (ترقية تدريجية عند الدخول) */
export function needsRehash(stored: string): boolean {
  const n = Number(stored.split('$')[1]);
  return !Number.isFinite(n) || n < N;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split('$');
    if (parts.length !== 6 || parts[0] !== 's2') return false;
    const [, nStr, rStr, pStr, saltHex, hashHex] = parts;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await new Promise<Buffer>((resolve, reject) => {
      scrypt(password.normalize('NFKC'), Buffer.from(saltHex, 'hex'), expected.length, {
        N: Number(nStr), r: Number(rStr), p: Number(pStr), maxmem: SCRYPT_MAXMEM,
      }, (err, key) => { if (err) reject(err); else resolve(key); });
    });
    return timingSafeEqual(expected, actual);
  } catch (err) {
    // فشل التحقق لسبب تقني (ذاكرة/وسم تالف) لا يجوز ابتلاعه صامتاً — سجل خادمياً للمراقبة
    console.error('[passwords] verify failed with technical error', err);
    return false;
  }
}
