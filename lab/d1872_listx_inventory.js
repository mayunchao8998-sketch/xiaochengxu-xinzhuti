// d1872 · E04 库存导出：库管不出钱，领导有成本；列对得上
//   b1 库管：有规格／在库吨，无 3100／3200（采购价）无成本列头
//   b2 公司领导：有成本数 3100；b3 客户／闻喜库被拒；b4 未登录(无此人)被拒
// 用法：node lab/d1872_listx_inventory.js     撤修：D1870_REVERT=1
const C = require("./d1870_common"); const { seed, sheet, ok } = C;
const ex = (k, x) => Object.assign({ type: "listx", kind: k }, x || {});

(async () => {
  let r;
  seed(); r = await sheet('k', ex('inventory'));
  ok('b1', !r.err && r.txt.indexOf('Φ16×9000') >= 0 && r.txt.indexOf('3100') < 0 && r.txt.indexOf('3200') < 0 && r.txt.indexOf('成本') < 0, '库管库存：有规格、无钱列' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('b', ex('inventory'));
  // 问448：库存导出不再有成本均价列，只留在库成本：8 吨×3100＝24800、合计 50400
  ok('b2', !r.err && r.txt.indexOf('24800') >= 0 && r.txt.indexOf('50400') >= 0 && r.txt.indexOf('在库成本') >= 0 && r.txt.indexOf('均价') < 0, '公司领导库存：有在库成本 24800／合计 50400、没有均价列' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('p', ex('inventory'));
  ok('b2', !r.err && r.txt.indexOf('Φ25×9000') >= 0, '物采库存可导');
  for (const w of ['g', 'w']) { seed(); r = await sheet(w, ex('inventory')); ok('b3', !!r.err, w + ' 导库存被拒：' + r.err); }
  seed(); const ghost = await C.exFn.main(ex('inventory')).catch(e => ({ ok: false, msg: e.message }));
  C.as('o-nobody'); const r2 = await C.exFn.main(ex('inventory')).catch(e => ({ ok: false, msg: e.message }));
  ok('b4', !r2.ok, '无此账号导库存被拒：' + r2.msg);
  C.done('d1872');
})();
