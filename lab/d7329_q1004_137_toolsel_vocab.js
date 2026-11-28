// d7329 问1004-137 选工具层：错字表补「行清／毛里／在图／出货便」，出货变了入出货异动词表；工具描述写明用途。
// 反证：撤掉错字表条目、撤掉出货变了词、撤掉描述里的用途句，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  typo: ['cloudfunctions/ai/toolsel.js', "'行清': '行情', '毛里': '毛利', '出货便': '出货变', '在图': '在途', ", ""],
  ship: ['cloudfunctions/ai/toolsel.js', "出货.{0,3}变了|", ""],
  desc: ['cloudfunctions/ai/assistant.js', "外网参考价、太原行情，非指导价", "外网参考行情，不是指导价"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TS = require('../cloudfunctions/ai/toolsel.js');
const tools = Object.keys(A.TOOLS).map(n => Object.assign({ name: n }, A.TOOLS[n]));
const has = (q, n, role) => TS.create(role || 'boss', tools, q, [], {}).vis.has(n);
[['太原市场行清怎么样', 'getMarketRef'], ['Φ18×9000和Φ20×12000的毛里比一下', 'getMarginCompare'], ['在图计划卡在哪一步', 'getPlanProgress'], ['哪个规格出货便了', 'getShipShift'], ['哪个规格出货变了', 'getShipShift']]
  .forEach(([q, n], i) => L.ok(has(q, n), (i + 1) + '「' + q + '」首轮展开 ' + n));
const D = k => A.TOOLS[k].description;
L.ok(/外网参考价/.test(D('getMarketRef')) && /太原行情/.test(D('getMarketRef')), '6 getMarketRef 描述写明外网参考价、太原市场行情');
L.ok(/我名下/.test(D('getMySales')) && /非我的/.test(D('getSales')), '7 getMySales／getSales 描述划清「我」');
L.ok(/卖了多少吨/.test(D('getMyProfit')) && !/吨数/.test(D('getMySales')), '8 getMyProfit 描述写明我名下卖了多少吨，getMySales 不抢吨数');
L.ok(/谁高/.test(D('getMarginCompare')), '9 getMarginCompare 描述含哪个毛利高');
L.ok(TS.CAP === 3000, '10 CAP 不变');
L.done(__filename, { typo: 1, ship: 1, desc: 1 });
