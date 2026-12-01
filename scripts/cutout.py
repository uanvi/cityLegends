"""Cut isolated-on-white drawings into RGBA: the object's silhouette (incl. its light interior) stays opaque,
only the outer white becomes transparent; brush fringes keep a soft luminance alpha.
Джерела (ізольовані малюнки на білому) лежать в art/sources/, результат — art/<name>-cut.png (далі npm run images).
Usage: python scripts/cutout.py 07-find-plank:5 08-find-shell 09-find-eye:15:734,815  -> art/<name>-cut.png"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
SRC = os.path.join(ART, 'sources')
PAPER = np.array([234, 226, 210], np.float32) / 255  # --paper: inner whites read as paper, like the old multiply slab
INK = np.array([23, 19, 15], np.float32) / 255

for arg in sys.argv[1:]:
    # name[:k[:x,y;x,y]] — k = closing size that seals the outline; seeds = enclosed see-through holes
    parts = arg.split(':')
    name = parts[0]
    k = int(parts[1]) if len(parts) > 1 else 15
    holes = [tuple(map(int, p.split(','))) for p in parts[2].split(';')] if len(parts) > 2 else []
    im = Image.open(os.path.join(SRC, name + '.png')).convert('RGB')
    a = np.asarray(im, np.float32) / 255
    mn = a.min(axis=2)
    ink = (mn < 0.86).astype(np.uint8) * 255
    closed = Image.fromarray(ink).filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
    # flood the outside from a 1px padded border
    W, H = closed.size
    pad = Image.new('L', (W + 2, H + 2), 0)
    pad.paste(closed, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128, thresh=0)
    outside = np.asarray(pad, np.uint8)[1:-1, 1:-1] == 128
    if holes:  # see-through holes: flood the raw (unclosed) paper inside them
        raw = Image.fromarray(ink).copy()
        for (hx, hy) in holes:
            ImageDraw.floodfill(raw, (hx, hy), 128, thresh=0)
        outside |= np.asarray(raw, np.uint8) == 128
    obj = Image.fromarray(np.where(outside, 0, 255).astype(np.uint8))
    obj = obj.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.1))
    core = np.asarray(obj, np.float32) / 255

    # soft fringe alpha from luminance (same idea as images.mjs toAlpha)
    a0 = 1 - mn
    fa = np.clip((a0 - 0.045) / 0.93, 0, 1) ** 0.92
    unm = np.where(a0[..., None] > 0.02, (a - (1 - a0[..., None])) / np.maximum(a0[..., None], 1e-3), INK)
    unm = np.clip(np.maximum(unm, INK), 0, 1)

    alpha = np.maximum(core, fa)
    col = core[..., None] * (a * PAPER) + (1 - core[..., None]) * unm
    rgba = np.dstack([np.clip(col, 0, 1), alpha]) * 255
    out = Image.fromarray(rgba.round().astype(np.uint8), 'RGBA')
    bb = out.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    out.save(os.path.join(ART, name + '-cut.png'), optimize=True)

    # previews on dark clay and abyss for checking
    prev = []
    for bg in [(110, 81, 57), (12, 18, 20)]:
        b = Image.new('RGBA', out.size, bg + (255,))
        prev.append(Image.alpha_composite(b, out).convert('RGB').resize((512, 512)))
    sheet = Image.new('RGB', (1024, 512))
    sheet.paste(prev[0], (0, 0)); sheet.paste(prev[1], (512, 0))
    sheet.save(os.path.join(os.environ.get('TEMP', '.'), name + '-prev.png'))
    print(name, 'bbox', bb, 'opaque %.1f%%' % (100 * (alpha > 0.5).mean()))
