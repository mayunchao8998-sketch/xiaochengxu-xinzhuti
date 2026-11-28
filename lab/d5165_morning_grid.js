// d5165 · 问197-10（落地清单 245/246/248）：晨会总览前端消费 morning.items——有数格的项排「标题＋数格」，不再整段文字回灌。
// 钉：①morningOf 只收 ≥2 个格的项，标签带单位在上、数在下，>3 格带 t 换行；无数格的项文字仍保留；毛利等被拒项云端不在 items 里就不出现
//     ②index.js push 带 mn、startType 走 mo.text；wxml 有 .mnw 块；wxss 有 .mnl
// 反证：每个修点改回去必须变红。末行「共 N 项，通过 M，失败 K」
const path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..'), P = 'miniprogram/pages/aiask/';
const rd = f => fs.readFileSync(path.join(root, P + f), 'utf8');
const SRC = { js: rd('index.js'), wxml: rd('index.wxml'), wxss: rd('index.wxss') };
const cut = (js, from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
function check(S) {
  const out = [], ok = (n, c) => out.push([n, !!c]);
  let f; try { f = new Function(cut(S.js, 'function fmtCell') + cut(S.js, 'function morningOf') + 'return morningOf;')(); } catch (e) { f = null; }
  const C = (l, v) => ({ label: l, value: v });
  const d = { morning: { items: [
    { label: '库存', text: 't1', cells: [C('在库（吨）', '812.300'), C('货值（万元）', '34.500')] },
    { label: '提货', text: 't2', cells: [C('今日（车）', '3')] },
    { label: '计划', text: 't3 文字', cells: [] },
    { label: '销售', text: 't4', cells: [C('a（吨）', '1'), C('b（元）', '2.00'), C('c（元）', '3.00'), C('d（元）', '4.00')] }] } };
  const r = f ? f(d) : { mn: [], text: '' };
  ok('1 两个以上格的项出数格，共 2 项', r.mn.length === 2 && r.mn[0].label === '库存');
  ok('2 标签带单位、值只放数', r.mn[0] && r.mn[0].grid[0].kl === '在库（吨）' && r.mn[0].grid[0].v === '812.300');
  ok('3 只有 1 格或没有格的项不出数格，文字保留', r.text.indexOf('提货\nt2') >= 0 && r.text.indexOf('计划\nt3 文字') >= 0 && r.text.indexOf('库存') < 0);
  ok('4 四格以上整排走 g3（三格一行、第二行同列），格上不带 t（落地A二 A1：与回答路径同一套类）', r.mn[1] && r.mn[1].grid.every(g => !g.t) && r.mn[0].grid.every(g => !g.t) && /m\.grid\.length > 3 \? 'g3'/.test(S.wxml));
  ok('5 没有 morning 返回空', f && f({}).mn.length === 0 && f({ morning: { items: [] } }).text === '');
  ok('6 push 带 mn 且不回灌整段', /mn: mo\.mn,/.test(S.js) && /startType\(id, mo\.mn\.length \? mo\.text/.test(S.js));
  ok('7 wxml 有晨会数格块', /class="mnw fin" wx:if="\{\{item\.mn\.length && item\.done\}\}"/.test(S.wxml) && /wx:for="\{\{m\.grid\}\}"/.test(S.wxml));
  ok('8 wxss 有 .mnl 小标题', /\.mnl\{/.test(S.wxss));
  return out;
}
const MUTS = {
  '反1 不分项直接全收': ['js', 'if (cs.length >= 2) mn.push', 'if (cs.length >= 0) mn.push', [1, 3]],
  '反2 标签不带单位': ['js', 'kl: c.label,', 'kl: "",', [2]],
  '反3 >3 格不走 g3': ['wxml', "m.grid.length > 3 ? 'g3'", "m.grid.length > 99 ? 'g3'", [4]],
  '反4 文字项丢掉': ['js', "rest.push(x.label", "void (x.label", [3]],
  '反5 仍整段回灌': ['js', 'startType(id, mo.mn.length ? mo.text :', 'startType(id, mo.mn.length ? d.text :', [6]],
  '反6 wxml 去掉数格块': ['wxml', 'class="mnw fin"', 'class="mnx fin"', [7]],
  '反7 wxss 去掉小标题': ['wxss', '.mnl{', '.mnx{', [8]]
};
let pass = 0, fail = 0;
check(SRC).forEach(x => { console.log((x[1] ? '  ✅ ' : '  ❌ ') + x[0]); x[1] ? pass++ : fail++; });
for (const k of Object.keys(MUTS)) {
  const [fl, a, b, want] = MUTS[k];
  if (SRC[fl].indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在'); fail++; continue; }
  const r = check(Object.assign({}, SRC, { [fl]: SRC[fl].replace(a, b) })), red = r.map((x, i) => (x[1] ? 0 : i + 1)).filter(Boolean);
  const hit = want.every(w => red.indexOf(w) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
}
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
