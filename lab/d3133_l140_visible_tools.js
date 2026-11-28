// d3133 · 问088 L140：按岗位只给模型可见工具——权限外的工具不进模型可见清单（展开说明、目录、点名展开都不行）。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  catalog_all: ['cloudfunctions/ai/toolsel.js', 'const names = all.map(t => t.name);', 'const names = Object.keys(CATALOG);'],
  expand_any: ['cloudfunctions/ai/toolsel.js', 'const expand = name => { if (!by[name] || vis.has(name)) return false;', 'const expand = name => { if (vis.has(name)) return false;'],
  runtool_gate: ['cloudfunctions/ai/index.js', 'if (allowed.indexOf(name) < 0) {', 'if (false) {']
});
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js'), TSL = require('../cloudfunctions/ai/toolsel.js');
const roles = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'];
const qs = ['保本价多少', '采购价进价多少', '毛利和利润', '额度够不够', '欠款应收', '建龙厂库存', '导出台账文件', '看看库存', '价格走势涨跌', '客户全貌'];
const namesIn = (t, text) => Object.keys(TSL.CATALOG).filter(n => new RegExp('(^|\\n)' + n + '：').test(text));
let leak = [], badExpand = [], total = 0;
roles.forEach(r => {
  const own = asst.toolsFor(r).map(t => t.name);
  qs.forEach(q => {
    const ts = TSL.create(r, asst.toolsFor(r), q, []);
    const v = ts.view(); total++;
    v.forEach(t => { if (own.indexOf(t.name) < 0) leak.push(r + ':' + t.name); });
    namesIn(TSL.CATALOG, v.index || '').forEach(n => { if (own.indexOf(n) < 0) leak.push(r + ':目录:' + n); });
    Object.keys(TSL.CATALOG).filter(n => own.indexOf(n) < 0).forEach(n => { if (ts.expand(n) || ts.vis.has(n)) badExpand.push(r + ':' + n); });
  });
});
L.ok(total === roles.length * qs.length && leak.length === 0, '1 六个岗位×十类问法：展开说明和目录里没有一个权限外的工具（' + leak.slice(0, 3).join('、') + '）');
L.ok(badExpand.length === 0, '2 模型调权限外工具名，补展开也补不进（' + badExpand.slice(0, 3).join('、') + '）');
const g = asst.toolsFor('guest').map(t => t.name);
L.ok(['getPurchasePrice', 'getBreakevenFifo', 'getCredit', 'getMargin', 'getMillStock'].every(n => g.indexOf(n) < 0), '3 客户的工具表里没有进价、保本、额度、毛利、厂库');
const src = L.src('cloudfunctions/ai/index.js');
L.ok(/if \(allowed\.indexOf\(name\) < 0\) \{ outs\.push\(\{ tool: name, denied: true \}\)/.test(src), '4 runTool 对权限外工具仍照旧拒（纵深）');
L.done(__filename, { catalog_all: 1, expand_any: 1, runtool_gate: 1 });
