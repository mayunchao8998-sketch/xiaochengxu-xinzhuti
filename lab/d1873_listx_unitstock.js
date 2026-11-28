// d1873 · E04 寄存余额／流水导出：按单位隔开
//   c1 贸易分公司业务丙：余额只有贸易、无集采；传 unit=集采分公司 越界——不出集采的数
//   c2 公司领导可选单位看集采；库管可导；客户／闻喜库被拒；物采被拒
//   c3 流水同理
// 用法：node lab/d1873_listx_unitstock.js     撤修：D1870_REVERT=1
const C = require("./d1870_common"); const { seed, sheet, ok, S } = C;
const ex = (k, x) => Object.assign({ type: "listx", kind: k }, x || {});

(async () => {
  let r;
  seed(); r = await sheet('e', ex('unit_bal'));
  ok('c1', !r.err && r.txt.indexOf('Φ16×9000') >= 0 && r.txt.indexOf('Φ20×9000') < 0, '丙余额：只有贸易' + (r.err ? '（' + r.err + '）' : ''));
  seed(); r = await sheet('e', ex('unit_bal', { unit: '集采分公司' }));
  ok('c1', r.txt.indexOf('Φ20×9000') < 0 && r.txt.indexOf('集采分公司') < 0 || !!r.err, '丙换单位=集采：不出集采数' + (r.err ? '（拒：' + r.err + '）' : ''));
  seed(); r = await sheet('e', ex('unit_flow', { unit: '集采分公司' }));
  ok('c3', (r.txt.indexOf('JC-B1') < 0) || !!r.err, '丙流水换单位=集采：不出 JC-B1' + (r.err ? '（拒：' + r.err + '）' : ''));
  seed(); r = await sheet('e', ex('unit_flow', { unit: '贸易分公司' }));
  ok('c3', !r.err && r.txt.indexOf('JC-A1') >= 0 && r.txt.indexOf('JC-B1') < 0, '丙流水：只有贸易');
  seed(); r = await sheet('b', ex('unit_bal', { unit: '集采分公司' }));
  ok('c2', !r.err && r.txt.indexOf('Φ20×9000') >= 0, '公司领导选集采：有数' + (r.err ? '（' + r.err + '）' : ''));
  // 问1082-04／问1085-02 新口径：库管账本白名单——单位为空的共用库管三家可导；单位在白名单外（如「公司领导」）的库管不给集采账
  seed(); r = await sheet('k', ex('unit_bal', { unit: '集采分公司' }));
  ok('c2', !!r.err && r.txt.indexOf('Φ20×9000') < 0, '白名单外单位（公司领导）的库管导集采账被拒：' + r.err);
  seed(); C.U.k2 = { _id: 'k2', _openid: 'o-k2', name: '库管共用', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '' }; S.users.push(Object.assign({}, C.U.k2));
  r = await sheet('k2', ex('unit_bal', { unit: '集采分公司' }));
  ok('c2', !r.err && r.txt.indexOf('Φ20×9000') >= 0, '库管可导（单位为空的共用库管）' + (r.err ? '（' + r.err + '）' : ''));
  for (const w of ['g', 'w', 'p']) for (const k of ['unit_bal', 'unit_flow']) { seed(); r = await sheet(w, ex(k)); ok('c2', !!r.err, w + ' 导 ' + k + ' 被拒：' + r.err); }
  C.done('d1873');
})();
