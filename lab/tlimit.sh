#!/bin/bash
# 问495：演练限时，超时杀整棵进程树（原来 perl alarm 只杀外层，render_aipage.js 之类子进程变孤儿，ppid=1 一直占着）。
# 用法：bash lab/tlimit.sh 秒数 命令 参数...      超时退出码 124；其余是命令自己的退出码。
# 做法参考作图 render_seg490.sh：pgrep -P 递归，先收后代、再整棵杀。
kill_tree() {
  local p=$1 c
  for c in $(pgrep -P "$p" 2>/dev/null); do kill_tree "$c"; done
  kill -9 "$p" 2>/dev/null
}
tlimit_run() {
  local secs=$1; shift
  "$@" &
  local pid=$!
  ( sleep "$secs"; kill_tree "$pid" ) >/dev/null 2>&1 &
  local wd=$!
  wait "$pid" 2>/dev/null; local rc=$?
  if kill -0 "$wd" 2>/dev/null; then kill_tree "$wd"; wait "$wd" 2>/dev/null; return $rc; fi
  # 看门狗已经跑完 = 到点杀过；被杀的退出码是 137
  [ $rc -eq 137 ] && return 124
  return $rc
}
if [ "${BASH_SOURCE[0]}" = "$0" ]; then tlimit_run "$@"; exit $?; fi
