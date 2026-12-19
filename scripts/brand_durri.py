#!/usr/bin/env python3
"""اعتماد اسم «دُرِّي» في كل مواضع الاسم عبر المشروع — استبدالات دقيقة موثّقة.
الاستخدام: python3 scripts/brand_durri.py [--apply]
بلا --apply: يطبع فقط ما سيتغير (dry-run) ومقتطفات مواضع landing."""
import sys

APPLY = "--apply" in sys.argv
R = "/home/z/my-project"

# (ملف, [ (القديم, الجديد), ... ])
PAIRS = {
    f"{R}/package.json": [
        ('"name": "nextjs_tailwind_shadcn_ts"', '"name": "durri"'),
    ],
    f"{R}/src/app/layout.tsx": [
        ('title: "منصة إدارة مراكز تحفيظ القرآن"',
         'title: "دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم"'),
        ('description: "منصة إدارية متكاملة لإدارة',
         'description: "دُرِّي — منصة إدارية متكاملة لإدارة'),
        ('applicationName: "منصة التحفيظ"', 'applicationName: "دُرِّي"'),
    ],
    f"{R}/public/manifest.webmanifest": [
        ('"name": "منصة إدارة مراكز تحفيظ القرآن"',
         '"name": "دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم"'),
        ('"short_name": "التحفيظ"', '"short_name": "دُرِّي"'),
        ('"description": "منصة إدارية لإدارة',
         '"description": "دُرِّي — منصة إدارية لإدارة'),
    ],
    f"{R}/src/components/screens/login.tsx": [
        ('}منصة إدارة مراكز تحفيظ القرآن',
         '}دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم'),
    ],
    f"{R}/src/app/page.tsx": [
        ("session.identity?.organizationName || 'منصة التحفيظ'",
         "session.identity?.organizationName || 'دُرِّي'"),
    ],
    f"{R}/src/app/print/plans/page.tsx": [
        ("'صدر هذا البيان من منصة إدارة مراكز تحفيظ القرآن الكريم'",
         "'صدر هذا البيان من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم'"),
    ],
    f"{R}/src/app/print/plan/plan-sheet.tsx": [
        ("'صدرت هذه الخطة من منصة إدارة مراكز تحفيظ القرآن الكريم'",
         "'صدرت هذه الخطة من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم'"),
    ],
    f"{R}/src/server/modules/settings.ts": [
        ("'هذا التقرير صدر آلياً من منصة إدارة التحفيظ'",
         "'هذا التقرير صدر آلياً من منصة دُرِّي'"),
    ],
    f"{R}/public/sw.js": [
        ('// عامل خدمة منصة التحفيظ', '// عامل خدمة دُرِّي (منصة إدارة مراكز تحفيظ القرآن)'),
    ],
    f"{R}/docs/openapi.yaml": [
        ('title: منصة إدارة مراكز تحفيظ القرآن — API',
         'title: دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم — API'),
    ],
    f"{R}/prisma/schema.prisma": [
        ('// مخطط قاعدة البيانات — منصة إدارة مراكز تحفيظ القرآن',
         '// مخطط قاعدة البيانات — دُرِّي (منصة إدارة مراكز تحفيظ القرآن)'),
    ],
    f"{R}/public/robots.txt": [],
}

# ملفات landing: تقرير مواضع النص (بلا سطور البيانات الضخمة)
LANDING_FILES = [f"{R}/public/landing.html", f"{R}/scripts/landing_template.html"]

total = 0
for path, pairs in PAIRS.items():
    try:
        src = open(path, encoding="utf-8").read()
    except FileNotFoundError:
        print(f"✗ غائب: {path}")
        continue
    for old, new in pairs:
        n = src.count(old)
        if n == 0:
            print(f"✗ لم يُعثر على النص في {path.split('/my-project/')[-1]}: «{old[:50]}…»")
            continue
        if APPLY:
            src = src.replace(old, new)
        print(f"{'✓ غُيّر' if APPLY else '○ سيُغيّر'} ({n}x) في {path.split('/my-project/')[-1]}: {old[:42]}…")
        total += n
    if APPLY:
        open(path, "w", encoding="utf-8").write(src)

# استبدالات landing المباشرة (نصوص قصيرة مميزة)
LANDING_PAIRS = [
    ("منصة التحفيظ — إدارة حلقات تحفيظ القرآن", "دُرِّي — إدارة حلقات تحفيظ القرآن"),
    ("مِنصَّة التحفيظ", "دُرِّي"),
    ("منصة التحفيظ", "دُرِّي"),
    ("منصة عربية متكاملة لإدارة", "دُرِّي — منصة عربية متكاملة لإدارة"),
    ("منصة إدارة مراكز تحفيظ القرآن الكريم", "منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم"),
]
for lf in LANDING_FILES:
    try:
        src = open(lf, encoding="utf-8").read()
    except FileNotFoundError:
        print(f"✗ غائب: {lf}")
        continue
    if not APPLY:
        print(f"\n== مواضع النص في {lf.split('/')[-1]} (مقتطفات) ==")
        import re
        for m in re.finditer(r"منصة|التحفيظ|تحفيظ", src):
            s = max(0, m.start() - 55)
            snippet = src[s:m.end() + 55].replace("\n", "⏎")
            print(f"  …{snippet}…")
            src = src[m.end():]  # تقديم الفهرس لتجنب التكرار
    else:
        for old, new in LANDING_PAIRS:
            n = src.count(old)
            if n:
                src = src.replace(old, new)
                print(f"✓ غُيّر ({n}x) في {lf.split('/')[-1]}: {old[:40]}…")
                total += n
        open(lf, "w", encoding="utf-8").write(src)

print(f"\n{'✔ طُبّقت' if APPLY else '○ dry-run'} — إجمالي الاستبدالات المتوقعة: {total}")
