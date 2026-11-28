// -*- coding: utf-8 -*-
// d7452 · 问1080：layers[].refs（claims 的 id 数组，价格页展开层的说明句依据）。
// 规矩：refs 里每个 id 必须在本次 claims 里；指空 id 没 retry 整份退回重写一次（问313），retry 仍不过就去掉那个 id；缺 refs 读出为 []；不放宽现有任何校验。
// 纯内存桩；运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d7452_marketbrief_layer_refs.js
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
  console.log('— 正例：refs 指本次 claims 的 id，入库并读出');
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: ['c1', 'c2'] })] }));
    ok(r.ok && !r.droppedRefs, 'refs 指 c1、c2 → 入库');
    const rd = await readOf(m); ok(rd.ok && JSON.stringify(rd.brief.layers[0].refs) === '["c1","c2"]', '读出 refs 原样'); }
  console.log('— 反证：refs 指空 id 必拦');
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: ['c1', 'c9'] })] }));
    ok(!r.ok && r.code === 'refs' && r.refErrors && r.refErrors.length === 1, '指向不存在的 c9 → 退回，点出哪个');
    ok(m.wrote() === 0, '退回时没写库');
    const r2 = await m.run(W({ layers: [L1({ refs: ['c1', 'c9'] })], retry: true }));
    ok(r2.ok && r2.droppedRefs && r2.droppedRefs.length === 1, 'retry 仍不过 → 去掉 c9，其余照存');
    const rd = await readOf(m); ok(JSON.stringify(rd.brief.layers[0].refs) === '["c1"]', '库里只剩 c1'); }
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: [''] })] })); ok(!r.ok, '空串 id → 形状退回'); }
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: 'c1' })] })); ok(!r.ok, 'refs 不是数组 → 退回'); }
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: Array.from({ length: 9 }, (_, i) => 'c' + i) })] })); ok(!r.ok, 'refs 超 8 个 → 退回'); }
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: [7] })] })); ok(!r.ok, 'refs 里不是字符串 → 退回'); }
  console.log('— 缺 refs：读出为 []，不补别的');
  { const m = mk(), r = await m.run(W({ layers: [L1()] })); ok(r.ok, '不给 refs 照常入库');
    const rd = await readOf(m); ok(Array.isArray(rd.brief.layers[0].refs) && rd.brief.layers[0].refs.length === 0, '缺 refs 读出是 []'); }
  console.log('— 旧校验没放宽');
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: ['c1'], cells: [{ k: '编的', v: 9999.5, u: '' }] })] })); ok(!r.ok && r.code === 'struct', '编的数仍被拦（refs 不豁免数核）'); }
  { const m = mk(), r = await m.run(W({ layers: [L1({ refs: ['c1'], head: '盘面中枢偏弱震荡。' })] })); ok(!r.ok, '黑话仍被拦'); }
  { const m = mk(), r = await m.run(W()); ok(r.ok && !('layers' in m.S.market_briefs[0]), '不带 layers 的老稿照常'); }
  console.log('— 提示词：每层给 refs 写进每日写分析的要求');
  { const m = mk(), p = await m.run({ action: 'prep' }); ok(p.ok && /refs/.test(p.结构化字段 || ''), 'prep 的结构化字段要求里写明 refs'); }
  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7452 全绿');
  process.exit(bad ? 1 : 0);
})();
