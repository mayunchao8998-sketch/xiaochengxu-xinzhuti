// d356 · 2026-09-27 代码：第 83 条 §五 8 多车出库单司机、电话、证件号不串车（审核 5ev / 5ew，上线前必修）
// export pickupRowsOf 原来 it.driver || order.driver：多车单某车行上没填，就印成单头（别车）的。
// 改：多车单（行上车号去重 >1，或单头「等 N 车」）三项只取本车行上的，没有留空；单车老单照旧回退单头（历史导出一个字不变）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const ex = load('cloudfunctions/export/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const rowsOf = r => {
  const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }).map(x => x.join('|'));
};
// 测试样本：司机名、电话、证件号都是编的（不是真号）
const D1 = { driver: '测司机甲', driverPhone: '10000000011', driverIdNo: '000000199001010011' };
const it = (truck, x) => Object.assign({ spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3300, truck: truck }, x || {});
const order = (id, truck, items, head) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', date: '2026-09-27', createTime: new Date(), truck: truck, party: '测试客户甲', customerName: '测试客户甲',
  voided: false, items: items, logs: [] }, head || {});
const has = (line, v) => line.indexOf(v) >= 0 || line.indexOf(v.slice(-4)) >= 0;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }, { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }];
  S.orders = [
    order('M2', '晋测T0001 等 2 车', [it('晋测T0001', D1), it('晋测T0002')], D1),   // 车 2 行上三项都没有，单头是车 1 的
    order('M2b', '晋测T0001', [it('晋测T0001', D1), it('晋测T0002', { driver: '测司机乙' })], D1),   // 单头车号没写「等」，行上车号两辆；车 2 只填了司机
    order('MH', '晋测T0005 等 2 车', [it(''), it('')], D1),   // 行上没车号、单头「等 2 车」
    order('S1', '晋测T0003', [it(''), it('')], D1),   // 单车老单：行上没有、单头有
    order('S2', '晋测T0004', [it('晋测T0004'), it('晋测T0004')], D1)   // 单车、行上车号相同（去重后 1 辆）
  ];
  S.prices = []; S.exports = [];
}
(async () => {
  console.log('\n【d356】83 多车出库单司机、电话、证件号不串车');
  for (const who of ['o-k', 'o-a']) {
    seed();
    as(who);
    let r = await ex.main({ type: 'outbill', orderId: 'M2' });
    let L = r.ok ? rowsOf(r) : [];
    const l1 = L.find(x => x.indexOf('晋测T0001') >= 0) || '', l2 = L.find(x => x.indexOf('晋测T0002') >= 0) || '';
    ok(r.ok && l1 && has(l1, D1.driver) && has(l1, D1.driverPhone), '（前提 ' + who + '）两车单导得出，车 1 行印着车 1 的司机、电话（' + (r.msg || 'ok') + '）');
    ok(l2 && !has(l2, D1.driver) && !has(l2, D1.driverPhone) && !has(l2, D1.driverIdNo), '★ PK-1 ' + who + '：车 2 行上三项没有 → 三格空，不印单头（车 1）的司机 / 电话 / 证件号（' + l2.slice(0, 80) + '）');
    r = await ex.main({ type: 'outbill', orderId: 'M2b' });
    L = r.ok ? rowsOf(r) : [];
    const m2 = L.find(x => x.indexOf('晋测T0002') >= 0) || '';
    ok(r.ok && m2 && m2.indexOf('测司机乙') >= 0 && !has(m2, D1.driverPhone) && !has(m2, D1.driverIdNo), 'PK-2 ' + who + '：单头没写「等」、行上两辆车也算多车：车 2 只印自己的司机，电话、证件号空');
    r = await ex.main({ type: 'outbill', orderId: 'MH' });
    L = r.ok ? rowsOf(r) : [];
    ok(r.ok && !L.some(x => has(x, D1.driverPhone) || x.indexOf(D1.driver) >= 0), 'PK-3 ' + who + '：单头「等 2 车」、行上没车号：三项一律不回退单头');
    r = await ex.main({ type: 'outbill', orderId: 'S1' });
    L = r.ok ? rowsOf(r) : [];
    const s1 = L.filter(x => x.indexOf('晋测T0003') >= 0);
    ok(r.ok && s1.length === 2 && s1.every(x => x.indexOf(D1.driver) >= 0 && has(x, D1.driverPhone)), '★ PK-4 ' + who + '：单车老单（行上没有、单头有）照旧回退单头，两行都印');
    r = await ex.main({ type: 'outbill', orderId: 'S2' });
    L = r.ok ? rowsOf(r) : [];
    const s2 = L.filter(x => x.indexOf('晋测T0004') >= 0);
    ok(r.ok && s2.length === 2 && s2.every(x => x.indexOf(D1.driver) >= 0), 'PK-5 ' + who + '：行上车号相同（去重 1 辆）仍算单车，照旧回退单头');
  }
  console.log(bad ? '❌ d356 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d356 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
