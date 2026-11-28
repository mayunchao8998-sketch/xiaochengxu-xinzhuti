// -*- coding: utf-8 -*-
// d7447 · 问1078③／问1079：行情分析面上白话——黑话词表补 11 个词（合约、持仓、多头、空头、减仓、结算、五大材、HRB400、库龄、保本价、把握几成）；
// 引号内专家原话照原文引、不判黑话，但原话里有黑话的引文后必须紧跟白话解释；引文必须在所引链接当天原文里逐字找到。纯内存桩。
// 反证：MUT=1 把新词从词表里撤掉 → 本演练必须变红；v2 样稿（带保本价、库龄、五大材、HRB400E、六成把握）面上必须被拒，v3 白话稿面上必须通过。
// 样稿在 /Volumes/尿袋/草稿/问1066/（本机才有；没有就跳过样稿项）。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs');
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NEW = ['合约', '持仓', '多头', '空头', '减仓', '结算', '五大材', 'HRB400', '库龄', '保本价', '把握几成', '成把握'];
const OLD = ['偏弱震荡', '中枢', '贴水', '升水', '净多', '净空', '去库', '累库', '表观消费', '表需', '出清', '去化', '托底', '挺价', '放量', '缩量', '倒挂', '盘面', '基本面'];
if (process.env.MUT === '1') { NEW.forEach(w => { const i = B.JARGON.indexOf(w); if (i >= 0) B.JARGON.splice(i, 1); }); }   // 反证：撤掉新词
const NOW = Date.parse('2026-11-14T04:00:00Z'), TODAY = '2026-11-14';
function mk() {
  const S = { market_briefs: [] };
  const deps = { now: NOW, openid: '', readAll: async c => (S[c] || []).slice(), getDoc: async (c, id) => S[c].find(x => x._id === id) || null,
    setDoc: async (c, id, data) => { S[c].push(Object.assign({ _id: id }, data)); }, latest: async () => null, findUsers: async () => [] };
  return { S, run: ev => B.handle(ev, deps) };
}
const W = x => Object.assign({ action: 'write', day: TODAY, title: '下周建龙螺纹可能小跌', body: '建龙挂牌价近一个月降了六十，太原市场价还没动，工地买得慢，建议好卖的规格少量补、不囤货。', view: { dir: '跌', range: '2965～3015 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, x || {});
const CL = (text, why) => ({ id: 'c1', text, sources: [{ type: 'self', title: '自己的数', caliber: '口径' }], nums: [], why: why || '把近几期的挂牌价排在一起看，所以这么说。' });

(async () => {
  console.log('— 词表');
  ok(NEW.every(w => B.JARGON.indexOf(w) >= 0), '词表里有补进来的 12 个词（含「成把握」，管「六成把握」这类写法）');
  ok(OLD.every(w => B.JARGON.indexOf(w) >= 0), '问1068 的 19 个旧词一个没少');
  { const m = mk(); const r = await m.run(W()); ok(r.ok, '大白话正常通过'); }

  console.log('— 逐词：标题／正文／区间／依据（说法文字和「为什么」）／观点／建议 命中都退回并点名');
  { const m = mk(); let all = true, named = true, n = 0;
    for (const w of NEW) {
      const xs = [W({ title: '行情' + w }), W({ body: '这一段正文里出现了' + w + '这个词，足够长了吧。' }), W({ view: { dir: '跌', range: w } }),
        W({ claims: [CL('说' + w)] }), W({ claims: [CL('建龙挂牌价近期持平', '因为' + w)] }), W({ conclusion: { text: '观点里有' + w, refs: ['c1'] } }), W({ advice: { text: '说' + w, refs: ['c1'] } })];
      for (const x of xs) { const r = await m.run(x); n++; if (r.ok) all = false; if (!(r.code === 'jargon' && r.hit && r.hit.indexOf(w) >= 0 && r.error.indexOf(w) >= 0)) named = false; }
    }
    ok(all, '12 个新词 × 7 个位置 共 ' + n + ' 处，全部被拒');
    ok(named, '拒绝信息和 hit 里都带上命中的词');
    ok(m.S.market_briefs.length === 0, '库里一条没写');
    const r = await m.run(W({ body: '这条有六成把握，库龄不长，保本价也低，足够二十字以上的正文。' }));
    ok(!r.ok && ['成把握', '库龄', '保本价'].every(w => r.hit.indexOf(w) >= 0), '「六成把握、库龄、保本价」一次全带出'); }

  console.log('— 问1079：引号内专家原话不判黑话；原话里有黑话的，紧跟白话解释才放行');
  { const m = mk();
    const r1 = B.checkWrite(W({ claims: [CL('专家说「多头减仓明显」，意思是看涨的人在撤，价格不容易涨。')] }), TODAY);   // 只测黑话这一关；引文逐字另一关见下一段
    ok(r1.ok, '引文里的「多头、减仓」+ 紧跟「意思是……」→ 通过');
    const r2 = await m.run(W({ claims: [CL('专家说「多头减仓明显」，价格不容易涨。')] }));
    ok(!r2.ok && r2.code === 'jargon' && r2.hit.indexOf('多头') >= 0 && r2.hit.indexOf('减仓') >= 0, '引文里有黑话、后面没解释 → 退回，点出「多头、减仓」');
    const r3 = B.checkWrite(W({ claims: [CL('专家说「库存还在慢慢减」，价格不容易涨。')] }), TODAY);
    ok(r3.ok, '引文里没有黑话 → 不要求解释');
    const r4 = await m.run(W({ claims: [CL('专家说「多头减仓明显」，意思是看涨的人在撤。他们的持仓越来越少。')] }));
    ok(!r4.ok && r4.hit.join() === '持仓', '引号外的黑话照拦：解释句里写了「持仓」仍退回');
    const r5 = await m.run(W({ title: '「净多」是什么', conclusion: { text: '大家看涨', refs: ['c1'] } }));
    ok(r5.ok === false && r5.code === 'jargon', '标题里引号包着的黑话、后面没解释 → 也退回'); }

  console.log('— 问1079④：说法里加引号的原话，必须在所引链接的原文里逐字找到');
  { const prep = { 观点: [{ url: 'https://ex.example/a', title: '库存拐点将至', summary: '库存下降速度在放缓，用量再降百分之七点四库存就会回升', excerpt: '' }], 行情数据: [], 挂牌价: [], 库存出货: [], 经营与库龄: [] };
    const pool = B.refPool(prep);
    const mkc = (text) => ({ id: 'c1', text, sources: [{ type: 'web', site: '期货日报', title: '库存拐点将至', publishedAt: '2026-11-09', url: 'https://ex.example/a', quote: '库存下降速度在放缓', caliber: '' }], nums: [], why: '专家说库存减得慢了。' });
    ok(B.checkClaim(mkc('专家说「库存下降速度在放缓」，所以价格难涨。'), pool).length === 0, '引号里是原文逐字 → 过');
    const gai = B.checkClaim(mkc('专家说「库存下降速度在放慢」，所以价格难涨。'), pool);
    ok(gai.some(s => /引文/.test(s)), '反证·改字引文（「放缓」改成「放慢」一字之差）→ 退回');
    const bian = B.checkClaim(mkc('专家说「钢厂下周将集中检修，价格大涨」，所以价格难涨。'), pool);
    ok(bian.some(s => /引文/.test(s)), '反证·编造引文（原文里根本没有）→ 退回');
    const w = B.checkClaim(mkc('专家说「库存马上大幅回升」，所以价格难涨。'), pool);
    ok(w.some(s => /引文/.test(s) && /找不到/.test(s)), '引号里的话原文里没有 → 退回：' + (w[0] || '')); }

  console.log('— 每日写分析的要求同步（prep 的写作要求）');
  { const m = mk(); const r = await m.run({ action: 'prep' });
    const q = r.写作要求 || '';
    ok(r.ok && /业务员/.test(q) && /大白话/.test(q) && /当句说清/.test(q), '旧三句还在：业务员、大白话、当句说清');
    ok(/会怎样/.test(q) && /不超过 3 句/.test(q) && /放了多少天/.test(q) && /不亏本的最低价/.test(q) && /可能性/.test(q) && /主要钢材/.test(q), '新要求在：先一句人话、≤3 句、统一说法四个');
    ok(/逐字/.test(q) && /意思是/.test(q) && /最多 1 条/.test(q), '引文要求在：每层最多 1 条、逐字摘、有黑话紧跟「意思是」'); }

  console.log('— 样稿：v2 面上必须被拒，v3 白话稿面上必须通过');
  const D = '/Volumes/尿袋/草稿/问1066/', f2 = D + '行情分析样稿-20261114-v2无源版.md', f3 = D + '行情分析样稿-20261114-v3白话.md';
  if (fs.existsSync(f2) && fs.existsSync(f3)) {
    const surface = t => t.split('\n').filter(l => !/^>/.test(l)).join('\n').replace(/<details>[\s\S]*?<\/details>/g, '').split('## 新旧对照')[0];
    const mkw = t => W({ title: '建材行情分析 11 月 14 日', body: t });
    const m = mk();
    const r2 = await m.run(mkw(surface(fs.readFileSync(f2, 'utf8'))));
    ok(!r2.ok && r2.code === 'jargon' && ['保本价', '库龄', '五大材', 'HRB400', '成把握'].every(w => r2.hit.indexOf(w) >= 0), 'v2 面上被拒，点出保本价、库龄、五大材、HRB400、成把握（命中：' + (r2.hit || []).join('、') + '）');
    const r3 = await m.run(mkw(surface(fs.readFileSync(f3, 'utf8'))));
    ok(r3.ok && m.S.market_briefs.length === 1, 'v3 面上通过入库（' + (r3.ok ? 'ok' : r3.error) + '）');
    const raw = fs.readFileSync(f3, 'utf8'), srcOnly = (raw.match(/<details>[\s\S]*?<\/details>/g) || []).join('\n');   // 只取点开来源层
    const rw = await mk().run(mkw(srcOnly));
    ok(!rw.ok && rw.code === 'jargon', '反查：v3 的点开来源层（含持仓、保本价、库龄等专业词）若进了 body 会被拒（来源层的专业词只在点开来源里，不该进 body）');
  } else console.log('  （本机没有样稿，跳过样稿项）');


  console.log('— 问1079②：每层最多 1 条专家原话（正文每层、每条说法、观点、建议各最多 1 个引号段）');
  { const m = mk();
    const one = '专家说「库存还在慢慢减」，意思是货在少，但减得慢。', two = '一说「库存还在慢慢减」，二说「价格涨不上去」，都是白话。';
    ok(B.checkWrite(W({ body: '## 一、期货\n' + one + '\n## 二、成本\n' + one }), TODAY).ok, '每层各 1 条 → 通过（共 2 条分在两层不算超）');
    const r1 = await m.run(W({ body: '## 一、期货\n' + two + '\n## 二、成本\n没有引文，足够长的正文。' }));
    ok(!r1.ok && r1.code === 'quotemany' && r1.over === 1, '反证·正文一层引了 2 条 → 退回（quotemany）');
    const r2 = await m.run(W({ claims: [CL(two)] }));
    ok(!r2.ok && r2.code === 'quotemany', '反证·一条说法里引了 2 条 → 退回');
    const r3 = await m.run(W({ advice: { text: two, refs: ['c1'] } }));
    ok(!r3.ok && r3.code === 'quotemany', '反证·建议里引了 2 条 → 退回');
    ok(m.S.market_briefs.length === 0, '库里一条没写'); }

  console.log('— 问1079 真原话样稿：当天 expert_views 4 条原文（审核只读取出）');
  const QF = '/Volumes/尿袋/草稿/问1079/当天专家原话-取自expert_views-1114.md';
  if (fs.existsSync(QF) && fs.existsSync(f3)) {
    const urls = {}; let cur = null;
    fs.readFileSync(QF, 'utf8').split('\n').forEach(l => { const h = l.match(/^## \d+ .*｜(https?:\/\/\S+)$/); if (h) { cur = h[1]; urls[cur] = { kind: 'view', text: '' }; } else if (cur && /^「/.test(l)) urls[cur].text += l + '\n'; });
    const pool = { urls, self: [] };
    const s3 = fs.readFileSync(f3, 'utf8'), qs = [];
    s3.replace(/专家怎么说：(「[^」]*」)[^\n]*?\[原文\]\((https:[^)]+)\)/g, (x, q, u) => { qs.push({ q, u }); return x; });
    ok(qs.length === 4 && qs.every(x => urls[x.u]), '样稿里 4 层各引 1 条，链接都在当天材料里（' + qs.length + ' 条）');
    const mkc = (q, u) => ({ id: 'q', text: q, sources: [{ type: 'web', site: '机构', title: '标题', publishedAt: '2026-11-10', url: u, quote: q.replace(/[「」]/g, ''), caliber: '' }], nums: [], why: '专家原话。' });
    ok(qs.every(x => B.checkClaim(mkc(x.q, x.u), pool).length === 0), '逐字核：4 条全部在原文里逐字找到');
    ok(B.checkClaim(mkc(qs[2].q.replace('累库压力正在积累', '累库压力正在加大'), qs[2].u), pool).some(s => /引文/.test(s)), '反证·改字（正在积累→正在加大）→ 退回');
    ok(B.checkClaim(mkc('「钢厂下周将全面停产」', qs[1].u), pool).some(s => /引文/.test(s)), '反证·编造 → 退回');
    ok(B.checkClaim(mkc(qs[0].q, qs[1].u), pool).some(s => /引文/.test(s)), '反证·张冠李戴（引了别家的原话挂在这条链接上）→ 退回');
    const surf = s3.split('\n').filter(l => !/^>/.test(l)).join('\n').replace(/<details>[\s\S]*?<\/details>/g, '').split('## 新旧对照')[0];
    const w1 = B.checkWrite(W({ title: '建材行情分析 11 月 14 日', body: surf }), TODAY);
    ok(w1.ok, '带真原话的 v3 面上：黑话核（引文内不判、解释紧跟）＋每层 1 条 → 通过（' + (w1.ok ? 'ok' : w1.error) + '）');
    const noExp = surf.replace('——意思是：期货价格一度跌破', '——期货价格一度跌破');
    const w2 = B.checkWrite(W({ title: '建材行情分析 11 月 14 日', body: noExp }), TODAY);
    ok(!w2.ok && w2.code === 'jargon' && w2.hit.indexOf('减仓') >= 0, '反证·去掉第一层「意思是」→ 退回，点出引文里的「减仓」');
    const twice = surf.replace('## 三、库存', '「又一条原话」\n## 三、库存');
    const w3 = B.checkWrite(W({ title: '建材行情分析 11 月 14 日', body: twice }), TODAY);
    ok(!w3.ok && w3.code === 'quotemany', '反证·第二层再塞 1 条 → 退回（每层最多 1 条）');
  } else console.log('  （本机没有原话文件或 v3，跳过）');

  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7447 全绿');
  process.exit(bad ? 1 : 0);
})();
