"""Знаходить, де саме кожна чиста вирізка з art/Hero/*.png стоїть у макеті Hero.png (масштаб + зсув).
Метрика — маскована сума квадратів різниць (SSD) через FFT: шукаємо зсув для кожного масштабу, потім уточнюємо.
Друкує JSON {шар: {s, x, y, err}} — координати лівого верхнього кута вирізки в полотні 1930×815.

python scripts/hero-register.py > art/Hero/registration.json
"""
import json, os, sys
import numpy as np
from PIL import Image

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art', 'Hero')
LAYERS = {
    'mountains': 'Misty Etched Mountain Ridges-5',
    'city': 'Copperplate city skyline cutout-3',
    'fortress': 'Copperplate fortress and arched bridge-4',
    'gate': 'Engraved hillside tunnel cutout-7',
    'road': 'Copperplate road and stone parapet-6',
    'rocks': 'Etched stone ledges and corner grasses-1',
}
ref_full = Image.open(os.path.join(D, 'Hero.png')).convert('L')
RW, RH = ref_full.size


def gray(im, f):
    return np.asarray(im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS), np.float32) / 255


def crop_layer(name):
    im = Image.open(os.path.join(D, name + '.png')).convert('RGBA')
    bb = im.split()[3].point(lambda v: 255 if v > 16 else 0).getbbox()
    return im.crop(bb), bb


def fft_corr(a, b, shape):
    # кореляція: c[t] = sum_x a[x] * b[x + t] для t у межах, де шаблон a вміщується в b
    fa = np.fft.rfft2(a[::-1, ::-1], shape)
    fb = np.fft.rfft2(b, shape)
    return np.fft.irfft2(fa * fb, shape)


def search(layer, f, scales, box=None):
    ref = gray(ref_full, f)
    best = None
    for s in scales:
        w, h = round(layer.width * s * f), round(layer.height * s * f)
        if w < 8 or h < 8 or w > ref.shape[1] or h > ref.shape[0]:
            continue
        t = layer.resize((w, h), Image.LANCZOS)
        L = np.asarray(t.convert('L'), np.float32) / 255
        M = (np.asarray(t.split()[3], np.float32) / 255 > 0.85).astype(np.float32)
        n = M.sum()
        if n < 50:
            continue
        shape = (ref.shape[0] + h, ref.shape[1] + w)
        c1 = fft_corr(M * L, ref, shape)
        c2 = fft_corr(M, ref * ref, shape)
        ssd = (M * L * L).sum() - 2 * c1 + c2
        valid = ssd[h - 1:ref.shape[0], w - 1:ref.shape[1]] / n
        if box:  # обмежити зсув околом попереднього рішення
            x0, y0, r = box
            yy, xx = np.mgrid[0:valid.shape[0], 0:valid.shape[1]]
            valid = np.where((abs(xx - x0 * f) <= r * f) & (abs(yy - y0 * f) <= r * f), valid, np.inf)
        y, x = np.unravel_index(np.argmin(valid), valid.shape)
        e = valid[y, x]
        if best is None or e < best[0]:
            best = (e, s, x / f, y / f)
    return best


out = {}
for key, name in LAYERS.items():
    layer, bb = crop_layer(name)
    e, s, x, y = search(layer, 0.2, np.arange(0.35, 1.61, 0.025))
    e, s, x, y = search(layer, 0.5, np.arange(s - 0.03, s + 0.031, 0.005), (x, y, 30))
    e, s, x, y = search(layer, 1.0, np.arange(s - 0.006, s + 0.0061, 0.002), (x, y, 8))
    # переводимо в позицію ПОВНОГО полотна вирізки (з урахуванням обрізки по альфі)
    out[key] = {'file': name + '.png', 's': round(float(s), 4), 'x': round(float(x - bb[0] * s), 2), 'y': round(float(y - bb[1] * s), 2), 'err': round(float(e), 5)}
    print(key, out[key], file=sys.stderr)
print(json.dumps(out, ensure_ascii=False, indent=1))
