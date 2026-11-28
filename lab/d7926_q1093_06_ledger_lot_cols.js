// 问1093-06（问887）：库存台账批次行再列「入库单号」「库龄（天）」（入库日、剩余吨、进价原本就有）。
// 查：表头、批次行写 L.code 和库龄、noMoney 也保留、库龄算法（期末日减入库日，不为负）。反证 MUT=1：去掉批次行单号与库龄，应变红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
let ix = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
if (MUT) ix = ix.replace(", [L.code || '', L.date ? ageOf(L.date) : '']", '');
console.log('\n【d7926】问1093-06 库存台账批次列单号、库龄' + (MUT ? '（反证）' : ''));
ok(/\['入库单号', '库龄（天）'\], '该批剩余（吨）'\)/.test(ix), '表头末尾有「入库单号」「库龄（天）」');
ok(/L\.date \|\| '更早', \[L\.code \|\| '', L\.date \? ageOf\(L\.date\) : ''\]/.test(ix), '批次行写 L.code 和库龄；「更早」没有日期不算库龄');
ok(/const withD = \(arr, v, ex, nm\) => \{[^\n]*if \(noMoney\) arr\.length = Math\.min\(arr\.length, 10\); arr\.push\(ex\[0\], ex\[1\]\)/.test(ix), 'noMoney 截断后再追加两列：单号、库龄不是金额，不被截掉');
let pj = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/price.js'), 'utf8');
if (MUT) pj = pj.replace("code: L.code || '', ", '');
ok(/layers: ls\.filter\(L => L\.left > 0\)\.map\(L => \(\{ id: L\.id, code: L\.code \|\| ''/.test(pj), '剩余层带出入库单号 code（原先层里没有 code，批次行单号恒空）');
const m = ix.match(/const ageOf = d => \{[^\n]*\};/);
ok(!!m, '有 ageOf');
if (m) {
  const endQ = '2026-11-16'; const ageOf = new Function('endQ', m[0] + '; return ageOf;')(endQ);
  ok(ageOf('2026-11-06') === 10 && ageOf('2026-11-16') === 0 && ageOf('2026-11-20') === 0 && ageOf('更早') === '', '库龄：11-06 入库到 11-16 是 10 天；当天 0；未来日不为负；无日期空');
}
console.log(bad ? '\n❌ d7926 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7926 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
