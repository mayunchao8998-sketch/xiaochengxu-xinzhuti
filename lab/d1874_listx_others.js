// d1874 · E04 钢厂库存／毛利／授信／指导价／车辆
//   d1 钢厂库存：库管可导，客户／闻喜库被拒；d2 毛利：只业务经理，库管／物采／公司领导被拒
//   d3 授信：公司领导、业务经理（问736 只看）可导，库管／客户／闻喜库／物采被拒；d4 指导价：库管被拒，业务可导
//   d5 车辆：库管可导且无钱；客户／闻喜库被拒
// 用法：node lab/d1874_listx_others.js     撤修：D1870_REVERT=1
const C = require("./d1870_common"); const { seed, sheet, ok } = C;
const ex = (k, x) => Object.assign({ type: "listx", kind: k }, x || {});

(async () => {
  let r;
  seed(); r = await sheet('k', ex('mill')); ok('d1', !r.err && r.txt.indexOf('Φ16') >= 0, '库管导钢厂库存' + (r.err ? '（' + r.err + '）' : ''));
  for (const w of ['g', 'w']) { seed(); r = await sheet(w, ex('mill')); ok('d1', !!r.err, w + ' 导钢厂库存被拒：' + r.err); }
  seed(); r = await sheet('s', ex('profit')); ok('d2', !r.err, '业务经理导毛利' + (r.err ? '（' + r.err + '）' : ''));
  for (const w of ['k', 'p', 'g', 'w']) { seed(); r = await sheet(w, ex('profit')); ok('d2', !!r.err, w + ' 导毛利被拒：' + r.err); }
  seed(); r = await sheet('b', ex('climit')); ok('d3', !r.err, '公司领导导授信' + (r.err ? '（' + r.err + '）' : ''));
  // 2026-11-15 问1081-45（二类）：按问736（业务经理全部金额放开、额度只看，listx.js ROLES.climit 含 sales）重钉——业务经理可导授信，库管／客户／闻喜库／物采仍拒（更严一条：业务经理只看，不得出任何写入）
  seed(); const snapKey = () => { const o = {}; Object.keys(C.S).filter(k => Array.isArray(C.S[k])).sort().forEach(k => { o[k] = JSON.stringify(C.S[k]); }); return o; };
  const before = snapKey(); r = await sheet('s', ex('climit')); ok('d3', !r.err, '业务经理导授信（问736 只看额度）' + (r.err ? '（' + r.err + '）' : ''));
  const after = snapKey(), changed = Object.keys(after).filter(k => ['exports', 'switches', 'users'].indexOf(k) < 0).filter(k => (before[k] === undefined ? '[]' : before[k]) !== after[k]);
  ok('d3', changed.length === 0, '业务经理导授信后除导出留痕、开关、用户活跃外所有业务集合（含 cust_books／cust_pays 等授信集合）内容不变（只看，零写入）');
  for (const w of ['k', 'g', 'w', 'p']) { seed(); r = await sheet(w, ex('climit')); ok('d3', !!r.err, w + ' 导授信被拒：' + r.err); }
  seed(); r = await sheet('s', ex('prices')); ok('d4', !r.err && r.txt.indexOf('3901') >= 0, '业务导指导价' + (r.err ? '（' + r.err + '）' : ''));
  for (const w of ['k', 'g', 'w']) { seed(); r = await sheet(w, ex('prices')); ok('d4', !!r.err, w + ' 导指导价被拒：' + r.err); }
  seed(); r = await sheet('k', ex('vehicle', { truck: '晋A77660' })); ok('d5', !r.err && r.txt.indexOf('3456') < 0 && r.txt.indexOf('3122') < 0, '库管导车辆：不出钱' + (r.err ? '（' + r.err + '）' : ''));
  for (const w of ['g', 'w']) { seed(); r = await sheet(w, ex('vehicle', { truck: '晋A77660' })); ok('d5', !!r.err, w + ' 导车辆被拒：' + r.err); }
  seed(); r = await sheet('s', ex('vehicle', { truck: '晋B11220' })); ok('d5', r.txt.indexOf('4567') < 0 && r.txt.indexOf('TH-G2') < 0, '业务甲查乙的车：不出乙的单');
  C.done('d1874');
})();
