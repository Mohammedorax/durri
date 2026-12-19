# تنزيل الخطوط العربية واللاتينية (الأسما الفرعية المطلوبة) وتوليد @font-face محلي
import re, urllib.request, pathlib

css = pathlib.Path('/tmp/fonts.css').read_text()
fonts_dir = pathlib.Path('/home/z/my-project/public/fonts')
out = []
blocks = re.findall(r'/\* (\w[\w-]*) \*/\s*@font-face\s*\{(.*?)\}', css, re.S)
n = 0
for subset, body in blocks:
    if subset not in ('arabic', 'latin'):
        continue
    family = re.search(r"font-family:\s*'([^']+)'", body).group(1)
    weight = re.search(r'font-weight:\s*(\d+)', body).group(1)
    url = re.search(r'url\((https://[^)]+\.woff2)\)', body).group(1)
    urange = re.search(r'unicode-range:\s*([^;]+);', body).group(1).strip()
    fname = f"{family.replace(' ', '')}-{weight}-{subset}.woff2"
    dest = fonts_dir / fname
    if not dest.exists() or dest.stat().st_size == 0:
        urllib.request.urlretrieve(url, dest)
    out.append(
        "@font-face {\n"
        f"  font-family: '{family}';\n"
        f"  font-style: normal;\n"
        f"  font-weight: {weight};\n"
        f"  font-display: swap;\n"
        f"  src: url('/fonts/{fname}') format('woff2');\n"
        f"  unicode-range: {urange};\n"
        "}"
    )
    n += 1
    print(f'{fname}: {dest.stat().st_size // 1024} KB')

pathlib.Path('/tmp/fontfaces.css').write_text('\n'.join(out))
print(f'--- {n} وجوهاً — CSS محفوظ في /tmp/fontfaces.css')
