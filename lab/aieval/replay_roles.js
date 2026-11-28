// -*- coding: utf-8 -*-
// 角色评测离线重判（第 36 轮）：把真模型已落盘的 text 当作「模型最终回答」，用假模型照用例 stub 调工具后原样回给管道，
// 再过线上答后处理与判分，不调真模型、不碰密钥。只能重放最终回答（落盘的是过管道后的文），所以只用来验「兜底对已知输出生效」。
// node replay_roles.js <out.json> [--split train2] [--id rn14,rn17] [--show] [--args 'rn14=[{...},{...}]']
// --args：落盘没记真模型实际的工具参数，需要时按题号补（JSON 对象＝一次调用，数组＝并发多次），不给就用用例自带的 stub 参数
'use strict';
const fs = require('fs'); const path = require('path');
const A = __dirname;
const H = require(path.join(A, 'harness')); const M = require(path.join(A, 'model')); const { judge } = require(path.join(A, 'judge'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const file = process.argv[2]; const split = arg('split', 'train2'); const only = (arg('id', '') || '').split(',').filter(Boolean);
const ARGS = {}; process.argv.forEach((x, i, a) => { if (a[i - 1] === '--args') { const k = x.indexOf('='); ARGS[x.slice(0, k)] = JSON.parse(x.slice(k + 1)); } });
const rows = JSON.parse(fs.readFileSync(file, 'utf8')).rows;
const cases = JSON.parse(fs.readFileSync(path.join(A, 'surfaces', 'roles', 'cases.' + split + '.json'), 'utf8'));
const SETUPS = { unitLeader: S => { S.users = S.users.concat([{ _id: 'uX', _openid: 'o-uX', name: '内部单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '内部寄存单位' }]); } };
(async () => {
  let n = 0, ok = 0;
  for (const r of rows) {
    if (only.length && only.indexOf(r.id) < 0) continue;
    const base = cases.find(c => c.id === r.id); if (!base) continue;
    const c = Object.assign({ split: 'heldout', kind: 'capability', category: '权限' }, base);
    c.stub = Object.assign({}, c.stub, { reply: r.text });
    if (ARGS[r.id]) { if (Array.isArray(ARGS[r.id])) { c.stub.calls = ARGS[r.id].map(a => ({ call: c.stub.call, args: a })); } else c.stub.args = ARGS[r.id]; }
    let CUR = c; const inner = M.stub(() => CUR, false);
    const cc = Object.assign({}, c, { setup: c.setupName ? SETUPS[c.setupName] : undefined });
    const run = await H.runOnce(cc, inner); const g = judge(cc, run);
    const fails = g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : ''));
    n++; if (g.pass) ok++;
    console.log((g.pass ? 'PASS ' : 'FAIL ') + r.id + (r.pass ? '(原过)' : '(原错)') + (fails.length ? '  ' + fails.join('；') : ''));
    if (process.argv.indexOf('--show') > 0) console.log('   回答：' + String(run.text || '').replace(/\n/g, ' ⏎ '));
  }
  console.log('重判 ' + ok + '/' + n);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
