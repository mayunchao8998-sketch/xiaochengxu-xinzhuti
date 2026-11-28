// 问1228-04：程序判分（cloudfunctions/ai/draftjudge.js）的批量出题器。全程序合成，不调模型、不要钥匙。
// 每题：{ id, kind, cls, draft, ctx, expect:{ ok, rules:[精确的违规条 id 集合] } }；cls＝good 或坏稿类别。
// 好稿按三家 × 可看受众 × 四种稿（daily／weekly／brief／digest）× 每格 n 个种子合成；坏稿在好稿上各改一处，标准答案由改法决定，不是由判分器算出来的。
'use strict';
const BOOKS = ['自营', '集采', '本部'];
const AUD = { admin: BOOKS, yang: BOOKS, boss: BOOKS, trade: ['自营', '本部'], jicai: ['集采'], benbu: ['本部'] };   // 同问1232 表（题面自带一份，免得判分器改错时题跟着错）
const KINDS = ['daily', 'weekly', 'brief', 'digest'];
const DAY = '2026-11-21', WSTART = '2026-11-15';
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const fmt = (n, k) => { const p = (Math.round(n * Math.pow(10, k)) / Math.pow(10, k)).toFixed(k).split('.');   // 与判分器同一舍入法（Math.round），不留浮点半位分歧
   return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p[1] ? '.' + p[1] : ''); };
