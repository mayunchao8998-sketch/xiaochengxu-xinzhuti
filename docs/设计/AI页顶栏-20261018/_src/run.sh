#!/bin/bash
# 用法：run.sh  → 重新渲染 before/after 两份 html 并截全图
SP=/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/p081
cd /Users/machao/Desktop/小程序-新主体/docs/ui-preview/rt
for v in before after; do MP_ROOT=$SP/$v perl -e 'alarm 300; exec @ARGV' node render2.js $SP/$v.html $SP/flow081.js >/dev/null; done
