// -*- coding: utf-8 -*-
// d3205 · 问088 L244：自查重写周报（aieval/tools/rewriteweek.js）。反证：撤掉任一判定，对应正例变红。
const L = require('./lib_d313x'), cp = require('child_process'), os = require('os'), fs = require('fs'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const T = 'lab/aieval/tools/rewriteweek.js';
L.mutate({
  flag: [T, "c && c.selfcheck)", "c)"],
  kept: [T, "r.selfcheck.length);", "true);"],
  count: [T, "items[k] = (items[k] || 0) + 1;", "items[k] = 1;"],
  sort: [T, "items[b] - items[a] || ", ""]
});
const W = require('./aieval/tools/rewriteweek');
const rec = (sc, calls) => ({ role: 'boss', q: '为什么毛利降了', calls: calls, selfcheck: sc });
const rs = [rec([], [{ tokens: 10 }]), rec([], [{ selfcheck: true }]), rec(['承诺', '免责'], [{ selfcheck: true }]), rec(['承诺'], [{ selfcheck: true }]), rec(['承诺'], [{ tokens: 3 }])];
const w = W.weekly(rs);
L.ok(w.total === 5, '1 总条数 5');
L.ok(w.rewrote === 3, '2 没发起重写的不算：发起 3 条');
L.ok(w.kept === 2, '3 重写后仍不过 2 条（发起过重写且 selfcheck 非空）');
L.ok(w.top[0].item === '承诺' && w.top[0].n === 2 && w.top[1].item === '免责' && w.top[1].n === 1, '4 未过项按次数降序');
L.ok(W.weekly(null).total === 0 && W.weekly([null, {}]).rewrote === 0, '5 空输入、坏记录不抛');
L.ok(/^自查重写周报：共 5 条，发起重写 3 条，重写后仍不过 2 条；未过项：承诺×2、免责×1$/.test(W.line(w)), '6 汇总行原文');
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rw-')), 'a.json'); fs.writeFileSync(f, JSON.stringify(rs));
const o = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/rewriteweek.js'), f], { encoding: 'utf8', env: Object.assign({}, process.env, process.env.MUT ? { MUT: process.env.MUT } : {}) });
L.ok(o.status === 0 && /重写后仍不过 2 条/.test(o.stdout), '7 命令行输出汇总');
L.done(__filename, { flag: 1, kept: 1, count: 1, sort: 1 });
