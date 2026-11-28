#!/bin/bash
# 问1104-22：克隆里 lab/node_modules 缺（.gitignore 忽略、不进仓库）时，演练一跑 require('wx-server-sdk') 就崩。
# 固定依赖路径：${LAB_DEPS_SRC:-/Volumes/尿袋/克隆/依赖/lab-node_modules}（xlsx、xlsx-js-style、jszip 等真包，全克隆共用只读）。
# 本脚本在本克隆 lab/node_modules 里按包建软链，wx-server-sdk、adm-zip 两个替身则指向**本仓** lab/stubs（各克隆的桩不同，不能共用）。
# 幂等：lab/node_modules 已有 wx-server-sdk 就什么都不做。preflight.py 与 runall.sh 开头自动调用；单跑演练前缺依赖时手动 bash lab/link_deps.sh 一次即可。
set -e
cd "$(dirname "$0")"
SRC="${LAB_DEPS_SRC:-/Volumes/尿袋/克隆/依赖/lab-node_modules}"
# 问1104-32：lab/vendor/node_modules 同样不进仓库，d866/d867/d868 要用。固定副本 ${LAB_VENDOR_SRC:-/Volumes/尿袋/克隆/依赖/vendor-node_modules}，整目录软链；已有就跳过（幂等，且不碰别的克隆）。
VSRC="${LAB_VENDOR_SRC:-/Volumes/尿袋/克隆/依赖/vendor-node_modules}"
if [ ! -e vendor/node_modules ] && [ -d vendor ]; then
  [ -d "$VSRC" ] || { echo "缺固定依赖目录：$VSRC（或用 LAB_VENDOR_SRC 指定）" >&2; exit 1; }
  [ -L vendor/node_modules ] && rm vendor/node_modules
  ln -s "$VSRC" vendor/node_modules && echo "✓ lab/vendor/node_modules 就绪（软链 $VSRC）"
fi
if [ -e node_modules/wx-server-sdk/index.js ]; then exit 0; fi
[ -d "$SRC" ] || { echo "缺固定依赖目录：$SRC（或用 LAB_DEPS_SRC 指定）" >&2; exit 1; }
[ -L node_modules ] && rm node_modules
mkdir -p node_modules/adm-zip node_modules/wx-server-sdk
for e in "$SRC"/*; do n=$(basename "$e"); [ -e "node_modules/$n" ] || ln -s "$e" "node_modules/$n"; done
cp stubs/adm-zip/index.js stubs/adm-zip/package.json node_modules/adm-zip/ 2>/dev/null || true
printf '{"name":"wx-server-sdk","version":"0.0.0","main":"index.js"}' > node_modules/wx-server-sdk/package.json
printf "module.exports = require('../../stubs/wx-server-sdk.js');\n" > node_modules/wx-server-sdk/index.js
echo "✓ lab/node_modules 就绪（软链 $SRC）"
