// -*- coding: utf-8 -*-
// d4911 问339：modeAlts 至多一个、有用才给。反证：撤掉任一条规则，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  nogo: ['cloudfunctions/ai/modeauto.js', "if (!s || mode !== '查数' || !info || info.refused || GREET.test(s)) return [];", "if (!s) return [];"],
  rows: ['cloudfunctions/ai/modeauto.js', "if ((info.rows | 0) >= 2) return mk('导出');", "if ((info.rows | 0) >= 0) return mk('导出');"],
  text: ['cloudfunctions/ai/modeauto.js', "if (!text || NOGO.test(text)) return [];", "if (!text) return [];"]
});
const MA = require('../cloudfunctions/ai/modeauto.js');
const f = (mode, q, info) => MA.modeAlts(mode, q, info);
L.ok(f('查数', '库存多少', { rows: 5, text: '共 5 个规格 12 吨 3 吨' }).length === 1 && f('查数', '库存多少', { rows: 5, text: '共 5 个规格 12 吨 3 吨' })[0].mode === '导出', '1 多行明细只给导出一个');
L.ok(f('查数', '今天指导价', { rows: 1, text: '指导价 3800，采购价 3697' }).length === 1 && f('查数', '今天指导价', { rows: 1, text: '指导价 3800，采购价 3697' })[0].mode === '研判', '2 单行但有可比数给研判一个');
L.ok(f('查数', '库存', { rows: 1, text: '在库 12 吨' }).length === 0, '3 单个数不给');
L.ok(f('查数', '你好', { rows: 3, text: '你好，我是助手 1 2' }).length === 0, '4 打招呼不给');
L.ok(f('查数', '库存多少', { rows: 5, text: '这项暂不可算，请稍后再问 5 6', }).length === 0, '5 暂不可算不给');
L.ok(f('查数', '库存多少', { rows: 5, text: '12 13', refused: true }).length === 0, '6 拒答不给');
L.ok(f('导出', '导出库存', { rows: 5, text: '已导出 5 行 3 个' }).length === 0, '7 问句已命中导出词不给反向');
L.ok(f('研判', '为什么亏', { rows: 5, text: '亏 5 万 3 万' }).length === 0, '8 问句已命中研判词不给反向');
L.ok(f('查数', '库存多少', undefined).length === 0, '9 没给回答信息不给');
L.ok(f('查数').join() === '换成研判,换成导出', '10 旧签名不变');
L.done(__filename, { nogo: 1, rows: 1, text: 1 });
