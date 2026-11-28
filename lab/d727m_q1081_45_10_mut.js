// -*- coding: utf-8 -*-
'use strict';
// d727m · 问1081-45-10 撤修反证：认领池按账隔开靠 planSeeOk 的单位判据与 poolSales 的收件人过滤，撤掉任一处 d727 必须变红
//   M1：planSeeOk 不再核单位（一律放行）→ 外账业务经理读得到、认得到、收得到提醒
//   M2：poolSales 无单位的单退回「全部在册业务经理」→ 外账业务经理收到提醒（点进来被拒）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/api/');
const files = { ps: R + 'planscope.js', idx: R + 'index.js' };
const B = {}; Object.keys(files).forEach(k => B[k] = fs.readFileSync(files[k], 'utf8'));
const restore = () => Object.keys(files).forEach(k => fs.writeFileSync(files[k], B[k]));
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd727_chain_notice_return.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000, maxBuffer: 1 << 26 }); const t = (r.stdout || '') + (r.stderr || ''); return { rc: r.status, reds: (t.match(/^\s*❌/gm) || []).length }; };
console.log('\n【d727m】问1081-45-10 撤修反证');
const base = run(); ok(base.rc === 0 && base.reds === 0, '正跑：d727 全绿（红 ' + base.reds + '）');
const A = "function planSeeOk(me, unit, p) {\n  const ps = planUnitsOf(me);";
ok(B.ps.indexOf(A) >= 0, 'planSeeOk 锚点在');
fs.writeFileSync(files.ps, B.ps.replace(A, "function planSeeOk(me, unit, p) {\n  if (true) return true;\n  const ps = planUnitsOf(me);")); const m1 = run(); restore();
ok(m1.rc !== 0 && m1.reds > 0, 'M1 撤 planSeeOk 单位判据 → d727 变红（红 ' + m1.reds + '）');
const P0 = "(r.data || []).filter(function (x) { return PS.planSeeOk(Object.assign({}, x, { role: 'sales' }), '', doc); })";
ok(B.idx.indexOf(P0) >= 0, 'poolSales 锚点在');
fs.writeFileSync(files.idx, B.idx.replace(P0, "(r.data || []).filter(function () { return true; })")); const m2 = run(); restore();
ok(m2.rc !== 0 && m2.reds > 0, 'M2 撤 poolSales 收件人过滤 → d727 变红（红 ' + m2.reds + '）');
console.log('d727m' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
