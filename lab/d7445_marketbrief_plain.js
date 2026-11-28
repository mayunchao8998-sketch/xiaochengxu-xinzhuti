// -*- coding: utf-8 -*-
// d7445 · 问1068：行情分析必须是大白话——write 入库前程序硬拦行业黑话（命中退回并带上命中的词）。纯内存桩。
// 反证：专业版样稿（v1）去 write 必须被拒，新样稿必须通过。样稿在 /Volumes/尿袋/草稿/问1066/（本机才有；没有就跳过样稿两项，词表逐词项照跑）。
'use strict';
const fs = require('fs');
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.parse('2026-11-14T04:00:00Z'), TODAY = '2026-11-14';
const WORDS = ['偏弱震荡', '中枢', '贴水', '升水', '净多', '净空', '去库', '累库', '表观消费', '表需', '出清', '去化', '托底', '挺价', '放量', '缩量', '倒挂', '盘面', '基本面'];
function mk() {
  const S = { market_briefs: [] };
  const deps = { now: NOW, openid: '', readAll: async c => (S[c] || []).slice(), getDoc: async (c, id) => S[c].find(x => x._id === id) || null,
    setDoc: async (c, id, data) => { S[c].push(Object.assign({ _id: id }, data)); }, latest: async () => null, findUsers: async () => [] };
  return { S, run: ev => B.handle(ev, deps), deps };
}
const W = x => Object.assign({ action: 'write', day: TODAY, title: '下周建龙螺纹可能小跌', body: '建龙挂牌价近一个月降了六十，太原市场价还没动，工地买得慢，建议好卖的规格少量补、不囤货。', view: { dir: '跌', range: '2965～3015 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, x || {});

(async () => {
  console.log('— 词表');
  ok(WORDS.every(w => B.JARGON.indexOf(w) >= 0), '问1068 的 19 个词一个没少（问1078 起词表只增不减，补的词见 d7447）');
  { const m = mk(); const r = await m.run(W());
    ok(r.ok && m.S.market_briefs.length === 1, '大白话正常通过'); }

  console.log('— 逐词：任何一处命中都退回，带上命中的词，一条不写');
  { const m = mk(); let all = true, named = true;
    for (const w of WORDS) {
      for (const f of ['title', 'body', 'range', 'claims']) {
        const x = f === 'title' ? W({ title: '行情' + w }) : f === 'body' ? W({ body: '这一段正文里出现了' + w + '这个词，足够长了吧。' }) : f === 'range' ? W({ view: { dir: '跌', range: w } }) : W({ advice: { text: '说' + w, refs: ['c1'] } });
        const r = await m.run(x);
        if (r.ok) all = false;
        if (!(r.code === 'jargon' && r.hit && r.hit.indexOf(w) >= 0 && r.error.indexOf(w) >= 0)) named = false;
      }
    }
    ok(all, '19 个词 × 标题／正文／区间／依据 共 76 处，全部被拒');
    ok(named, '拒绝信息和 hit 里都带上命中的词');
    ok(m.S.market_briefs.length === 0, '库里一条没写');
    const r = await m.run(W({ body: '先说中枢，再说盘面，还有基本面，一共三个词，凑够二十字以上。' }));
    ok(!r.ok && r.hit.join() === '中枢,盘面,基本面', '一次带出全部命中词'); }

  console.log('— 重写一次就过（问313）');
  { const m = mk(); const r1 = await m.run(W({ body: '下周偏弱震荡，建议少量补货不囤，凑够二十字以上的正文。' }));
    const r2 = await m.run(W({ body: '下周价格可能小跌，涨不上去，建议少量补货不囤，凑够二十字以上的正文。' }));
    ok(!r1.ok && r2.ok && m.S.market_briefs.length === 1, '第一稿被拒、改成大白话后通过'); }

  console.log('— HTTP 入口同样拦（走云端备份通道）');
  { const m = mk(); const r = await B.handleHttp({ httpMethod: 'POST', headers: { 'X-Ingest-Key': 'k' }, body: JSON.stringify(W({ title: '净多减仓' })) }, Object.assign({}, m.deps, { key: 'k' }));
    ok(r.statusCode === 400 && JSON.parse(r.body).code === 'jargon' && m.S.market_briefs.length === 0, 'HTTP write 命中黑话：400、不入库'); }

  console.log('— prep 带写作要求');
  { const m = mk(); const r = await m.run({ action: 'prep' });
    ok(r.ok && /业务员/.test(r.写作要求) && /大白话/.test(r.写作要求) && /当句说清/.test(r.写作要求), 'prep 里有「读者是业务员、大白话、当句说清」一条'); }

  console.log('— 样稿：专业版必须被拒，新样稿必须通过');
  const D = '/Volumes/尿袋/草稿/问1066/', f1 = D + '行情分析样稿-20261114-v3白话.md', f0 = D + '行情分析样稿-20261114-v1专业版.md';
  if (fs.existsSync(f1) && fs.existsSync(f0)) {
    const mkw = f => { const t = fs.readFileSync(f, 'utf8').split('\n').filter(l => !/^>/.test(l)).join('\n').replace(/<details>[\s\S]*?<\/details>/g, '').split('## 新旧对照')[0]; return W({ title: '建材行情分析 11 月 14 日', body: t, view: { dir: '跌', range: '2965～3015 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }); };
    const m = mk();
    const r0 = await m.run(mkw(f0));
    ok(!r0.ok && r0.code === 'jargon' && ['偏弱震荡', '中枢', '去库', '累库', '表观消费', '盘面', '基本面'].every(w => r0.hit.indexOf(w) >= 0) && m.S.market_briefs.length === 0, '专业版样稿被拒，并点出偏弱震荡、中枢、去库、累库、表观消费、盘面、基本面等');
    const r1 = await m.run(mkw(f1));
    ok(r1.ok && m.S.market_briefs.length === 1, '新样稿通过入库（' + (r1.ok ? 'ok' : r1.error) + '）');
  } else console.log('  （本机没有样稿，跳过两项）');

  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7445 全绿');
  process.exit(bad ? 1 : 0);
})();
