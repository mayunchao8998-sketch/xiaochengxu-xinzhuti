// -*- coding: utf-8 -*-
// d3411 · 问088 L065：数据截至、计价口径、单位、局限这类说明字段传给模型，但不进「可被引用成出处」的数池。
const L = require('./lib_d313x');
L.mutate({
  key_off: ['cloudfunctions/ai/ragsrc.js', 'if (META_KEY.test(k)) delete d[k];', ''],
  line_off: ['cloudfunctions/ai/ragsrc.js', '.filter(l => !META_LINE.test(l))', ''],
  hook_off: ['cloudfunctions/ai/assistant.js', 'RS.citableData(o.result.data)', 'o.result.data']
});
require('./load');
const R = require('../cloudfunctions/ai/ragsrc.js');
const d = R.citableData({ total: 12.48, asof: '2026-10-23', basis: 'FIFO', 数据截至: '10-23', unit: '吨', limits: '不含在途', rows: [1] });
L.ok(d.total === 12.48 && !('asof' in d) && !('basis' in d) && !('数据截至' in d) && !('unit' in d) && !('limits' in d) && d.rows.length === 1, '1 说明字段剔掉，业务数据原样');
L.ok(R.citableText('在库 12.480 吨\n数据截至 10-23 09:00\n计价口径：FIFO\n先进先出 3 笔').split('\n').join('|') === '在库 12.480 吨|先进先出 3 笔', '2 说明行剔掉，含「先进先出」的数据行不误删');
L.ok(R.citableData(null) && typeof R.citableText(null) === 'string', '3 空入参不炸');
L.ok(/RS\.citableData\(o\.result\.data\)/.test(L.src('cloudfunctions/ai/assistant.js')), '4 cellSources 的数池走 citableData');
L.done(__filename, { key_off: 1, line_off: 1, hook_off: 1 });
