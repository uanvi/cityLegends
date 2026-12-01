#!/usr/bin/env bash
# Генерує знахідки для карток легенд через codex (паралельно) у art/sources/; далі scripts/cutout.py → art/<name>-cut.png.
# Запуск з кореня проєкту:  bash scripts/gen-finds-art.sh [name ...]
cd "$(dirname "$0")/.."
mkdir -p art/sources logs

STYLE="Graphic-novel illustration in expressive black sumi ink brushwork with dry-brush texture and grey ink washes, hand-drawn on off-white paper, monochrome, no color at all. No text, no letters, no frame, no signature."
OBJ="Square 1:1 (1024x1024). A single object isolated on a pure white background (#FFFFFF), no ground plane, no cast shadow, no frame, generous empty white margin around the object, three-quarter view, museum-specimen drawing, rich detail and texture."

declare -A P
P[h-find-lantern]="$OBJ Subject: an old wrought-iron 17th-century candle lantern with a ring handle, panes of thin scraped horn, a burnt-down candle inside, soot stains, dents."
P[h-find-morse]="$OBJ Subject: a First World War brass telegraph Morse key on a worn wooden base, with a cracked black knob and a frayed cloth-covered wire curling away, green patina on the brass."
P[h-find-horseshoe]="$OBJ Subject: an ancient heavy iron horseshoe with square nail holes, partly covered with frost and small ice crystals, a few hailstones next to it."
P[h-find-horn]="$OBJ Subject: an old long straight brass herald trumpet of a town tower trumpeter, dented bell, worn leather strap wrapped around the tube, tarnished metal."

names=("$@"); [ ${#names[@]} -eq 0 ] && names=("${!P[@]}")
gen() {
  local n="$1" prompt="$2"
  codex exec -s workspace-write --skip-git-repo-check "Use your image generation tool to create ONE image, then save it as a PNG file at ./art/sources/$n.png (relative to the current directory). Do not write any code or other files.

Image: $prompt $STYLE" > "logs/$n.log" 2>&1
  [ -f "art/sources/$n.png" ] && echo "ok   $n" || echo "FAIL $n"
}
for n in "${names[@]}"; do gen "$n" "${P[$n]}" & sleep 2; done
wait
