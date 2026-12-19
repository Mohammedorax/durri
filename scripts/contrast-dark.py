#!/usr/bin/env python3
# Dark-mode WCAG ratios for login badge texts — lab/oklab decode + alpha compositing.
import re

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

def lab_to_srgb(Ls, As, Bs):
    # CIE L*a*b* (D50 white as used by CSS lab())
    Ls_, As_, Bs_ = Ls, As, Bs
    fy = (Ls_ + 16) / 116
    fx = fy + As_ / 500
    fz = fy - Bs_ / 200
    def tr(t):
        return t**3 if t**3 > 0.008856 else 3 * 0.008856 * (t - 4/29)
    X = tr(fx) * 0.34567
    Y = tr(fy) * 0.35850
    Z = tr(fz) * 0.31277
    lin = [
        +3.1338561*X - 1.6168669*Y - 0.4906146*Z,
        -0.9787684*X + 1.9161415*Y + 0.0334540*Z,
        +0.0719453*X - 0.2289914*Y + 1.4052427*Z,
    ]
    def gam(c):
        c = min(max(c, 0), 1)
        return 12.92*c if c <= 0.0031308 else 1.055*c**(1/2.4) - 0.055
    return [round(gam(v)*255) for v in lin]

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

print('== DARK ==')
body = lab_to_srgb(3.45484, -2.16992, 0.63442)
print('body bg (lab 3.45):', body)
card = oklab_to_srgb(0.224999, -0.00966065, 0.00259316)
print('card glass (oklab .225):', card, 'alpha .62')
card_eff = over(card, body, 0.62)
print('card effective:', card_eff)
box = oklab_to_srgb(0.979312, -0.0200303, 0.00498223)  # brand-softer #ecfdf5 at /40 in dark
print('badge box layer (#ecfdf5 @ /40):', box)
box_eff = over(box, card_eff, 0.4)
print('badge box effective bg:', box_eff)
title = [6, 95, 70]
print('title brand-strong #065f46 ratio vs box_eff: %.2f (need 4.5, fs12/fw600)' % ratio(title, box_eff))
note = oklab_to_srgb(0.984998, -0.00000956654, 0.0000230074)
note_eff = over(note, box_eff, 0.8)
print('note fg decoded', note, 'eff', note_eff, 'ratio: %.2f (need 4.5, fs11)' % ratio(note_eff, box_eff))
