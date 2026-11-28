// -*- coding: utf-8 -*-
// 问088 L005：守则兜底逐条消融（离线）。把回答出口的每条程序修正（guard.js 的 OUT 钩子）单独拿出来过一遍已落盘的回答，
//   统计每条「单独起作用」几次：一次都没改过的列为「本批无触发」，交人判断是样本不够还是兜底已冗余；不自动下线任何一条。
//   只读 transcripts/*.json（{c:{who,q}, run:{text,toolOut}}），不进线上、不调模型。
//   命令行：node aieval/tools/guardablate.js <结果目录>；有钩子运行抛错退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const G = require('../../../cloudfunctions/ai/guard.js');
const ROLE = { 'o-bT': 'boss', 'o-sA': 'sales', 'o-k': 'keeper', 'o-p': 'purchase', 'o-g': 'guest' };
const roleOf = who => { const k = Object.keys(ROLE).find(p => String(who || '').indexOf(p) === 0); return k ? ROLE[k] : 'boss'; };
function ablate(items) {
  const fired = {}, errs = [];
  G.OUT.forEach(h => { fired[h.id] = 0; });
  let counted = 0;
  items.forEach(it => {
    const t = String(it.run && it.run.text || ''); if (!t) return;
    counted++;
    const role = roleOf(it.c && it.c.who), outs = [];
    G.OUT.forEach(h => {
      try { if (h.fn(t, { me: { role }, q: String(it.c && it.c.q || ''), outs, guest: role === 'guest' }) !== t) fired[h.id]++; }
      catch (e) { errs.push(h.id + '：' + String(e && e.message).slice(0, 60)); }
    });
  });
  return { counted, fired, idle: Object.keys(fired).filter(k => !fired[k]), errs };
}
const line = r => '守则消融：' + r.counted + ' 条回答；单独起作用 ' + (Object.keys(r.fired).length - r.idle.length) + '/' + Object.keys(r.fired).length + ' 条钩子；本批无触发：' + (r.idle.join('、') || '无') + (r.errs.length ? '；运行报错：' + r.errs.join('；') : '');
module.exports = { ablate, line, roleOf };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/guardablate.js <结果目录>'); process.exit(2); }
  const td = path.join(d, 'transcripts');
  const items = fs.readdirSync(td).filter(f => /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')));
  const r = ablate(items); console.log(line(r)); process.exit(r.errs.length ? 1 : 0);
}
