// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7504m · 问1081-07 式11 撤修反证：寄存货重新占预付额度／额度闸放宽／应收吃过头，d7504 必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/');
const files = { pr: R + 'api/price.js', fb: R + 'api/fundbatch.js', ix: R + 'api/index.js', wr: R + 'api/weeklyreport.js', ar: R + 'api/arcalc.js' };
const B = {}; Object.keys(files).forEach(k => B[k] = fs.readFileSync(files[k], 'utf8'));
const restore = () => Object.keys(files).forEach(k => fs.writeFileSync(files[k], B[k]));
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7504_q1081_07_quota_books.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 }); return { rc: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const mut = (k, a, b, label) => { ok(B[k].indexOf(a) >= 0, label + ' 锚点在'); fs.writeFileSync(files[k], B[k].replace(a, b)); const m = run(); restore(); ok(m.rc !== 0 && /不过/.test(m.out), label + ' → d7504 变红（' + (m.out.match(/不过 /g) || []).length + ' 项不过）'); };
console.log('\n【d7504m】问1081-07 式11 撤修反证');
const base = run(); ok(base.rc === 0, '正跑：d7504 全绿');
// 问1184-03 改钉新口径（问1201／1203-01：三家各按自己的账取单，寄存货不再「不占额度」）：原 M1～M3 的锚点（寄存货排除行）已随口径删除
mut('pr', "function fundUsed(orders, prices, book) {\n  let used = 0;\n  bookOnly(orders, book)", "function fundUsed(orders, prices, book) {\n  let used = 0;\n  (orders || [])", 'M1 fundUsed 不按账取单（三本账串在一起占额度）');
mut('fb', "String(o.stockOwner || '') === bk && (o.mode === 'in'", "(o.mode === 'in'", 'M2 fundUses 不按账取单（别家账又进提货事件）');
mut('pr', "if (!o || o.voided === true) return;\n    // 2026-11-20 问1201", "if (!o) return;\n    // 2026-11-20 问1201", 'M3 fundUsed 作废单仍占用（释放失效）');
mut('ix', "me.role === 'sales' && !me._bookView && !me._fullView && !OU.isConsignUnit(String(me.orgUnit || ''))", "me.role === 'sales' && !me._bookView && !me._fullView", 'M4 集采、本部业务经理能读额度');
mut('ix', "function fundEditOk(me) { return fundSeeOk(me); }", "function fundEditOk(me) { return fundViewOk(me); }", 'M5 业务经理能改额度（只读失效）');
mut('wr', "OU.isFullUnit(a.orgUnit) && !OU.isConsignUnit(a.orgUnit)", "true", 'M6 周报额度字段下发给集采、本部领导');
mut('ar', "return AR_UNITS.filter(function (u) { return u === ou; });", "return AR_UNITS.slice();", 'M7 业务经理看两家应收');
mut('ar', "const t = Math.min(it.left, c.amt); if (t > 0)", "const t = c.amt; if (t > 0)", 'M8 收款吃过头（单上出负）');
console.log('d7504m' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
