// -*- coding: utf-8 -*-
// d4017 · 补7（审核派）：集采四岗看板「未结算 N」「未核发票 N」「未结算」胶囊并入 noMoney；问821 起「未核发票」胶囊已删（必须不存在），集采不涉资金一起不显示
//   同类 3 处：胶囊条容器、未结算胶囊、未核发票胶囊；全站其余页再无同名胶囊缺门（list 的 settle 筛选条已带 !noMoney）
//   反证：撤任一处 !noMoney 必须变红
const fs = require('fs'), path = require('path');
const W = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/stock/index.wxml'), 'utf8');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('\u274c ' + m); } };
function check(w) {
  const bad = [];
  const sc = (w.match(/<scroll-view class="pills"[^>]*>/) || [''])[0];
  if (!/!noMoney/.test(sc)) bad.push('胶囊条容器缺 noMoney 门');
  const a = (w.match(/<view class="pill2" wx:if="[^"]*"[^>]*>\s*<view class="pdot"><\/view>未结算/) || [''])[0];
  if (!/!noMoney/.test(a)) bad.push('「未结算」胶囊缺 noMoney 门');
  if (/未核发票|pill2 nt|unbilledCount/.test(w)) bad.push('「未核发票」胶囊必须已删（问821）');
  return bad;
}
const bad = check(W);
bad.forEach(m => ok(false, m));
if (!bad.length) console.log('\u2705 补7 集采看板「未结算」胶囊带 noMoney 门，「未核发票」胶囊已删（问821）');
[['撤容器门', W.replace('wx:if="{{!isSalesV && !noMoney && (pendCount', 'wx:if="{{!isSalesV && (pendCount')],
 ['撤未结算门', W.replace('wx:if="{{!noMoney && pendCount > 0 && !scopeTag && !pendStat}}"', 'wx:if="{{pendCount > 0 && !scopeTag && !pendStat}}"')],
 ['加回未核发票胶囊', W.replace('  </scroll-view>', '    <view class="pill2 nt" wx:if="{{isPur && unbilledCount > 0}}"><view class="pdot"></view>未核发票 {{unbilledCount}}</view>\n  </scroll-view>')]].forEach(([n, w]) => {
  if (w === W) { ok(false, '反证「' + n + '」锚点失效'); return; }
  ok(check(w).length > 0, '反证「' + n + '」没变红');
});
if (!fails) console.log('\u2705 反证全部变红');
process.exit(fails ? 1 : 0);
