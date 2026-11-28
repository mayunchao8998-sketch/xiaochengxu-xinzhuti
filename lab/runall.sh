#!/bin/bash
# 上传前最终全量回归 —— 一条命令跑完。用法：cd lab && bash runall.sh
# 全绿判据见最后输出的一行总结。drill.js 永久跳过（桩缺 modal，跑了必假失败）。
cd "$(dirname "$0")"
bash ./link_deps.sh   # 问1104-22：lab/node_modules 缺则按固定依赖路径补齐（幂等）
# 2026-09-26 审核 X19 第 81 条：四道闸各按退出码 + 末行判，任一不过整个脚本非零退出（原来打印「失败 3」退出码仍是 0，假绿）。判定函数在 runall_lib.sh（d345 反证共用）
. ./runall_lib.sh
# 2026-10-15 审核裁定 3：旧 unitstock 新建入口（submitUnitIn/Out、proposeUnitOpening）默认关；老演练要造旧数据，这里统一放开。d1795 在进程内自己删掉它测默认关。
export UNITSTOCK_LEGACY_NEW=1
export AI_PICK_SECRET=${AI_PICK_SECRET:-drill-only-not-a-secret}   # 问940：线上没配钥匙就不认 pick，演练要配一个才测得到固定流程
echo "════════ 1/3 演练 d*.js（drill.js 跳过） ════════"
pass=0; fail=0; failed=""
# 问495：每条演练单独限时、单独落文件，结果表记「文件 rc」（见 runall_lib.sh run_drills）；外层不加总限时
export RUNALL_OUT="${RUNALL_OUT:-${TMPDIR:-/tmp}/runall_$(date +%m%d_%H%M%S)}"; mkdir -p "$RUNALL_OUT"; : > "$RUNALL_OUT/结果表.txt"
echo "每条演练输出与结果表落在：$RUNALL_OUT"
run_drills "$(ls d*.js | sort -V | grep -vx drill.js)" node ""
# 2026-09-24 E8 §十五（审核：隔离审查 offrun）：隔离、注册、个人信息这几类演练在「新门槛开关关着」的世界里再跑一遍（lab/offrun.js）。
# 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关（同生产），要开闸的演练自己显式写；关着的这一遍（S.__newGate='off'）算进同一个通过 / 失败数，失败的名字后面标「(关)」。
# 下面 6 份钉的就是开关开着的新门槛行为（注册带单位、companyExists 之外的资料门槛、改岗带单位、recon 待办、闻喜库退出），
# 关着时本来就该不一样——它们关着那一面由 d234 逐项核，不在这一遍里重复
GATE_ON_ONLY=" d70_login_direct.js d127_org_profile.js d148_org_gate_old_new.js d155_internal_register.js d171_recon_exceptions.js "
offlist=""
for f in $(ls d*.js | sort -V); do
  [ "$f" = "drill.js" ] && continue
  case "$GATE_ON_ONLY" in *" $f "*) continue;; esac
  # 2026-09-27 第 54 条：d193 闻喜库重登必须在关闸下也全过（规格 §七 7）
  [ "$f" = "d193_wenxi_relogin.js" ] || grep -qE "register|coDocWhere|companyKey|piiScrub|maskPhone|orgUnit|guest|I8|隔离" "$f" || continue
  offlist="$offlist $f"
done
run_drills "$offlist" "node offrun.js" "(关)"
echo "演练：通过 ${pass}、失败 ${fail}${failed:+ ——失败：${failed}}"
echo "结果表（文件 rc）：$RUNALL_OUT/结果表.txt"   # 2026-09-23：变量名后紧跟中文要加花括号，非 UTF-8 环境下 bash 会把「、」的首字节吞进变量名
echo "（d54 若要验真发票需先 export INV_ZIP=路径；不给则用合成样本，不算失败）"

# 2026-10-10 D 路：原提示「约 2 分钟」与实际不符——x_tapfuzz 点 8176 次、每次固定等 60 毫秒，本机实测 532 秒（约 9 分钟），机器忙时更久；外层命令超时要设在 15 分钟以上，被外层超时杀掉的退出码 143 不是演练结果
# 问584／585：点击数已涨到 14980 次（问582 实测），问583 全量里 900 秒限时把它掐死、输出空白；按 532 秒／8176 次推约 975 秒，外层限时改 1800 秒（留量同原 900／532）。判据③一字不动
# 问584-①7：11-05 m1105-int 单跑实测 14980 次 1077 秒（rc=0、异常 0 条），1800 秒限时留量 1.67 倍，与原 900／532 相当
echo "════════ 2/3 fuzzer（x_apifuzz + x_tapfuzz，tapfuzz 约 18 分钟，实测 1077 秒） ════════"
apiOut=$(tlimit_run 120 node x_apifuzz.js 2>&1); apiRc=$?; printf '%s\n' "$apiOut" > "$RUNALL_OUT/x_apifuzz.txt"; echo "x_apifuzz rc=$apiRc 文件=$RUNALL_OUT/x_apifuzz.txt" >> "$RUNALL_OUT/结果表.txt"
echo "--- x_apifuzz ---"; printf '%s\n' "$apiOut" | tail -1
# 2026-09-20：原来这里 grep 不到「点了…异常 N 条」那一行，tapfuzz 全绿时这一段是**空白**——
# 判据③写着"末行异常 0 条"，而脚本压根没把那行打出来，等于用一段空输出当凭据。加上「异常|点了」。
tapOut=$(tlimit_run 1800 node x_tapfuzz.js 2>&1); tapRc=$?; printf '%s\n' "$tapOut" > "$RUNALL_OUT/x_tapfuzz.txt"; echo "x_tapfuzz rc=$tapRc 文件=$RUNALL_OUT/x_tapfuzz.txt" >> "$RUNALL_OUT/结果表.txt"
echo "--- x_tapfuzz ---"; printf '%s\n' "$tapOut" | grep -E "✗|异常|点了|没接住" | tail -4

