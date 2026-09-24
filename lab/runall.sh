#!/bin/bash
# 上传前最终全量回归 —— 一条命令跑完。用法：cd lab && bash runall.sh
# 全绿判据见最后输出的一行总结。drill.js 永久跳过（桩缺 modal，跑了必假失败）。
cd "$(dirname "$0")"
echo "════════ 1/3 演练 d*.js（drill.js 跳过） ════════"
pass=0; fail=0; failed=""
for f in $(ls d*.js | sort -V); do
  [ "$f" = "drill.js" ] && continue
  if node "$f" >/dev/null 2>&1; then pass=$((pass+1)); else fail=$((fail+1)); failed="$failed $f"; fi
done
# 2026-09-24 E8 §十五（审核：隔离审查 offrun）：隔离、注册、个人信息这几类演练在「新门槛开关关着」的世界里再跑一遍（lab/offrun.js）。
# 桩默认按开着（上线结束的样子，见 lab/README.md）；关着的这一遍算进同一个通过 / 失败数，失败的名字后面标「(关)」。
# 下面 6 份钉的就是开关开着的新门槛行为（注册带单位、companyExists 之外的资料门槛、改岗带单位、recon 待办、闻喜库退出），
# 关着时本来就该不一样——它们关着那一面由 d234 逐项核，不在这一遍里重复
GATE_ON_ONLY=" d70_login_direct.js d127_org_profile.js d148_org_gate_old_new.js d155_internal_register.js d171_recon_exceptions.js d193_wenxi_relogin.js "
for f in $(ls d*.js | sort -V); do
  [ "$f" = "drill.js" ] && continue
  case "$GATE_ON_ONLY" in *" $f "*) continue;; esac
  grep -qE "register|coDocWhere|companyKey|piiScrub|maskPhone|orgUnit|guest|I8|隔离" "$f" || continue
  if node offrun.js "$f" >/dev/null 2>&1; then pass=$((pass+1)); else fail=$((fail+1)); failed="$failed ${f}(关)"; fi
done
echo "演练：通过 ${pass}、失败 ${fail}${failed:+ ——失败：${failed}}"   # 2026-09-23：变量名后紧跟中文要加花括号，非 UTF-8 环境下 bash 会把「、」的首字节吞进变量名
echo "（d54 若要验真发票需先 export INV_ZIP=路径；不给则用合成样本，不算失败）"

echo "════════ 2/3 fuzzer（x_apifuzz + x_tapfuzz，tapfuzz 约 2 分钟） ════════"
echo "--- x_apifuzz ---"; node x_apifuzz.js 2>&1 | tail -1
# 2026-09-20：原来这里 grep 不到「点了…异常 N 条」那一行，tapfuzz 全绿时这一段是**空白**——
# 判据③写着"末行异常 0 条"，而脚本压根没把那行打出来，等于用一段空输出当凭据。加上「异常|点了」。
echo "--- x_tapfuzz ---"; node x_tapfuzz.js 2>&1 | grep -E "✗|异常|点了|没接住" | tail -4

# 2026-09-20：原来这里和判据④都写死「25 项」，而闸一直在加（现在 27 项）——
# **发令的人会拿末行去对一个过期的数字**，对不上就得停下来判断"是闸多了还是出问题了"。
# 写死的数字就是下一个人的错前提。改成不写数：判据只看开头那个 ✓。
echo "════════ 3/3 preflight（静态闸，项数以末行为准） ════════"
( cd ../miniprogram && python3 ../lab/preflight.py 2>&1 | tail -1 )

echo ""
echo "════════ 全绿判据 ════════"
echo "① 演练：失败 0（上面「失败 0」）"
echo "② x_apifuzz：末行「…没接住 0 次」"
echo "③ x_tapfuzz：末行「异常 0 条」——一条 ✗ 都不该有"
echo "   （2026-09-20 补了 getCurrentPages 桩，原来长期挂账的「桩缺全局」那条已消，没有「已知可忽略」这一档了）"
echo "④ preflight：末行以「✓」开头（形如「✓ 二十七项全过。」）——**别去对项数，闸会变多，只认 ✓**"
echo "四条都满足 = 可作上传凭据。任一不满足 → 记原文发审核，别上传。"
if [ $fail -eq 0 ]; then echo ">>> 演练部分：全绿 <<<"; else echo ">>> 演练部分：有 $fail 个失败，看上面 <<<"; fi
