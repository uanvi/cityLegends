"""Cut isolated-on-white drawings into RGBA with zero-halo contours and unified artifact framing.
Джерела (ізольовані малюнки на білому) лежать в art/sources/, результат — art/<name>-cut.png (далі npm run images).
Usage:
  python scripts/cutout.py --all
  python scripts/cutout.py 07-find-plank:5 08-find-shell 09-find-eye:7:735,811
"""
import os
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
SRC = os.path.join(ART, 'sources')
PAPER = np.array([234, 226, 210], np.float32) / 255  # --paper: внутрішнє світле тло узгоджене з палітрою сайту
INK = np.array([23, 19, 15], np.float32) / 255

# Еталонні пресети для всіх 7 живих артефактів: точне замикання контуру, наскрізні отвори та різкість
PRESETS = {
    '09-find-eye':      {'k': 7, 'holes': [(735, 811)], 'sharpen': 65},
    '07-find-plank':    {'k': 5, 'holes': [(890, 349)], 'sharpen': 50},
    '08-find-shell':    {'k': 7, 'holes': [], 'sharpen': 60},
    'h-find-lantern':   {'k': 7, 'holes': [(502, 117)], 'sharpen': 50},
    'h-find-morse':     {'k': 7, 'holes': [(616, 476), (294, 392), (367, 411), (327, 312)], 'sharpen': 25},
    'h-find-horseshoe': {'k': 7, 'holes': [(183, 530), (254, 389), (372, 280), (687, 682), (801, 550)], 'sharpen': 25},
    'h-find-horn':      {'k': 7, 'holes': [(357, 552), (200, 393), (526, 572)], 'sharpen': 25},
}

TARGET_SIZE = 1024
TARGET_FILL = 0.84  # єдиний масштаб заповнення кадру (~8% повітря з кожного боку)


def neighbor_count_8(mask):
    """Кількість 8-сусідів True для кожного пікселя булевої маски."""
    p = np.pad(mask.astype(np.uint8), 1, mode='constant', constant_values=1)
    return (
        p[:-2, :-2] + p[:-2, 1:-1] + p[:-2, 2:] +
        p[1:-1, :-2]               + p[1:-1, 2:] +
        p[2:, :-2]  + p[2:, 1:-1]  + p[2:, 2:]
    )


def flood_fill_mask(walkable, seeds):
    """Швидкий 4-зв'язний flood-fill по булевій масці walkable із заданих координат (x, y)."""
    H, W = walkable.shape
    filled = np.zeros_like(walkable, dtype=bool)
    q = deque()
    for (sx, sy) in seeds:
        if 0 <= sx < W and 0 <= sy < H and walkable[sy, sx] and not filled[sy, sx]:
            filled[sy, sx] = True
            q.append((sy, sx))
    while q:
        cy, cx = q.popleft()
        if cy > 0 and walkable[cy - 1, cx] and not filled[cy - 1, cx]:
            filled[cy - 1, cx] = True; q.append((cy - 1, cx))
        if cy + 1 < H and walkable[cy + 1, cx] and not filled[cy + 1, cx]:
            filled[cy + 1, cx] = True; q.append((cy + 1, cx))
        if cx > 0 and walkable[cy, cx - 1] and not filled[cy, cx - 1]:
            filled[cy, cx - 1] = True; q.append((cy, cx - 1))
        if cx + 1 < W and walkable[cy, cx + 1] and not filled[cy, cx + 1]:
            filled[cy, cx + 1] = True; q.append((cy, cx + 1))
    return filled


def peel_concavities(outside, mn, steps=15, thresh=0.895, min_nb=3):
    """Геодезично знімає білі кишені увігнутих контурів, не проникаючи крізь замкнену туш."""
    out = outside.copy()
    cand = mn > thresh
    for _ in range(steps):
        nb = neighbor_count_8(out)
        grow = (~out) & cand & (nb >= min_nb)
        if not grow.any():
            break
        out |= grow
    return out


