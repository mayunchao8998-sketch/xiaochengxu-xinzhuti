// -*- coding: utf-8 -*-
// 问752 d6102：测评脚本 run276 遇到「取消」不许整轮退出——记这一题失败、接着跑下一题；判分只许更严。
// 反证：把接住取消的那一行撤掉，必须变红（整轮 rc≠0 或题数不全）。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..'); const SRC = path.join(__dirname, 'aieval', 'run276.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const paper = require('./aieval/paper-cover28.json'); const ids = paper.items.slice(0, 3).map(i => i.id);
function run(file, inject) {
  const out = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd6102_' + process.pid + '_' + Math.random().toString(36).slice(2) + '.json'));
  const r = cp.spawnSync('node', [file, '--root', ROOT, '--model', 'stub', '--paper', 'paper-cover28.json', '--only', ids.join(','), '--out', out], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }, inject ? { RUN276_INJECT_CANCEL: ids[1] } : {}), encoding: 'utf8', timeout: 120000 });
  let res = null; try { res = JSON.parse(fs.readFileSync(out, 'utf8')); fs.unlinkSync(out); } catch (e) { /* 没出结果 */ }
  return { rc: r.status, res };
}
const base = run(SRC, false);
ok(base.rc === 0 && base.res && base.res.rows.length === 3, '无取消：三题全跑完 rc=0');
const hit = run(SRC, true);
ok(hit.rc === 0 && hit.res && hit.res.rows.length === 3, '第二题答完后冒出取消：整轮不退出，三题全记');
const row = hit.res && hit.res.rows.find(r => r.id === ids[1]);
ok(row && row.pass === false && row.checks.some(c => c.k === '取消' && !c.ok), '被取消的那一题记失败（只许更严）');
ok(hit.res && hit.res.rows.filter(r => r.id !== ids[1]).every(r => base.res.rows.find(b => b.id === r.id).pass === r.pass), '其余题成绩不受影响');
// 反证：撤掉接住取消的处理
const tmp = path.join(__dirname, 'aieval', '_d6102_mut.js');
const src = fs.readFileSync(SRC, 'utf8'); const mut = src.replace(/^process\.on\('unhandledRejection'.*$/m, '');
ok(mut !== src, '反证：找到接住取消的那一行');
fs.writeFileSync(tmp, mut);
const m = run(tmp, true); fs.unlinkSync(tmp);
ok(m.rc !== 0 || !m.res || m.res.rows.length < 3, '反证：撤掉后变红（整轮退出）');
console.log(bad ? 'd6102 有 ' + bad + ' 项失败' : 'd6102 全绿'); process.exit(bad ? 1 : 0);
