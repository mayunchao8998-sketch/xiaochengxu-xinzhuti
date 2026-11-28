// -*- coding: utf-8 -*-
// d7337 · 问1063～1066：读契约加结构化字段 layers／series／view.{mid,delta,conf}；数只许来自当天材料，取不到就不给；缺了读出来是空（null／[]），不是 0。
// 反证：字段缺失时读到的是空不是 0；编的数被拦；旧字段原样。
// 纯内存桩；运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d7337_marketbrief_layers.js
'use strict';
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.parse('2026-11-14T04:00:00Z'), TODAY = '2026-11-14';
const U1 = 'https://example.com/mysteel-1113', U2 = 'https://example.com/sge-rb';
const EXC = '北方样本钢厂螺纹钢库存本周回落 3.126 万吨，较上周降 2.4%，建龙出厂价连续两周持平。';

function mk() {
  const S = { market_briefs: [], expert_views: [{ _id: 'v1', status: '在架', url: U1, siteName: '我的钢铁网', title: '北方螺纹钢周评', summary: '库存回落', org: '某研究院', source: '我的钢铁网', publishedAt: String(Date.parse('2026-11-13T02:00:00Z')), direction: '涨', excerpt: EXC }],
    market_data: [{ _id: 'm1', metric: 'rb_futures_close', region: '全国', spec: '螺纹钢主力', value: 3120, unit: '元/吨', asOf: '2026-11-13', source: '上期所', url: U2 }],
    prices: [], orders: [], plans: [] };
  let wrote = 0;
  const deps = { now: NOW, openid: '', readAll: async c => (S[c] || []).slice(), getDoc: async (c, id) => (S[c] || []).find(x => x._id === id) || null,
    setDoc: async (c, id, data) => { wrote++; const i = S[c].findIndex(x => x._id === id); const row = Object.assign({ _id: id }, data); if (i >= 0) S[c][i] = row; else S[c].push(row); },
    latest: async (c, before) => (S[c] || []).filter(x => x.day < before).sort((a, b) => b.day.localeCompare(a.day))[0] || null, findUsers: async () => [] };
  return { S, wrote: () => wrote, run: ev => B.handle(ev, deps) };
}
const web1 = x => Object.assign({ type: 'web', site: '我的钢铁网', title: '北方螺纹钢周评', publishedAt: '2026-11-13', url: U1, quote: '北方样本钢厂螺纹钢库存本周回落 3.126 万吨' }, x || {});
const web2 = x => Object.assign({ type: 'web', site: '上期所', title: '螺纹钢主力收盘价', publishedAt: '2026-11-13', url: U2, quote: '3120 元/吨' }, x || {});
const slf = x => Object.assign({ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '每期公布的挂牌价；采购价＝指导价−103' }, x || {});
const C = (id, o) => Object.assign({ id, text: '北方钢厂库存在往下降', sources: [web1()], nums: [3.126], why: '周评里说北方样本钢厂库存本周降到 3.126 万吨，库存在降，所以说货在变紧。' }, o || {});
const W = x => Object.assign({ action: 'write', day: TODAY, title: '下周建龙螺纹大概持平', body: '北方钢厂库存在往下降，期货收盘价 3120 元一吨，建龙挂牌价连续持平，所以下周大概率不动，建议按需补货。', view: { dir: '持平', range: '3180～3260 元/吨' },
  claims: [C('c1'), C('c2', { text: '期货收盘价 3120 元一吨', sources: [web2()], nums: [3120], why: '上期所 11-13 的主力收盘价就是 3120 元一吨。' })],
  conclusion: { text: '价格短期不动', refs: ['c1', 'c2'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, x || {});


const L1 = x => Object.assign({ n: 1, name: '期货', head: '期货在原地打转，下周大涨大跌都不太可能。', cells: [{ k: '收盘', v: 3120, u: '元/吨' }, { k: '库存降幅', v: 2.4, u: '%' }] }, x || {});
const S1 = x => Object.assign({ name: '期货收盘', u: '元/吨', points: [{ d: '2026-11-12', v: 3120 }, { d: '2026-11-13', v: 3120 }] }, x || {});
const readOf = async m => B.handle({ action: 'read' }, { now: NOW, openid: '', latest: async () => m.S.market_briefs[0] });
const hasZero = o => /"(?:v|mid|delta|conf)":0[,}]/.test(JSON.stringify(o));

(async () => {
  console.log('— 正例：带 layers／series／view.mid,delta,conf 入库并原样读出');
  { const m = mk(), r = await m.run(W({ layers: [L1()], series: [S1()], view: { dir: '持平', range: '3180～3260 元/吨', mid: 3220, delta: -15, conf: 60 } }));
    ok(r.ok && !r.droppedStruct, '结构化字段齐全、数在材料里 → 入库');
    const o = await readOf(m);
    ok(o.ok && o.brief.layers.length === 1 && o.brief.layers[0].cells[0].k === '收盘' && o.brief.layers[0].cells[0].v === 3120 && o.brief.layers[0].cells[0].u === '元/吨', 'read 返回 layers[{n,name,head,cells[{k,v,u}]}]');
    ok(o.brief.series[0].points.length === 2 && o.brief.series[0].points[1].d === '2026-11-13', 'read 返回 series 点序列');
    ok(o.brief.view.mid === 3220 && o.brief.view.delta === -15 && o.brief.view.conf === 60 && o.brief.view.dir === '持平' && o.brief.view.range === '3180～3260 元/吨', 'view.mid／delta／conf 返回，旧的 dir／range 仍在');
    ok(o.brief.body && o.brief.claims.length === 2 && o.brief.conclusion && o.brief.advice, '旧字段 body／claims／conclusion／advice 原样保留'); }

  console.log('— 反证：字段缺失时前端读到的是空，不是 0');
  { const m = mk(); await m.run(W());
    const o = await readOf(m), b = o.brief;
    ok(Array.isArray(b.layers) && b.layers.length === 0 && Array.isArray(b.series) && b.series.length === 0, '没给 layers／series → 读出 []（空），不是 0 也不是 undefined');
    ok(b.view.mid === null && b.view.delta === null && b.view.conf === null, '没给 mid／delta／conf → 读出 null，不是 0');
    ok(!hasZero(b) && b.view.dir === '持平', '整份读出里没有被补成 0 的数，旧 view.dir 仍在');
    // 库里有半截数据（脏数据：某格 v 为 undefined／null／字符串）：读出时去掉，不补 0
    m.S.market_briefs[0].layers = [{ n: 1, name: '期货', head: '头', cells: [{ k: '甲', v: null, u: '' }, { k: '乙', v: undefined, u: '' }, { k: '丙', v: '', u: '' }, { k: '丁', v: 5, u: '吨' }] }];
    m.S.market_briefs[0].series = [{ name: '线', u: '', points: [{ d: '2026-11-12', v: null }, { d: '2026-11-13', v: 7 }] }];
    m.S.market_briefs[0].view = { dir: '涨', range: 'x', mid: null, conf: '' };
    const o2 = (await readOf(m)).brief;
    ok(o2.layers[0].cells.length === 1 && o2.layers[0].cells[0].v === 5 && o2.series[0].points.length === 1 && o2.view.mid === null && o2.view.conf === null && o2.view.delta === null, '库里脏数据（null／空串／缺）读出时整格去掉或为 null，绝不变 0'); }

  console.log('— 缺格：取不到数的格子不给，不写 0');
  { const m = mk();
    const r = await m.run(W({ layers: [L1({ cells: [{ k: '收盘', v: 0.37, u: '元/吨' }] })] }));
    ok(!r.ok && r.code === 'struct' && /在当天材料里找不到/.test(JSON.stringify(r)), '拿不到数就拿个数顶（材料里没有的）→ 被核数拦下；0 只有材料里真有 0（如零库存）才放行');
    const r2 = await m.run(W({ layers: [L1({ cells: [{ k: '收盘', u: '元/吨' }] })] })); ok(!r2.ok && r2.code === 'bad' && /整格不给/.test(r2.error || JSON.stringify(r2)), 'cell 缺 v → 退回，要求整格不给');
    const r3 = await m.run(W({ layers: [L1({ cells: [{ k: '收盘', v: null, u: '' }] })] })); ok(!r3.ok, 'v=null → 退回');
    const r4 = await m.run(W({ layers: [L1({ cells: [] })] })); ok(r4.ok, '整层没有数格 → 允许（只有 head），读出 cells 为 []');
    ok(m.S.market_briefs.length === 1 && (await readOf(m)).brief.layers[0].cells.length === 0, '该层读出 cells 为空数组'); }

  console.log('— 反例：编的数被拦');
  { const m = mk();
    const r = await m.run(W({ layers: [L1({ cells: [{ k: '收盘', v: 3999, u: '元/吨' }] })] }));
    ok(!r.ok && r.code === 'struct' && r.structErrors.length === 1 && /3999/.test(r.structErrors[0]) && m.wrote() === 0, 'layers 里编的 3999 → 退回并点出哪格，库里没写');
    const r2 = await m.run(W({ series: [S1({ points: [{ d: '2026-11-12', v: 3120 }, { d: '2026-11-13', v: 3111 }] })] }));
    ok(!r2.ok && r2.code === 'struct' && /3111/.test(JSON.stringify(r2.structErrors)) && m.wrote() === 0, 'series 里编的 3111 → 退回');
    const r3 = await m.run(W({ retry: true, layers: [L1({ cells: [{ k: '收盘', v: 3120, u: '元/吨' }, { k: '编的', v: 3999, u: '' }] })], series: [S1({ points: [{ d: '2026-11-12', v: 3111 }, { d: '2026-11-13', v: 3120 }] })] }));
    ok(r3.ok && r3.droppedStruct.length === 2, '重写仍不过：只去掉编的那一格和那条线');
    const b = (await readOf(m)).brief;
    ok(b.layers[0].cells.length === 1 && b.layers[0].cells[0].v === 3120 && b.series.length === 0, '库里只剩对得上的格子，那条线整条没有（读出 []），不补 0'); }

  console.log('— 形状校验');
  { const m = mk(), bads = [['n 不是正整数', { layers: [L1({ n: 0 })] }], ['name 空', { layers: [L1({ name: '' })] }], ['head 空', { layers: [L1({ head: '' })] }],
      ['格子超 8', { layers: [L1({ cells: Array.from({ length: 9 }, (_, i) => ({ k: 'k' + i, v: 3120, u: '' })) })] }], ['点日期乱序', { series: [S1({ points: [{ d: '2026-11-13', v: 3120 }, { d: '2026-11-12', v: 3120 }] })] }],
      ['点只有一个', { series: [S1({ points: [{ d: '2026-11-13', v: 3120 }] })] }], ['mid ≤0', { view: { dir: '持平', range: 'x', mid: 0 } }], ['conf 超 100', { view: { dir: '持平', range: 'x', conf: 120 } }], ['delta 非数', { view: { dir: '持平', range: 'x', delta: 'a' } }]];
    for (const [n, x] of bads) { const r = await m.run(W(x)); ok(!r.ok, n + ' → 退回'); }
    ok(m.wrote() === 0, '全都没写进库'); }

  console.log('— 老稿子（不带新字段）照常写、照常读');
  { const m = mk(), r = await m.run(W()); ok(r.ok && !('layers' in m.S.market_briefs[0]) && !('series' in m.S.market_briefs[0]), '不带新字段：库里不存空壳字段'); }

  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7337 全绿');
  process.exit(bad ? 1 : 0);
})();
