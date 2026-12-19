// ═══ اختبارات واجهة التنقل — ثوابت ثابتة على المصدر ═══
// الشريط الجانبي القابل للطي + شريط الأدوات الموحد. تعمل بلا سيرفر.
import { describe, test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const PAGE = read('src/app/page.tsx');
const SHARED = read('src/components/shared.tsx');

describe('الشريط الجانبي — مجموعات قابلة للطي', () => {
  test('المجموعات تستخدم Collapsible مع رأس قابل للنقر وعدّاد', () => {
    expect(PAGE).toContain("from '@/components/ui/collapsible'");
    expect(PAGE).toContain('<CollapsibleTrigger');
    expect(PAGE).toContain('<CollapsibleContent>');
  });

  test('حالة الطي محفوظة محلياً بمفتاح ثابت — قرار المستخدم يبقى بين الزيارات', () => {
    expect(PAGE).toContain("NAV_COLLAPSED_KEY = 'tahfiz-nav-collapsed'");
    expect(PAGE).toContain("localStorage.setItem(NAV_COLLAPSED_KEY");
  });

  test('المجموعة النشطة مشتقة من المسار لا من الحالة: موقعك مفتوح دائماً', () => {
    // الاشتقاق من المسار الحالي، والفعل «مفتوح» يقرأ العنوان النشط مباشرة (لا حالة موازية)
    expect(PAGE).toContain('const activeGroup = NAV_GROUPS.find');
    expect(PAGE).toContain('group.title === activeGroup');
  });

  test('البند النشط يمرر إلى مجال الرؤية عند كل تغيّر مسار مع احترام تفضيل الحركة', () => {
    expect(PAGE).toContain('scrollIntoView');
    expect(PAGE).toContain('prefers-reduced-motion');
  });

  test('معالم الوصول باقية: aria-current للبند وعنوان منطقة التنقل', () => {
    expect(PAGE).toContain("aria-current={active ? 'page' : undefined}");
    expect(PAGE).toContain('aria-label={tr("التنقل الرئيسي")}');
  });
});

describe('شريط الأدوات الموحد', () => {
  test('DataTable يحضن البحث والفلاتر والإجراءات في بطاقة حدودية بدور toolbar', () => {
    expect(SHARED).toContain('role="toolbar"');
    expect(SHARED).toContain('أدوات القائمة');
    expect(SHARED).toMatch(/role="toolbar"[\s\S]*rounded-lg border bg-card/);
  });
});