def process_one(name, k=7, holes=None, sharpen=45):
    holes = holes or []
    src_path = os.path.join(SRC, name + '.png')
    raw_im = Image.open(src_path).convert('RGBA')
    white_bg = Image.new('RGBA', raw_im.size, (255, 255, 255, 255))
    comp = Image.alpha_composite(white_bg, raw_im).convert('RGB')

    a_raw = np.asarray(comp, np.float32) / 255
    mn = a_raw.min(axis=2)

    # 1. Замикання дрібних розривів контуру + зовнішня заливка
    ink = (mn < 0.87).astype(np.uint8) * 255
    closed = Image.fromarray(ink).filter(ImageFilter.MaxFilter(k)).filter(ImageFilter.MinFilter(k))
    W, H = closed.size
    pad = Image.new('L', (W + 2, H + 2), 0)
    pad.paste(closed, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128, thresh=0)
    outside = np.asarray(pad, np.uint8)[1:-1, 1:-1] == 128

    # 2. Геодезичне зняття білих контурних плям у щілинах і вигинах
    outside = peel_concavities(outside, mn, steps=k + 8, thresh=0.895, min_nb=3)
    outside = peel_concavities(outside, mn, steps=2, thresh=0.935, min_nb=2)

    # 3. Наскрізні внутрішні отвори
    if holes:
        walkable = mn >= 0.88
        hole_out = flood_fill_mask(walkable, holes)
        hole_out = peel_concavities(hole_out, mn, steps=2, thresh=0.925, min_nb=2)
        outside |= hole_out

    # 4. М'яке ядро без світлої облямівки по краю
    obj = Image.fromarray(np.where(outside, 0, 255).astype(np.uint8))
    obj = obj.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.85))
    core = np.asarray(obj, np.float32) / 255

    # Деконтамінація білого напівпрозорого краю (без ореолів на темному тлі)
    a0 = 1 - mn
    fa = np.clip((a0 - 0.065) / 0.91, 0, 1) ** 0.95
    fa = np.where(outside & (mn > 0.91), 0.0, fa)
    unm = np.where(a0[..., None] > 0.025, (a_raw - (1 - a0[..., None])) / np.maximum(a0[..., None], 0.04), INK)
    unm = np.clip(unm, 0, 1)
    # Для нейтрального (не червоного) краю гасимо світлий білястий ореол до середньо-темного тону
    sat = a_raw.max(axis=2) - a_raw.min(axis=2)
    neutral_fringe = (sat < 0.12) & (core < 0.85)
    unm = np.where(neutral_fringe[..., None], np.minimum(unm, np.maximum(INK, 0.36)), np.maximum(unm, INK))

    # 5. Єдиний стандарт різкості та тонування інтер'єру
    sharp_im = comp.filter(ImageFilter.UnsharpMask(radius=1.15, percent=sharpen, threshold=3)) if sharpen > 0 else comp
    a_sharp = np.asarray(sharp_im, np.float32) / 255
    # Легка S-крива глибини тіней + тепле паперове тонування світлих ділянок (зі збереженням кіноварі)
    lum = 0.299 * a_sharp[..., 0] + 0.587 * a_sharp[..., 1] + 0.114 * a_sharp[..., 2]
    s_curve = lum - 0.045 * np.sin(2 * np.pi * lum)
    scale = np.where(lum > 1e-3, s_curve / np.maximum(lum, 1e-3), 1.0)
    toned = np.clip(a_sharp * scale[..., None], 0, 1)
    red_mask = np.clip(((a_sharp[..., 0] - a_sharp[..., 1]) - 0.10) / 0.15, 0, 1)[..., None]
    interior = red_mask * toned + (1 - red_mask) * (toned * PAPER)

    alpha = np.maximum(core, fa)
    col = core[..., None] * interior + (1 - core[..., None]) * unm
    rgba = np.dstack([np.clip(col, 0, 1), np.clip(alpha, 0, 1)]) * 255
    cut_im = Image.fromarray(rgba.round().astype(np.uint8), 'RGBA')

    # Діагностика чистоти контуру до кадрування
    eroded = np.asarray(Image.fromarray((alpha > 0.1).astype(np.uint8) * 255).filter(ImageFilter.MinFilter(25))) > 0
    leaked_edge_white = int(((alpha > 0.2) & (~eroded) & (mn > 0.93)).sum())

    # 6. Єдине кадрування 1024x1024 (84% заповнення по більшій стороні, по центру)
    bb = cut_im.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    if bb:
        cropped = cut_im.crop(bb)
        bw, bh = cropped.size
        target_max = round(TARGET_SIZE * TARGET_FILL)
        sc = target_max / max(bw, bh)
        nw, nh = max(1, round(bw * sc)), max(1, round(bh * sc))
        resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
        out = Image.new('RGBA', (TARGET_SIZE, TARGET_SIZE), (0, 0, 0, 0))
        out.paste(resized, ((TARGET_SIZE - nw) // 2, (TARGET_SIZE - nh) // 2))
    else:
        out = cut_im

    out_path = os.path.join(ART, name + '-cut.png')
    out.save(out_path, optimize=True)

    # Прев'ю на глині (#6E5139) та безодні (#0C1214)
    prev = []
    for bg in [(110, 81, 57), (12, 18, 20)]:
        b = Image.new('RGBA', out.size, bg + (255,))
        prev.append(Image.alpha_composite(b, out).convert('RGB').resize((512, 512), Image.Resampling.LANCZOS))
    sheet = Image.new('RGB', (1024, 512))
    sheet.paste(prev[0], (0, 0))
    sheet.paste(prev[1], (512, 0))
    sheet.save(os.path.join(os.environ.get('TEMP', '.'), name + '-prev.png'))

    out_a = np.asarray(out.getchannel('A'), np.float32) / 255
    out_bb = out.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox()
    fill_w = (out_bb[2] - out_bb[0]) / TARGET_SIZE if out_bb else 0
    fill_h = (out_bb[3] - out_bb[1]) / TARGET_SIZE if out_bb else 0
    print(f'{name:18s} fill={fill_w:.2f}x{fill_h:.2f} opaque={100 * (out_a > 0.5).mean():4.1f}% leaked_edge_white={leaked_edge_white}')
    return out


def build_contact_sheet(names):
    """Збирає спільну контрольну карту всіх 7 артефактів на безодні (#0C1214) та глині (#6E5139)."""
    tile = 320
    cols = len(names)
    sheet = Image.new('RGB', (cols * tile, tile * 2), (12, 18, 20))
    for i, name in enumerate(names):
        im = Image.open(os.path.join(ART, name + '-cut.png')).convert('RGBA')
        for row, bg in enumerate([(12, 18, 20), (110, 81, 57)]):
            b = Image.new('RGBA', im.size, bg + (255,))
            comp = Image.alpha_composite(b, im).convert('RGB').resize((tile, tile), Image.Resampling.LANCZOS)
            sheet.paste(comp, (i * tile, row * tile))
    out_path = os.path.join(os.environ.get('TEMP', '.'), 'finds-standard-check.png')
    sheet.save(out_path)
    print('Saved contact sheet:', out_path)


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or '--all' in args:
        names = list(PRESETS.keys())
        for n in names:
            p = PRESETS[n]
            process_one(n, k=p['k'], holes=p['holes'], sharpen=p['sharpen'])
        build_contact_sheet(names)
    else:
        for arg in args:
            parts = arg.split(':')
            name = parts[0]
            preset = PRESETS.get(name, {})
            k = int(parts[1]) if len(parts) > 1 else preset.get('k', 7)
            holes = [tuple(map(int, pt.split(','))) for pt in parts[2].split(';')] if len(parts) > 2 else preset.get('holes', [])
            process_one(name, k=k, holes=holes, sharpen=preset.get('sharpen', 45))
