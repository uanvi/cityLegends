#!/usr/bin/env bash
# Вертикальні (телефонні) версії повноекранних кадрів, яких бракує: обкладинка «Моря під Лаврою» і тло 404.
# Запуск з кореня проєкту: bash scripts/gen-mobile-art.sh [story|404]  (без аргументу — обидва паралельно).
cd "$(dirname "$0")/.."
mkdir -p logs art/sources
TECH="match EXACTLY the drawing technique of the attached reference image: copperplate etching / engraving, fine sepia-brown ink hatching and cross-hatching on warm parchment paper, the same line density, the same tonal range, the same soft light from the upper left. Monochrome sepia only."
gen() { # $1 name, $2 ref, $3 prompt
  codex exec -s workspace-write --skip-git-repo-check --image "$2" -- "Use your image generation tool to create ONE image in tall portrait format 1024x1536, then save it as a PNG file at ./art/sources/$1.png (relative to the current directory). Do not write any code or other files.

Image: $TECH $3 Absolutely no text, no letters, no frame, no border, no signature, no vignette." > "logs/$1.log" 2>&1
  [ -f "art/sources/$1.png" ] && echo "ok   $1" || echo "FAIL $1 (see logs/$1.log)"
}
story() { gen 01-kyiv-hills-m art/01-kyiv-hills.png "Tall vertical version of the reference scene for a phone screen: a high wooded hill on the far bank of a wide calm river; on the hilltop a tall multi-tiered bell tower with a slender spire and, beside it, a church with small domes, rising above dense old trees; steep chalky slopes; the still river in the lower part with soft reflections of the hill and the tower. Composition: the bell tower stands slightly right of centre at about 42% of the image height; the upper 38% of the image is an open, calm, nearly empty pale sky with a few thin clouds (a title will be placed there); the lower 22% is the quiet water surface. Same season, same time of day and the same atmosphere as the reference."; }
lost() { gen page-404-m art/page-404.png "Tall vertical version of the reference scene for a phone screen: a narrow old cobbled mountain path with a low crumbling stone parapet climbs from the lower left and ends abruptly at the edge of a cliff; beyond the edge there is only thick white fog; a gnarled tree leans over the path from tall rocks on the right. Composition: the upper 45% of the image is soft empty fog and parchment (text will be placed there); the path and its end at the edge occupy the lower half; the rocks rise along the right edge. Quiet, mysterious, slightly melancholic."; }
case "${1:-all}" in
  story) story ;; 404) lost ;;
  *) story & sleep 2; lost & wait ;;
esac
