#!/usr/bin/env python3
# WCAG contrast for login badge texts — oklab decode + alpha compositing.
import json, math

def oklab_to_srgb(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541727 * b
    s_ = L - 0.0894841775 * a - 1.2913864406 * b
    l, m, s = l_**3, m_**3, s_**3
    r = +4.0767416621*l - 3.3077115913*m + 0.2309699292*s
    g = -1.2684380046*l + 2.6097574011*m - 0.3413943600*s
    b2 = -0.0041960863*l - 0.7034186147*m + 1.7076147010*s
    def gam(c):
        c = min(max(c, 0), 1)
        return 12.92*c if c <= 0.0031308 else 1.055*c**(1/2.4) - 0.055
    return [round(gam(v)*255) for v in (r, g, b2)]

def over(fg, bg, a):
    return [round(f*a + b*(1-a)) for f, b in zip(fg, bg)]

def lum(c):
    def f(v):
        v /= 255
        return v/12.92 if v <= 0.04045 else ((v+0.055)/1.055)**2.4
    return 0.2126*f(c[0]) + 0.7152*f(c[1]) + 0.0722*f(c[2])

def ratio(a, b):
    l1, l2 = lum(a), lum(b)
    return (max(l1, l2)+0.05)/(min(l1, l2)+0.05)

d = json.load(open('/home/z/my-project/scripts/out-login-light.json'))
print('== LIGHT ==')
# badge box layer: brand-softer/40 — oklab from computed style
m = d['badgeBox']['bgRaw']
import re
mm = re.match(r'oklab\(([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*/\s*([\d.]+)\)', m)
L, A, B, alpha = map(float, mm.groups())
box_rgb = oklab_to_srgb(L, A, B)
print('brand-softer/40 decoded:', box_rgb, '(expect #ecfdf5=236,253,245 in emerald; or stone palette)')
page_bg = d['badgeTitle']['bg']  # opaque ancestor
box_eff = over(box_rgb, page_bg, alpha)
print('badge box effective bg:', box_eff, 'over', page_bg)

# title: brand-strong opaque
fg_t = d['badgeTitle']['fg']
print('title brand-strong', fg_t, 'ratio vs box_eff: %.2f' % ratio(fg_t, box_eff))

# note: foreground/80 (oklab with alpha .8)
m2 = d['badgeNote']['fgRaw']
mm2 = re.match(r'oklab\(([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*/\s*([\d.]+)\)', m2)
L2, A2, B2, al2 = map(float, mm2.groups())
fg_rgb = oklab_to_srgb(L2, A2, B2)
fg_eff = over(fg_rgb, box_eff, al2)
print('foreground/80 decoded', fg_rgb, 'eff', fg_eff, 'ratio vs box_eff: %.2f' % ratio(fg_eff, box_eff))
