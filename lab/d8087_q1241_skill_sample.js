// -*- coding: utf-8 -*-
// d8087 · 问1241 审核裁③：照改后的 market-brief-daily SKILL（docs/写稿规矩/行情分析.md 第 3 步）写的样稿，用真备数包过 gate 真跑一遍；再带三个反证（网上来源、缺 title、带黑话必被拒）。
'use strict';
require('./_tmpclean.js');
const path = require('path'), fs = require('fs');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const S = require(path.join(CF, 'sim.js')), D = require(path.join(CF, 'desk.js')), G = require(path.join(CF, 'gate.js'));
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DAY = '2026-12-10';
(async () => {
  const d = S.memDb();
  await D.prepDay({ d, test: true, day: DAY, now: D.atBj(DAY, 0, 30), load: async () => S.fixture(DAY), types: ['market'] });
  const pk = await d.get('test_brief_pack', DAY + '_market_all3');
  const f = pk.facts, p0 = f.行情.建龙挂牌价[0], bs = f.各家;
  const y = x => x.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const t3 = x => x.toFixed(3);
  // 样稿：只用备料里的数；四段大白话；自家来源带 title、caliber；layers 四层 refs 指 claims；series 一条
  const sample = () => ({
    packId: pk.id, day: DAY, type: 'market', aud: pk.aud, books: pk.books.slice(),
    title: DAY + '行情：挂牌价' + (p0.较5个工作日前_元 > 0 ? '小涨' : p0.较5个工作日前_元 < 0 ? '小跌' : '持平'),
    body: '## 价格\n' + p0.规格 + '建龙挂牌价' + y(p0.建龙价_元每吨) + '元每吨，日期' + p0.建龙价日期 + '。\n## 外面\n暂时没有新的外部观点，只用自家数据写。\n## 我们\n' + bs.map(b => b.账 + '在库' + t3(b.在库吨合计) + '吨，出库' + t3(b.出库吨合计) + '吨。').join('') + '\n## 赚钱\n采购价' + y(p0.采购价_元每吨) + '元每吨，按需补货，不追高。',
    brief: {
      view: { dir: p0.较5个工作日前_元 > 0 ? '涨' : p0.较5个工作日前_元 < 0 ? '跌' : '持平', range: y(p0.建龙价_元每吨) + '～' + y(p0.建龙价_元每吨) },
      claims: [{ id: 'c1', text: p0.规格 + '建龙挂牌价' + y(p0.建龙价_元每吨) + '元每吨。', sources: [{ type: 'self', title: '建龙挂牌价', caliber: '备料里各规格的建龙挂牌价' }], nums: [p0.建龙价_元每吨], why: '直接取备料里的挂牌价。' }]
        .concat(bs.map((b, i) => ({ id: 'c' + (i + 2), text: b.账 + '在库' + t3(b.在库吨合计) + '吨。', sources: [{ type: 'self', title: '三家库存出货', caliber: '备料里这家账的在库吨' }], nums: [b.在库吨合计], why: '直接取备料里这家账的在库吨。' }))),
      conclusion: { text: '挂牌价变化不大，我们的货够卖。', refs: ['c1'] },
      advice: { text: '按需补货，不追高。', refs: ['c1'] },
      layers: [
        { n: 1, name: '价格', head: p0.规格 + '建龙挂牌价', cells: [{ k: '建龙价', v: p0.建龙价_元每吨, u: '元/吨' }, { k: '采购价', v: p0.采购价_元每吨, u: '元/吨' }], refs: ['c1'] },
        { n: 2, name: '外面', head: '暂时没有新的外部观点', cells: [], refs: ['c1'] },
        { n: 3, name: '我们', head: '各家账在库吨', cells: bs.map(b => ({ k: b.账.slice(0, 6) + '在库', v: b.在库吨合计, u: '吨' })).slice(0, 8), refs: bs.map((b, i) => 'c' + (i + 2)) },
        { n: 4, name: '赚钱', head: '按需补货，不追高', cells: [{ k: '采购价', v: p0.采购价_元每吨, u: '元/吨' }], refs: ['c1'] }]
    }
  });
  const r = G.check(pk, sample());
  console.log('样稿过 gate：' + JSON.stringify({ ok: r.ok, reasons: (r.reasons || []).map(x => x.code + ':' + x.msg) }));
  ok(r.ok === true, '照 SKILL 写的样稿（四段 body、claims 自家来源带 title／caliber、四层 layers、refs 指 claims）真跑 gate 通过');
  const v1 = sample(); v1.brief.claims[0].sources = [{ type: 'web', site: '某网', title: 'x', publishedAt: '2026-12-09', url: 'https://x', quote: '价格' }];
  ok(G.check(pk, v1).ok === false, '反证：来源写网上来源 → 被拒（SKILL 里禁写）');
  const v2 = sample(); delete v2.brief.claims[0].sources[0].title;
  ok(G.check(pk, v2).ok === false, '反证：自家来源缺 title → 被拒');
  const v3 = sample(); v3.brief.layers[0].head = '盘面偏强';
  ok(G.check(pk, v3).ok === false, '反证：面上写了行业黑话 → 被拒');
  const v4 = sample(); v4.brief.layers[0].refs = ['c99'];
  ok(G.check(pk, v4).ok === false, '反证：layers.refs 指到不存在的 claim → 被拒');
  const md = fs.readFileSync(path.join(__dirname, '..', 'docs', '写稿规矩', '行情分析.md'), 'utf8');
  ok(md.indexOf("来源只写自家数据 {type:'self', title:") >= 0 && md.indexOf('只许指本稿 claims 里有的 id') >= 0, '写稿规矩文档（SKILL 同源）已写明新结构：self 来源带 title／caliber、layers.refs 指 claims');
  console.log('\n' + (bad ? 'd8087 ❌ ' + bad + ' 项不过（共 ' + n + '）' : 'd8087 ✅ 全过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
