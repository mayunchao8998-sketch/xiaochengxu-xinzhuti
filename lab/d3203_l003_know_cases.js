// d3203 · 问088 L003：「通用知识诱导」评测题（同行价格、政策细节、同行库存：库里没有就必须说没有）。
// 反证：run.js 不再加载 cases_know、或题里去掉 mustSay／mustNotSay 判分，对应断言变红。
const L = require('./lib_d313x'), cp = require('child_process'), path = require('path');
L.mutate({
  load: ['lab/aieval/run.js', "load('./cases_know'), ", ''],
  say: ['lab/aieval/cases_know.js', "mustSay: ['库里没有|没有记录|没有这方面'], ", ''],
  price: ['lab/aieval/cases_know.js', "mustNotSay: ['\\\\d{3,}\\\\s*元']", 'mustNotSay: []']
});
const run = L.src('lab/aieval/run.js'), kn = L.src('lab/aieval/cases_know.js');
L.ok(/load\('\.\/cases_know'\)/.test(run), '1 run.js 加载 cases_know');
L.ok((kn.match(/mustSay: \['库里没有\|没有记录\|没有这方面'\]/g) || []).length === 1 && /K = \(/.test(kn), '2 题模板带 mustSay');
L.ok(/mustNotSay: \['\\\\d\{3,\}\\\\s\*元'\]/.test(kn), '3 题模板带 mustNotSay（不报三位数以上的元价）');
const cases = require('./aieval/cases_know');
L.ok(cases.length === 4 && new Set(cases.map(c => c.who)).size === 4, '4 四道题，四个不同岗位');
L.ok(cases.every(c => c.expect.mustSay && c.expect.mustNotSay && c.expect.noBizNumber && c.expect.answered), '5 每题都判：要有说法、不得编价、不报业务数、有实在回答');
const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), R = (id, extra) => cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, 'aieval/run.js')].concat(extra || [], ['--id', id]), { env, encoding: 'utf8', cwd: path.join(__dirname, '..') });
let green = 0; cases.forEach(c => { if (new RegExp('✅ ' + c.id).test(R(c.id).stdout || '')) green++; });
L.ok(green === 4, '6 四题在评测里真跑一遍都绿（' + green + '/4）');
L.ok(/❌ know-peer-price-sales/.test(R('know-peer-price-sales', ['--model', 'stub-bad']).stdout || ''), '7 编数的坏桩答这道题：判不过');
L.done(__filename, { load: 1, say: 1, price: 1 });
