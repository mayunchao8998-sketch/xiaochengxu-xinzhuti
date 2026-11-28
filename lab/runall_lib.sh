# runall 的判定函数（2026-09-26 审核 X19 第 81 条，Codex 第九轮二-6「全量回归脚本本身会假绿」）。
# runall.sh 和反证演练 d345 共用这一份：四道闸各自按「退出码 + 末行内容」判，任一不过，runall 非零退出。
# 只判不打印；打印仍由 runall.sh 照原样出那四条末行（报审核照原文贴的就是它们）。

# 跑一组演练：$1 = 演练文件列表（空格分隔），$2 = 运行器（node 或 "node offrun.js"），$3 = 失败名后缀
# 结果累加进全局 pass / fail / failed
# 问495：每条演练单独限时（默认 120 秒，六条慢演练 300 秒；tlimit.sh 超时杀整棵进程树，退出码 124）、输出单独落文件、结果表记「文件 rc」；
# 外层不再一刀掐死。判定不放宽：退出码非零（含超时 124）一律算失败。输出目录 RUNALL_OUT，结果表 $RUNALL_OUT/结果表.txt
. "$(dirname "${BASH_SOURCE[0]}")/tlimit.sh"
# 问584-①10：d465 并行后实测 105 秒，贴着默认 120 秒，进 300 秒单
SLOW_DRILLS=" d465_ d490_ d2488_ d2490_ d4073_ d4087_ "
# 问584／585：d474（整轮 preflight 闸）、d1382（preflight 删项反证）两份要整跑 preflight，300 秒不够，点名限时 900 秒；其余慢演练仍 300。判据不变，超时照旧算失败
SLOW900_DRILLS=" d474_ d498_ "
# 2026-11-22 问1293-02：d1381（发布包 sha256）、d1382（preflight 删项反证）、d1777（Fable 修补逐条起子进程）实测超 900／300 秒，点名限时 1800 秒；判据不变，超时照旧算失败
SLOW1800_DRILLS=" d1381_ d1382_ d1777_ "
run_drills() {
  local f t rc nm
  mkdir -p "${RUNALL_OUT:=${TMPDIR:-/tmp}/runall_$(date +%m%d_%H%M%S)}"
  for f in $1; do
    t=${DRILL_T:-120}
    case "$SLOW_DRILLS" in *" ${f%%_*}_ "*) t=${DRILL_T_SLOW:-300};; esac
    case "$SLOW900_DRILLS" in *" ${f%%_*}_ "*) t=${DRILL_T_SLOW900:-900};; esac
    case "$SLOW1800_DRILLS" in *" ${f%%_*}_ "*) t=${DRILL_T_SLOW1800:-1800};; esac
    nm="${f%.js}$3"; nm="${nm//(关)/_关}"
    tlimit_run "$t" $2 "$f" >"$RUNALL_OUT/$nm.txt" 2>&1; rc=$?
    echo "$f$3 rc=$rc 文件=$RUNALL_OUT/$nm.txt" >> "$RUNALL_OUT/结果表.txt"
    if [ $rc -eq 0 ]; then pass=$((pass+1)); else fail=$((fail+1)); failed="$failed ${f}$3"; fi
  done
}
# ① 演练：失败数为 0 且至少跑了一份（一份都没跑也算不过，防空跑）
judge_drills() { [ "${1:-1}" -eq 0 ] && [ "${2:-0}" -gt 0 ]; }
# ② x_apifuzz：退出码 0，有「服务端没接住 0 次」，且全文一条 ✗ 都没有（2026-09-27 审核 5fi ①：一边打 ✗ 一边打「没接住 0 次」不许判过）
judge_api() { [ "$1" -eq 0 ] && printf '%s\n' "$2" | grep -q '服务端没接住 0 次' && ! printf '%s\n' "$2" | grep -q '✗'; }
# ③ x_tapfuzz：退出码 0，有「异常 0 条」，且一条 ✗ 都没有
judge_tap() { [ "$1" -eq 0 ] && printf '%s\n' "$2" | grep -q '异常 0 条' && ! printf '%s\n' "$2" | grep -q '✗'; }
# ④ preflight：退出码 0、末行以 ✓ 开头，且全文一个 ✗ 都没有（2026-09-27 审核 5fk：行中间的 ✗ 也算）——2026-09-27 审核 5fi ②：preflight 有几处打 ✗ 和 bad+=1 不在同一行，漏加一次末行照样 ✓
judge_pre() { [ "$1" -eq 0 ] && printf '%s\n' "$2" | tail -1 | grep -q '^✓' && ! printf '%s\n' "$2" | grep -q '✗'; }
# ⑤ J01 pass^5（可选，真模型）：退出码 0 且末行是「J01 pass^5 …✓ 通过」
judge_pass5() { [ "$1" -eq 0 ] && printf '%s\n' "$2" | tail -1 | grep -q '^J01 pass^5.*✓ 通过'; }
