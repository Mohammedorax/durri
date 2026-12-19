// تشفير متماثل للبيانات الحساسة المؤقتة في قاعدة البيانات (مثل كلمات مرور ملف الاستيراد
// بين المعاينة والتنفيذ) — AES-256-GCM بمفتاح مشتق من APP_SECRET، لا يُخزَّن النص الصريح أبداً
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { APP_SECRET } from './config';

const KEY = createHash('sha256').update(`qh-secret:${APP_SECRET}`).digest();
const PREFIX = 'v1';

/** يشفّر نصاً ويعيده بصيغة v1:iv:tag:cipher (كلها base64) */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [PREFIX, iv.toString('base64'), cipher.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}

/** يفك تشفير ما أنتجه encryptSecret؛ النص الذي لا يحمل البادئة يعاد كما هو (وظيفة قديمة سابقة للتشفير) */
export function decryptSecret(payload: string): string {
  if (!payload.startsWith(`${PREFIX}:`)) return payload;
  const [kind, iv, tag, data] = payload.split(':');
  if (kind !== PREFIX || !iv || !tag || !data) throw new Error('قيمة مشفّرة بصيغة غير معروفة');
  const decipher = createDecipheriv('aes-256-gcm', KEY, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
}
