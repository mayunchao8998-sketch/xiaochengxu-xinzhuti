// Approval visual close-out: number cell, rejection history, and detail confirmation sheet.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
const card = read('miniprogram/components/pg-approve/index.wxml');
const cardCss = read('miniprogram/components/pg-approve/index.wxss');
const detail = read('miniprogram/pages/detail/index.wxml');
const detailJs = read('miniprogram/pages/detail/index.js');
const detailCss = read('miniprogram/pages/detail/index.wxss');
const userApprove = read('miniprogram/pages/approve/index.wxml');
const userCss = read('miniprogram/pages/approve/index.wxss');

// 2026-10-25 问113-L03：毛利改数格，数字在 gk-n，单位写进标签「毛利（元）」「毛利率（%）」，毛利率取 rateNum（rateText 去掉 %），计算字段不动
ck(/class="gk-n"[^>]*>\{\{p\.pl\.grossText\}\}/.test(card), '审批列表毛利原值以独立等宽数字格显示');
ck(/class="gk-l">毛利（元）/.test(card) && /class="gk-l">毛利率（%）[^]*?class="gk-n"[^>]*>\{\{p\.pl\.rateNum\}\}/.test(card), '元单位与毛利率分开呈现，不改计算字段');
// 2026-10-25 红基线：致红 问113-L03（毛利改数格，旧类 c1g-num 换成 gk-n）；同一文件同一属性改钉 gk-n，要求仍是 tabular-nums。
ck(/\.gk-n\{[^}]*font-variant-numeric:\s*tabular-nums/.test(cardCss), '毛利数字使用等宽数字样式');
ck(/\.gk-n\{[^}]*font-variant-numeric:\s*tabular-nums/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/components/pg-approve/index.wxss'), 'utf8')), '毛利数格数字使用等宽数字样式（gk-n）');
ck(/上次驳回：\{\{item\.lastReject\}\}/.test(userApprove), '「上次驳回」文案原样保留');
ck(/class="rlast-dot"/.test(userApprove) && /\.rlast\s*\{[^}]*background:/.test(userCss), '驳回历史行有轻染底与状态点');
ck(/class="(?:sxh )?actconfirm-sheet"/.test(detail) && /actConfirmOpen/.test(detail), '计划详情确认层使用半屏 glass sheet');
ck(/class="(?:v12 )?actconfirm-mask[^"]*"[^>]*catchtouchmove="noop"/.test(detail), '详情确认半屏阻止背景滚动');
ck(/backdrop-filter:\s*blur\(28px\)/.test(detailCss) && /\.lite \.actconfirm-sheet[^]*backdrop-filter:none/.test(detailCss), '确认层含液态玻璃材质及 lite 降级');
ck(/host\.confirm\s*=\s*\(opt, done\) => this\.openActConfirm/.test(detailJs), '详情动作复用原确认选项与原完成回调');
ck(/cancelText|取消/.test(detail) && /submitActConfirm/.test(detailJs), '取消不提交，确认才调用原动作回调');
ck(/label: '驳回'/.test(detailJs), '详情原「驳回」动作文字与动作键未被换成其他含义');
if (bad) process.exit(1);
