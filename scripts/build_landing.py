#!/usr/bin/env python3
"""بناء صفحة الهبوط الجديدة: يحقن لقطات الشاشة الأربع (base64) من النسخة الأصلية
المحفوظة في scripts/landing_original.html داخل القالب الجديد ثم يكتب public/landing.html.
قابل لإعادة التشغيل دائمًا (النسخة الأصلية هي مصدر الصور، والقالب مصدر التصميم)."""
import base64, io, re
from pathlib import Path
from PIL import Image

BASE = Path('/home/z/my-project/scripts')
ORIGINAL = BASE / 'landing_original.html'
TEMPLATE = BASE / 'landing_template.html'
OUT = Path('/home/z/my-project/public/landing.html')

html = ORIGINAL.read_text(encoding='utf-8')

# اللقطات الأربع: أسطر src="data:image/..." الضخمة بترتيب ظهورها في المستند:
# (البطل، الطلاب، الجلسات، لوحة المؤشرات)
pat = re.compile(r'src="(data:image/[a-zA-Z+]+;base64,[A-Za-z0-9+/=]+)"')
matches = pat.findall(html)
if len(matches) != 4:
    raise SystemExit(f'متوقع 4 لقطات base64 لكن وُجد {len(matches)}')

def slim(data_uri: str, max_w=1080, quality=68) -> str:
    """تصغير اللقطة وإعادة ضغطها: تقليل وزن HTML يسرّع أول رسم للصفحة."""
    head, b64 = data_uri.split(',', 1)
    im = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGB')
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
    print(f'  لقطة {im.size}: {len(b64)//1024}KB -> {buf.tell()//1024}KB')
    return f'data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode("ascii")}'

tokens = ['@@IMG_HERO@@', '@@IMG_STUDENTS@@', '@@IMG_SESSIONS@@', '@@IMG_DASH@@']
tpl = TEMPLATE.read_text(encoding='utf-8')
for token, data in zip(tokens, matches):
    if token not in tpl:
        raise SystemExit(f'الرمز {token} غير موجود في القالب')
    tpl = tpl.replace(token, slim(data), 1)

# تحقق نهائي: لا رموز متبقية ولا صور ناقصة
leftover = re.findall(r'@@[A-Z_]+@@', tpl)
if leftover:
    raise SystemExit(f'رموز لم تُستبدل: {leftover}')
n_imgs = tpl.count('data:image/')
if n_imgs < 8:  # 4 لقطات + خلفيات SVG data-uri (الورق، الحبيبات، النجمتان، الشبكة)
    raise SystemExit(f'عدد الصور المضمّنة {n_imgs} أقل من المتوقع')

OUT.write_text(tpl, encoding='utf-8')
print(f'OK: {OUT} — الحجم {OUT.stat().st_size/1024:.0f}KB، إجمالي العناصر المضمّنة data-uri: {n_imgs}، اللقطات المُحقنة: 4')
