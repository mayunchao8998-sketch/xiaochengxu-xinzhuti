#!/bin/bash
# 用法：e5b_r.sh <data.json> <out前缀> [覆盖data.json]
node "$(dirname "$0")/e5b_expand.js" "$1" "$2.html" $3 && "$(dirname "$0")/e5b_shot.sh" "$2.html" "$2.png"
