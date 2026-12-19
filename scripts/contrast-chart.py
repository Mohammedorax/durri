# -*- coding: utf-8 -*-
"""الشكل 1: نِسَب التباين المقاسة برمجيًا مقابل حد WCAG AA — تسميات إنجليزية
(لأن matplotlib لا يشكّل العربية)، والتعليق العربي في التقرير يشرح المقاطع."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ACCENT = "#529286"   # DS-1 accent — لون تقرير الواجهة
GREY = "#B0B0B0"

labels = ["White on gold button\n(#a16207, 4.92:1)",
          "Dark nav pill text/bg\n(mix 40% brand, 5.79:1)",
          "Body text on card\n(#141314, 18.39:1)"]
values = [4.92, 5.79, 18.39]

fig, ax = plt.subplots(figsize=(10, 5), constrained_layout=True)
bars = ax.barh(labels[::-1], values[::-1], color=[ACCENT, ACCENT, ACCENT], height=0.55)
ax.axvline(4.5, color=GREY, linestyle="--", linewidth=1.5)
ax.text(4.5 + 0.25, 2.45, "WCAG 2.2 AA threshold (4.5:1)", color="#606060", fontsize=10, va="center")
for b, v in zip(bars, values[::-1]):
    ax.text(v + 0.25, b.get_y() + b.get_height() / 2, f"{v:.2f}", va="center", fontsize=11, color="#182430")
ax.set_xlim(0, 20.5)
ax.set_xlabel("Contrast ratio (:1)", fontsize=11)
ax.grid(True, axis="x", alpha=0.3)
ax.spines[["top", "right"]].set_visible(False)
ax.tick_params(labelsize=10)

fig.savefig("/home/z/my-project/download/assets/contrast-chart.png", dpi=200)
print("chart saved")
