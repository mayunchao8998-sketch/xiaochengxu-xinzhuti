// -*- coding: utf-8 -*-
// d4016 · 问344 库存批次半屏：进货价（元/吨）数格、暂估／未计价／待计价／推荐先出标记，说明灰字去掉，金额按岗位可见
//   钉：进货价取 item.price＝入库采购价（已结算取 lineCost 实价，未结算取指导价−价差 103 的暂估价）；
//       数格全在 seeMoney 块内，四个集采岗位（不在 boss／admin／purchase／sales 内）只见锁行不见钱
//   反证：撤进货价格／把格挪出 seeMoney 块／回写说明灰字，必须变红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (bad, c, m) => { total++; if (!c) bad.push(m); };
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
function check(R) {
  const bad = [];
  const w = strip(R('pages/inventory/index.wxml')), j = R('pages/inventory/index.js');
  const blk = (w.match(/<block wx:if="\{\{seeMoney\}\}">([\s\S]*?)<\/block>\s*<view class="x88lk brow" wx:else>/) || [])[1] || '';
  ok(bad, blk.length > 100, '找不到半屏 seeMoney 块');
  ok(bad, /进货价（元\/吨/.test(blk) && /\{\{item\.price\}\}/.test(blk), '进货价数格不在 seeMoney 块内');
  ok(bad, /成本层测算金额（元）/.test(blk) && /出库毛利（元\/吨）/.test(blk), '成本层测算金额／出库毛利数格不在 seeMoney 块内');
  ok(bad, /待计价/.test(w) && /暂估/.test(w) && !/推荐先出/.test(w) && !/class="btag[^>]*>[^<]*未计价/.test(w), '缺 暂估／待计价 状态标，或仍有推荐先出／批次头自造「未计价」（问968 定稿；汇总格「未计价（批）」不在此列）');
  ok(bad, !/缺少发货当日指导价|未计价，无法测算毛利|推荐先出这批|都不赚钱/.test(w), '说明灰字仍在');
  ok(bad, /price: b\.costPrice > 0 \? money2\(b\.costPrice\)/.test(j), '进货价未走两位千分位');
  // item.price 的来源：库存页批次价＝costPrice，来自入库采购价（lineCost 实价或 priceOf 暂估）
  ok(bad, /costPrice/.test(j) && /lineCost\(/.test(j), '库存页批次价不来自 lineCost');
  const pr = R('utils/price.js');
  ok(bad, /function priceOf/.test(pr) && /v: Number\(p\.mill \|\| 0\) - Number\(p\.spread \|\| 0\)/.test(pr), '暂估价不是指导价−价差');
  // 岗位：seeMoney 只有四岗；集采四岗（keeper 等）不在内
  const m = /seeMoney: \[([^\]]*)\]\.indexOf\(r\) >= 0/.exec(j);
  ok(bad, !!m && m[1].replace(/['\s]/g, '') === 'boss,admin,purchase,sales', 'seeMoney 岗位集合变动');
  ok(bad, !/进货价/.test(w.replace(blk, '')), '进货价出现在 seeMoney 块外');
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('批次半屏 问344 检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
const mut = (file, fn) => { const g = f => { const s = real(f); if (f !== file) return s; const t = fn(s); if (t !== s) g.hit = true; return t; }; return g; };   // 命中闸：替换没真改动文件（锚点过期）则 g.hit 不置位，反证记红
const CP = [
  ['撤进货价格', mut('pages/inventory/index.wxml', s => s.split('进货价（元/吨').join('价（元/吨'))],
  ['进货价挪出 seeMoney 块', mut('pages/inventory/index.wxml', s => s.replace('<view class="x88lk brow" wx:else>', '<view class="brow"><text class="brk">进货价（元/吨）</text></view><view class="x88lk brow" wx:else>'))],
  ['回写说明灰字', mut('pages/inventory/index.wxml', s => s.replace('<view class="bface">', '<view class="bprice no">缺少发货当日指导价，未计价</view><view class="bface">'))],
  ['进货价回整数', mut('pages/inventory/index.js', s => s.replace('money2(b.costPrice)', 'money(b.costPrice)'))],
  ['放开岗位', mut('pages/inventory/index.js', s => s.replace("'purchase', 'sales']", "'purchase', 'sales', 'keeper']"))],
  ['撤待计价', mut('pages/inventory/index.wxml', s => s.split('待计价').join(''))],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!R.hit) { fails++; console.log('❌ 反证「' + n + '」替换未命中（锚点过期或文件未读），反证无效，记红'); return; } if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4016 失败 ' + fails : '✅ d4016 全部通过');
process.exit(fails ? 1 : 0);
