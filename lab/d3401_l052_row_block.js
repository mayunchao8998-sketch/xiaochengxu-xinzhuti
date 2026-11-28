// -*- coding: utf-8 -*-
// d3401 · 问088 L052：一行记录当一个可引用块，引用粒度到行。
const L = require('./lib_d313x');
L.mutate({
  id_off: ['cloudfunctions/ai/ragsrc.js', "id: t + ':' + c + '#' + i,", "id: t + ':' + c + '#' + (i + 1),"],
  txt_off: ['cloudfunctions/ai/ragsrc.js', "'第 ' + (p.i + 1) + ' 行' :", "'第 ' + p.i + ' 行' :"]
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const bs = R.blocksOfRows('plan', 'SJTH-1', ['甲 4.000', '乙 6.000']);
L.ok(bs.length === 2 && bs[0].id === 'plan:SJTH-1#0' && bs[1].id === 'plan:SJTH-1#1' && bs[1].ptr.i === 1, '1 每行一块，块号＝类型:单号#下标（0 起）');
L.ok(R.take(bs[1].ptr, { 'plan:SJTH-1': ['甲 4.000', '乙 6.000'] }) === '乙 6.000', '2 块的指针回取到的就是这一行，不是整表');
L.ok(R.blocksOfRows('plan', 'A', null).length === 0 && R.blocksOfRows('plan', 'A', [{ q: 1 }], r => '数量 ' + r.q)[0].text === '数量 1', '3 非数组给空；render 决定块文字');
L.ok(R.ptrText(R.pointer('plan', 'A', 2)) === '第 3 行' && R.ptrText(R.pointer('plan', 'A', 2, 5)) === '第 3～5 行', '4 界面 1 起、区间右端含（左闭右开换算）');
L.done(__filename, { id_off: 1, txt_off: 1 });
