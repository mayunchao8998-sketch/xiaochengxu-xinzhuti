// d4954 · 问197 M3x 误伤查：没取数时的口径句（价差 103＝运费 93＋让价 10、先款后货）不被 nocall.bad 当没出处拦掉；编的库龄、换标签的同数仍拦。
// 反证：D4954_MUT=off 撤口径放行 → 正例变红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs'), Module = require('module');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const f = path.join(__dirname, '..', 'cloudfunctions/ai/nocall.js');
let src = fs.readFileSync(f, 'utf8');
if (process.env.D4954_MUT === 'off') src = src.replace("forEach(x => { if (ruleOk(x)) return;", "forEach(x => {");
const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(src, f);
const bad = (t, q, srcText) => m.exports.bad(t, q, [], { asksOurs: /库龄|价差|采购价/, market: /行情|太原/, oursPart: x => x, asst: { bizNumbersWithoutTools: () => [] }, today: '2026-11-01', srcText: srcText || '' });
const pos = [['价差是多少', '价差 103 元，其中运费 93 元、让价 10 元。'], ['采购价怎么算', '采购价＝指导价－价差，价差 103 元。'], ['能放账期吗', '先款后货，不给放账期；价差 103 元与此无关。']];
pos.forEach(([q, t]) => ok(bad(t, q).length === 0, '正例不被拦：' + t));
ok(bad('这批库龄 103 天。', '库龄多少').length === 1, '反例仍拦：编的库龄 103 天（与口径数同数、标签不同）');
ok(bad('库龄 22 天。', '库龄多少').length === 1, '反例仍拦：库龄 22 天');
ok(bad('让价 10 吨。', '让价多少').length === 1, '反例仍拦：同数换单位（10 吨）');
ok(bad('价差 104 元。', '价差多少').length === 1, '反例仍拦：口径数写错（104 元）');
process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
