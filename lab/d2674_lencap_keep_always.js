// d2674 · 清单 19 答案长度上限（cloudfunctions/ai/lencap.js overCap）。问197 纠偏 2：程序不再删句，「第一句、带单号的句、待核／无权限／对不上声明必留」改由模型重写时负责。
// 多组伪随机长回答（长度、句数、岗位、单号位置全变），逐组核（单元层 overCap）：
//   1 超过岗位上限才返回上限字数、恰好等于上限不算超（边界逐岗位核）；2 looked 为 false／未给 → 不检（写材料不受限）；3 没定上限的岗位不检；4 单数问句 singleCapOf 上限 120，overCap 只收紧不放宽；5 overCap 不改入参（只检不改）
// 整链（桩模型）：各岗位超长回答 → 递回混元重写一次，提示里带本岗位上限字数和完整的上一版回答（第一句、正文、待核声明都在提示里，由模型保留）；重写版合格就用重写版，两次都超长 → 出 revise.FAIL_LINE 且 verified=false。
// 反证：D2674_MUT=<k> 重跑，撤掉对应修复必须有断言变红（lencap.js：no_cap／ge／ignore_looked／no_single_min；index.js：off／norevise／nofail／nonote）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed: seedData } = require('./aieval/seed');
const MUT = process.env.D2674_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUTS = {
  no_cap: [['return (!cap || t.length <= cap || !(o && o.looked)) ? 0 : cap;', 'return 0;']],
  ge: [['t.length <= cap', 't.length < cap']],
  ignore_looked: [['|| !(o && o.looked)) ? 0 : cap', ') ? 0 : cap']],
  no_single_min: [['Math.min(base, (o && o.cap) || base)', 'base']]
};
const LCP = path.join(AI, 'lencap.js');
const mm = load('cloudfunctions/ai/lencap.js', MUTS[MUT] ? { replace: MUTS[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const LC = mm.exports || mm;
require.cache[LCP] = { id: LCP, filename: LCP, loaded: true, exports: LC, children: [], paths: [] };
const IDX_MUT = {
  off: [{ from: 'let rv = RV.violations(text, rvOpt());', to: 'let rv = [];' }],
  norevise: [{ from: 'if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7', to: 'if (false) {\n        try {\n          const res7' }],
  nofail: [{ from: '      rv = RV.violations(text, rvOpt());\n      if (rv.length) {\n        ctx.reviseFail', to: '      rv = [];\n      if (rv.length) {\n        ctx.reviseFail' }],
  nonote: [{ from: 'longTalk(history, ctx.m23) + RV.note(rv, text)', to: 'longTalk(history, ctx.m23)' }]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT] } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const RV = require(path.join(AI, 'revise.js'));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let seed = 20261018;
const rnd = n => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
const CH = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
const plain = () => '补充' + Array.from({ length: 6 + rnd(30) }, () => CH[rnd(CH.length)]).join('') + '是一句普通的话。';
const DOCS = ['单号 XS20261018001 已核对完毕，这一车货款与出库数量逐项对过。', '出库 ABC-123456 已完成，装车过磅与签收单上的数量一致。'];
const DECL = ['这部分数量待核，需要等库管把盘点结果录进来才能给确定的数。', '您无权限看到价格，价格只对领导和业务经理开放，请找对应同事。', '这两个数对不上，出库表和库存表差了一批，需要先对账再报。'];
const roles = ['sales', 'keeper', 'purchase', 'admin', 'guest', 'boss'];
(async () => {
  let groups = 0, bad1 = 0, bad2 = 0, bad3 = 0, bad5 = 0, over = 0, under = 0;
  for (let g = 0; g < 240; g++) {
    const role = roles[g % roles.length], cap = LC.CAP[role];
    const parts = ['第' + g + '组先说结论：库存有货。'];
    const n = 1 + rnd(60);
    for (let i = 0; i < n; i++) { const r = rnd(10); parts.push(r === 0 ? DOCS[rnd(DOCS.length)] : r === 1 ? DECL[rnd(DECL.length)] : plain()); }
    const text = parts.join(rnd(4) === 0 ? '\n' : '');
    groups++;
    const copy = text, got = LC.overCap(text, { role }, { looked: true });
    if (text.length > cap) { over++; if (got !== cap) bad1++; } else { under++; if (got !== 0) bad1++; }
    if (LC.overCap(text, { role }, { looked: false }) !== 0 || LC.overCap(text, { role }) !== 0) bad2++;
    if (LC.overCap(text, { role: 'wenxi' }, { looked: true }) !== 0) bad3++;
    if (text !== copy) bad5++;
  }
  ok(groups >= 200 && over >= 100 && under >= 10, '0 伪随机回答组数足够（' + groups + ' 组，超限 ' + over + '、未超 ' + under + '，各岗位都有）');
  ok(bad1 === 0, '1 超过岗位上限才返回上限字数、没超返回 0（错 ' + bad1 + ' 组）');
  roles.forEach(r => { const c = LC.CAP[r], at = '库'.repeat(c); ok(LC.overCap(at, { role: r }, { looked: true }) === 0 && LC.overCap(at + '字', { role: r }, { looked: true }) === c && LC.overCap(at.slice(1), { role: r }, { looked: true }) === 0, '1 边界 ' + r + '：等于 ' + c + ' 不算超、多一字才超'); });
  ok(bad2 === 0, '2 looked 为 false／未给 → 不检（错 ' + bad2 + ' 组）');
  ok(bad3 === 0, '3 没定上限的岗位（闻喜库）不检（错 ' + bad3 + ' 组）');
  const one = [{ tool: 'getStock', result: {} }];
  ok(LC.singleCapOf('Φ25 库存多少吨', one) === 120 && LC.overCap('库'.repeat(121), { role: 'boss' }, { looked: true, cap: 120 }) === 120 && LC.overCap('库'.repeat(120), { role: 'boss' }, { looked: true, cap: 120 }) === 0 && LC.overCap('库'.repeat(121), { role: 'sales' }, { looked: true, cap: 9999 }) === 0, '4 单数问句上限 120（121 字超、120 字不超）；cap 只收紧不放宽');
  ok(bad5 === 0 && LC.capText === undefined, '5 overCap 只检不改（入参不变），capText 已删除');
  // 整链
  seedData(S);
  const fill = k => Array.from({ length: k }, (_, i) => '补充说明第' + '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未'[i] + '条是一句很普通的话而已。').join('');
  const LONGD = '库存有货。' + fill(18) + fill(18) + '单号 XS20261018001 已核对。' + '部分数量待核。';
  const SHORT = '库存有货，Φ25 在库。部分数量待核。';
  let FIRST = LONGD, SECOND = SHORT, REVISE = 0, NOTE = '';
  const userOf = p => (p.messages || []).filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
  llm._setModel(async p => {
    const hasTool = p.messages.some(m => m.role === 'tool');
    const isRev = /上一版回答违反了/.test(userOf(p));
    if (isRev) { REVISE++; NOTE = userOf(p); }
    const msg = !hasTool && !isRev ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getStock', arguments: '{}' } }] } : { role: 'assistant', content: isRev ? SECOND : FIRST };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  const ask = async (who, first, second) => { FIRST = first; SECOND = second; REVISE = 0; NOTE = ''; as(who); const r = await ai.main({ action: 'assistant', question: 'Φ25 的库存怎么样' }); return (r && r.data) || r || {}; };
  for (const [who, role] of [['o-bT', 'boss'], ['o-sA', 'sales'], ['o-k', 'keeper'], ['o-p', 'purchase'], ['o-a', 'admin']]) {
    const cap = LC.CAP[role];
    const d = await ask(who, LONGD, SHORT);
    const prev = NOTE.split('【上一版回答】')[1] || '';
    ok(REVISE === 1 && NOTE.indexOf(cap + ' 字') >= 0 && prev.indexOf('库存有货。') >= 0 && prev.indexOf('补充说明第甲条') > 0 && prev.indexOf('待核') > 0, '线上 ' + role + '：超长 → 递回重写一次，提示带上限 ' + cap + ' 字和完整的上一版回答（第一句、正文、待核声明都在提示里，由模型保留；重写 ' + REVISE + ' 次）');
    ok(String(d.text || '').indexOf('库存有货，Φ25 在库') >= 0 && String(d.text).indexOf('补充说明第') < 0, '线上 ' + role + '：最终回答是模型压短的那版（' + String(d.text || '').length + ' 字）');
    const f = await ask(who, LONGD, LONGD);
    ok(REVISE === 1 && String(f.text || '').indexOf((role === 'keeper' ? '自营账：' : '') + '全部规格在库 218.000 吨') === 0 && String(f.text).indexOf('Φ20×12000') > 0 && String(f.text).indexOf('补充说明第') < 0 && String(f.text).indexOf('XS20261018001') < 0 && String(f.text) !== RV.FAIL_LINE && !f.revFail && f.verified === false, '线上 ' + role + '：重写后仍超长 → 问666 程序骨架答（工具成品句＋数据行，无模型残句，不是失败一行；模型话里的单号没核上，verified 仍为 false）（重写 ' + REVISE + ' 次，「' + String(f.text || '').slice(0, 20) + '」）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
