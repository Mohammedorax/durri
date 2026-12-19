// فحص اتصال قاعدة البيانات لصفحة حالة الخدمة (بمهلة قصيرة كي لا تتعطل الصفحة عند انقطاع القاعدة)
import { db } from '@/lib/db';

export async function databaseOk(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3500); }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