# 2026-09-20：原来这里和判据④都写死「25 项」，而闸一直在加（现在 27 项）——
# **发令的人会拿末行去对一个过期的数字**，对不上就得停下来判断"是闸多了还是出问题了"。
# 写死的数字就是下一个人的错前提。改成不写数：判据只看开头那个 ✓。
echo "════════ 3/3 preflight（静态闸，项数以末行为准） ════════"
preOut=$(cd ../miniprogram && tlimit_run 600 python3 ../lab/preflight.py 2>&1); preRc=$?; printf '%s\n' "$preOut" > "$RUNALL_OUT/preflight.txt"; echo "preflight rc=$preRc 文件=$RUNALL_OUT/preflight.txt" >> "$RUNALL_OUT/结果表.txt"
printf '%s\n' "$preOut" | tail -1

# 2026-10-16 J01：金额/数量/权限类评测题连跑 5 次全对（pass^5）——可选第五道闸，用真模型，要花 API 额度，所以默认不开：
#   J01_PASS5=1 且环境里有 ANTHROPIC_API_KEY（这里只判有没有，不读不打印）才跑 node aieval/run.js --model claude；其余情形明说跳过，不让无密钥的本地全量变红。
#   本地桩的 pass^5 由 d1920 演练常驻覆盖（每次 ① 演练都会跑）。
j01Ran=0; j01Rc=0; j01Out=""
if [ "${J01_PASS5:-}" != "1" ]; then echo "⑤ J01 pass^5 评测闸：跳过（未设 J01_PASS5=1；桩版 pass^5 已在 d1920 演练里跑）"
elif [ -z "${ANTHROPIC_API_KEY:-}" ]; then echo "⑤ J01 pass^5 评测闸：跳过（无 ANTHROPIC_API_KEY，真模型不可跑）"
elif [ ! -f aieval/run.js ]; then echo "⑤ J01 pass^5 评测闸：跳过（没有 aieval/run.js）"
else
  j01Ran=1; j01Out=$(node aieval/run.js --model claude 2>&1); j01Rc=$?
  echo "--- J01 pass^5（真模型） ---"; printf '%s\n' "$j01Out" | grep -E "^❌|^⚠️" | tail -8; printf '%s\n' "$j01Out" | tail -1
fi

echo ""
echo "════════ 全绿判据 ════════"
echo "① 演练：失败 0（上面「失败 0」）"
echo "② x_apifuzz：末行「…没接住 0 次」"
echo "③ x_tapfuzz：末行「异常 0 条」——一条 ✗ 都不该有"
echo "   （2026-09-20 补了 getCurrentPages 桩，原来长期挂账的「桩缺全局」那条已消，没有「已知可忽略」这一档了）"
echo "④ preflight：末行以「✓」开头（形如「✓ 二十七项全过。」）——**别去对项数，闸会变多，只认 ✓**"
echo "四条都满足 = 可作上传凭据。任一不满足 → 记原文发审核，别上传。"
if [ $fail -eq 0 ]; then echo ">>> 演练部分：全绿 <<<"; else echo ">>> 演练部分：有 $fail 个失败，看上面 <<<"; fi

# 2026-09-26 第 81 条：聚合四道闸的真实结果，任一不过非零退出
rc=0; bad4=""
judge_drills "$fail" "$pass" || { rc=1; bad4="$bad4 ①演练"; }
judge_api "$apiRc" "$apiOut" || { rc=1; bad4="$bad4 ②x_apifuzz"; }
judge_tap "$tapRc" "$tapOut" || { rc=1; bad4="$bad4 ③x_tapfuzz"; }
judge_pre "$preRc" "$preOut" || { rc=1; bad4="$bad4 ④preflight"; }
if [ $j01Ran -eq 1 ]; then judge_pass5 "$j01Rc" "$j01Out" || { rc=1; bad4="$bad4 ⑤J01pass5"; }; fi
if [ $rc -eq 0 ]; then echo ">>> 四道闸全过，退出码 0 <<<"; else echo ">>> 没过：${bad4}，退出码 1 <<<"; fi
exit $rc
