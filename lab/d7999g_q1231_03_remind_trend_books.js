// -*- coding: utf-8 -*-
// 演练 d7999g · 问1231-03：提醒趋势（G22～G29）的封存快照闸认三本账各自的 scopeKey（role:boss／unit:集采分公司／unit:物资贸易总部），
//   不再只认 role:boss；乱写的 scopeKey 仍拒；ai／api 两份镜像一字不差。别家账越权拒由 d7999e 钉。
//   反证：把闸改回只认 role:boss（MUT=1）演练要红。只读。
const path = require('path'), fs = require('fs');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
require('./clock_fixed');
const F = require('./g56_fixture');
const root = path.join(__dirname, '../cloudfunctions');
let src = fs.readFileSync(path.join(root, 'ai/remind_trend.js'), 'utf8');
if (process.env.MUT === '1') src = src.replace(/isBookKey\(doc\.scopeKey\)/g, "doc.scopeKey === 'role:boss'");
const m = { exports: {} };
new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, p => require(p.startsWith('.') ? path.join(root, 'ai', p) : p), path.join(root, 'ai'));
const RT = m.exports;
let bad = 0;
const ok = (c, msg) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ❌ ') + msg); };
const o = () => ({ orders: F.orders(), today: '2026-10-12', credit: null, hour: 10, sentToday: 0 });
const withKey = k => Object.assign(F.sealed(), { scopeKey: k });
const nOf = r => r && r.rows ? r.rows.length : (r && r.items ? r.items.length : (r ? 1 : 0));
const self = RT.serve(withKey('role:boss'), o());
ok(self && !self.unavailable && JSON.stringify(self).length > 50, '自营 role:boss：出数');
for (const k of ['unit:集采分公司', 'unit:物资贸易总部']) {
  const r = RT.serve(withKey(k), o());
  ok(JSON.stringify(r) === JSON.stringify(self), k + '：与自营同口径出数（数按各自快照内容，闸放行）');
}
for (const k of ['', 'unit:', 'dept:集采', undefined, 123]) {
  const r = RT.serve(withKey(k), o());
  ok(JSON.stringify(r) !== JSON.stringify(self), 'scopeKey=' + JSON.stringify(k) + '：不放行');
}
ok(fs.readFileSync(path.join(root, 'ai/remind_trend.js'), 'utf8') === fs.readFileSync(path.join(root, 'api/remind_trend.js'), 'utf8'), 'ai／api 镜像一字不差');
console.log(bad ? '❌ d7999g 有 ' + bad + ' 处不对' : '全过');
process.exit(bad ? 1 : 0);
