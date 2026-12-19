#!/usr/bin/env python3
"""توليد favicon.ico وأيقونة Apple للمنصة:
كتاب مفتوح أبيض على مربع زموردي داكن بزوايا مستديرة — متسق مع شعار شاشة الدخول."""
import math
from PIL import Image, ImageDraw

SIZE = 256
BG = (4, 120, 87, 255)          # زمرد العلامة (emerald-700) مطابق لـ icon.svg
FG = (252, 252, 253, 255)       # أبيض شبه نقي

def rounded_mask(size, radius):
    m = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m

def draw_book(im):
    """كتاب مفتوح: صفحتان متماثلتان بجذر وسطي، مرسومتان بأقواس بيزييه مبسطة."""
    d = ImageDraw.Draw(im)
    cx = SIZE / 2
    top, bottom, spread = 78, 190, 74   # نطاق عمودي وامتداد أفقي لكل صفحة
    spine_gap = 10

    def page(sign):
        # منحنى علوي للصفحة ينزل نحو الجذر، وحافة سفلية موازية تقريبًا
        pts = []
        steps = 24
        for i in range(steps + 1):
            t = i / steps
            x = cx + sign * (spine_gap + spread * t)
            # تقوس الصفحة للأعلى قليلًا نحو الحافة الخارجية (ورق مفتوح)
            y = top + 16 * math.sin(t * math.pi / 2)
            pts.append((x, y))
        for i in range(steps + 1):
            t = 1 - i / steps
            x = cx + sign * (spine_gap + spread * t)
            y = bottom - 10 * math.sin(t * math.pi / 2)
            pts.append((x, y))
        return pts

    d.polygon(page(+1), fill=FG)
    d.polygon(page(-1), fill=FG)
    # الجذر (الوسط): خط زمردي رقيق يفصل الصفحتين داخل الكتاب الأبيض
    d.rectangle([cx - 3, top + 12, cx + 3, bottom - 4], fill=BG)

im = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
draw_book(im)
# القناع فوق الرسم: يقص الزوايا مستديرة
im.putalpha(Image.composite(im.split()[3], Image.new('L', im.size, 0), rounded_mask(SIZE, 52)))

out = '/home/z/my-project/public'
im.save(f'{out}/icon-256.png')
im.resize((180, 180), Image.LANCZOS).save(f'{out}/apple-touch-icon.png')
im.resize((32, 32), Image.LANCZOS).save(
    f'{out}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)], append_images=[im.resize((48, 48), Image.LANCZOS)])
# نسخة للتطبيق (app router يلتقط favicon.ico من src/app تلقائيًا)
im.resize((32, 32), Image.LANCZOS).save(
    '/home/z/my-project/src/app/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)],
    append_images=[im.resize((48, 48), Image.LANCZOS)])
print('OK — favicon.ico + apple-touch-icon.png + icon-256.png + src/app/favicon.ico')
