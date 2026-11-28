#!/bin/bash
# 用法：e5b_shot.sh in.html out.png [高度=2600]   自己起的 headless Chrome，独立 user-data-dir，跑完自行退出，不碰别的进程
H=${3:-2600}
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --user-data-dir=/tmp/wce5b_mine/ud --hide-scrollbars --force-device-scale-factor=1 --window-size=750,$H --virtual-time-budget=1500 --screenshot="$2" "file://$(cd "$(dirname "$1")" && pwd)/$(basename "$1")" >/dev/null 2>&1
