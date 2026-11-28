'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm'), cp = require('child_process');
function helper(src) { return src.slice(src.indexOf('async function page('), src.indexOf('\n// 2026-10-03 待办 1.7 清单 187')); }
async function run(src) {
  let fixture = 'A', finished = false, hidden = false, observed;
  const context = { seed: () => { fixture = 'A'; }, W: {}, U: { fixture: { role: 'boss' } },
    callAs: () => async () => { await new Promise(r => setTimeout(r, 250)); observed = fixture; finished = true; },
    mkPage: (rel, h) => ({ onShow: () => { h.call('qBoot'); }, onHide: () => { hidden = true; } }),
    sleep: ms => new Promise(r => setTimeout(r, ms)), setImmediate, Date, Promise, Error };
  vm.createContext(context); const fn = vm.runInContext('(' + helper(src) + ')', context);
  await fn('fixture', 'fixture-page');
  const atReturn = { finished, hidden }; fixture = 'B';
  await new Promise(r => setTimeout(r, 300));
  return { atReturn, observed };
}
(async () => {
  // git archive 快照没有历史对象；审核提供的只读原文可显式注入，不编造修前版。
  const before = process.env.D657_BEFORE_FILE ? fs.readFileSync(process.env.D657_BEFORE_FILE, 'utf8')
    : cp.execFileSync('git', ['show', '9afe538:lab/d490_unit_cost_server.js'], { encoding: 'utf8' });
  const old = await run(before);
  assert(!old.atReturn.finished && !old.atReturn.hidden && old.observed === 'B', '原150ms返回后读到下一fixture');
  console.log('修前反例：返回时未完成、未隐藏，晚到调用读取B');
  const fixed = await run(fs.readFileSync(__dirname + '/d490_unit_cost_server.js', 'utf8'));
  assert(fixed.atReturn.finished && fixed.atReturn.hidden && fixed.observed === 'A', '修后先排空调用并隐藏，才允许换fixture');
  console.log('修后：返回前已完成并隐藏，只读A；d657 2/0。此测试不计入50遍。');
})().catch(e => { console.error(e); process.exitCode = 1; });
