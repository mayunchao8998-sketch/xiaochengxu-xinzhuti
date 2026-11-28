#!/bin/bash
# 2026-10-10 D 路：干净克隆装 lab 依赖的一条命令。用法：cd lab && bash setup_deps.sh
# lab/package-lock.json 只锁了 xlsx-js-style，跟 package.json 对不上，npm ci 会报错——所以这里按版本显式装。
# lab/node_modules 里还有两个不在 npm 上的替身（adm-zip 替身、wx-server-sdk 指向 lab/stubs），一并摆好。
set -e
cd "$(dirname "$0")"
# lab/package.json 里 wx-server-sdk 是 file: 自指，在 lab 里直接 npm install 会报错，所以在临时目录装完再挪过来
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT   # 问1090-03：成功、失败都清
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 142' ALRM
(cd "$TMP" && npm init -y >/dev/null && npm install --no-audit --no-fund xlsx@0.18.5 xlsx-js-style@1.2.0)
rm -rf node_modules && mv "$TMP/node_modules" node_modules && rm -rf "$TMP"
mkdir -p node_modules/adm-zip node_modules/wx-server-sdk
cp stubs/adm-zip/index.js stubs/adm-zip/package.json node_modules/adm-zip/
printf '{"name":"wx-server-sdk","version":"0.0.0","main":"index.js"}' > node_modules/wx-server-sdk/package.json
printf "module.exports = require('../../stubs/wx-server-sdk.js');\n" > node_modules/wx-server-sdk/index.js
(cd vendor && npm ci --no-audit --no-fund)
echo "✓ lab 依赖就绪"
