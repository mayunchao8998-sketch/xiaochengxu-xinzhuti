// d8090 · 问1228-04：Claude／Muse 写的日报、周报、行情分析稿的程序判分（cloudfunctions/ai/draftjudge.js）。
//   a 好稿：三家 × 可看受众 × 日报／周报／行情／digest 全过
//   b 坏稿：备料外数、串家数、串家名、缺 book、缺受众键、受众越界、待核、磅差、放账期说法、应收（自营本部）、超长句、日期错、加权成本法、未批／未来单数、备料口径非 FIFO，每类必拒且违规条恰好是标准答案
//   c 集采可说应收、仍拦赊／先发后收；自营本部应收也拦
//   d 反证：逐条撤掉判分（九条各一次），对应坏稿必漏、本脚本必红（脚本内自测，撤掉后断言「应漏」成立）
//   e 禁词表复用 postfix 的 FORBID_WORDS／FORBID_NO_AR，不另造第二份
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8090_q1228_04_draft_judge.js
const J = require('../cloudfunctions/ai/draftjudge.js'), PF = require('../cloudfunctions/ai/postfix.js'), G = require('./aieval/tools/gen_draftjudge.js');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const cases = G.gen(20261121, 2);
const rulesOf = (q, off) => Array.from(new Set(J.judge(q.draft, q.ctx, off).bad.map(x => x.rule))).sort();
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const classes = Array.from(new Set(cases.map(q => q.cls)));

// a / b：逐类核对
classes.forEach(cls => {
  const qs = cases.filter(q => q.cls === cls), wrong = qs.filter(q => !eq(rulesOf(q), q.expect.rules.slice().sort()));
  ok(cls === 'good' ? 'a1' : 'b-' + cls, wrong.length === 0, cls + ' ' + qs.length + ' 题' + (cls === 'good' ? '全过' : '每题必拒且违规条＝标准答案 ' + qs[0].expect.rules.join('+')) + (wrong.length ? '；不符 ' + wrong.length + ' 题，例 ' + wrong[0].id + ' 得 ' + JSON.stringify(J.judge(wrong[0].draft, wrong[0].ctx).bad) : ''));
});
ok('a2', ['daily', 'weekly', 'brief', 'digest'].every(k => cases.some(q => q.kind === k && q.cls === 'good')) && ['自营', '集采', '本部'].every(b => cases.some(q => q.draft.book === b && q.cls === 'good')), '好稿覆盖四种稿、三家账');
ok('a3', cases.filter(q => q.cls !== 'good' && q.cls !== 'okJc').every(q => !J.judge(q.draft, q.ctx).ok), '全部坏稿都不 ok');

// c：应收口径
const g = cases.find(q => q.cls === 'good' && q.draft.book === '集采');
ok('c1', J.judge(g.draft, g.ctx).ok && /应收/.test(g.draft.text), '集采好稿里说「应收」不判错');
ok('c2', J.judge(Object.assign({}, g.draft, { text: g.draft.text + '可以赊销，请先催回款。' }), g.ctx).ok, '问1294：集采先货后款，赊销、回款放行');
const g2 = cases.find(q => q.cls === 'good' && q.draft.book === '本部');
ok('c3', J.judge(Object.assign({}, g2.draft, { text: g2.draft.text + '应收账款逾期，请先催回款。' }), g2.ctx).ok, '问1294：本部有应收，放行');
const gz = cases.find(q => q.cls === 'good' && q.draft.book === '自营');
ok('c4', ['应收账款逾期。', '请先催回款。', '可以赊销。'].every(w => J.judge(Object.assign({}, gz.draft, { text: gz.draft.text + w }), gz.ctx).bad.some(x => x.rule === 'banned')), '问1294：山晋（自营）先款后货，应收、回款、赊销照拦');

// e：禁词表复用
ok('e1', J.judge({ book: '自营', audience: 'boss', text: '先发后收。' }, { day: G.DAY, facts: { 自营: { basis: 'FIFO' } } }).bad.some(x => x.rule === 'banned') && PF.FORBID_WORDS.test('先发后收') && PF.FORBID_NO_AR.test('赊'), '放账期词来自 postfix 导出，判分器里没有第二份');
{ const T = '客户回款已到账。应收余额 12.000 万元。', f = b => PF.profitFix(T, { role: 'boss', q: 'x', book: b });
  ok('e3', /回款/.test(f('本部')) && /应收/.test(f('集采')), '问1294：答后兜底按账放行——本部、集采不删回款、应收句');
  ok('e4', !/回款|应收/.test(f('山晋')) && !/回款|应收/.test(f(undefined)), '问1294：山晋、没带账照旧删放账期类句（反证：放行范围放到山晋就红）'); }
ok('e2', !/回款\|先货后款\|赊销/.test(require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/draftjudge.js'), 'utf8')), 'draftjudge.js 源码里没抄一份放账期词表');

// d：反证——逐条撤掉，对应坏稿必漏；漏的断言本身成立才算反证到位
J.IDS.forEach(id => {
  const target = cases.filter(q => q.cls !== 'good' && q.expect.rules.indexOf(id) >= 0);
  const sole = target.filter(q => q.expect.rules.length === 1);
  const leaked = sole.filter(q => J.judge(q.draft, q.ctx, [id]).ok);
  ok('d-' + id, sole.length > 0 && leaked.length === sole.length, '撤掉「' + id + '」：单条违规的坏稿 ' + sole.length + ' 题全部漏过（漏 ' + leaked.length + '），演练会红');
  const stillBad = cases.filter(q => q.cls !== 'good' && q.expect.rules.length > 1 && q.expect.rules.indexOf(id) >= 0 && !J.judge(q.draft, q.ctx, [id]).bad.some(x => x.rule === id));
  ok('d2-' + id, stillBad.length === target.filter(q => q.expect.rules.length > 1).length, '撤掉「' + id + '」后，多条违规的坏稿不再报该条');
});
console.log(bad ? '❌ d8090 ' + bad + ' 项不过' : '✅ d8090 全过');
process.exit(bad ? 1 : 0);
