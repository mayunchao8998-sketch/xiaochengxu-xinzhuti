// d1878 · E04 复审(3) listx 导出文件名「厂边库-<表名>-<日期>.xlsx」；其他 type 命名不变（流水仍是「闻喜库-出入库流水表-…」）
// 用法：node lab/d1878_listx_filename.js     撤修：D1870_REVERT=1
const C = require('./d1870_common'); const { seed, sheet, ok } = C;
(async () => {
  let r;
  const cases = [['b', 'inventory', '库存'], ['s', 'settle_todo', '待结算'], ['s', 'inv_todo', '未开票'], ['b', 'climit', '授信额度'], ['k', 'vehicle', '车辆', { truck: '晋A77660' }]];
  for (const c of cases) {
    seed(); r = await sheet(c[0], Object.assign({ type: 'listx', kind: c[1] }, c[3] || {}));
    ok('h1', !r.err && /^厂边库-/.test(r.name || '') && r.name.indexOf('闻喜库') < 0 && r.name.indexOf(c[2]) > 0 && /-\d{8}\.xlsx$/.test(r.name), c[1] + ' 文件名：' + r.name + (r.err ? '（' + r.err + '）' : ''));
  }
  seed(); r = await sheet('b', { type: 'flow', start: C.sh(-30), end: C.today });
  ok('h2', !r.err && /^闻喜库-出入库流水表-/.test(r.name), '流水文件名不变：' + r.name);
  C.done('d1878');
})();
