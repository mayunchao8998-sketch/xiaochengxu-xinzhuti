// 合计独立取底层精确值；显示行不得回流到合计。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const file = path.join(__dirname, '../miniprogram/pages/report/index.js');
const source = fs.readFileSync(file, 'utf8');
const context = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page() {}, result: null };
vm.runInNewContext(source + '\nresult = view;', context, { filename: file });
const metric = grossFen => ({ quantityMilli: 1000, saleFen: 10000, cogsFen: 10000 - grossFen, grossFen });
for (const cents of [49, -49, 51, -51]) {
  const summary = Object.assign(metric(cents * 2), { quantityMilli: 2000 });
  const report = { ready: true, summary, specs: [Object.assign({ specKey: 'A' }, metric(cents)), Object.assign({ specKey: 'B' }, metric(cents))] };
  const rendered = context.result(report, { fundOk: false });
  assert.strictEqual(rendered.specs.tot.grossY, Math.round(summary.grossFen / 100), '合计必须独立按精确总额取整');
  const exp = (summary.grossFen < 0 ? '\u2212' : '') + (Math.abs(summary.grossFen) / 100).toFixed(2);
  assert.strictEqual(rendered.specs.tot.gross, exp, '合计行显示按精确总额的两位元');
}
console.log('d995 周报正负舍入合计独立取精确值：通过');
const broken = source.replace('    rows.forEach(x => { x.gross = yuan2(x.grossFen); });', '    tot.grossY = rows.reduce((a, x) => a + x.grossY, 0);\n    rows.forEach(x => { x.gross = yuan2(x.grossFen); });');
assert.notStrictEqual(broken, source, '反证必须确实注入');
const mutant = { require: context.require, Page() {}, result: null };
vm.runInNewContext(broken + '\nresult = view;', mutant);
const proof = { ready: true, summary: metric(98), specs: [Object.assign({ specKey: 'A' }, metric(49)), Object.assign({ specKey: 'B' }, metric(49))] };
assert.notStrictEqual(mutant.result(proof, { fundOk: false }).specs.tot.grossY, Math.round(98 / 100), '撤掉修复必须重现差异');
console.log('d995 撤掉修复重新出现一元差异：反证成立');
