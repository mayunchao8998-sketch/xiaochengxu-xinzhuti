#!/bin/bash
# 用法：shot.sh in.html out.png [高度=800] [宽度=860]；独立 user-data-dir，跑完自行退出
H=${3:-800}; W=${4:-860}
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --user-data-dir=/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p078/ud --hide-scrollbars --force-device-scale-factor=1 --window-size=$W,$H --virtual-time-budget=1500 --screenshot="$2" "file://$(cd "$(dirname "$1")" && pwd)/$(basename "$1")" >/dev/null 2>&1
