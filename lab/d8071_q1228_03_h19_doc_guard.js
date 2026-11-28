// -*- coding: utf-8 -*-
// 问1228-03 d8071：H19 识图单据程序硬拦层。程序出题（不调模型）→ normalize → 判分；带反证：撤掉校验（noGuard）必红。
'use strict';
const G = require('./aieval/tools/doc_guard_gen.js');
const doc = require('../cloudfunctions/ai/doc.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
for (const seed of [1228, 7, 20261121]) {
  const cases = G.gen(500, seed), fails = G.run(cases);
  ok(fails.length === 0, 'seed ' + seed + ' 有 ' + fails.length + ' 道没过：' + JSON.stringify(fails.slice(0, 3)));
  const off = G.run(cases, { noGuard: true });   // 反证：撤掉校验必红，且五类坏题都要红
  const kinds = new Set(off.map(f => f.mut));
  ok(off.length > 100, 'seed ' + seed + ' 反证红得太少：' + off.length);
  ['truck_short', 'truck_noprov', 'ticket_garbage', 'spec_len_cut', 'spec_len_over', 'dup_row'].forEach(k => ok(kinds.has(k), 'seed ' + seed + ' 反证里 ' + k + ' 没红，这类题没被校验层单独拦'));
}
// 判分器自检：把读错值直接放行（不置空）必判错；干净题被误标低置信必判错
const c0 = G.gen(50, 1).find(c => c.mut === 'truck_short'), lie = doc.normalize(c0.kind, JSON.parse(JSON.stringify(c0.raw)), { noGuard: true });
ok(G.judge(c0, lie) !== null, '判分器放过了漏拦的读错车号');
const c1 = G.gen(50, 1).find(c => c.mut === 'clean'), o1 = doc.normalize(c1.kind, JSON.parse(JSON.stringify(c1.raw)), {}); o1.low = ['truck'];
ok(G.judge(c1, o1) !== null, '判分器放过了干净题误标');
// 已有校验不退化：outBill 合计对不上仍标低置信
const o2 = doc.normalize('outBill', { billNo: 'SJTH-2611-001', shipDate: '2026-11-02', truck: '晋A12345', rows: [{ spec: 'Φ25×9000', pieces: 40, weight: 20 }], total: 30 });
ok(o2.sumOk === false && o2.low.indexOf('rows.0.weight') >= 0, '合计核对退化');
// 车号先规范再校验：带点、带空格的合法写法不误拦；原有坏车牌照拦；撤掉规范化，带点合法车牌被误拦＝红
const DG = require('../cloudfunctions/ai/docguard.js');
const gt = (g, t, k) => { const o = { truck: t }; const hit = g('outBill', o, new Set()); return { hit, truck: o.truck }; };
['晋A·12345', '晋A 12345', '晋A.12345', '晋A．12345', ' 晋A·1234 5 '].forEach(t => { const r = gt(DG.guard, t); ok(r.hit.length === 0 && r.truck === t.replace(/[\s·.．。・•]/g, ''), '合法带点／空格车牌被误拦或没规范：' + t + ' → ' + JSON.stringify(r)); });
['晋A·123', '晋I12345', '12345', '晋A·12345678', '晋A·1O345'].forEach(t => ok(gt(DG.guard, t).hit.indexOf('truck') >= 0, '坏车牌没拦：' + t));
{
  const fs = require('fs'), path = require('path'), Module = require('module');
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/docguard.js'), 'utf8');
  const line = ".replace(/[\\s·.．。・•]/g, '')";
  ok(src.indexOf(line) >= 0, '反证锚点（规范化）在源码里');
  const m = new Module('mut'); m._compile(src.replace(line, ''), path.join(__dirname, '../cloudfunctions/ai/docguard_mut.js'));
  ok(gt(m.exports.guard, '晋A·12345').hit.indexOf('truck') >= 0, '反证：撤掉规范化，带点合法车牌应被误拦（红）却没拦');
  ok(gt(m.exports.guard, '晋A·123').hit.indexOf('truck') >= 0, '反证版对坏车牌仍应拦');
}
console.log(bad ? '共 ' + bad + ' 项失败' : 'd8071 全绿');
process.exit(bad ? 1 : 0);
