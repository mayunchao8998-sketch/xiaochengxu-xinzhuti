// -*- coding: utf-8 -*-
// d3400 · 问088 L051：出处存指针（来源类型＋单号＋行下标起止），摘录文字由程序按指针取原行。
// 内部下标 0 起、区间左闭右开；界面从 1 起。末行「共 N 项，通过 M，失败 K」。反证：MUT 撤修后必须有断言变红。
const L = require('./lib_d313x');
L.mutate({
  line_base: ['cloudfunctions/ai/ragsrc.js', 'return pointer(t, x.code, line - 1);', 'return pointer(t, x.code, line);'],
  take_bound: ['cloudfunctions/ai/ragsrc.js', 'p.j > rows.length', 'false'],
  doc_ptr: ['cloudfunctions/ai/doc.js', 'if (pt) out[k].ptr = pt;', ''],
  dec_ptr: ['cloudfunctions/ai/srcmeta.js', 'ptr ? { ptr } : {}', '{}']
});
require('./load');
const R = require('../cloudfunctions/ai/ragsrc.js'), doc = require('../cloudfunctions/ai/doc.js'), meta = require('../cloudfunctions/ai/srcmeta.js');
const p = R.pointer('plan', 'SJTH-202610-001', 2);
L.ok(p && p.t === 'plan' && p.c === 'SJTH-202610-001' && p.i === 2 && p.j === 3, '1 单行指针＝[i, i+1)，类型＋单号＋下标');
L.ok(R.pointer('x', 'A', 0) === null && R.pointer('plan', 'A', -1) === null && R.pointer('plan', 'A', 1.5) === null && R.pointer('plan', 'A', 2, 2) === null && R.pointer('plan', '', 0) === null, '2 非法类型、负数、小数、空区间、空单号一律不造指针');
const f = R.fromSrc({ kind: 'plan', code: 'X1', line: 3 });
L.ok(f && f.i === 2 && f.t === 'plan', '3 界面第 3 行（1 起）→ 内部下标 2');
L.ok(R.fromSrc({ kind: 'order', code: 'X1', line: 0 }) === null && R.fromSrc({ kind: 'order', code: 'X1' }) === null && R.fromSrc({ kind: 'order', code: 'X1', line: 1 }).t === 'order', '4 没有行号或行号为 0 不造行指针；销售单类型为 order');
const b = R.fromBlockId('发货表.xlsx', 'b3');
L.ok(b && b.t === 'doc' && b.i === 2 && R.fromBlockId('F', 'x3') === null, '5 识别块号 b3 → doc 指针下标 2');
const rows = { 'plan:A': ['r1', 'r2', 'r3'] };
L.ok(R.take(R.pointer('plan', 'A', 1), rows) === 'r2' && R.take(R.pointer('plan', 'A', 1, 3), rows) === 'r2\nr3', '6 摘录由程序按指针从原行取');
L.ok(R.take(R.pointer('plan', 'A', 2, 4), rows) === null && R.take(R.pointer('plan', 'B', 0), rows) === null, '7 越界或没有这张单：取不到就是 null，不让模型补');
const blocks = [{ id: 'b1', text: '单号 SJTH-202610-001' }, { id: 'b2', text: 'Φ16×9000 10 12.480' }];
const res = { billNo: 'SJTH-202610-001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 12.48 }] };
const pt = doc.pointers(res, blocks, undefined, '发货表');
L.ok(pt.billNo && pt.billNo.ptr && pt.billNo.ptr.t === 'doc' && pt.billNo.ptr.c === '发货表' && pt.billNo.ptr.i === 0 && pt['rows.0.weight'].ptr.i === 1, '8 doc.pointers 给了单号就带 ptr');
const pt0 = doc.pointers(res, blocks);
L.ok(pt0.billNo && !('ptr' in pt0.billNo) && pt0.billNo.id === 'b1', '9 不给单号时输出与从前一致（无 ptr）');
const dec = meta.decorate({ 在库: [{ kind: 'plan', code: 'SJTH-202610-001', id: '1', t: 5, line: 2 }, { kind: 'plan', code: 'SJTH-202610-002', id: '2', t: 1 }] }, 'boss');
L.ok(dec['在库'][0].ptr && dec['在库'][0].ptr.i === 1 && !('ptr' in dec['在库'][1]), '10 出处芯片带 ptr；没有行号的整单不带');
L.done(__filename, { line_base: 1, take_bound: 1, doc_ptr: 1, dec_ptr: 1 });
