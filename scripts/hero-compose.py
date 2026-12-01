"""Складає героя з ЧИСТИХ вирізок art/Hero/*.png (без швів і розмазаних заливок автоматичного розшарування).

- позиції вирізок у полотні 1930×815 — з art/Hero/registration.json (scripts/hero-register.py);
- кожна вирізка зберігається у ВЛАСНІЙ роздільності (обрізана по альфі) → art/g-0N-*.png,
  а її прямокутник у координатах полотна — у src/hero-layers.json (рушій малює з неї напряму, тож при наближенні різкіше);
- шар «земля» (g-04b-ground): чиста згенерована підкладка-луки на всю ширину (art/Hero/ground-src-a.png,
  scripts/gen-hero-ground.sh) — під усім, що рухається, тож паралакс нічого не відкриває;
- зведений кадр art/g-exterior.png (для першого кадру, статичної версії й LCP). Порівняння з Hero.png → %TEMP%/hero-cmp.png.

python scripts/hero-compose.py
"""
import json, os, tempfile
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', 'art')
D = os.path.join(ROOT, 'Hero')
CW, CH = 1930, 815
reg = json.load(open(os.path.join(D, 'registration.json'), encoding='utf-8'))
ORDER = [('mountains', 'g-02-hills'), ('city', 'g-03-city'), ('fortress', 'g-04-fortress'),
         ('gate', 'g-05-gate'), ('road', 'g-06-road'), ('rocks', 'g-07-rocks')]
TMP = tempfile.gettempdir()


def load(r):
    im = Image.open(os.path.join(D, r['file'])).convert('RGBA')
    s, x, y = r['s'], r['x'], r['y']
    if abs(s - 1) < 0.004 and abs(x) < 3 and abs(y) < 3:
        s, x, y = 1.0, 0.0, 0.0  # уже на своєму місці
    bb = im.split()[3].point(lambda v: 255 if v > 4 else 0).getbbox()
    crop = im.crop(bb)
    rect = {'x': round(x + bb[0] * s, 2), 'y': round(y + bb[1] * s, 2), 'w': round(crop.width * s, 2), 'h': round(crop.height * s, 2)}
    canvas = im.transform((CW, CH), Image.AFFINE, (1 / s, 0, -x / s, 0, 1 / s, -y / s), resample=Image.BICUBIC)
    return crop, rect, canvas


def pad(img, rect, s, left=0, right=0, skip=0):
    """Подовжує шар за краї полотна дзеркальним продовженням (у px полотна), щоб при паралаксі/зсуві камери
    ніде не з'являвся різкий вертикальний зріз. skip — скільки px «згасаючого» краю відкинути перед дзеркалом."""
    a = np.asarray(img)
    k, L, R = round(skip / s), round(left / s), round(right / s)
    x0 = k if left else 0
    x1 = a.shape[1] - (k if right else 0)
    core = a[:, x0:x1]
    parts = []
    if L: parts.append(core[:, :L][:, ::-1])
    parts.append(core)
    if R: parts.append(core[:, -R:][:, ::-1])
    out = Image.fromarray(np.concatenate(parts, axis=1), 'RGBA')
    nx = rect['x'] + x0 * s - L * s
    return out, {'x': round(nx, 2), 'y': rect['y'], 'w': round(out.width * s, 2), 'h': rect['h']}

# які краї подовжити: (зліва, справа, відкинути край)
PAD = {'mountains': (220, 220, 24), 'city': (180, 0, 0), 'fortress': (0, 180, 0)}


def alpha(im):
    return np.asarray(im.split()[3], np.float32) / 255


def dilate(m, r):
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * r + 1)), np.float32) / 255 > 0.5


paper = Image.open(os.path.join(D, 'Seamless warm parchment plate-2.png')).convert('RGB').resize((CW, CH), Image.LANCZOS)
paper.save(os.path.join(ROOT, 'g-01-paper.png'))
manifest = [{'n': 'g-01-paper', 'x': 0, 'y': 0, 'w': CW, 'h': CH}]
layers = {}
for key, out in ORDER:
    crop, rect, canvas = load(reg[key])
    if key in PAD:
        crop, rect = pad(crop, rect, rect['w'] / crop.width, *PAD[key])
    crop.save(os.path.join(ROOT, out + '.png'))
    layers[key] = (out, rect, canvas)

