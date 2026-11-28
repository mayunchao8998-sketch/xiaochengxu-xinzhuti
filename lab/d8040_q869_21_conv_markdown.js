// d8040 · 问869-21：对话研判（convModel）正文进 Word 前处理 Markdown——去掉 ** 记号；连续的 | 表格行排成真表格。
//   a 加粗：正文、表格单元格里的 ** 一个不剩，文字照留
//   b 表格：「| 规格 | 在库吨 |」＋「|---|---:|」＋数据行 → 一张真表（表头 2 列、数据 2 行），分隔行不进表，竖线不再印在正文里
//   c 没有分隔行的竖线行：不当表格，照原文成段（不凭空造表）
//   d 普通正文、cells 指标表：一字不变；顺序不乱
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8040_q869_21_conv_markdown.js
// 反证：D8040_REVERT=1 把正文换回逐行原样成段，a、b 必须红。
const fs = require('fs'), path = require('path'), Module = require('module');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D8040_REVERT === '1';
function loadR() {
  const f = path.join(__dirname, '..', 'cloudfunctions/ai/report187.js');
  if (!REVERT) return require(f);
  let src = fs.readFileSync(f, 'utf8');
  const from = 'mdBlocks(t.text).forEach(b => B.push(b));';
  if (src.indexOf(from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
  src = src.replace(from, "String(t.text || '').split(/\\n+/).filter(Boolean).forEach(l => B.push(blk.p(l)));");
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(src, f); return m.exports;
}
const R = loadR();
(async () => {
  console.log('\n【d8040】问869-21 对话研判 Markdown 处理');
  const T = '**结论**：库存**偏高**，建议先清长库龄。\n| 规格 | 在库吨 |\n|---|---:|\n| Φ12×9000 | **3.000** |\n| Φ16×9000 | 4.000 |\n后续建议见下。';
  const m = R.convModel({ title: '库存', turns: [{ q: '库存怎么样', text: T, cells: [{ k: '在库合计（吨）', v: '7.000' }] }], stamp: 'x' });
  const all = JSON.stringify(m.blocks);
  ok('a1', all.indexOf('**') < 0, '整份里没有 ** 记号');
  ok('a2', /结论：库存偏高，建议先清长库龄。/.test(all) && all.indexOf('"3.000"') >= 0, '文字和数照留（结论句、3.000）');
  const tb = m.blocks.filter(b => b.t === 'table' && b.head[0] === '规格')[0];
  ok('b1', !!tb && tb.head.join('|') === '规格|在库吨' && tb.rows.length === 2, '排成真表：表头 规格|在库吨，数据 2 行（' + (tb ? tb.rows.length : '无') + '）');
  ok('b2', !!tb && tb.rows[0].join('|') === 'Φ12×9000|3.000' && tb.rows[1].join('|') === 'Φ16×9000|4.000', '数据格对得上');
  ok('b3', !m.blocks.some(b => b.t === 'p' && /\|/.test(b.text)), '正文段里没有残留竖线');
  const iT = m.blocks.indexOf(tb), iP = m.blocks.findIndex(b => b.t === 'p' && b.text === '后续建议见下。');
  ok('d1', iT > 0 && iP > iT, '表后的句子仍成段，顺序在表之后');
  ok('d2', m.blocks.some(b => b.t === 'table' && b.head[0] === '指标' && b.rows[0].join('|') === '在库合计（吨）|7.000'), 'cells 指标表照旧');
  const m2 = R.convModel({ title: 'x', turns: [{ q: 'q', text: '| 只有一行竖线 | 没分隔 |', cells: [{ k: 'a', v: 'b' }] }], stamp: 'x' });
  ok('c1', !m2.blocks.some(b => b.t === 'table' && b.head[0] === '只有一行竖线') && m2.blocks.some(b => b.t === 'p' && /只有一行竖线/.test(b.text)), '没有分隔行的竖线行不当表格，照原文成段');
  console.log(bad ? '❌ d8040 ' + bad + ' 项不过' : '✅ d8040 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 抛错 ' + e.stack); process.exit(1); });
