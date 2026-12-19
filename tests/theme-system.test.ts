// ═══ اختبارات نظام المظهر — الطبقة 3 (الضمان) ═══
// ثوابت ثابتة على المصدر: تعمل بلا سيرفر ولا قاعدة بيانات، وتفرض عقد الطبقات الأربع
// الموثق في docs/THEME.md. إن كسر أحد هذه الثوابت فطبقة من المظهر انكسرت معه.
import { describe, test, expect } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRELOAD_THEME_SNIPPET, THEME_STORAGE_KEY, CHROME_COLORS } from '../src/lib/theme';

const read = (p: string) => readFileSync(p, 'utf8');
const LAYOUT = read('src/app/layout.tsx');
const GLOBALS = read('src/app/globals.css');
const PAGE = read('src/app/page.tsx');
const LOGIN = read('src/components/screens/login.tsx');
const PORTAL = read('src/components/screens/portal.tsx');
const SHARED = read('src/components/shared.tsx');

// الأسطح التي يظهر فيها المبدّل — أي سطح جديد للمظهر يضاف هنا ويحمل <ThemeToggle
const SURFACES: Array<[string, string]> = [
  ['page.tsx (الشل)', PAGE],
  ['login.tsx (الدخول)', LOGIN],
  ['portal.tsx (البوابة)', PORTAL],
];

describe('الطبقة 0 — ما قبل الرسم (لا وميض)', () => {
  test('layout يستورد سكربت عدم الوميض من مصدر الحقيقة ويحقنه داخل head', () => {
    expect(LAYOUT).toMatch(/from ["']@\/lib\/theme["']/);
    expect(LAYOUT).toContain('<head>');
    expect(LAYOUT).toContain('dangerouslySetInnerHTML={{ __html: PRELOAD_THEME_SNIPPET }}');
  });

  test('السكربت يقرأ المفتاح التاريخي ويحترم تفضيل النظام ويطبق الصنف قبل الرسم', () => {
    expect(PRELOAD_THEME_SNIPPET).toContain(THEME_STORAGE_KEY);
    expect(PRELOAD_THEME_SNIPPET).toContain('prefers-color-scheme: dark');
    expect(PRELOAD_THEME_SNIPPET).toContain("classList.toggle('dark'");
    expect(PRELOAD_THEME_SNIPPET).toContain(':not([media])');
  });

  test('ثلاثة وسوم theme-color: وسمان بmedia للوضعين ووسم ديناميكي يزامنه المظهر', () => {
    expect((LAYOUT.match(/name="theme-color"/g) ?? []).length).toBe(3);
    expect(LAYOUT).toContain('media="(prefers-color-scheme: light)"');
    expect(LAYOUT).toContain('media="(prefers-color-scheme: dark)"');
  });
});

describe('الطبقة 1 — مصدر الحقيقة الواحد', () => {
  test('المفتاح هو التاريخي tahfiz-mode: تفضيلات المستخدمين الحاليين لا تنكسر', () => {
    expect(THEME_STORAGE_KEY).toBe('tahfiz-mode');
  });

  test('لا سطح يقرأ التخزين أو يطبق الصنف بنفسه — كل القرارات عبر lib/theme.ts', () => {
    for (const [name, src] of SURFACES) {
      expect(src.includes(`'${THEME_STORAGE_KEY}'`)).toBe(false);
      expect(src.includes("classList.toggle('dark'")).toBe(false);
    }
  });

  test('ألوان شريط المتصفح سليمة الصيغة للوضعين', () => {
    for (const v of Object.values(CHROME_COLORS)) expect(v).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  test('فصل المصفى: theme.ts نقي بلا React وlayout لا يستورد الخطاف العميلي', () => {
    // layout مكوّن سيرفر — استيراده hooks يفشل التجميع (قاعدة RSC)
    expect(read('src/lib/theme.ts')).not.toContain("from 'react'");
    expect(LAYOUT).not.toContain('use-theme');
  });
});

describe('الطبقة 2 — الواجهة الموحدة', () => {
  test('ThemeToggle مركب في كل الأسطح: الشل والدخول والبوابة', () => {
    for (const [name, src] of SURFACES) {
      expect(src).toContain('<ThemeToggle');
    }
  });
});

describe('الطبقة 3 — الضمانات', () => {
  test('أنماط طباعة A4 تعيد تعريف الرموز وتخفي كروم التطبيق', () => {
    expect(GLOBALS).toContain('@media print');
    expect(GLOBALS).toContain('@page');
    expect(GLOBALS).toContain('size: A4');
    expect(GLOBALS).toMatch(/@media print[\s\S]*header, aside, nav, button/);
  });

  test('بدائل الوصولية الثلاثة باقية: شفافية أقل وتباين أعلى وحركة أقل', () => {
    expect(GLOBALS).toContain('prefers-reduced-transparency');
    expect(GLOBALS).toContain('prefers-contrast: more');
    expect(GLOBALS).toContain('prefers-reduced-motion');
  });

  test('الشاشات بلا ألوان ثابتة: رموز دلالية فقط (هذا ما يجعل الطباعة والليل مجانيين)', () => {
    // أطوال CSS السداسية الصالحة فقط (3/4/6/8)، ويجب ألا يسبق # حرف/رقم — كي لا يوقع
    // نص مجاور مثل «Tahfiz#2026» أو قالب CSV إيجابًا زائفًا، بينما «color="#d97706"» يوقع
    const HEX = /(?<![0-9a-zA-Z])#[0-9a-fA-F]{3}(?![0-9a-fA-F])|(?<![0-9a-zA-Z])#[0-9a-fA-F]{4}(?![0-9a-fA-F])|(?<![0-9a-zA-Z])#[0-9a-fA-F]{6}(?![0-9a-fA-F])|(?<![0-9a-zA-Z])#[0-9a-fA-F]{8}(?![0-9a-fA-F])/g;
    const files: Array<[string, string]> = [
      ['shared.tsx', SHARED],
      ...readdirSync('src/components/screens')
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => [f, read(join('src/components/screens', f))] as [string, string]),
    ];
    for (const [name, src] of files) {
      const hits = src.match(HEX);
      expect(hits === null || hits.every((h) => h.toLowerCase() === '#fff' || h.toLowerCase() === '#ffffff')).toBe(true);
    }
  });
});
