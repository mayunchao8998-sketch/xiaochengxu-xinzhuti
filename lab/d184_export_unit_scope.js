// d184 · 2026-09-23 返修 I 顺带：export 云函数各导出按单位 / 按公司过一遍（审核：审查员没覆盖 export）
// 批量提货申请单（pickup）、装订清单（binder）原来不分单位：分公司 / 科室领导能导全部单位的单（客户、售价都在上面）。
// 现在只导本单位的；公司领导（顶层单位 / 没填单位）、库管照旧导全公司。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const exp = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const text = (r) => {
  const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  // 问1004-10：全公司视角按账一家一页（自营／本部／集采各一页），所以读全部页签；范围领导的排除断言也跟着读全部页，只会更严
  return wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }).map(x => x.join('|')).join('\n')).join('\n');
};

(async () => {
  console.log('\n【d184】export 按单位');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
  ];
  const mk = (id, code, truck, unit, party, owner) => ({ _id: id, code: code, mode: 'out', date: '2026-09-10', createTime: new Date(), truck: truck, party: party, customerName: party,
    orgUnit: unit, stockOwner: owner, voided: false, items: [{ spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3300, truck: truck }],
    wenxiBills: [{ truck: truck, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }], logs: [] });
  S.orders = [mk('oT', 'SJTH-T1', '晋T0001', '贸易分公司', '贸易客户甲'), mk('oE', 'SJTH-E1', '晋E0002', '集采分公司', '集采客户乙', '集采分公司'),
              mk('oN', 'SJTH-N1', '晋N0003', '物资贸易总部', '公司客户丙', '物资贸易总部')];
  S.prices = []; S.exports = [];
  // 夹具（问1085 撤销电商／天津后）：现行单位只有 物资贸易总部（本部）、贸易分公司、集采分公司。贸易分公司领导按「贸易两账」只看 贸易自营＋本部，集采寄存单是越界对照；
  // 贸易库管同口径（问1018 库管矩阵：不看集采寄存）；要看「全公司三车」的只有运维、公司领导（一家一页）。
  const R = { start: '2026-09-01', end: '2026-09-30' };

  // ① 批量提货申请单
  as('o-bT');
  let r = await exp.main(Object.assign({ type: 'pickup' }, R)), t = r.ok ? text(r) : '';
  ok(r.ok && /晋T0001/.test(t) && !/晋E0002|集采客户乙/.test(t), '贸易领导批量导提货申请单：有贸易自营的车和客户，没有集采分公司的');
  as('o-k'); r = await exp.main(Object.assign({ type: 'pickup' }, R)); t = r.ok ? text(r) : '';
  ok(r.ok && /晋T0001/.test(t) && /晋N0003/.test(t) && !/晋E0002|集采客户乙/.test(t), '贸易库管批量导：贸易＋本部两车，没有集采寄存（问1018）');
  for (const who of ['o-b', 'o-a']) {
    as(who); r = await exp.main(Object.assign({ type: 'pickup' }, R)); t = r.ok ? text(r) : '';
    ok(r.ok && /晋T0001/.test(t) && /晋E0002/.test(t) && /晋N0003/.test(t), who + ' 批量导：全公司三车都在');
  }
  S.users.push({ _id: 'bX', _openid: 'o-bX', name: '空单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '晋城分公司' });
  as('o-bX'); r = await exp.main(Object.assign({ type: 'pickup' }, R));
  ok(!r.ok && /没有要发的提货单/.test(r.msg || ''), '本单位区间里没单 → 不出空表（不会漏出别单位的）：' + r.msg);

  // ② 装订清单
  as('o-bT'); r = await exp.main({ type: 'binder', ym: '2026-09' }); t = r.ok ? text(r) : '';
  ok(r.ok && /SJTH-T1/.test(t) && !/SJTH-E1/.test(t), '贸易领导装订清单：列贸易自营的单，没有集采分公司的');
  as('o-k'); r = await exp.main({ type: 'binder', ym: '2026-09' }); t = r.ok ? text(r) : '';
  ok(r.ok && /SJTH-T1/.test(t) && /SJTH-N1/.test(t) && !/SJTH-E1/.test(t), '贸易库管装订清单：贸易＋本部，没有集采寄存');
  as('o-a'); r = await exp.main({ type: 'binder', ym: '2026-09' }); t = r.ok ? text(r) : '';
  ok(r.ok && /SJTH-T1/.test(t) && /SJTH-E1/.test(t) && /SJTH-N1/.test(t), '运维装订清单：全公司');
  as('o-bX'); r = await exp.main({ type: 'binder', ym: '2026-09' });
  ok(!r.ok, '本单位没单 → 拒，不给别单位的：' + r.msg);

  // ③ 逐单：别单位的单分公司领导导不了（原有闸，一并钉住）
  as('o-bT'); r = await exp.main({ type: 'outbill', orderId: 'oE' });
  ok(!r.ok, '贸易领导逐单导集采分公司的提货申请单 → 拒：' + r.msg);

  console.log(bad ? '\n❌ d184 有 ' + bad + ' 处不对' : '\n✅ d184 全过');
  process.exit(bad ? 1 : 0);
})();
