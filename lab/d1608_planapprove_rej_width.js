// d1608 · E5d P001：领导审批卡「驳回」与「批准」同排宽胶囊（定稿 01），不再缩成字宽窄椭圆、「看详情 ›」不折行。
// 同时钉 C 类裁定：页顶「今天要处理」留（出处：docs/设计/五页预览-20261005/各岗首屏化.png，提交 a37a5bbd 10-04 17:08，晚于 01 的 84935545 10-03 10:47）；
// 分段只留 待我办／已完成（出处：wxml 注释 2026-10-06 用户原话；晚于 01 定稿）。
const L = require('./lib1605')('D1608'); const { rd, rule, ok } = L;
console.log('d1608 审批卡驳回宽度');
const w = rd('miniprogram/components/pg-approve/index.wxss'), x = rd('miniprogram/components/pg-approve/index.wxml');
const r = rule(w, '.v2 .c1act .pbtn.rej');
ok(/width:\s*200rpx/.test(r) && /flex-shrink:\s*0/.test(r), '驳回 宽 200rpx 且不收缩');
ok(/white-space:\s*nowrap/.test(rule(w, '.v2 .c1act .c1go')), '看详情 › 不折行');
ok(/\.c1pass\{[^}]*width:\s*240rpx/.test(w.replace(/\s+/g, ' ').replace(/\{ /g, '{')), '批准 240rpx 不动');
// 问1081-26：问1044 起两颗键进 gcap 胶囊、前置线性图标，点击统一走 openFullDoc 并以 data-act 区分；照现行节点与绑定精确钉
ok(/<view class="gcap-b red pbtn rej [^"]*" data-id="\{\{p\._id\}\}" data-act="reject" catchtap="openFullDoc"><text class="zx gi"><\/text>驳回<\/view>/.test(x) && /<view class="gcap-b pbtn c1pass [^"]*" data-id="\{\{p\._id\}\}" data-act="approve" catchtap="openFullDoc"><text class="zk gi"><\/text>通过<\/view>/.test(x), '两颗键节点与绑定不动（gcap 胶囊 + 图标 + openFullDoc／data-act）');
ok(/<todaycard wx:if="\{\{todayOk\}\}"/.test(x), 'C 类：今天要处理 保留（各岗首屏化 a37a5bbd 为晚出处）');
ok(/segs:\s*\[?/.test(rd('miniprogram/pages/planapprove/logic.js')) && /只留 待我办 \/ 已完成/.test(x), 'C 类：分段只留 待我办／已完成（用户原话 10-06）');
L.done('d1608');
