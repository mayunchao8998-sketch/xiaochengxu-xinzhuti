// -*- coding: utf-8 -*-
// d8080 · 问1241（问1228-04／1237／1239）：凌晨写稿的程序判分口 gate.check。
// 好稿过；错数、串家（提到别家／books 对不上／用别家的数）、待核、磅差、小数位、句长、标题、身份各一条必拒；每条都有反证（把对应判分摘掉，这条就红）。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8080_q1241_gate.js
'use strict';
const path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions', 'briefDesk');
const G = require(path.join(CF, 'gate.js')), F = require(path.join(CF, 'facts.js')), FB = require(path.join(CF, 'fallback.js')), S = require(path.join(CF, 'sim.js')), M = require('./q1241_mut.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const DAY = '2026-12-02';
const packs = F.buildPacks(S.fixture(DAY), { now: Date.parse(DAY + 'T00:00:00+08:00'), day: DAY, types: ['market', 'daily'] }).map(p => Object.assign({ id: p.id }, p));
const P = id => packs.filter(p => p.id === id)[0];
const all3 = P('daily_all3'), hq = P('daily_hq'), cs = P('daily_cs'), trade = P('daily_trade');
const good = (pack, extra) => { const d = FB.doc(pack); if (extra) d.body += extra; return d; };

// 用例：[名, 判分函数→{ok}, 期望的 code, 反证改法]
const BATTERY = gate => [
  ['好稿（程序句同款）全过', gate.check(all3, good(all3)), null],
  ['好稿：只看集采那份也过', gate.check(cs, good(cs)), null],
  ['错数：备数里没有的吨数', gate.check(all3, good(all3, '另有库存123456.789吨。')), 'number'],
  ['串家：集采稿提到本部', gate.check(cs, good(cs, '本部也不错。')), 'cross'],
  ['串家：本部稿提到山晋自营', gate.check(hq, good(hq, '山晋自营更好。')), 'cross'],
  ['串家：books 多一家', gate.check(hq, Object.assign(good(hq), { books: ['物贸本部', '集采分公司'] })), 'cross'],
  ['串家：不带 books', gate.check(hq, (() => { const d = good(hq); delete d.books; return d; })()), 'ident'],
  ['待核', gate.check(all3, good(all3, '还有待核数量。')), 'forbid'],
  ['磅差', gate.check(all3, good(all3, '磅差已计入。')), 'forbid'],
  ['吨小数位：写成 1 位', gate.check(all3, good(all3, '在库' + Number(all3.facts.各家[0].在库吨合计).toFixed(1) + '吨。')), 'format'],
  ['元小数位：不带千分位', gate.check(all3, good(all3, '毛利' + String(all3.facts.各家[0].经营.毛利_元) + '元。')), 'format'],
  ['每句超 40 字', gate.check(all3, good(all3, '这是一句非常非常非常非常非常非常非常非常非常非常非常非常长的话没有标点断开所以会超过四十个字的限制')), 'sentlen'],
  ['标题超 40 字', gate.check(all3, Object.assign(good(all3), { title: '长'.repeat(41) })), 'title'],
  ['身份：packId 不对', gate.check(all3, Object.assign(good(all3), { packId: 'daily_hq' })), 'ident'],
  ['用别家的数：本部稿里写自营独有的数', gate.check(hq, good(hq, '山晋的数' + all3.facts.各家[0].在库吨合计.toFixed(3) + '吨。')), 'number|cross']
];
const MUTS = {   // 用例名 → [文件内改法]；改坏后该用例必须由拒变过（ok:true）
  '错数：备数里没有的吨数': [['if (!hit(n, pl) && !seen[raw])', 'if (false)']],
  '串家：集采稿提到本部': [['if (mine.indexOf(b.name) < 0 && b.re.test(all))', 'if (false)']],
  '串家：本部稿提到山晋自营': [['if (mine.indexOf(b.name) < 0 && b.re.test(all))', 'if (false)']],
  '串家：books 多一家': [['else if (got !== want)', 'else if (false)']],
  '串家：不带 books': [['if (!Array.isArray(doc.books) || !doc.books.length)', 'if (false)'], ['else if (got !== want)', 'else if (false)']],
  '待核': [['if (all.indexOf(w) >= 0)', 'if (false)']],
  '磅差': [['if (all.indexOf(w) >= 0)', 'if (false)']],
  '吨小数位：写成 1 位': [['/^吨/.test(after) && !TONS_FMT.test(raw)', 'false']],
  '元小数位：不带千分位': [['/^元/.test(after) && !YUAN_FMT.test(raw)', 'false']],
  '每句超 40 字': [['if (len(t) > SENT_MAX)', 'if (false)']],
  '标题超 40 字': [['if (!title || len(title) > TITLE_MAX)', 'if (false)']],
  '身份：packId 不对': [["if (String(doc.packId || '') !== String(pack.id))", 'if (false)']]
};
(async () => {
  console.log('— 判分：好稿过、坏稿拒（原因码对）');
  const real = BATTERY(G);
  real.forEach(([name, v, code]) => {
    if (code === null) ok(v.ok === true, name + '：通过' + (v.ok ? '' : '（却被拒：' + JSON.stringify(v.reasons) + '）'));
    else { const codes = v.reasons.map(r => r.code); ok(v.ok === false && code.split('|').some(c => codes.indexOf(c) >= 0), name + '：拒收，原因码 ' + codes.join('、')); }
  });
  console.log('— 反证：把对应判分摘掉，这条坏稿就放行（用例变红）');
  Object.keys(MUTS).forEach(name => {
    const GM = M.load(path.join(CF, 'gate.js'), MUTS[name]);
    const row = BATTERY(GM).filter(r => r[0] === name)[0];
    ok(row[1].ok === true, '反证「' + name + '」：判分被摘掉后坏稿被放行（证明这条判分确实在起作用）');
  });
  console.log('— 备数包本身不含待核／磅差字样；包里的数全进数池');
  packs.forEach(p => { const s = JSON.stringify(p.facts); ok(s.indexOf('待核') < 0 && s.indexOf('磅差') < 0, p.id + '：备数不含「待核」「磅差」'); });
  ok(packs.every(p => FB.doc(p) && G.check(p, FB.doc(p)).ok), '每份备数包的程序句都能过判分（兜底句不会被自家判分拒掉）：共 ' + packs.length + ' 份');
  console.log('— 反证：程序句若带了备数外的数，自家判分会拒');
  ok(packs.every(p => !G.check(p, Object.assign(FB.doc(p), { body: FB.doc(p).body + '多出999.999吨。' })).ok), '程序句混进备数外的数，每一份都被拒');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过' : '✅ 全部通过') + '（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
