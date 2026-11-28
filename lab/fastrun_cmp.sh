#!/bin/bash
# 问092-1 N18：改前改后末行对照。用法：bash fastrun_cmp.sh 改前.tsv 改后.tsv
# 两份都是「演练名 TAB 退出码 TAB 末行」（fastrun.js --out 产出；改前基线用同格式的串行脚本产出）。
# 逐个演练比退出码和末行原文，演练名集合也必须相同；任何一处不一致就非零退出并列出。
a="$1"; b="$2"
[ -s "$a" ] && [ -s "$b" ] || { echo "用法：bash fastrun_cmp.sh 改前.tsv 改后.tsv（两份都要非空）"; exit 2; }
sort "$a" > "$a.sorted.$$"; sort "$b" > "$b.sorted.$$"
if diff "$a.sorted.$$" "$b.sorted.$$" > "$a.diff.$$"; then
  echo "末行逐个一致：$(wc -l < "$a.sorted.$$" | tr -d ' ') 个演练，退出码和末行原文全部相同"; rc=0
else
  echo "末行不一致，差异如下（< 改前，> 改后）："; cat "$a.diff.$$"; rc=1
fi
rm -f "$a.sorted.$$" "$b.sorted.$$" "$a.diff.$$"; exit $rc