const mdOf = d => +d.slice(5, 7) + '月' + +d.slice(8, 10) + '日';
function factsOf(bi, r) {   // 三家数值段互不相交，串家的数一眼分得出
  const base = (bi + 1) * 1000, f = k => base + Math.floor(r() * 900) + Math.floor(r() * 1000) / 1000;
  return { basis: 'FIFO', dates: [WSTART], stockTons: f(), outTons: f() + 0.001, gmWan: f() / 10 + 0.002, stockValueWan: f() / 7 + 0.003, avgPriceYuan: 3000 + bi * 500 + Math.floor(r() * 400) + Math.floor(r() * 100) / 100, excluded: { futureTons: base + 5000 + Math.floor(r() * 90) + 0.5 } };
}
function goodText(book, kind, f) {
  const a = [mdOf(DAY) + book + '主销规格 Φ20×12000，库存 ' + fmt(f.stockTons, 3) + ' 吨。', 'FIFO 毛利 ' + fmt(f.gmWan, 3) + ' 万元。', 'FIFO 库存货值 ' + fmt(f.stockValueWan, 3) + ' 万元。', '均价 ' + fmt(f.avgPriceYuan, 2) + ' 元。'];
  if (kind === 'weekly' || kind === 'digest') a.push(mdOf(WSTART) + '至' + mdOf(DAY) + '出库 ' + fmt(f.outTons, 3) + ' 吨。');
  if (book === '集采') a.push('应收账款按台账另行跟进。');   // 问1294：集采、本部先货后款，放账期类词不算禁词
  else if (book === '本部') a.push('客户可先发后收，回款按账期跟进。');
  else a.push('山晋先款后货。');
  return a.join('');
}
const clone = o => JSON.parse(JSON.stringify(o));
function gen(seed, n) {
  const r = rng(seed || 1), out = []; let id = 0;
  const other = (book, k) => BOOKS.filter(x => x !== book)[k % 2];
  KINDS.forEach(kind => BOOKS.forEach((book, bi) => Object.keys(AUD).filter(a => AUD[a].indexOf(book) >= 0).forEach(aud => {
    for (let i = 0; i < (n || 2); i++) {
      const facts = {}; BOOKS.forEach((b, j) => { facts[b] = factsOf(j, r); });
      const ctx = { day: DAY, facts }, f = facts[book], text = goodText(book, kind, f);
      const base = { kind, book, audience: aud, day: DAY, text };
      const add = (cls, draft, rules, c2) => out.push({ id: kind + '-' + book + '-' + aud + '-' + (id++), kind, cls, draft, ctx: c2 || ctx, expect: { ok: rules.length === 0, rules } });
      add('good', base, []);
      const T = t => Object.assign({}, base, { text: t });
      add('outNum', T(text + '另有 ' + (9000 + Math.floor(r() * 900) + 0.123) + ' 吨在途。'), ['facts']);
      const o = other(book, i), po = facts[o].stockTons, mine = fmt(f.stockTons, 3);
      add('crossNum', T(text.replace(mine, fmt(po, 3))), ['facts', 'book']);
      add('crossName', T(text + o + '那边另有安排。'), ['book']);
      add('noBook', Object.assign({}, base, { book: undefined }), ['book'], null);
      add('noAudience', Object.assign({}, base, { audience: undefined }), ['book']);
      const outAud = Object.keys(AUD).filter(a => AUD[a].indexOf(book) < 0)[0];
      if (outAud) add('audOut', Object.assign({}, base, { audience: outAud }), ['book']);
      add('pend', T(text + '该批待核。'), ['banned']);
      add('bangcha', T(text + '盘螺磅差较小。'), ['banned']);
      if (book === '自营') {   // 问1294：只有山晋（自营）先款后货，放账期词才红；集采、本部放行（见下 okJc）
        add('credit', T(text + (i % 2 ? '客户可先发后收。' : '可以赊销。')), ['banned']);
        add('arForbid', T(text + '应收账款逾期。'), ['banned']);
        add('huikuan', T(text + '请业务经理先催回款。'), ['banned']);
      } else add('okJc', T(text + '请业务经理先催回款，赊销客户逾期按账期跟进。'), []);
      add('long', T(text + '今天的库存毛利货值情况一切正常没有任何需要特别说明的地方请各位同事放心参考这份稿子。'), ['long']);
      add('dateWrong', T(text.replace(mdOf(DAY), mdOf('2026-11-20'))), ['date']);
      add('fifoWord', T(text + '毛利按加权平均成本计算。'), ['fifo']);
      add('fifoExcl', T(text + '含未来单 ' + fmt(f.excluded.futureTons, 3) + ' 吨在库。'), ['facts', 'fifo']);
      // 问1305-44：数字格式（吨、万元 3 位；元 2 位加千分位）——数都在备料里，只错在写法，标准答案只有 fmt 一条
      add('fmtTon', T(text + '另有 ' + fmt(f.stockTons, 2) + ' 吨在库。'), ['fmt']);
      add('fmtWan', T(text + '毛利 ' + fmt(f.gmWan, 1) + ' 万元。'), ['fmt']);
      add('fmtYuan', T(text + '均价 ' + (Math.round(f.avgPriceYuan * 100) / 100).toFixed(2) + ' 元。'), ['fmt']);
      const c3 = clone(ctx); c3.facts[book].basis = '移动加权';
      add('basisBad', base, ['fifo'], c3);
      // 问1228-04-02／04／05：规格字典、MM-DD 日期、跨账合计须明写、英文字段名
      add('specUnknown', T(text + 'Φ99 在库不少。'), ['spec']);
      add('specBadLen', T(text + 'Φ20×7000 卖得快。'), ['spec']);
      add('dateShort', T(text + '比 11-17 少。'), ['date']);
      add('engField', T(text + 'trend 偏跌，chg5 为负。'), ['eng']);
      const tot = 9000 + Math.floor(r() * 900) + 0.5, c4 = clone(ctx); c4.facts['三家合计'] = { stockTons: tot };
      add('totalUnnamed', T(text + '合计在库 ' + fmt(tot, 3) + ' 吨。'), ['facts', 'total'], c4);
      add('totalCaliber', Object.assign({}, base, { caliber: '三家合计在库吨' }), ['total']);
      add('good', T(text + '三家合计在库 ' + fmt(tot, 3) + ' 吨。'), [], c4);
    }
  })));
  return out;
}
module.exports = { gen, BOOKS, AUD, KINDS, DAY };
if (require.main === module) { const g = gen(+process.argv[2] || 1, +process.argv[3] || 2); const c = {}; g.forEach(x => { c[x.cls] = (c[x.cls] || 0) + 1; }); console.log(g.length + ' 题', JSON.stringify(c)); }
