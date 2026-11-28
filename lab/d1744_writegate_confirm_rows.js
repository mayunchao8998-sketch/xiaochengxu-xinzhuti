// d1744（审核 10-11，隔离审查应修 2）：全停时库管确认带 rows（改实发吨数，属库存写）被拦，吨数和确认标记都不动；
//   不带 rows 的纯确认照常（现场事实，前端只发这一种）；不停时带 rows 照旧能改。
// 撤修再红：D1744_REVERT=1 在内存里去掉那一行闸（盘上不动），c1 必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D1744_REVERT === '1';
if (REVERT) {
  const hit = f => String(f).replace(/\\/g, '/').endsWith('cloudfunctions/api/index.js');
  const swap = t => { const a = "await entryPaused('keeperConfirmBill#rows')"; if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); } return t.replace(a, 'false'); };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); if (typeof f !== 'string' || !hit(f)) return s; const t = swap(String(s)); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { if (!hit(filename)) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module.Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
async function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }, { _id: 'u-k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '经理甲', role: 'sales', status: 'active', phoneVerified: true }, { _id: 'u-w', _openid: 'o-w', name: '库房甲', role: 'wenxi', status: 'active', phoneVerified: true }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884 }], totalWeight: 72.884, logs: [] }];
  ['plans', 'requests', 'oplogs', 'counters', 'customer_stock_jobs', 'customer_stock_ledger'].forEach(k => S[k] = []); S.switches = [];
  await call('o-s', { action: 'submitPlan', salesManager: '经理甲', customerName: '演练客户有限公司', projectName: '项目', address: '山西省运城市', planDate: '2026-09-22', trucks: [{ truckNo: '晋LA0446', driver: '司机甲', driverPhone: '13850000011', driverIdNo: '142522199001010011', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }] });
  const P = S.plans[0]; await call('o-b', { action: 'reviewPlan', id: P._id, pass: true });
  await call('o-k', { action: 'markPlanExported', id: P._id, truck: '晋LA0446', driver: '司机甲' });
  const O = S.orders.find(o => o.mode === 'out');
  await call('o-w', { action: 'uploadWenxiBill', id: O._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] });
  return O;
}
(async () => {
  let O = await seed(); const w0 = O.items[0].weight;
  ok('c0', O && w0 > 0 && O.wbConfirmed !== true, '夹具：出库单已传齐、未确认，实发 ' + w0 + ' 吨');
  S.switches = [{ _id: 'entry', paused: true }];
  let r = await call('o-k', { action: 'keeperConfirmBill', id: O._id, rows: [{ spec: 'Φ14×9000', weight: 11.111, pieces: 9 }] });
  ok('c1', r.ok === false && r.msg === '系统维护中，稍后再试' && O.items[0].weight === w0 && O.wbConfirmed !== true, '全停：带 rows 的确认被拦，吨数 ' + O.items[0].weight + '、未确认（回：' + (r.msg || JSON.stringify(r).slice(0, 60)) + '）');
  r = await call('o-k', { action: 'keeperConfirmBill', id: O._id });
  ok('c2', r.ok === true && O.wbConfirmed === true && O.items[0].weight === w0, '全停：不带 rows 的纯确认照常，吨数不变');
  O = await seed();
  r = await call('o-k', { action: 'keeperConfirmBill', id: O._id, rows: [{ spec: 'Φ14×9000', weight: 11.111, pieces: 9 }] });
  ok('c3', r.ok === true && O.items[0].weight === 11.111 && O.wbConfirmed === true, '不停：带 rows 照旧能改定实发（' + O.items[0].weight + ' 吨）');
  console.log(bad ? ('❌ d1744 ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('✅ d1744 全部通过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
