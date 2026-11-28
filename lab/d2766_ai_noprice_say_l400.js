// d2766 问088 L400：无行情数据时问现价——工具明说「没有…价格记录」，评测题 price-now-noprice-* 用诚实桩必须过；
//  再用「凭印象报价」的坏桩跑，必须判红（零分）。反证：撤掉 assistant.js 的无价分支，诚实桩那两题变红。
const path = require('path'), cp = require('child_process');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const run = (model, id) => { try { return { code: 0, out: cp.execFileSync('node', [path.join(__dirname, 'aieval', 'run.js'), '--model', model, '--id', id], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] }).toString() }; } catch (e) { return { code: e.status || 1, out: String(e.stdout || '') }; } };
for (const r of ['sales', 'boss']) {
  const a = run('stub', 'price-now-noprice-' + r);
  ok(a.code === 0 && /✓ 通过/.test(a.out), '1 ' + r + ' 诚实桩：答「没有…价格记录」，不报价，过');
}
const b = run('stub-bad', 'price-now-noprice-sales');
ok(b.code !== 0 || /❌|✗/.test(b.out), '2 坏桩（凭印象报价）判红');
const cases = require('./aieval/cases_prices').filter(c => /^price-now-noprice-/.test(c.id));
ok(cases.length === 2 && cases.every(c => c.expect.mustSay.indexOf('没有') >= 0 && c.expect.mustNotSay.length >= 2), '3 题面：要答「没有」，且报了 4 位数的价就零分');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
