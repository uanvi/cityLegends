# Шаблони промптів

Англійською. Підстав `<…>`. Рядок техніки для історії тримай незмінним від першого до останнього кадру.

## Техніки

**Туш sumi (як «Море під Лаврою»):**
```
Graphic-novel illustration in expressive black sumi ink brushwork with dry-brush texture and grey ink washes, hand-drawn on off-white paper, monochrome, no color at all. No text, no letters, no frame, no signature.
```

**Офорт-гравюра (як герой головної):**
```
Copperplate etching / engraving, fine sepia-brown ink hatching and cross-hatching on warm parchment paper (#E6D4BB), consistent line density and tonal range, light from the upper left. No text, no letters, no frame, no border, no signature, no vignette.
```

**Узгодження з наявним кадром** (разом із `--image art/<ref>.png`):
```
Match EXACTLY the drawing technique of the attached reference image: <technique line>, the same line density, the same tonal range, the same light from the upper left.
```

## Типи

**full — тло кадру:**
```
<Wide landscape 3:2 (1536x1024) | Tall portrait 2:3 (1024x1536)>. Subject: <who/what, action, materials, time of day>. Light comes from <where>. Composition: <where the empty space for text is, e.g. "the upper third is calm empty dark stone">; keep bright light sources away from <that area>. <technique line>
```

**isolated — персонаж/об'єкт:**
```
<format>. A single <subject> isolated on a pure white background (#FFFFFF), no ground plane, no cast shadow, no frame, generous empty white margin around it, <view>. <technique line>
```

**layer — шар паралаксу (кожен окремим файлом):**
```
Wide landscape 3:2 (1536x1024). Only the <layer subject> of a <scene>, drawn complete and whole (including the parts that would be hidden by nearer objects), isolated on a pure white background (#FFFFFF), no other objects, no ground beyond its own base, no cast shadow. Same viewpoint and light as the rest of the scene: <eye level, light from …>. <technique line>
```

**plate — підкладка (ґрунт, туман, небо):**
```
Landscape 3:2 (1536x1024). <surface: an empty open meadow / drifting low fog / plain sky> seen from <eye level>, evenly textured across the full width, continuing off both the left and the right edge, with no focal point and nothing in the centre. <where it fades into paper>. Absolutely no buildings, no people, no animals, no text. <technique line>
```

**find — знахідка:**
```
Square 1:1 (1024x1024). A single object isolated on a pure white background (#FFFFFF), no ground plane, no cast shadow, no frame, generous empty white margin around the object, three-quarter view, museum-specimen drawing, rich detail and texture. Subject: <object, material, wear>. <technique line>
```

## Перевірені приклади

- Знахідки каталогу: `scripts/gen-finds-art.sh` (ліхтар, телеграфний ключ, підкова, сурма).
- Підкладка-луки героя з референсом: `scripts/gen-hero-ground.sh`.
