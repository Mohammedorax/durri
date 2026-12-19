# -*- coding: utf-8 -*-
"""معالجة لاحقة وفق toc.md: ترقيع تذييلات PAGE بصيغ ROMAN/arabic + إزالة pgNumType
الفارغ من قسم الغلاف. خريطة الأقسام تُبنى من document.xml + علاقات التذييل فعليًا."""
import re, shutil, sys, zipfile

path = sys.argv[1]
tmp = path + '.tmp'
shutil.copy(path, tmp)

zin = zipfile.ZipFile(tmp, 'r')
doc = zin.read('word/document.xml').decode('utf-8')
rels = zin.read('word/_rels/document.xml.rels').decode('utf-8')

# ترتيب الأقسام في document.xml: الغلاف، الفهرس (روماني)، المتن (عربي)
# كل sectPr يحمل footerReference r:id — نحوّل المعرفات عبر العلاقات
sect_footer_ids = re.findall(r'<w:footerReference[^>]*r:id="(rId\d+)"', doc)
id2target = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', rels))
footer_files = [id2target[i].lstrip('/') for i in sect_footer_ids if i in id2target]
print('footers in section order:', footer_files)
if len(footer_files) < 2:
    print('FAIL: expected 2 footer references'); sys.exit(1)

fmt_for = {}
fmt_for['word/' + footer_files[0]] = 'ROMAN'   # قسم الفهرس
fmt_for['word/' + footer_files[1]] = 'arabic'  # قسم المتن

# إزالة pgNumType الفارغ (يصدره docx-js لقسم الغلاف)
doc = doc.replace('<w:pgNumType/>', '')

out = zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED)
for item in zin.infolist():
    data = zin.read(item.filename)
    if item.filename == 'word/document.xml':
        data = doc.encode('utf-8')
    elif item.filename in fmt_for:
        x = data.decode('utf-8')
        fmt = fmt_for[item.filename]
        x2 = re.sub(r'(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)',
                    rf'\1 PAGE \\* {fmt} \\* MERGEFORMAT \2', x)
        if x2 == x:
            print(f'WARN: no PAGE field patched in {item.filename}')
        else:
            print(f'patched {item.filename} -> {fmt}')
        data = x2.encode('utf-8')
    out.writestr(item, data)
out.close(); zin.close()
import os; os.remove(tmp)
print('post-process done')