# ── шар «земля»: чиста згенерована підкладка-луки (art/Hero/ground-src-a.png, scripts/gen-hero-ground.sh) ──
# Два дзеркальні тайли на всю ширину (шов — точно під брамою), тон підігнано під макет; верх — м'яке згасання в туман,
# форма верхнього краю тримається нижче підніжжя міста й фортеці, щоб їх не перекривати.
src = Image.open(os.path.join(D, 'ground-src-a.png')).convert('RGB')
SRC_TOP = 440                       # де в джерелі починаються луки
k = (CW / 2 + 4) / src.width        # два тайли покривають ширину
tile = src.crop((0, SRC_TOP, src.width, src.height))
tile = tile.resize((round(tile.width * k), round(tile.height * k)), Image.LANCZOS)
band = Image.new('RGB', (tile.width * 2, tile.height))
band.paste(tile, (0, 0)); band.paste(tile.transpose(Image.FLIP_LEFT_RIGHT), (tile.width, 0))
band = band.crop(((band.width - CW) // 2, 0, (band.width - CW) // 2 + CW, band.height))
gy0 = CH - band.height
G = np.asarray(paper, np.float32).copy()
G[gy0:] = np.asarray(band, np.float32)
# тон: середнє/розкид кожного каналу — як у ґрунті макета
hero = np.asarray(Image.open(os.path.join(D, 'Hero.png')).convert('RGB'), np.float32)
ref = hero[560:].reshape(-1, 3); cur = G[560:].reshape(-1, 3)
G = (G - cur.mean(0)) / (cur.std(0) + 1e-6) * ref.std(0) + ref.mean(0)
# верхній край
Ab = np.maximum(alpha(layers['city'][2]), alpha(layers['fortress'][2]))
top = np.full(CW, 520.0)
for x in np.where((Ab > 0.5).any(axis=0))[0]:
    top[x] = max(520, np.where(Ab[:, x] > 0.5)[0].max() - 40)
kk = 81; ker = np.hanning(kk); ker /= ker.sum()
top = np.convolve(np.pad(top, kk // 2, mode='edge'), ker, 'valid')
top = np.maximum(top, gy0 + 20)
yy = np.mgrid[0:CH, 0:CW][0].astype(np.float32)
t = np.clip((yy - top[None, :]) / 60, 0, 1)
A = t * t * (3 - 2 * t)
gimg = Image.fromarray(np.dstack([np.clip(G, 0, 255), A * 255]).round().astype(np.uint8), 'RGBA')
gb = gimg.split()[3].point(lambda v: 255 if v > 4 else 0).getbbox()
gcrop, grect = pad(gimg.crop(gb), {'x': gb[0], 'y': gb[1], 'w': gb[2] - gb[0], 'h': gb[3] - gb[1]}, 1.0, 220, 220)
gcrop.save(os.path.join(ROOT, 'g-04b-ground.png'))

for key, out in ORDER:
    manifest.append({'n': out, **layers[key][1]})
    if key == 'fortress':
        manifest.append({'n': 'g-04b-ground', **grect})
json.dump(manifest, open(os.path.join(HERE, '..', 'src', 'hero-layers.json'), 'w', encoding='utf-8'), indent=1)

# ── зведений кадр ──
comp = paper.convert('RGBA')
for key, out in ORDER:
    comp = Image.alpha_composite(comp, layers[key][2])
    if key == 'fortress':
        comp = Image.alpha_composite(comp, gimg)
comp.convert('RGB').save(os.path.join(ROOT, 'g-exterior.png'))

h = Image.fromarray(hero.astype(np.uint8))
cmp = Image.new('RGB', (CW, CH * 2))
cmp.paste(comp.convert('RGB'), (0, 0)); cmp.paste(h, (0, CH))
cmp.resize((CW // 2, CH)).save(os.path.join(TMP, 'hero-cmp.png'))
print('ok', json.dumps(manifest))
