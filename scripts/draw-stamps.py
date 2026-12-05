"""Code-drawn ink stamps (SVG). Run: python scripts/draw-stamps.py <out_dir>

Orion uses real star positions (J2000 RA/Dec, gnomonic-ish flat projection) and the
traditional stick figure. Ink texture comes from SVG turbulence: displaced edges + speckle
gaps, like a rubber stamp pressed unevenly on paper.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

INK = '#c23a76'
SIZE = 512
C = SIZE / 2

# name: (RA deg, Dec deg, visual magnitude)
ORION = {
    'betelgeuse': (88.79, 7.41, 0.5),
    'bellatrix': (81.28, 6.35, 1.6),
    'meissa': (83.78, 9.93, 3.4),
    'mintaka': (83.00, -0.30, 2.2),
    'alnilam': (84.05, -1.20, 1.7),
    'alnitak': (85.19, -1.94, 1.8),
    'saiph': (86.94, -9.67, 2.1),
    'rigel': (78.63, -8.20, 0.1),
}
ORION_LINES = [
    ('betelgeuse', 'meissa'), ('meissa', 'bellatrix'),
    ('betelgeuse', 'alnitak'), ('bellatrix', 'mintaka'),
    ('alnitak', 'alnilam'), ('alnilam', 'mintaka'),
    ('alnitak', 'saiph'), ('mintaka', 'rigel'),
    ('betelgeuse', 'bellatrix'), ('saiph', 'rigel'),  # shoulders + feet: the familiar hourglass
]

FILTER = f'''
<filter id="ink" x="-10%" y="-10%" width="120%" height="120%">
  <!-- rough, bleeding edges -->
  <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="warp"/>
  <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="rough"/>
  <!-- speckle: places where the stamp did not touch the paper -->
  <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="grain"/>
  <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2 1.8" result="mask"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="11" result="blotch"/>
  <feColorMatrix in="blotch" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.9" result="pressure"/>
  <feComposite in="mask" in2="pressure" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="keep"/>
  <feComposite in="rough" in2="keep" operator="in"/>
</filter>'''


def ring(text: str, rot: float, motif: str) -> str:
    r_out, r_in, r_text = 228, 206, 186
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">
<defs>{FILTER}
  <!-- starts at 6 o'clock and runs clockwise, so 50% is 12 o'clock and long text never hits the seam -->
  <path id="arc" d="M {C} {C + r_text} a {r_text} {r_text} 0 1 1 0 {-2 * r_text} a {r_text} {r_text} 0 1 1 0 {2 * r_text}"/>
</defs>
<g filter="url(#ink)" transform="rotate({rot} {C} {C})" fill="none" stroke="{INK}">
  <circle cx="{C}" cy="{C}" r="{r_out}" stroke-width="12"/>
  <circle cx="{C}" cy="{C}" r="{r_in}" stroke-width="3.5"/>
  <circle cx="{C}" cy="{C}" r="152" stroke-width="2" stroke-dasharray="2.5 8" stroke-linecap="round"/>
  <text fill="{INK}" stroke="none" font-family="'Courier New', 'MS Gothic', 'Yu Gothic', monospace" font-weight="700" font-size="30" letter-spacing="4">
    <textPath href="#arc" startOffset="50%" text-anchor="middle">{text}</textPath>
  </text>
  {motif}
</g>
</svg>'''


def sparkle(x, y, r, w=None):
    """Four-point star (the site's ✦), concave sides."""
    w = w or r * 0.22
    return (f'<path fill="{INK}" stroke="none" d="M {x} {y - r} Q {x + w} {y - w} {x + r} {y} '
            f'Q {x + w} {y + w} {x} {y + r} Q {x - w} {y + w} {x - r} {y} Q {x - w} {y - w} {x} {y - r} Z"/>')


def orion() -> str:
    ra0, dec0 = 83.8, -0.5
    pts = {}
    for k, (ra, dec, mag) in ORION.items():
        x = -(ra - ra0) * math.cos(math.radians(dec0))
        y = -(dec - dec0)
        pts[k] = (x, y, mag)
    xs = [p[0] for p in pts.values()]
    ys = [p[1] for p in pts.values()]
    span = max(max(xs) - min(xs), max(ys) - min(ys))
    s = 210 / span
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    P = {k: (C + (x - cx) * s, C + (y - cy) * s, m) for k, (x, y, m) in pts.items()}
    lines = ''.join(
        f'<line x1="{P[a][0]:.1f}" y1="{P[a][1]:.1f}" x2="{P[b][0]:.1f}" y2="{P[b][1]:.1f}" stroke-width="4.5" stroke-linecap="round"/>'
        for a, b in ORION_LINES)
    stars = ''
    for k, (x, y, m) in P.items():
        r = 15 - m * 3  # brighter (smaller magnitude) -> bigger
        stars += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r * 0.62 + 4:.1f}" fill="#fff0" stroke-width="0"/>'
        stars += sparkle(round(x, 1), round(y, 1), round(r + 4, 1))
    return lines + stars


def moon() -> str:
    """Crescent as an exact polygon: outer disc minus an equal disc shifted by q (no mask seams)."""
    R = 92
    qx, qy = 46, -20
    pts = []
    for i in range(720):
        a = 2 * math.pi * i / 720
        x, y = R * math.cos(a), R * math.sin(a)
        if math.hypot(x - qx, y - qy) >= R:  # outer rim not covered by the bite
            pts.append((a, x, y))
    # order outer points as one continuous run, then walk back along the bite's edge
    pts.sort(key=lambda t: (t[0] - math.atan2(qy, qx)) % (2 * math.pi))
    outer = [(x, y) for _, x, y in pts]
    (x1, y1), (x2, y2) = outer[-1], outer[0]
    a1, a2 = math.atan2(y1 - qy, x1 - qx), math.atan2(y2 - qy, x2 - qx)
    span = (a2 - a1) % (2 * math.pi)
    if span > math.pi:
        span -= 2 * math.pi
    inner = [(qx + R * math.cos(a1 + span * t / 120), qy + R * math.sin(a1 + span * t / 120)) for t in range(121)]
    inner = [(x, y) for x, y in inner if math.hypot(x, y) <= R + 0.5]
    poly = outer + inner
    d = 'M ' + ' L '.join(f'{C + x:.1f} {C + y:.1f}' for x, y in poly) + ' Z'
    crescent = f'<path fill="{INK}" stroke="none" transform="rotate(-24 {C} {C})" d="{d}"/>'
    return crescent + sparkle(C + 58, C - 52, 18) + sparkle(C + 84, C + 6, 10) + sparkle(C + 40, C + 52, 7)


def star() -> str:
    return (sparkle(C, C, 104, 22)
            + f'<circle cx="{C}" cy="{C}" r="58" stroke-width="2.5" stroke-dasharray="1 9" stroke-linecap="round"/>'
            + sparkle(C - 78, C - 80, 14) + sparkle(C + 84, C + 76, 11) + sparkle(C + 92, C - 64, 7))


STAMPS = {
    'stamp-orion': ('MOYO.MOE ✦ ORION ✦ オリオン', -8, orion),
    'stamp-moon': ('MOYO.MOE ✦ GOOD NIGHT ✦ おやすみ', 6, moon),
    'stamp-star': ('MOYO.MOE ✦ STARDUST ✦ ほしくず', -3, star),
}

if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'art-drafts/stamps')
    out.mkdir(parents=True, exist_ok=True)
    for name, (text, rot, motif) in STAMPS.items():
        (out / f'{name}.svg').write_text(ring(text, rot, motif()), encoding='utf-8')
        print(out / f'{name}.svg')
