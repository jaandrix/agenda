#!/bin/sh
# 3.6: sh render-36.sh (desde esta carpeta) saca inicio y calendario de cada paleta, en claro y oscuro.
CH="/c/Program Files/Google/Chrome/Application/chrome.exe"
DIR="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
mkdir -p "$DIR/36"
for p in actual cobalto botella senal; do for m in claro oscuro; do for s in inicio calendario; do
  [ "$p" = actual ] && [ "$m" = oscuro ] && continue
  H=844; [ "$s" = calendario ] && H=1030
  "$CH" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=2 \
    --window-size=390,$H --screenshot="$DIR/36/$p-$m-$s.png" "file:///$DIR/maqueta-36.html?p=$p&m=$m&s=$s" >/dev/null 2>&1
done; done; done
