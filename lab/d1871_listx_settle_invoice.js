// d1871 · E04 待结算／已结算／未开票／已开票 导出：沿用各页读口径与角色，不越范围
//   a1 业务甲导待结算：有 TH-G1、TH-G3，没有乙的 TH-G2；业务乙反之
//   a2 公司领导导待结算：甲乙都有；库管／客户／闻喜库被拒
//   a3 已结算：物采、公司领导可导且有 RK-G1；业务经理被拒
//   a4 未开票：业务甲有 TH-G3 无 TH-G1(已开票)无 TH-G2；已开票：业务甲有 FP-0001 且不含 TH-G2
//   a5 库管／客户／闻喜库 导未开票／已开票被拒
// 用法：node lab/d1871_listx_settle_invoice.js     撤修：D1870_REVERT=1
const C = require("./d1870_common"); const { seed, sheet, ok } = C;
const ex = (k, x) => Object.assign({ type: "listx", kind: k }, x || {});

(async () => {
  let r;
  seed(); r = await sheet('s', ex('settle_todo'));
  ok('a1', !r.err && r.txt.indexOf('TH-G1') >= 0 && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G2') < 0, '业务甲待结算：有自己的、无乙的' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('t', ex('settle_todo'));
  ok('a1', !r.err && r.txt.indexOf('TH-G2') >= 0 && r.txt.indexOf('TH-G1') < 0 && r.txt.indexOf('TH-G3') < 0, '业务乙待结算：只有乙的');
  seed(); r = await sheet('b', ex('settle_todo'));
  ok('a2', !r.err && r.txt.indexOf('TH-G1') >= 0 && r.txt.indexOf('TH-G2') >= 0, '公司领导待结算：甲乙都有');
  for (const w of ['k', 'g', 'w', 'p']) { seed(); r = await sheet(w, ex('settle_todo')); ok('a2', !!r.err, w + ' 导待结算被拒：' + r.err); }
  seed(); r = await sheet('p', ex('settle_done'));
  ok('a3', !r.err && r.txt.indexOf('RK-G1') >= 0, '物采导已结算：有 RK-G1' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('b', ex('settle_done'));
  ok('a3', !r.err && r.txt.indexOf('RK-G1') >= 0, '公司领导导已结算：有 RK-G1');
  for (const w of ['s', 'k', 'g', 'w']) { seed(); r = await sheet(w, ex('settle_done')); ok('a3', !!r.err, w + ' 导已结算被拒：' + r.err); }
  seed(); r = await sheet('s', ex('inv_todo'));
  ok('a4', !r.err && r.txt.indexOf('TH-G3') >= 0 && r.txt.indexOf('TH-G1') < 0 && r.txt.indexOf('TH-G2') < 0, '业务甲未开票：只有 TH-G3' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('s', ex('inv_done'));
  ok('a4', !r.err && r.txt.indexOf('FP-0001') >= 0 && r.txt.indexOf('TH-G2') < 0, '业务甲已开票：有 FP-0001、无乙的');
  seed(); r = await sheet('t', ex('inv_done'));
  ok('a4', !r.err && r.txt.indexOf('FP-0001') < 0, '业务乙已开票：看不到甲的发票');
  for (const k of ['inv_todo', 'inv_done']) for (const w of ['k', 'g', 'w']) { seed(); r = await sheet(w, ex(k)); ok('a5', !!r.err, w + ' 导 ' + k + ' 被拒：' + r.err); }
  C.done('d1871');
})();
