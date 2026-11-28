// -*- coding: utf-8 -*-
// 2026-11-16 问1104-15：块尾锚点 kwarn → 待核行 bfg wx:if=kpi.noAvg（来源提交 767be72aa 问1093-12，kwarn 灰字改可点「待核（吨）」行；块内判据——利润三格＋周转三格、两行、无进度条、noMoney 守卫——不动，只换块尾锚点）
// d4014 · 问335 看板利润块：三个数格（利润万元／毛利率%／销售额万元），无进度条；周转两卡各两格；集采不显示利润块
//   同类 4 处：利润三格＋周转次数卡两格＋周转天数卡两格＋毛利率去「%」后缀（单位进标签）
//   反证：撤一处（回写进度条／回写旧「ksnum」单数／丢单位标签／恢复 % 后缀／去 noMoney 守卫）必须变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram/pages/stock');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('\u274c ' + m); } };
function check(wx, wxss, js) {
  const bad = [];
  const t = (c, m) => { if (!c) bad.push(m); };
  // 2026-11-15 问1081-44：看板利润块已由问499（b8412abe3，丙甲三家卡）改成 .bfront 前卡——本月利润主数＋两行三数格，
  //   旧 .kbig／.kpi2／.kb3 结构已不存在；判据照现行结构重钉：集采 noMoney 守卫、六个数格带单位标签、无进度条／旧大数、毛利率去 % 后缀
  const blk = (wx.match(/<view class="bfront"[\s\S]*?(?=<view class="bfg" wx:if="\{\{kpi\.noAvg\}\}")/) || [''])[0];
  t(blk && /class="bfront" wx:if="\{\{!noMoney\}\}"/.test(blk), '利润卡缺 noMoney 守卫（集采不显示利润块）');
  t((blk.match(/class="kg3"/g) || []).length === 6 && (blk.match(/class="bfg"/g) || []).length === 2, '利润／周转不是两行各三个数格');
  t(/本月利润（万元）/.test(blk) && /毛利率（%）/.test(blk) && /销售额（万元）/.test(blk), '利润格标签缺单位');
  t(!/class="kmeter"|kmfill|class="kbnum"|class="kbtop"/.test(blk), '利润卡仍有进度条／旧大数');
  t(!/class="fhu m"/.test(blk), '利润卡仍有「万元」小标');
  t(/周转次数（次）/.test(blk) && /本月出（吨）/.test(blk) && /周转天数（天）/.test(blk) && /平均在库（吨）/.test(blk), '周转格标签缺单位');
  t(!/ksnum|kssub|class="ksu"/.test(blk), '周转卡仍是旧「大数＋小字」');
  t(/rate: k\.rate === null \? '—' : \(Math\.round\(k\.rate \* 10\) \/ 10\)\.toFixed\(1\),/.test(js), '毛利率仍带 % 后缀或不是 1 位');
  t(/\.kg3, \.kg2\{[^}]*flex:1[^}]*min-width:0/.test(wxss) && /\.kg3n\{[^}]*font-size:36rpx/.test(wxss) && /\.bfpn\{[^}]*font-size:64rpx/.test(wxss), '数格样式缺');
  t(/\.bfront\{[^}]*padding:32rpx;/.test(wxss), '前卡内边距不是 32rpx');
  return bad;
}
const W = real('index.wxml'), C = real('index.wxss'), J = real('index.js');
const bad = check(W, C, J);
bad.forEach(m => ok(false, m));
if (!bad.length) console.log('\u2705 问335 看板利润三格＋周转两格＋无进度条＋集采不显示');
const muts = [
  ['回写进度条', W.replace('<view class="bfg" wx:if="{{kpi.noAvg}}"', '<view class="kmeter"><view class="kmfill"></view></view><view class="bfg" wx:if="{{kpi.noAvg}}"'), C, J],
  ['去 noMoney 守卫', W.replace('<view class="bfront" wx:if="{{!noMoney}}"', '<view class="bfront"'), C, J],
  ['丢单位标签', W.replace('本月利润（万元）', '本月利润'), C, J],
  ['回写旧周转大数', W.replace('<view class="bfg">', '<view class="ksnum">'), C, J],
  ['恢复 % 后缀', W, C, J.replace("(Math.round(k.rate * 10) / 10).toFixed(1),", "(Math.round(k.rate * 10) / 10).toFixed(1) + '%',")],
  ['数格定宽被改', W, C.replace('.kg3, .kg2{ flex:1; min-width:0;', '.kg3, .kg2{ width:200rpx;'), J],
];
muts.forEach(([n, w, c, j]) => {
  if (w === W && c === C && j === J) { ok(false, '反证「' + n + '」没改动到文本（锚点失效）'); return; }
  ok(check(w, c, j).length > 0, '反证「' + n + '」没变红');
});
if (!fails) console.log('\u2705 反证全部变红');
process.exit(fails ? 1 : 0);
