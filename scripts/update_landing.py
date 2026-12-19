# تحديث صفحة الهبوط: لقطات جديدة + OG meta، وتوليد النسخة المدمجة بخطوط محلية وروابط حية
import base64, io, re
from PIL import Image
from pathlib import Path

DL = Path('/home/z/my-project/download')
ASSETS = DL / 'landing-assets'
PUB = Path('/home/z/my-project/public')

def jpeg_uri(png: Path, max_w=1280, quality=76) -> str:
    im = Image.open(png).convert('RGB')
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
    print(f'{png.name}: {im.size}, {buf.tell()//1024} KB')
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')

html = (DL / 'landing.html').read_text(encoding='utf-8')

# 1) استبدال صور data URI الموجودة بالترتيب: students×2 ثم sessions ثم dashboard
uris = {
    'students': jpeg_uri(ASSETS / 'students.png'),
    'sessions': jpeg_uri(ASSETS / 'sessions.png'),
    'dashboard': jpeg_uri(ASSETS / 'dashboard.png'),
}
def repl(m):
    tag = m.group(0)
    if 'الطلاب' in tag and 'جلسات' not in tag:
        return tag[:m.start(1)-m.start()] + uris['students'] + tag[m.end(1)-m.start():]
    if 'جلسات' in tag:
        return tag[:m.start(1)-m.start()] + uris['sessions'] + tag[m.end(1)-m.start():]
    return tag[:m.start(1)-m.start()] + uris['dashboard'] + tag[m.end(1)-m.start():]

pat = re.compile(r'<img src="(data:image/jpeg;base64,[^"]+|landing-assets/[\w.-]+)"([^>]*)>')
# النص العربي داخل الوسم (alt) يفيد التمييز — نطبق بدالة تفحص الوسم كاملاً
new_html, count = pat.subn(lambda m: m.group(0).replace(m.group(1), (
    uris['students'] if ('شاشة الطلاب' in m.group(0) or 'جدول الطلاب' in m.group(0))
    else uris['sessions'] if ('جلسات التسميع' in m.group(0) or 'جدول جلسات' in m.group(0))
    else uris['dashboard'])), html)
print('صور مُحدّثة:', count)
assert count == 4, 'متوقع 4 صور'
html = new_html

# 2) OG meta للشبكات الاجتماعية (قبل </head>)
og = '''<meta property="og:type" content="website">
<meta property="og:site_name" content="منصة التحفيظ">
<meta property="og:title" content="منصة التحفيظ — إدارة حلقات تحفيظ القرآن من التسجيل إلى التقرير">
<meta property="og:description" content="سجّل الطلاب والحلقات، تابِع التسميع والحضور، وشارك التقدّم مع المشرفين وأولياء الأمور — من منصة عربية واحدة.">
<meta property="og:locale" content="ar_SA">
<meta property="og:image" content="/og/landing-cover.jpg">
<meta name="twitter:card" content="summary_large_image">
'''
if 'og:type' not in html:
    html = html.replace('</head>', og + '</head>')
(DL / 'landing.html').write_text(html, encoding='utf-8')
print('landing.html:', (DL / 'landing.html').stat().st_size // 1024, 'KB')

# 3) غلاف OG من لقطة اللوحة 1200×630
cover = Image.open(ASSETS / 'dashboard.png').convert('RGB')
w, h = cover.size
top = round((h - w * 630 / 1200) / 2) if h > w * 630 / 1200 else 0
cover = cover.crop((0, top, w, top + w * 630 // 1200)).resize((1200, 630), Image.LANCZOS)
og_dir = PUB / 'og'; og_dir.mkdir(exist_ok=True)
cover.save(og_dir / 'landing-cover.jpg', 'JPEG', quality=82, optimize=True)
cover.save(DL / 'og-cover.jpg', 'JPEG', quality=82, optimize=True)
print('og cover:', (og_dir / 'landing-cover.jpg').stat().st_size // 1024, 'KB')

# 4) النسخة المدمجة: خطوط محلية + روابط حية
integrated = html
fontfaces = Path('/tmp/fontfaces.css').read_text()
integrated = integrated.replace(
    '<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">',
    '<link rel="preload" href="/fonts/IBMPlexSansArabic-400-arabic.woff2" as="font" type="font/woff2" crossorigin>\n'
    '<link rel="preload" href="/fonts/Amiri-400-arabic.woff2" as="font" type="font/woff2" crossorigin>\n'
    '<style>\n' + fontfaces + '\n</style>'
)
integrated = integrated.replace('href="#cta"', 'href="/"')
integrated = integrated.replace('href="#portal"', 'href="/#/portal"')
integrated = integrated.replace('href="#top">ابدأ التجربة المجانية', 'href="/">ابدأ التجربة المجانية')
(PUB / 'landing.html').write_text(integrated, encoding='utf-8')
print('public/landing.html:', (PUB / 'landing.html').stat().st_size // 1024, 'KB')
print('روابط حية:', integrated.count('href="/"'), '| بوابة:', integrated.count('href="/#/portal"'), '| خطوط محلية:', integrated.count('/fonts/'))
