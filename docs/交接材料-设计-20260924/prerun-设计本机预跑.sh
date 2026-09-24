#!/bin/bash
# 复查清单 1～34 预跑（只读）：单份演练 + 读代码判据。输出一行一条，便于前后两次 diff
P=/Users/machao/Desktop/小程序-新主体; A=$P/cloudfunctions/api/index.js; W=$P/miniprogram/pages/wxtask/index.js
cd $P/lab
for t in d237_iso_return d229_f11_rework d234_e8_newgate d235_remove_inflight d231_c6_c5 d232_c9_c10_c11 d236_coil_by_ton d212_f11_reqid d137_no_silent_fail d204_i8_rework d79_review_fixes; do
  r=$(node $t.js 2>&1 | grep -E "全部通过|有 [0-9]+ 处不对" | tail -1); echo "drill $t: ${r:-无结果}"
done
g(){ grep -c -- "$1" "$2" 2>/dev/null; }
echo "8 C2门槛 intent: $(grep -rl 'bizType' $P/miniprogram/utils 2>/dev/null | wc -l | tr -d ' ') 个 utils 文件用 bizType"
echo "15 C11 plateNote: $(g plateNote $A)"
echo "16 F11 页面 submit(): $(grep -rl "require('../../utils/api.js').submit\|submitReq\|\bsubmit(" $P/miniprogram/pages --include=*.js 2>/dev/null | wc -l | tr -d ' ') 页"
echo "18 D6 custWxTaskOf 带 driverPhone: $(sed -n '/^function custWxTaskOf/,/^}/p' $A | grep -c driverPhone)"
echo "19 页面 0 放行(无 >0 拦): $(grep -c 'Number(r.actW) > 0' $W)=0 为过"
echo "21 weightSrc: $(g weightSrc $A) 处；旧版未报过磅: $(g '旧版未报过磅' $A)"
echo "25 reviewCustStock 读单前拦分公司领导: $(sed -n '/^async function actReviewCustStock/,/collection(CUST_STOCK_JOBS)/p' $A | grep -c 'unitScope\|NO_ACCESS\|无权限或不存在')"
echo "26 updateMyPlan/fillLockTrucks 先判归属: $(sed -n '/^async function actUpdateMyPlan/,/^}/p' $A | grep -n 'fillMaskedDrivers\|resolveMaskedDrivers\|ownsSales\|coKeyOf\|NO_ACCESS' | head -3 | tr '\n' ' ')"
echo "27 NOT_UNIT 引用: $(g 'NOT_UNIT' $A)；单据不存在: $(grep -c "fail('单据不存在')" $A)"
echo "27b qSettleDoc 指路句: $(g '没有这张结算单，或不归你所在的单位' $A)=0 为过"
echo "28 coilWeightNum: $(g 'function coilWeightNum' $A)；60 吨上限 COIL_OVER_MSG: $(g 'COIL_OVER_MSG' $A)"
echo "29 qCustHeld 拦分公司领导: $(sed -n '/^async function actQCustHeld/,/^}/p' $A | grep -c 'unitScope\|无权限或不存在')"
echo "30 直查只放待审批/他审过: $(sed -n '/^async function actQCustStockDoc/,/^}/p' $A | grep -c 'reviewByOpenid\|pending_approval')"
echo "31 超时升级不推分公司领导: $(grep -n 'unitScope' $A | grep -ci 'overdue\|升级\|remind' )"
echo "33 guestsNoKey 认 null: $(sed -n '/^async function guestsNoKey/,/^}/p' $A | grep -c 'null')"
echo "34 归一去 Cc/Co/Me: $(grep -c 'p{Cc}\|p{Co}\|p{Me}' $A)"
# 2026-09-24 审核派：C2 批施工单演练（设计草稿，临时目录实跑，不往 lab 写）
L=/private/tmp/claude-501/-Users-machao-Desktop--------/e47318dd-0247-4d9f-ae2f-eba74d8444b3/scratchpad/lr/lab
cp $P/docs/演练草稿-C2门槛/d230_c2_gates.js $P/docs/演练草稿-F11三态/d233_f11_ui.js $P/docs/演练草稿-C13/d259_c13_nav.js $P/docs/演练草稿-C11/d263_c11_plate.js $P/docs/演练草稿-C2外壳/d269_c2_shell.js $L/
cp $P/lab/*.js $L/ 2>/dev/null   # 09-24：代码抄进 lab 的版本优先（已按代码定名改过）
cd $L
for t in d230_c2_gates d233_f11_ui d259_c13_nav d263_c11_plate d269_c2_shell; do
  o=$(node $t.js 2>&1); echo "C2 $t: ✅$(echo "$o" | grep -c '  ✅') ❌$(echo "$o" | grep -c '  ❌')"
  echo "$o" | grep '  ❌' | grep -v '还是 call()' | sed "s/^/   $t /" | head -12
done
echo "C2 d233 还走 call(): $(node d233_f11_ui.js 2>&1 | grep -c '还是 call()')"
echo "C2 pg-* 模块: $(ls $P/miniprogram/components | grep -c '^pg-')；外壳页 add-tool/pickup-tool: $(ls $P/miniprogram/pages | grep -c 'tool$')；LIVE: $(sed -n '/^const LIVE/p' $P/miniprogram/utils/slot.js | grep -o "'/pages/[a-z]*/index'" | tr '\n' ' ')"
cp $P/docs/演练草稿-C2门槛/d230_c2_gates.js $L/d230_design.js; echo "C2 d230 设计全本: $(cd $L && node d230_design.js 2>&1 | tail -1)"
# 2026-09-24 审核派：待交付预跑表（d266 设计全本、d268、清单 39～44），有变化才报
cp $P/docs/演练草稿-AI开放/d266_ai_open.js $L/d266_design.js; cp $P/docs/演练草稿-定价技术修正/d268_price_tech.js $L/d268_design.js; cp $P/docs/演练草稿-隔离第二轮/d271_iso_round2.js $L/d271_design.js
cd $L
for t in d266_design d268_design d271_design; do o=$(node $t.js 2>&1); echo "待交付 $t: ✅$(echo "$o" | grep -c '  ✅') ❌$(echo "$o" | grep -c '  ❌')"; echo "$o" | grep '  ❌' | cut -c1-90 | sed "s/^/   $t /" | head -40; done
A=$P/cloudfunctions/api/index.js; E=$P/cloudfunctions/export/index.js
echo "清单39 recent 按名下: $(grep -c "recent: scopeOrdersFor(me, (rec.data || \[\]).filter(function (o) { return me.role !== 'sales'" $A)"
echo "清单40 permtable: $(grep -c 'qBatchPnl\|qTrace' $P/miniprogram/utils/permtable.js)/$(grep -c 'qBatchPnl\|qTrace' $P/cloudfunctions/api/permtable.js)"
echo "清单41 Word 白名单: $(grep -c 'BRANCH_KEYS.indexOf' $E)"
echo "清单42 reqOrig 带 no: $(sed -n '/^function reqOrig/,/^}/p' $A | grep -c 'no: String')"
echo "清单43 clearFlow 调用处: $(grep -rl 'clearFlow()' $P/miniprogram --include=*.js | grep -v submitFlow.js | wc -l | tr -d ' ')"
echo "清单44 批次 Excel 前缀: $(grep -c "type === 'batchpnl' ? '经营报告'" $E)"
