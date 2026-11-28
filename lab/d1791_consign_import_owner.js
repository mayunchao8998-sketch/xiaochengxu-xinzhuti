// d1791 · 2026-10-14 寄存货并进主流程 · 入库：导入建龙发货表时标明货源归属
// 覆盖：选寄存单位后入库单、到货通知单带归属；不选＝自营（不写归属字段）；越权单位拒；公司领导不能当寄存单位
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const row = (tk, truck) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const st = async (who, ev) => { as(who); return settle.main(ev); };
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    U('p', 'purchase', { name: '物采甲', orgUnit: '贸易分公司', unitStockSubmitUnits: ['集采分公司'] }),
    U('q', 'purchase', { name: '物采乙', orgUnit: '贸易分公司' }),
    U('l', 'purchase', { name: '物采丙', orgUnit: '贸易分公司', unitStockSubmitUnits: ['公司领导'] })
  ];
  S.orders = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
(async () => {
  console.log('\n【d1791】寄存货并进主流程：导入标货源');
  reset();
  let r = await st('o-p', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-1', '晋A1791')], stockOwner: '集采分公司' });
  ok(r && r.ok === true && r.created === 1, '1 授权的寄存单位：导入成功（' + (r && (r.msg || 'ok')) + '）');
  let o = (S.orders || []).find(x => x.ticketNo === 'FH-D1791-1');
  ok(o && o.stockOwner === '集采分公司', '2 入库单带货源归属 stockOwner＝集采分公司');
  ok(o && o.orgUnit === '集采分公司', '3 入库单 orgUnit＝寄存单位（按单位隔开）');
  ok(o && o.mode === 'in' && o.noticeNo && o.source === 'import', '4 其余照主流程：mode in、同批到货通知单号、source import');
  r = await st('o-p', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-2', '晋A1792')] });
  o = (S.orders || []).find(x => x.ticketNo === 'FH-D1791-2');
  ok(r && r.ok && o && !('stockOwner' in o) && !('orgUnit' in o), '5 不选货源＝自营：不写归属字段，老行为一字不变');
  r = await st('o-q', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-3', '晋A1793')], stockOwner: '集采分公司' });
  ok(r && r.ok === false && !(S.orders || []).some(x => x.ticketNo === 'FH-D1791-3'), '6 没授权的人替别的单位导：拒，库不动（' + (r && r.msg) + '）');
  r = await st('o-p', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-4', '晋A1794')], stockOwner: '山晋国际贸易（海南）有限公司' });
  ok(r && r.ok === false && !(S.orders || []).some(x => x.ticketNo === 'FH-D1791-4'), '7 授权范围外的单位（在册但没授权）：拒（' + (r && r.msg) + '）');
  r = await st('o-p', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-4B', '晋A1794B')], stockOwner: '天津分公司' });
  ok(r && r.ok === false && !(S.orders || []).some(x => x.ticketNo === 'FH-D1791-4B'), '7b 已作废单位（天津，问1085）：拒（' + (r && r.msg) + '）');
  r = await st('o-l', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-5', '晋A1795')], stockOwner: '公司领导' });
  ok(r && r.ok === false && !(S.orders || []).some(x => x.ticketNo === 'FH-D1791-5'), '8 「公司领导」不是寄存单位：拒');
  r = await st('o-p', { action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1791-6', '晋A1796')], stockOwner: '贸易分公司' });
  ok(r && r.ok === true, '9 本人所属单位自动在授权内');
  console.log(bad ? '\n❌ d1791 有 ' + bad + ' 处不对' : '\n✅ d1791 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
