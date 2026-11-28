#!/bin/bash
# d468 副本演练：drill.sh <步骤> <记录名> → 原文落 d468-<记录名>-<步骤>-原文.txt
SP=$(cd "$(dirname "$0")" && pwd)
/usr/bin/python3 "$SP/工具/ctl.py" "$1" --root "$SP/沙箱/厂边库" --out "$SP/记录-$2" > "$SP/d468-$2-$1-原文.txt" 2>&1
rc=$?; echo "〔ctl 退出码 $rc〕" >> "$SP/d468-$2-$1-原文.txt"; cat "$SP/d468-$2-$1-原文.txt"
