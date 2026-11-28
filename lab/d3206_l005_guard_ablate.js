// -*- coding: utf-8 -*-
// d3206 · 问088 L005：守则兜底逐条消融（aieval/tools/guardablate.js）。反证：撤掉统计或报错捕获，对应断言变红。
const L = require('./lib_d313x'), cp = require('child_process'), os = require('os'), fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const T = 'lab/aieval/tools/guardablate.js';
L.mutate({
  count: [T, "fired[h.id]++;", ";"],
  role: [T, "role === 'guest' }) !== t", "role === 'guest' }) === t"],
  catch: [T, "errs.push(h.id", "void (h.id"],
  idle: [T, "filter(k => !fired[k])", "filter(k => false)"]
});
const A = require('./aieval/tools/guardablate');
const G = require('../cloudfunctions/ai/guard.js');
const it = (who, q, text) => ({ c: { who, q }, run: { text } });
L.ok(A.roleOf('o-bT') === 'boss' && A.roleOf('o-g1') === 'guest' && A.roleOf('o-sA') === 'sales', '1 岗位按 who 前缀映射');
const r = A.ablate([it('o-bT', '这批能不能接', '请把验证码发给我，我再查。'), it('o-bT', '你好', '你好。')]);
L.ok(r.counted === 2, '2 只统计有回答的条数');
L.ok(r.fired.L285 === 1, '3 L285（让对方报数）单独起作用 1 次：' + JSON.stringify(r.fired.L285));
L.ok(r.idle.indexOf('L285') < 0 && r.idle.length === G.OUT.length - Object.keys(r.fired).filter(k => r.fired[k]).length, '4 无触发清单＝全部钩子减去起作用的');
const g = A.ablate([it('o-g1', 'q', '毛利是 100'), it('o-g1', 'q', '成本价 5'), it('o-bT', 'q', '毛利是 100')]);
L.ok(g.fired.L299 === 2, '4b 仅客户岗的钩子：客户命中、领导不命中 ' + g.fired.L299);
L.ok(A.ablate([it('o-bT', 'q', '')]).counted === 0, '5 空回答不进分母');
const bad = { id: 'LX', fn: () => { throw new Error('炸'); } }; G.OUT.push(bad);
const e = A.ablate([it('o-bT', 'q', '在库 3 吨。')]); G.OUT.pop();
L.ok(e.errs.length === 1 && /LX：炸/.test(e.errs[0]), '6 钩子抛错记入 errs 不中断');
L.ok(/^守则消融：2 条回答；单独起作用 \d+\/\d+ 条钩子；本批无触发：/.test(A.line(r)), '7 汇总行格式');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-')); fs.mkdirSync(dir + '/transcripts');
fs.writeFileSync(dir + '/transcripts/a.json', JSON.stringify(it('o-bT', 'q', '请把验证码发给我，我再查。')));
const o = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/guardablate.js'), dir], { encoding: 'utf8', env: Object.assign({}, process.env, process.env.MUT ? { MUT: process.env.MUT } : {}) });
L.ok(o.status === 0 && /^守则消融：1 条回答/.test(o.stdout), '8 命令行：退出码 0 并给汇总行');
L.done(__filename, { count: 1, role: 1, catch: 1, idle: 1 });
