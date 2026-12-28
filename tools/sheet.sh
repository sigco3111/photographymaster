#!/bin/bash
# contact sheet, two images per row: tools/sheet.sh out.jpg a.jpg b.jpg c.jpg d.jpg ... (even count)
out=$1; shift; a=(); f=""; r=""; n=0
for x in "$@"; do a+=(-i "$x"); f+="[$n]scale=900:600:force_original_aspect_ratio=increase,crop=900:600[v$n];"; n=$((n+1)); done
for ((j=0;j<n;j+=2)); do f+="[v$j][v$((j+1))]hstack[r$j];"; r+="[r$j]"; done
if [ $n -eq 2 ]; then f="${f%;}"; ffmpeg -y -v error "${a[@]}" -filter_complex "$f" -map "[r0]" "$out"; else ffmpeg -y -v error "${a[@]}" -filter_complex "$f${r}vstack=$((n/2))" "$out"; fi
