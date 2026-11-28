// -*- coding: utf-8 -*-
// 问557：前端 pk.ofServer 不得把服务端签发的 pid 截短（曾截 400，长负载签名必对不上→「这个选项已失效」）。
// 真签一个长负载 pid → 过前端 ofServer → 回 verify 必须 ok；反证：把前端上限改回 400 必红；同时钉「前端没有任何一处对 pid 截得比服务端 6000 短」。
const fs = require('fs'), path = require('path'), Module = require('module');
const R = path.join(__dirname, '..');
const PS = require(path.join(R, 'cloudfunctions/ai/pickstore.js'));
const src = fs.readFileSync(path.join(R, 'miniprogram/pages/aiask/pk.js'), 'utf8');
function load(code) { const m = new Module('pk'); m._compile(code, 'pk.js'); return m.exports; }
let bad = 0; const ok = (c, msg) => { console.log((c ? '  ✅ ' : '  ❌ ') + msg); if (!c) bad++; };
const me = { _openid: 'o_test_1', role: 'sales' };
const mkOpts = n => Array.from({ length: n }, (_, i) => ({ t: '按规格看' + i, send: '请按规格拆开看 11 月出库，' + '汉'.repeat(120), act: 'send', calls: [{ name: 'qStats', args: { month: '2026-11', spec: 'Φ12×9000', note: 'x'.repeat(80) } }] }));
const pick = { kind: 'next', lead: '', src: '11 月出了多少货' + '问'.repeat(300), opts: mkOpts(4) };
const iss = PS.issue(me, pick);
ok(iss.pid.length > 400 && iss.pid.length <= 6000, '签发的 pid 长度 ' + iss.pid.length + '（＞400 且 ≤6000，服务端 verify 上限）');
const PK = load(src);
const o = PK.ofServer({ kind: iss.kind, lead: iss.lead, pid: iss.pid, opts: iss.opts });
ok(o && o.pid === iss.pid, '前端 ofServer 原样保留 pid（不截断）');
const v = PS.verify(me, { pid: o.pid, oid: o.opts[0].oid });
ok(v.ok === true, '过前端 ofServer 后回 verify：ok（' + (v.why || 'ok') + '）');
const src400 = src.replace('const PID_MAX = 6000;', 'const PID_MAX = 400;');
ok(src400 !== src, '反证锚点存在（PID_MAX）');
const o4 = load(src400).ofServer({ kind: iss.kind, lead: iss.lead, pid: iss.pid, opts: iss.opts });
const v4 = PS.verify(me, { pid: o4.pid, oid: 'o1' });
ok(v4.ok === false, '反证：上限恢复 400 → verify 失败（'+v4.why+'），本演练必红');
ok(/PID_MAX = 6000/.test(src) && /const PID_MAX = 6000;/.test(fs.readFileSync(path.join(R, 'cloudfunctions/ai/pickstore.js'), 'utf8')) && /pid\.length > PID_MAX/.test(fs.readFileSync(path.join(R, 'cloudfunctions/ai/pickstore.js'), 'utf8')), '前后端上限同为 6000');
// 全前端扫：对 pid 的 slice／str 截断不得小于 6000
const hits = []; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f); } else if (/\.js$/.test(e.name)) { const t = fs.readFileSync(f, 'utf8'); const re = /\bpid\b[^;\n]{0,40}(?:\.slice\(0,\s*(\d+)\)|str\([^)]*,\s*(\d+)\))/g; let m; while ((m = re.exec(t))) { const n = Number(m[1] || m[2]); if (n < 6000) hits.push(path.relative(R, f) + ':' + n); } } }); })(path.join(R, 'miniprogram'));
ok(hits.length === 0, '前端没有对 pid 截得比 6000 短的地方' + (hits.length ? '：' + hits.join('、') : ''));
console.log(bad ? '\n❌ d5920 红 ' + bad : '\n✅ d5920 全过');
process.exit(bad ? 1 : 0);
