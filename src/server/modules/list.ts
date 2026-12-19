// تحليل معاملات القوائم المشتركة
import { badRequest } from '@/server/errors';

const SORT_RE = /^[a-zA-Z_]+$/;

export interface ListArgs {
  q?: string;
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sort?: string;
  order?: 'asc' | 'desc';
  includeArchived?: boolean;
}

export function parseListArgs(url: URL, allowedSorts: string[]): ListArgs {
  // سقف الصفحة: يمنع offset ضخماً يستهلك قاعدة البيانات (الحد الأعلى 10,000 صفحة)
  const page = Math.min(10_000, Math.max(1, Number(url.searchParams.get('page') || 1) || 1));
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20) || 20));
  const sort = url.searchParams.get('sort') || undefined;
  if (sort && !allowedSorts.includes(sort)) throw badRequest('حقل الترتيب غير مسموح');
  const orderRaw = url.searchParams.get('order');
  const order = orderRaw === 'asc' || orderRaw === 'desc' ? orderRaw : undefined;
  return {
    q: url.searchParams.get('q')?.trim() || undefined,
    page, pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
    sort, order,
    includeArchived: url.searchParams.get('archived') === '1',
  };
}
