// d8141 · 问1194 提醒卡照渲染落地（二）：趋势侧 G22 G24 G28 G29 G26 ＋ 周报五条 ＋ 页面 c3 排版标记
// 标题不带数、数进数格；周报条目 sub 去掉、数格补齐；三格标签都短才一行（c3）。每条带反证。只用演示数。
process.env.FIXED_NOW = '2026-10-12T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const G = require('./g22_fixture');
const F5 = require('./g56_fixture');
const { load } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const nd = t => !/\d/.test(t);
const ks = a => (a || []).map(c => c.k).join();
const trend = RT => {
  const run = (doc, o) => RT.serve(doc, Object.assign({ orders: G.orders(), today: '2026-10-12', credit: null, hour: 10, sentToday: 0 }, o || {}));
  const r = run(G.sealed()), s = r.sections;
  ok(s.g22.alert && /^\S+ 压价最狠，让利最多$/.test(s.g22.alert.title) && nd(s.g22.alert.title) && ks(s.g22.alert.cells).indexOf('低于平均成交价（元/吨）') >= 0, '07 G22 标题不带元/吨，数在数格（实得 ' + (s.g22.alert && s.g22.alert.title) + '）');
  const g24 = r.g24;
  ok(g24 && g24.cards && g24.cards[0] && g24.cards[0].title === '老客户X 好久没下单了' && ks(g24.cards[0].cells).indexOf('上次下单（天前）') === 0 && g24.cards[0].cells[0].v === '44', '08 G24 标题不带天数，44 天在数格（实得 ' + (g24 && g24.cards && g24.cards[0] && g24.cards[0].title) + '）');
  ok(s.g28.alert && s.g28.alert.title === '进货快过出货，库存又多了' && ks(s.g28.alert.cells) === '进货（吨）,出货（吨）,净增（吨）,库存资金（万元）', '09 G28 标题不带净增吨，四格进货／出货／净增／库存资金');
  ok(s.g29.alert && s.g29.alert.title === '本周有改单作废，利润受损' && nd(s.g29.alert.title) && ks(s.g29.alert.cells) === '作废（单）,吨数（吨）,掉的利润（元）', '10a G29 条 标题不带单数与金额，三格');
  ok(s.g29.card && s.g29.card.title === '改单作废掉了利润' && nd(s.g29.card.title) && ks(s.g29.card.cells) === '作废（单）,掉的利润（元）', '10b G29 卡 标题不带金额，两格');
  ok(s.g26.alert && s.g26.alert.title === '已出库但还没开票的单' && nd(s.g26.alert.title) && ks(s.g26.alert.cells) === '单数（单）,吨数（吨）,金额（元）,最久（天）', '11a G26 条 标题不带单数，四格');
  ok(s.g26.card && s.g26.card.title === '已出库未开票的单' && nd(s.g26.card.title) && !/元/.test(s.g26.card.title) && ks(s.g26.card.cells) === '单数（单）,最久（天）' && s.g26.card.source === '出库单', '11b G26 卡 标题不带单数与金额，两格，出处「出库单」');
};
const RT0 = require('../cloudfunctions/ai/remind_trend.js');
trend(RT0);
// 周报五条
const WK = load('cloudfunctions/ai/weekrisk.js');
const wkChecks = W => {
  const r = W.fromSnapshot(F5.sealed()), I = {}; r.items.forEach(i => { I[i.code] = i; });
  ok(I.lossOrders && I.lossOrders.title === '本周有亏损单' && !I.lossOrders.sub && ks(I.lossOrders.cells) === '亏损单（张）,合计（元）' && I.lossOrders.cells[1].v === '−500.00' && I.lossOrders.cells[1].c === 'dn', '12a 亏损单：标题不带张数，无说明行，数格 1 张／−500.00');
  ok(I.lossRisk && I.lossRisk.title === '有亏损风险规格' && /最重$/.test(I.lossRisk.sub) && !/浮亏|\d/.test(I.lossRisk.sub.replace(/Φ\d+×\d+/, '')) && ks(I.lossRisk.cells) === '规格（个）' && I.lossRisk.cells[0].v === '2', '12b 亏损风险：标题不带个数，说明只剩「X 最重」，规格 2 个进数格');
  ok(I.priceDrop && I.priceDrop.title === '有跌价风险规格' && I.priceDrop.sub === '在库成本高于现价' && ks(I.priceDrop.cells) === '规格（个）' && I.priceDrop.cells[0].v === '2', '12d 跌价风险：标题不带个数，规格 2 个进数格');
  ok(I.interest && I.interest.title === '压库利息' && !I.interest.sub && ks(I.interest.cells) === '规格（个）,本周累计利息（元）' && I.interest.cells[1].v === '429.75', '12e 压库利息：说明行去掉，两格 规格 3／429.75');
  ok(I.conflict && I.conflict.title === '有两账打架的单' && nd(I.conflict.title) && !I.conflict.sub && ks(I.conflict.cells) === '打架（单）,账面（元）,整规格（元）' && I.conflict.cells[1].v === '+1,500.00' && I.conflict.cells[2].v === '−684.00', '12c 两账打架：标题不带单数，三格 1／+1,500.00／−684.00');
};
wkChecks(WK);
// 页面：weekrisk.view 把云端 cells 接在测算格后；aicards 算 c3
const VW = require('../miniprogram/pages/report/weekrisk.js');
const AC = require('../miniprogram/pages/report/aicards.js');
const risk = Object.assign({ status: 'ok', asOfText: '11-16～11-20', rows: [], items: WK.fromSnapshot(F5.sealed()).items }, {});
const v = VW.view(risk);
const lr = v && v.items.filter(x => x.k === 'lossRisk')[0], cf = v && v.items.filter(x => x.k === 'conflict')[0];
ok(lr && lr.cells && lr.cells[lr.cells.length - 1].k === '规格（个）' && lr.cells.length >= 4, '页面 亏损风险条：现在卖／压 30 天／压 60 天 之后接「规格（个）」，共四格（实得 ' + (lr && lr.cells && ks(lr.cells.map(c => ({ k: c.k })))) + '）');
ok(cf && cf.cells && cf.cells.length === 3 && !cf.sub, '页面 两账打架条：三格、无说明行');
const cards = AC.build({ rk: v });
const cc = cards.filter(c => c.id === 'itconflict')[0], cl = cards.filter(c => c.id === 'itlossRisk')[0];
ok(cc && cc.c3 === true, '页面 两账打架三格一行（c3）');
ok(cl && cl.c3 === false, '页面 亏损风险四格 2×2（非 c3）');
const rt = { secs: [{ id: 'g22', title: '压价', alert: { title: 'x', cells: [{ k: '低于平均成交价（元/吨）', v: '1' }, { k: '成交（笔）', v: '2' }, { k: '让利合计（元）', v: '3' }] } }, { id: 'g29', title: '改单', alert: { title: 'y', cells: [{ k: '作废（单）', v: '1' }, { k: '吨数（吨）', v: '2' }, { k: '掉的利润（元）', v: '3' }] } }] };
const c2 = AC.build({ rt }), a22 = c2.filter(c => c.id === 'rtg22')[0], a29 = c2.filter(c => c.id === 'rtg29')[0];
ok(a22 && a22.c3 === false && a29 && a29.c3 === true, '页面 G22 标签太长仍 2+1，G29 三格一行');
// wxml／wxss 接线
const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.wxss'), 'utf8');
ok(/class="cells \{\{item\.c3 \? 'c3' : ''\}\}"/.test(wx), 'wxml 卡的数格挂 c3');
ok(/\.aic \.cells:not\(\.c3\) \.cell:nth-child\(2n\)\{border-right:0;\}/.test(ss) && /\.aic \.cells\.c3 \.cell:nth-child\(3n\)\{border-right:0;\}/.test(ss) && /\.aic\.k-item \.cell\{align-items:flex-start;\}/.test(ss), 'wxss 分隔线与条目卡靠左');
ok(!fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8').includes('c3'), 'aiask 页面冻结：wxml 没动');
// 反证
console.log('\n── 撤修反证（每条都应当出现 ❌）──');
const proof = (name, file, from, to, fn) => {
  let R2; try { R2 = load(file, { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + name + ' 加载失败：' + e.message); return; }
  const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
  try { fn(R2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
  console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
  ok(red.length > 0, '反证 ' + name + '：红了 ' + red.length + ' 条');
};
const T = 'cloudfunctions/ai/remind_trend.js', W = 'cloudfunctions/ai/weekrisk.js';
proof('G22 标题写回', T, "title: worst.name + ' 压价最狠，让利最多',", "title: worst.name + ' 压价最狠，比平均成交价低 1 元/吨',", trend);
proof('G24 标题写回', T, "title: x.c.name + ' 好久没下单了'", "title: x.c.name + ' ' + x.since + ' 天没下单了'", trend);
proof('G28 标题写回', T, "title: '进货快过出货，库存又多了',", "title: '进货快过出货，库存又多了 1 吨',", trend);
proof('G29 条标题写回', T, "title: '本周有改单作废，利润受损',", "title: '本周改单作废 1 单',", trend);
proof('G29 卡标题写回', T, "title: '改单作废掉了利润',", "title: '改单作废掉了 1 元利润',", trend);
proof('G26 条标题写回', T, "title: '已出库但还没开票的单',", "title: '已出库但还没开票的有 1 单',", trend);
proof('G26 卡标题写回', T, "title: '已出库未开票的单',", "title: '已出库未开票 1 单',", trend);
proof('亏损单标题写回', W, "title: '本周有亏损单', sub: '',", "title: '本周亏损单 1 张', sub: '',", wkChecks);
proof('亏损风险去掉规格格', W, "cells: [{ k: '规格（个）', v: String(rows.length) }],", "cells: [],", wkChecks);
proof('两账打架标题写回', W, "title: '有两账打架的单', sub: '',", "title: '两账打架 1 单', sub: '',", wkChecks);
proof('压库利息去掉数格', W, "cells: [{ k: '规格（个）', v: String(interestSpecs) }, { k: '本周累计利息（元）', v: m2f(interestFen) }],", "cells: [],", wkChecks);
// c3 判据反证：放宽标签宽度后 G22 会被误排成一行
{
  const src = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/aicards.js'), 'utf8').replace('lw(x.l) <= 9', 'lw(x.l) <= 99');
  const M = new (require('module'))(); M.paths = module.paths; M._compile(src, path.join(__dirname, '../miniprogram/pages/report/aicards_x.js'));
  const bad22 = M.exports.build({ rt }).filter(c => c.id === 'rtg22')[0];
  ok(bad22 && bad22.c3 === true, '反证 放宽标签宽度后 G22 误成一行（真代码为 2+1，所以判据有效）');
}
console.log('\n' + (n - bad) + '/' + n + (bad ? ' 通过（有失败）' : ' 全部通过'));
process.exit(bad ? 1 : 0);
