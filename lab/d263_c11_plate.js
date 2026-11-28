// d263 · C11 别家用过的车提醒库管、客户侧不出、常用车带出（演练断言-C2批 §六；清单-C5C9C10C11 审核定「只提醒不拦」；设计 09-24 草稿）
// 11-3、11-4 以 11-2 真有提醒为前提（没有提醒功能时不许空过）。2026-09-24 代码落地：提醒字段 plateNote（qCustStockDoc 内部版、库管 custStockList 卡片）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const KR = () => 'r' + Math.random().toString(16).slice(2).padEnd(16, '0') + Math.random().toString(16).slice(2).padEnd(16, '0');
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('gA', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gB', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  // 车 晋测·A0003 上一次是测试乙拉的；车 晋测·A0004 上一次是测试甲自己
  S.customer_stock_jobs = [
    { _id: 'old1', code: 'KH-OLD-1', customerOpenid: 'o-gB', companyKey: B, company: B, direction: 'in', status: 'completed', date: today, truck: '晋测·A0003', driver: '乙司机', driverPhone: '10000000003', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }], wenxiBills: [], logs: [] },
    { _id: 'old2', code: 'KH-OLD-2', customerOpenid: 'o-gA', companyKey: A, company: A, direction: 'in', status: 'completed', date: today, truck: '晋测·A0004', driver: '甲司机', driverPhone: '10000000004', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }], wenxiBills: [], logs: [] }];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-gA', direction: 'in', spec: 'Φ20×12', pieces: 100, weight: 40 }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const sub = truck => api.main({ action: 'submitCustStock', reqId: KR(), direction: 'out', truck: truck, driver: '司机', driverPhone: '10000000009', rows: [{ spec: 'Φ20×12', pieces: 5, weight: 2 }] });
(async () => {
  console.log('\n【d263】C11 车辆提醒');
  seed();
  as('o-gA'); let r = await sub('晋测·A0003');
  ok(r.ok, '11-1 测试甲用测试乙上次用过的车提出库：成功（只提醒不拦）（' + (r.msg || 'ok') + '）');
  const id = r.ok && (r.data.id || r.data._id);
  as('o-k'); let d = await api.main({ action: 'qCustStockDoc', id: id });
  const note = JSON.stringify((d.ok && d.data && d.data.job && d.data.job.plateNote) || '');
  // 2026-10-04 A28（任务书定稿甲二 5、_other 车牌行）：提醒只出单号、状态、数量，不出别家公司名
  const hasNote = /这辆车上一单 KH-OLD-1 已完成 4 吨 10 件/.test(note) && !/山西测试乙路桥/.test(JSON.stringify(d.data || {}));
  ok(hasNote, '11-2 库管看得到提醒「这辆车上一单 KH-OLD-1 已完成 4 吨 10 件」、回包里没有别家公司名（plateNote）（现在：' + note + '）');
  as('o-gA'); d = await api.main({ action: 'qCustStockDoc', id: id });
  ok(hasNote && d.ok && !JSON.stringify(d.data).match(/plateNote|山西测试乙路桥/), '11-3 客户侧不出提醒、不出别家名字');
  seed(); as('o-gA'); r = await sub('晋测·A0004');
  const id2 = r.ok && (r.data.id || r.data._id);
  as('o-k'); d = await api.main({ action: 'qCustStockDoc', id: id2 });
  ok(hasNote && r.ok && !(d.data && d.data.job && d.data.job.plateNote), '11-4 车上次就是自己的：没有提醒');

  // 列表卡片（C2 批 1-2：库管 custStockList 卡片同一行提醒；客户列表不带）
  seed(); as('o-gA'); r = await sub('晋测·A0003'); const id3 = r.ok && (r.data.id || r.data._id);
  as('o-k'); let l = await api.main({ action: 'custStockList' });
  const card = ((l.data && l.data.jobs) || []).find(j => j._id === id3) || {};
  ok(/这辆车上一单 KH-OLD-1/.test(card.plateNote || '') && !/山西测试乙路桥/.test(card.plateNote || ''), '11-2 库管列表卡片：同一行提醒（只单号、状态、数量）');   // A28
  as('o-gA'); l = await api.main({ action: 'custStockList' });
  ok(l.ok && !/plateNote|山西测试乙路桥/.test(JSON.stringify(l.data)), '11-3 客户列表：不带提醒、不出别家名字');

  console.log('\n常用车带出（qTruckHint）');
  seed(); as('o-gA'); let h = await api.main({ action: 'qTruckHint', truck: '晋测·A0004' });
  ok(h.ok && h.data && h.data.driver === '甲司机' && !/10000000004/.test(JSON.stringify(h.data)), '11-5 本公司用过的车带出司机，电话打码、不给全号（phoneFill 空）');
  as('o-gA'); h = await api.main({ action: 'qTruckHint', truck: '晋测·A0003' });
  ok(h.ok && !(h.data && h.data.driver), '越权 11-c 别家常用车：不带出别家的司机');

  // 2026-09-24 C11 前端：库管卡片、详情里琥珀一行（服务端给了才出）
  {
    const fs3 = require('fs'), p3 = require('path'), MP3 = p3.join(__dirname, '..', 'miniprogram');
    const W2 = fs3.readFileSync(p3.join(MP3, 'pages/detail/index.wxml'), 'utf8');
    const J2 = fs3.readFileSync(p3.join(MP3, 'pages/detail/index.js'), 'utf8');
    ok(/plateNote: j\.plateNote \|\| ''/.test(J2) && /wx:if="\{\{cs\.plateNote\}\}">\{\{cs\.plateNote\}\}/.test(W2), '11-2 前端：详情客户存货车辆那块出 plateNote（确认按钮照亮，只提醒不拦）');
  }

  console.log(bad ? '\n❌ d263 有 ' + bad + ' 处不对' : '\n✅ d263 全部通过');
  process.exit(bad ? 1 : 0);
})();
