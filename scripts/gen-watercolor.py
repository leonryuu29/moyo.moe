"""Generate the three background watercolor washes (public/wash/*.webp).

Algorithm (layered polygon deformation, after Tyler Hobbs' generative watercolor):
  1. An irregular base polygon is grown by recursive midpoint displacement,
     each vertex carrying its own "wetness" (how far its edges may wander).
  2. ~40 translucent layers are drawn, each a further-deformed copy of the base,
     so the overlap is dense in the middle and ragged at the rim.
  3. Every layer is multiplied by a grain mask (pigment settling into paper)
     and gets a faint outline (pigment pooling at the drying edge).

Deterministic: fixed seeds -> byte-identical output. Run: python scripts/gen-watercolor.py
Output is committed; the site build does not need Python.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'public' / 'wash'
SS = 2  # supersampling factor for smooth edges

PALETTE = {
    'magenta': (224, 80, 140),
    'violet': (138, 92, 200),
    'coral': (242, 139, 107),
    'gold': (242, 196, 109),
}

# name, canvas (w, h), seed, list of pigment blobs: (colour, centre fx, fy, radius fx, fy, strength)
WASHES = [
    ('a', (800, 600), 11, [
        ('violet', 0.54, 0.53, 0.32, 0.29, 0.85),
        ('magenta', 0.47, 0.47, 0.29, 0.25, 1.0),
    ]),
    ('b', (760, 600), 23, [
        ('magenta', 0.46, 0.53, 0.30, 0.28, 0.8),
        ('violet', 0.53, 0.47, 0.32, 0.30, 1.0),
    ]),
    ('c', (740, 580), 37, [
        ('coral', 0.54, 0.53, 0.31, 0.29, 0.9),
        ('gold', 0.47, 0.47, 0.28, 0.25, 1.0),
    ]),
]

LAYERS = 48
MARGIN = 0.1  # fraction of the canvas faded to zero at the border


def deform(rng: np.random.Generator, pts: np.ndarray, wet: np.ndarray, depth: int, scale: float):
    """Recursive midpoint displacement. pts: (n,2), wet: (n,) per-vertex variance."""
    for _ in range(depth):
        nxt = np.roll(pts, -1, axis=0)
        wnext = np.roll(wet, -1)
        edge = nxt - pts
        length = np.hypot(edge[:, 0], edge[:, 1])[:, None]
        mid = (pts + nxt) / 2
        w = (wet + wnext) / 2
        offset = rng.normal(0, 1, size=mid.shape) * length * scale * w[:, None]
        mid = mid + offset
        new_pts = np.empty((len(pts) * 2, 2))
        new_pts[0::2], new_pts[1::2] = pts, mid
        new_wet = np.empty(len(pts) * 2)
        new_wet[0::2] = wet
        new_wet[1::2] = np.clip(w * rng.uniform(0.75, 1.25, size=w.shape), 0.15, 2.0)
        pts, wet = new_pts, new_wet
    return pts, wet


def base_polygon(rng, cx, cy, rx, ry, n=18):
    ang = np.sort(rng.uniform(0, 2 * np.pi, n))
    r = rng.uniform(0.9, 1.05, n)
    pts = np.stack([cx + np.cos(ang) * rx * r, cy + np.sin(ang) * ry * r], axis=1)
    wet = rng.uniform(0.35, 1.3, n)
    return deform(rng, pts, wet, depth=3, scale=0.17)


def grain(rng, w, h):
    """Mottled pigment-settling mask in [0,1]: blurred noise at two scales."""
    def octave(sigma):
        img = Image.fromarray((rng.random((h, w)) * 255).astype(np.uint8), 'L')
        a = np.asarray(img.filter(ImageFilter.GaussianBlur(sigma)), dtype=np.float32)
        return (a - a.mean()) / (a.std() + 1e-6)
    g = 0.65 * octave(9 * SS) + 0.35 * octave(2.2 * SS)
    return np.clip(0.7 + 0.18 * g, 0.3, 1.0)


def density(rng, w, h):
    """Low-frequency pigment density in [0.25, 1]: where the wet paint pooled or thinned out."""
    img = Image.fromarray((rng.random((h, w)) * 255).astype(np.uint8), 'L')
    a = np.asarray(img.filter(ImageFilter.GaussianBlur(min(w, h) * 0.07)), dtype=np.float32)
    a = (a - a.min()) / (a.max() - a.min() + 1e-6)
    return 0.25 + 0.75 * a ** 1.3


def paint(spec):
    name, (w, h), seed, blobs = spec
    rng = np.random.default_rng(seed)
    W, H = w * SS, h * SS
    grains = [grain(rng, W, H) for _ in range(3)]

    bases = []
    for colour, fx, fy, frx, fry, strength in blobs:
        pts, wet = base_polygon(rng, fx * W, fy * H, frx * W, fry * H)
        bases.append((np.array(PALETTE[colour], np.float32) / 255, pts, wet, strength, density(rng, W, H)))

    # accumulate pigment *amount* per colour; colours mix by ratio instead of covering each other
    pigment = [np.zeros((H, W), np.float32) for _ in bases]
    for layer in range(LAYERS):
        for k, (col, pts, wet, strength, dens) in enumerate(bases):
            lp, _ = deform(rng, pts, wet, depth=3, scale=0.22)
            c = lp.mean(axis=0)
            lp = c + (lp - c) * rng.uniform(0.93, 1.04)  # spread layers so the fringe feathers out
            mask_img = Image.new('L', (W, H), 0)
            d = ImageDraw.Draw(mask_img)
            poly = [tuple(p) for p in lp]
            d.polygon(poly, fill=255)
            # faint rim: pigment pooling at the drying edge
            d.line(poly + [poly[0]], fill=255, width=int(1.5 * SS))
            m = np.asarray(mask_img, np.float32) / 255
            g = grains[layer % len(grains)]
            g = np.clip((g - rng.uniform(0.0, 0.25)) * 1.4, 0, 1)
            pigment[k] += m * g * dens * strength

    total = sum(pigment)
    rgb = sum(p[..., None] * col for p, (col, *_rest) in zip(pigment, bases)) / np.maximum(total[..., None], 1e-5)

    # the wet area: where enough pigment landed. Inside it the paint dries with a darker rim
    # (pigment carried to the edge by evaporation); outside only a faint bleed survives.
    tn = total / max(np.percentile(total, 99), 1e-5)
    t = np.clip((tn - 0.22) / 0.16, 0, 1)
    shape = t * t * (3 - 2 * t)
    s_img = Image.fromarray((shape * 255).astype(np.uint8), 'L')
    inner = np.asarray(s_img.filter(ImageFilter.GaussianBlur(5 * SS)), np.float32) / 255
    rim = np.clip(shape - inner, 0, 1)
    total = total * (0.3 + 0.7 * shape) * (1 + 2.4 * rim)

    # Beer-Lambert style optical density -> opacity; the 99th percentile reaches ~0.85
    k = -np.log(0.15) / max(np.percentile(total, 99), 1e-5)
    alpha = 1 - np.exp(-k * total)
    # soft vignette so no stroke is ever cut by the canvas edge
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    def ramp(v, n):
        t = np.clip(np.minimum(v, n - 1 - v) / (MARGIN * n), 0, 1)
        return t * t * (3 - 2 * t)
    alpha *= ramp(xx, W) * ramp(yy, H)
    out = np.dstack([np.clip(rgb, 0, 1) * 255, alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA').resize((w, h), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f'{name}.webp'
    img.save(path, 'WEBP', quality=82, alpha_quality=80, method=6)
    return path


if __name__ == '__main__':
    only = set(sys.argv[1:])
    for spec in WASHES:
        if only and spec[0] not in only:
            continue
        p = paint(spec)
        print(f'{p.relative_to(OUT.parent.parent)}  {p.stat().st_size / 1024:.1f} KB')
