// -*- coding: utf-8 -*-
// d7446 · 问1069：行情分析每一条说法都要有来源、数字出处、为什么这么说；程序逐条硬拦，核不过不许上线。
// 反例四类：没来源／url 是编的（不在当天 prep 材料）／nums 与原文对不上／why 为空；正例一份来源齐全的。
// 纯内存桩；运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d7446_marketbrief_sources.js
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

(async () => {
  console.log('— 正例：来源齐全的一份通过');
  { const m = mk(), r = await m.run(W());
    ok(r.ok && m.S.market_briefs.length === 1 && !r.dropped, '来源、数字、why 齐全 → 入库');
    const d = m.S.market_briefs[0];
    ok(d.claims.length === 2 && d.claims[0].sources[0].url === U1 && d.claims[0].why && d.conclusion.refs.join() === 'c1,c2' && d.advice.refs[0] === 'c1', '库里存了每条说法的 sources、nums、why，结论和建议带着依据的 id');
    const doc = await (async () => { const dd = { now: NOW, openid: '', latest: async () => m.S.market_briefs[0] }; return B.handle({ action: 'read' }, dd); })();
    ok(doc.ok && doc.brief.claims.length === 2 && doc.brief.claims[1].sources[0].url === U2 && doc.brief.claims[0].why && doc.brief.conclusion.refs.length === 2 && doc.brief.advice.refs.length === 1, 'read 把 sources、why、结论和建议的依据一并返回，前端可点开');
  }
  console.log('— 数字：按位数四舍五入允许');
  { const m = mk();
    ok((await m.run(W({ claims: [C('c1', { nums: [3.13] }), C('c2', { text: 'x', sources: [web2()], nums: [3120], why: '见上期所收盘价' })] }))).ok, '原文 3.126，写 3.13（两位小数）算对得上');
    const m2 = mk();
    const r = await m2.run(W({ claims: [C('c1', { nums: [3.2] }), C('c2', { sources: [web2()], nums: [3120], why: '见上期所收盘价' })] }));
    ok(!r.ok && r.code === 'nosrc' && /3\.2/.test(JSON.stringify(r.claimErrors)), '写 3.2，原文是 3.126，对不上 → 退回并点出这个数'); }

  console.log('— 反例一：没有 sources');
  { const m = mk(), r = await m.run(W({ claims: [C('c1', { sources: [] }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] }));
    ok(!r.ok && r.code === 'nosrc' && r.claimErrors[0].id === 'c1' && /没有 sources/.test(r.claimErrors[0].reasons.join()) && m.wrote() === 0, '没有 sources → 退回，指出是哪条，库里没写');
    const r2 = await m.run(W({ claims: [C('c1', { sources: undefined })] })); ok(!r2.ok && m.wrote() === 0, 'sources 字段缺失同样退回'); }
  console.log('— 反例二：url 是编的／不在当天 prep 材料里');
  { const m = mk();
    for (const [n, u] of [['编的网址', 'https://example.com/made-up'], ['不是 https', 'http://example.com/mysteel-1113'], ['空网址', ''], ['差一个字符', U1 + 'x']]) {
      const r = await m.run(W({ claims: [C('c1', { sources: [web1({ url: u })] }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] }));
      ok(!r.ok && r.code === 'nosrc' && r.claimErrors.length === 1 && r.claimErrors[0].id === 'c1', n + ' → 退回'); }
    ok(m.wrote() === 0, '四种都没写进库'); }
  console.log('— 反例三：数字与原文对不上');
  { const m = mk();
    const cases = [['数字不在原文', { nums: [5.8] }], ['数字张冠李戴（3120 是另一站的，不在所引这篇里）', { nums: [3120] }], ['quote 原文里没有这句', { sources: [web1({ quote: '库存大幅回落 5.8 万吨' })], nums: [5.8] }], ['数字是字符串但不是数', { nums: ['abc'] }]];
    for (const [n, x] of cases) { const r = await m.run(W({ claims: [C('c1', x), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] })); ok(!r.ok && r.code === 'nosrc' && r.claimErrors[0].id === 'c1', n + ' → 退回'); }
    ok(m.wrote() === 0, '没写进库'); }
  console.log('— 反例四：why 为空');
  { const m = mk();
    for (const w of ['', '   ', undefined]) { const r = await m.run(W({ claims: [C('c1', { why: w }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] })); ok(!r.ok && r.code === 'nosrc' && /why 不能空/.test(r.claimErrors[0].reasons.join()), 'why=' + JSON.stringify(w) + ' → 退回'); }
    ok(m.wrote() === 0, '没写进库'); }
  console.log('— 我们自己的数：type self 要写口径；数字必须在我们自己的材料里');
  { const m = mk(); m.S.prices = [{ _id: 'p1', date: '2026-11-13', items: [{ diameter: 25, category: '螺纹钢', mill: 3005 }] }];
    const good = W({ claims: [C('c1', { text: '建龙挂牌价 3005', sources: [slf()], nums: [3005], why: '11-13 挂牌 3005，减 103 得采购价 2902。' }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] });
    ok((await m.run(good)).ok, '自己的挂牌价 3005 在材料里 → 过');
    const m2 = mk(); m2.S.prices = m.S.prices;
    const r = await m2.run(W({ claims: [C('c1', { sources: [slf()], nums: [3999], why: 'w' }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] })); ok(!r.ok && r.claimErrors[0].id === 'c1', '自己的数里没有 3999 → 退回');
    const r3 = await m2.run(W({ claims: [C('c1', { sources: [slf({ caliber: '' })], nums: [3005], why: 'w' }), C('c2', { sources: [web2()], nums: [3120], why: 'w' })] })); ok(!r3.ok, 'self 不写口径 → 退回'); }
  console.log('— 观点和建议必须靠真有的说法');
  { const m = mk(), r = await m.run(W({ conclusion: { text: '稳', refs: ['zz'] } })); ok(!r.ok && r.code === 'nosrc' && m.wrote() === 0, '结论引了不存在的说法 → 退回');
    const r2 = await m.run(W({ advice: { text: '买', refs: [] } })); ok(!r2.ok && m.wrote() === 0, '建议不写依据 → 退回');
    const r3 = await m.run(W({ claims: [C('c1'), C('c1', { sources: [web2()], nums: [3120], why: 'w' })] })); ok(!r3.ok, 'id 重复 → 退回'); }
  console.log('— 重写一次（问313）：仍不过的去掉，不许无源上线');
  { const m = mk(), x = W({ claims: [C('c1'), C('c2', { text: '编的', sources: [web2({ url: 'https://example.com/made-up' })], nums: [1], why: 'w' })], conclusion: { text: '稳', refs: ['c1', 'c2'] }, advice: { text: '补货', refs: ['c1'] } });
    const r1 = await m.run(x); ok(!r1.ok && r1.code === 'nosrc' && m.wrote() === 0, '第一次：带坏说法 → 整份退回，让写的一方重写');
    const r2 = await m.run(Object.assign({}, x, { retry: true }));
    ok(r2.ok && r2.dropped.length === 1 && r2.dropped[0].id === 'c2' && m.S.market_briefs[0].claims.map(c => c.id).join() === 'c1', '重写仍不过：只去掉 c2，c1 留下');
    ok(m.S.market_briefs[0].conclusion.refs.join() === 'c1', '观点的依据同步去掉 c2');
    const r3 = await m.run(Object.assign({}, x, { retry: true, advice: { text: '补货', refs: ['c2'] } })); ok(!r3.ok && r3.code === 'nosrc', '去掉后建议没有依据 → 整份退回，不硬上线');
    const m2 = mk(), r4 = await m2.run(W({ retry: true, claims: [C('c1', { sources: [] })], conclusion: { text: '稳', refs: ['c1'] }, advice: { text: '补', refs: ['c1'] } })); ok(!r4.ok && m2.wrote() === 0, '全部说法都不过：整份退回'); }
  console.log('— 当天 prep 材料给出可引用的链接');
  { const m = mk(), p = await m.run({ action: 'prep' });
    ok(p.观点[0].url === U1 && p.观点[0].title === '北方螺纹钢周评' && p.观点[0].site === '我的钢铁网' && p.行情数据[0].url === U2, 'prep 的观点带 url／title／site，行情数据带 url'); }

  console.log('— 问1070：给人看的文字里不出现「结论」，一律叫「观点」');
  { const m = mk(), outs = [];
    outs.push(await m.run(W({ conclusion: undefined })));
    outs.push(await m.run(W({ conclusion: { text: '稳', refs: ['zz'] } })));
    outs.push(await m.run(W({ claims: [C('c1', { sources: [] })], conclusion: { text: '稳', refs: ['c1'] } })));
    outs.push(await m.run(W({ retry: true, claims: [C('c1', { sources: [] })], conclusion: { text: '稳', refs: ['c1'] } })));
    outs.push(await m.run({ action: 'prep' }));
    const txt = JSON.stringify(outs);
    ok(!/结论/.test(txt) && /观点/.test(txt), '退回信息、prep 输出里没有「结论」二字'); }

  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7446 全绿');
  process.exit(bad ? 1 : 0);
})();
