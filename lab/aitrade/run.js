// AI 贸易专项测试入口（2026-10-03）。用法：node lab/aitrade/run.js [--test A01[,M04]]
// 每个 *.test.js 导出 { cases: [{id,name,fn(ck)}] }；fn 里 ck(条件, 说明)。最后一行：AI贸易专项：通过 N、失败 M；退出码 R
'use strict';
const path = require('path');
// 2026-10-04 待办：T08（reconcile.test.js 结果回核）
const FILES = ['auth.test.js', 'source.test.js', 'facts.test.js', 'store.test.js', 'notify.test.js', 'tick.test.js', 'unit.test.js', 'rules.test.js', 'explain.test.js', 'detail.test.js', 'results.test.js', 'rollup.test.js', 'reconcile.test.js', 'ask.test.js', 'writes.test.js', 'freeze.test.js', 'backtest.test.js'];   // unit：审核返修③④；facts：A1事实接线
const ti = process.argv.indexOf('--test');
const only = ti > 0 ? String(process.argv[ti + 1] || '').split(',') : null;
(async () => {
  let n = 0, bad = 0;
  for (const f of FILES) {
    const cs = require(path.join(__dirname, f)).cases;
    for (const c of cs) {
      if (only && only.indexOf(c.id) < 0) continue;
      console.log('\n【' + c.id + '】' + c.name);
      try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
      catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    }
  }
  // 2026-10-03 审核返修⑤：运行副本生成器反证（独立脚本，子进程跑，末行计数并进总数）
  if (!only || only.indexOf('runtime') >= 0) {
    const o = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'runtime.test.js')], { encoding: 'utf8' });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    console.log('\n【runtime】运行副本生成器\n' + (o.stdout || '') + (o.stderr || ''));
    if (m) { n += Number(m[1]) + Number(m[2]); bad += Number(m[2]); } else { n++; bad++; console.log('  ❌ runtime.test.js 没跑完'); }
    if (o.status !== 0 && !(m && Number(m[2]))) { n++; bad++; console.log('  ❌ runtime.test.js 退出码 ' + o.status); }
  }
  // 2026-10-12 tick 整体写反证（子进程，末行计数并进总数）
  if (!only || only.indexOf('tickmut') >= 0) {
    const o = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'tick-mutations.js')], { encoding: 'utf8' });
    const m = /tick反证：通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    console.log('\n【tickmut】tick 整体写反证\n' + (o.stdout || '').split('\n').filter(l => /^反证|^tick反证/.test(l)).join('\n'));
    if (m) { n += Number(m[1]) + Number(m[2]); bad += Number(m[2]); } else { n++; bad++; console.log('  ❌ tick-mutations.js 没跑完'); }
  }
  const rc = bad ? 1 : 0;
  console.log('\nAI贸易专项：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + rc);
  process.exit(rc);
})();
