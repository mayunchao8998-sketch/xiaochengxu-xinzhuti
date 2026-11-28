#!/bin/sh
# 跑老演练，打印末行与 ❌/✗ 计数
cd "$(dirname "$0")"
for d in d1892_g03_g04_frontend d1893_g03_g04_source_capsules d1999_remind_answer_card_pages d752_first_screen_budget d1881_c_frozen_zero_diff d353_83_wenxi_intact d1720_aiask_p051_preview d1383_action_matrix "$@"; do
  out=$(node $d.js 2>&1); rc=$?
  n=$(printf '%s\n' "$out" | grep -c '❌\|✗')
  echo "== $d rc=$rc bad=$n :: $(printf '%s\n' "$out" | tail -1 | cut -c1-120)"
  [ "$n" != 0 ] && printf '%s\n' "$out" | grep '❌\|✗' | head -5
done
