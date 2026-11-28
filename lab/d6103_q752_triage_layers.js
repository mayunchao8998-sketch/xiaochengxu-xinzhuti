// -*- coding: utf-8 -*-
// d6103 · 问752 · cover28 改后错题分诊后的通用修法（不为单题特判，不出新题）：
//   选工具层：①「天数」类问法走库存撑几天路由，不被出库流水路由抢走 ②「最高最低／近一段时间」类价格问法不走当天价路由
//             ③ 报价类、多规格对比类词表让 getPriceCheck／getMarginCompare 进可见名单
//   工具输出格式层：④ 月度出货文字里把「共几个月、有出货几个月、没出货几个月」算好，模型不必自己数月
//   撤修反证：每项撤回后本演练必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6103_q752_triage_layers.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const SEL = require(path.join(R, 'cloudfunctions/ai/toolsel.js'));
const HT = require(path.join(R, 'cloudfunctions/ai/histtrend.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  const all = ['getRunout','getOutbound','getSales','getMargin','getMarginCompare','getPriceCheck','getPrices','getMyProfit','getBizSummary','getMySales','getPriceHistory','getMarketRef'];
  const defs = all.map(n => ({ name: n, description: n, parameters: { type: 'object', properties: {} } }));
  // ① 天数类：路由是 getRunout；模型已调 getRunout 就不再补出库
  ['Φ18×9000还能撑几天', 'Φ18×9000按日均出库在库能卖多少天', 'Φ18×9000按近期出货速度还能撑几天'].forEach(q => {
    const r = asst.routeFor(q, all, [], {}); ok(r && r.tool === 'getRunout', '1 无调用时补 getRunout：' + q);
    ok(asst.routeFor(q, all, ['getRunout'], {}) === null, '1 已调 getRunout 不再补出库：' + q);
  });
  ok((asst.routeFor('昨天出了多少吨', all, [], {}) || {}).tool === 'getOutbound', '1 出库问法照旧走出库（不被天数路由误抢）');
  // ② 价格历史类：最高最低、近一段时间不走当天价
  ['Φ18×9000近一个月指导价最高最低各是多少', 'Φ18×9000近两周指导价最高多少'].forEach(q => ok((asst.routeFor(q, all, [], {}) || {}).tool !== 'getPrices', '2 不补当天价：' + q));
  ok((asst.routeFor('Φ18×9000指导价多少钱', all, [], {}) || {}).tool === 'getPrices', '2 问当天指导价照旧补 getPrices');
  // ③ 词表
  const vis = q => SEL.create('boss', defs, q, []).vis;
  ['Φ18×9000报 3400 一吨合是吗', 'Φ18×9000这个价 3400 行不行', 'Φ18×9000报 3350 一吨和近期成交比怎么样'].forEach(q => ok(vis(q).has('getPriceCheck'), '3 报价类展开 getPriceCheck：' + q));
  ok(vis('Φ18×9000和Φ20×12000比一下').has('getMarginCompare'), '3 多规格对比展开 getMarginCompare');
  ok(!vis('昨天出了多少吨').has('getPriceCheck'), '3 无关问法不乱展开 getPriceCheck');
  // ④ 月度出货输出格式
  const orders = [{ mode: 'out', date: '2026-08-10', items: [{ spec: 'Φ18×9000', weight: 30 }] }, { mode: 'out', date: '2026-09-10', items: [{ spec: 'Φ18×9000', weight: 66.25 }] }];
  const env = { orders: async () => orders };
  const r = await HT.answer({ role: 'admin', _openid: 'x' }, { from: '2025-10-01', to: '2026-09-20', spec: 'Φ18×9000' }, '2026-09-20', env);
  ok(/共 12 个月，有出货 2 个月，没出货 10 个月/.test(String(r.text || '')), '4 月度出货文字带月数：' + String(r.text || '').split('\n')[0].slice(-40));
  console.log(bad ? '❌ 失败 ' + bad : '✅ 全部通过');
  if (!isRevert) {
    const P = [
      ['① 撤回天数路由', [{ file: 'cloudfunctions/ai/assistant.js', from: "{ id: 'runout', tool: 'getRunout', ok: ['getRunout'], re: [/撑几天|撑多久|够卖几天|能卖多少天|可撑/] },", to: '' }]],
      // 11-08 并入 q717f 后锚点跟上现行写法（skip 前多了 货值|库存值|压了多少钱），撤回的仍是 最高|最低|近N月 三项
      ['② 撤回价格历史跳过词', [{ file: 'cloudfunctions/ai/assistant.js', from: "压了多少钱|上一批|哪天进|哪批|最高|最低|近[一二两三四五六七八九十\\d]+个?(?:月|周)|走势", to: "压了多少钱|上一批|哪天进|哪批|走势" }]],
      ['③ 撤回报价词表', [{ file: 'cloudfunctions/ai/toolsel.js', from: "|报价|报\\\\s*\\\\d{3,5}|这个价|合算|合不合|行不行|能不能报|和.{0,6}成交.{0,3}比", to: '' }]],
      ['④ 撤回对比词表', [{ file: 'cloudfunctions/ai/toolsel.js', from: "对比|比较|比一[下比]|相比|对照", to: "对比|比较" }]],
      ['⑤ 撤回月数', [{ file: 'cloudfunctions/ai/histtrend.js', from: "共 ' + ms.length + ' 个月，有出货 ' + nz + ' 个月，没出货 ' + (ms.length - nz) + ' 个月。", to: "" }]],
    ];
    for (const [n, p] of P) {
      const x = BASE.patchProof(p, __filename);
      console.log((x.red ? '  ✅ ' : '  ❌ ') + '撤修反证' + n + '：必须变红（' + x.fails + ' 条断言红）');
      if (!x.red) bad++;
    }
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
