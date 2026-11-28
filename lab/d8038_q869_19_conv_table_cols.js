// d8038 · 问869-19：对话研判（convModel）里嵌的表——历史里存的回合到底带不带表、带不带 cols，列序怎么保。
//   a 存：history.turnOf 存下来的回合没有 table／cols（只有 q、text、steps、cells…），histx.reportTurns 交给成文的回合也没有——
//       所以历史导出的研判报告根本不会走到「嵌表」分支，键序被重排的风险在存取这一头不存在
//   b 兜底：convModel 收到带 cols 的回合时，按 cols 定列序（即使键被传输按码点重排）；cols 与首行键对不上就不认，退回键序
//   c 不带 cols：照旧用键序，列头不丢列
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8038_q869_19_conv_table_cols.js
// 反证：D8038_REVERT=1 把 convModel 换回「只用键序」，b 必须红。
const fs = require('fs'), path = require('path'), Module = require('module');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D8038_REVERT === '1';
function loadR() {
  const f = path.join(__dirname, '..', 'cloudfunctions/ai/report187.js');
  if (!REVERT) return require(f);
  let src = fs.readFileSync(f, 'utf8');
  const from = "cols = cg && cg.join('\\u0001') === t.cols.join('\\u0001') ? cg : ks;";
  if (src.indexOf(from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
  src = src.replace(from, 'cols = ks;');
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(src, f); return m.exports;
}
const R = loadR();
const tblOf = m => m.blocks.find(b => b.t === 'table' && b.head && b.head[0] !== '指标');
(async () => {
  console.log('\n【d8038】问869-19 对话研判嵌表的列序');
  // a 存取两头没有表
  const H = require('../cloudfunctions/ai/history.js'), HX = require('../cloudfunctions/ai/histx.js');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/history.js'), 'utf8');
  ok('a1', /function turnOf/.test(src) && !/turnOf[\s\S]{0,1500}\btable\s*:/.test(src.split('async function save')[0].slice(src.indexOf('function turnOf'), src.indexOf('function turnOf') + 1800)), 'turnOf 的字段里没有 table');
  const rt = HX.reportTurns({ _openid: 'o1', role: 'boss' }, { title: 't', turns: [{ q: '库存研判', text: '研判：库存占压偏高，建议先清长库龄，风险在于资金占压。'.repeat(3), cells: [{ k: '在库', v: '10.000 吨' }], table: [{ 规格: 'x' }], cols: ['规格'] }] });
  ok('a2', rt.turns.length === 1 && rt.turns[0].table === undefined && rt.turns[0].cols === undefined, 'reportTurns 交出的回合不带 table／cols（即使库里有也不往下传）');
  // b 带 cols
  const keys = { '2026': '8.000', 规格: 'Φ12', 吨: '3.000' };   // 纯数字列名：JS 引擎会把它排到最前
  const t1 = { q: '问', text: '答', cells: [{ k: 'a', v: 'b' }], table: [keys], cols: ['规格', '2026', '吨'] };
  const m1 = R.convModel({ title: 'T', turns: [t1], stamp: 'x' });
  ok('b1', tblOf(m1) && tblOf(m1).head.join('|') === '规格|2026|吨', '带 cols：按 cols 定列序（实 ' + (tblOf(m1) || { head: [] }).head.join('|') + '）');
  ok('b2', tblOf(m1) && tblOf(m1).rows[0].join('|') === 'Φ12|8.000|3.000', '数据行跟着列序走（实 ' + (tblOf(m1) || { rows: [[]] }).rows[0].join('|') + '）');
  const t2 = Object.assign({}, t1, { cols: ['规格', '多余'] });
  const m2 = R.convModel({ title: 'T', turns: [t2], stamp: 'x' });
  ok('b3', tblOf(m2) && tblOf(m2).head.join('|') === Object.keys(keys).join('|'), 'cols 与首行键对不上：不认，退回键序');
  // c 不带 cols
  const t3 = Object.assign({}, t1); delete t3.cols;
  const m3 = R.convModel({ title: 'T', turns: [t3], stamp: 'x' });
  ok('c1', tblOf(m3) && tblOf(m3).head.length === 3, '不带 cols：三列都在（' + (tblOf(m3) || { head: [] }).head.join('|') + '）');
  console.log(bad ? '❌ d8038 ' + bad + ' 项不过' : '✅ d8038 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 抛错 ' + e.stack); process.exit(1); });
