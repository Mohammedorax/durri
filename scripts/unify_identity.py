# توحيد الهوية في globals.css: خطوط محلية، أرضية ورقية، سمة data-brand، نصف قطر 8px
from pathlib import Path

p = Path('/home/z/my-project/src/app/globals.css')
css = p.read_text()

# 1) وجوه الخطوط المحلية قبل @custom-variant
fontfaces = Path('/tmp/fontfaces.css').read_text()
if 'IBMPlexSansArabic-400' not in css:
    css = css.replace('@custom-variant dark', fontfaces + '\n\n@custom-variant dark', 1)

# 2) الخطوط في @theme inline
css = css.replace(
    "  --font-sans: var(--font-geist-sans);\n  --font-mono: var(--font-geist-mono);",
    "  --font-sans: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, system-ui, sans-serif;\n"
    "  --font-display: 'Amiri', 'Noto Naskh Arabic', serif;\n"
    "  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;",
)

# 3) ألوان السمة في @theme inline
css = css.replace(
    "  --radius-sm: calc(var(--radius) - 4px);",
    "  --color-brand: var(--brand);\n"
    "  --color-brand-strong: var(--brand-strong);\n"
    "  --color-brand-soft: var(--brand-soft);\n"
    "  --color-brand-softer: var(--brand-softer);\n"
    "  --color-brand-border: var(--brand-border);\n"
    "  --color-brand-contrast: var(--brand-contrast);\n"
    "  --radius-sm: calc(var(--radius) - 4px);",
    1,
)

# 4) :root — الهوية الورقية الموحدة + زمردي افتراضي
old_root = """:root {
  --radius: 0.625rem;
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);"""
new_root = """:root {
  /* الهوية الموحدة: أرضية ورقية دافئة، حبر للنصوص والأزرار، سمة لونية قابلة للتخصيص */
  --radius: 0.5rem;
  --background: #f5f4f0;
  --foreground: #141314;
  --card: #fffefc;
  --card-foreground: #141314;
  --popover: #fffefc;
  --popover-foreground: #141314;
  --primary: #131313;
  --primary-foreground: #fcfcfd;
  --secondary: #ecebe8;
  --secondary-foreground: #141314;
  --muted: #ecebe8;
  --muted-foreground: #505050;
  --accent: #ecebe8;
  --accent-foreground: #141314;
  --destructive: oklch(0.577 0.245 27.325);
  --border: #d6d5d2;
  --input: #d6d5d2;
  /* سمات النظام — تُبدَّل من الإعدادات عبر data-brand على عنصر html */
  --brand: #047857;
  --brand-strong: #065f46;
  --brand-soft: #d1fae5;
  --brand-softer: #ecfdf5;
  --brand-border: #a7f3d0;
  --brand-contrast: #ffffff;
  --ring: var(--brand);"""
assert old_root in css, ' لم يُعثر على كتلة :root المتوقعة'
css = css.replace(old_root, new_root, 1)

# 5) الشريط الجانبي على الأرضية الورقية
old_sidebar = (
    "  --sidebar: oklch(0.985 0 0);\n  --sidebar-foreground: oklch(0.145 0 0);\n"
    "  --sidebar-primary: oklch(0.205 0 0);\n  --sidebar-primary-foreground: oklch(0.985 0 0);\n"
    "  --sidebar-accent: oklch(0.97 0 0);\n  --sidebar-accent-foreground: oklch(0.205 0 0);\n"
    "  --sidebar-border: oklch(0.922 0 0);\n  --sidebar-ring: oklch(0.708 0 0);"
)
new_sidebar = (
    "  --sidebar: #f0efe9;\n  --sidebar-foreground: #141314;\n"
    "  --sidebar-primary: var(--brand);\n  --sidebar-primary-foreground: var(--brand-contrast);\n"
    "  --sidebar-accent: #ecebe8;\n  --sidebar-accent-foreground: #141314;\n"
    "  --sidebar-border: #d6d5d2;\n  --sidebar-ring: var(--brand);"
)
assert old_sidebar in css, ' لم تُعثر على كتلة الشريط الجانبي'
css = css.replace(old_sidebar, new_sidebar, 1)

# 6) سمات بديلة تنطبق على كل الشاشات فوراً
themes = """
/* سمات الهوية — تُطبَّق على النظام كله بسمة data-brand على عنصر html */
html[data-brand='ink'] {
  --brand: #1c1917;
  --brand-strong: #131313;
  --brand-soft: #ecebe8;
  --brand-softer: #f5f4f0;
  --brand-border: #d6d5d2;
  --brand-contrast: #fcfcfd;
}
html[data-brand='indigo'] {
  --brand: #4338ca;
  --brand-strong: #3730a3;
  --brand-soft: #e0e7ff;
  --brand-softer: #eef2ff;
  --brand-border: #c7d2fe;
  --brand-contrast: #ffffff;
}
html[data-brand='gold'] {
  --brand: #a16207;
  --brand-strong: #854d0e;
  --brand-soft: #fef9c3;
  --brand-softer: #fefce8;
  --brand-border: #fde047;
  --brand-contrast: #ffffff;
}
"""
css = css.replace(".dark {", themes + "\n.dark {", 1)

p.write_text(css)
print('تم globals.css:', all(k in css for k in ['font-display', "data-brand='ink'", '--background: #f5f4f0', '--color-brand: var(--brand)']))
