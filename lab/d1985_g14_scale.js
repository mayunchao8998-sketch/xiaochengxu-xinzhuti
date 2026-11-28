// d1985 · 2026-10-16 G14 磅差：开销售结算单（issueSaleBill）留「出库吨数／结算吨数／均价」事实；计划详情对领导按当前门槛出提醒条
// 预览样例：出库 30.00／结算 29.40／磅差 0.60／少收 546（单价 910）；默认门槛 0.5%，磅差占比 2% 触发。
// 1 开单后 order.scaleDiff 落库；2 公司领导读计划详情得条（四格、出处、门槛）；3 磅差在门槛内不出；4 业务经理／库管读不到（计划详情无条，订单读口无 scaleDiff）；
// 5 分公司领导看别单位的不出、本单位出条但「少收」暂不可用；6 门槛调高（配置）后条消失；7 详情页挂了 remind-strip。

const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '仓储物流分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '贸易分公司', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
};
const BASE = () => [IN('A', 'A', ago(30), 80, 800)];
const fs = require('fs');
const od = id => S.orders.find(o => o._id === id);
const OUTP = (id, w, x) => OUT(id, Object.assign({ totalWeight: w, totalSale: w * 910, planId: 'PL-' + id, items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: 910, saleAmount: w * 910 }] }, x || {}));
const PLAN = (id, x) => Object.assign({ _id: 'PL-' + id, schemeCode: 'FA-' + id, status: 'done', orderId: id, orderIds: [id], _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '贸易分公司', customerName: '演练客户', planDate: TODAY, delivery: 'self', payMode: 'prepaid', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 4, weight: 30, quotePrice: 910 }], totalWeight: 30, logs: [], createTime: new Date() }, x || {});
const rm = async (who, id) => { const r = await call(who, { action: 'qPlanDoc', id: 'PL-' + id }); return r.ok ? ((r.data.plan || {}).scaleRemind || []) : null; };
// 5b 10-31 审核按资金口径裁（d1985）：集采分公司领导＝本单位出条但不带少收金额；建投物贸本部领导＝照现状出条、少收暂不可用；贸易分公司领导＝同公司领导（少收 546）；别单位照旧不出
async function unitLeaders() {
  const UN = [['集采分公司', 'o-bj', true, '暂不可用'], ['物资贸易总部', 'o-bb', true, '暂不可用'], ['贸易分公司', 'o-bm', false, '546']];
  for (const [un, oid, consign, want] of UN) {
    const x = consign ? { orgUnit: un, stockOwner: un } : { orgUnit: un };
    seed(BASE().concat([OUTP('Q', 30, x)]), [PLAN('Q', x)]);
    od('Q').scaleDiff = { outT: 30, setT: 29.4, price: 910 };
    // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本条测的是「同公司领导」全看，夹具补 bookAll:true
    S.users.push(Object.assign({ _id: 'u' + oid, _openid: oid, name: un + '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: un }, un === '贸易分公司' ? { bookAll: true } : {}));
    const a = await rm(oid, 'Q'), d = await call(oid, { action: 'qOrderDoc', id: 'Q' }), t = d.ok ? d.data.scaleRemind : null;
    const c3 = x => x && x[0] && x[0].cells && x[0].cells[3] && x[0].cells[3].n;
    ok(a && a.length === 1 && c3(a) === want && t && t.length === 1 && c3(t) === want, '5b ' + un + '领导：计划详情、出库单都出条，少收＝' + want + '（实得 ' + c3(a) + '／' + c3(t) + '）');
    const dump = JSON.stringify(a) + JSON.stringify(t);
    if (consign) ok(!/546|910|29\.40.*金额/.test(JSON.stringify((a[0] || {}).cells.slice(3))) && !dump.includes('"546"') && !dump.includes('910'), '5c ' + un + '领导回包里没有少收金额、单价');
    else ok(dump.includes('546'), '5c ' + un + '领导同公司领导：少收金额照出');
    // 别单位的领导读这张单：不出
    S.users.push({ _id: 'z' + oid, _openid: 'z' + oid, name: '别单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: un === '集采分公司' ? '物资贸易总部' : '集采分公司' });
    if (consign) { const a2 = await rm('z' + oid, 'Q'), d2 = await call('z' + oid, { action: 'qOrderDoc', id: 'Q' }); ok((!a2 || a2.length === 0) && !(d2.ok && d2.data.scaleRemind && d2.data.scaleRemind.length), '5d ' + un + '这张单：另一家寄存单位的领导读不到条'); }
  }
  // 反证：把「单位领导单价归零」改成带钱，集采判定必须红
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const n0 = (src.match(/un \? 0 : (?:sd|o\.scaleDiff)\.price/g) || []).length;
  ok(n0 === 3, '5e 三处出条（计划详情、出库单详情、扫描）单位领导的单价都归零（' + n0 + ' 处）');
  const mut = src.replace(/un \? 0 : (sd|o\.scaleDiff)\.price/g, '$1.price');
  ok(mut !== src && (mut.match(/un \? 0 : (?:sd|o\.scaleDiff)\.price/g) || []).length === 0, '5f 反证：去掉归零（带了钱）后，5e 的数法为 0 处＝判红');
}
(async () => {
  console.log('\n【d1985】G14 磅差');
  seed(BASE().concat([OUTP('Q', 30)]), [PLAN('Q')]);
  let r = await call('o-s', { action: 'issueSaleBill', id: 'Q', rows: [{ spec: SPEC, weight: 29.4, price: 910 }] });
  const sd = od('Q').scaleDiff;
  ok(r.ok && sd && sd.outT === 30 && sd.setT === 29.4 && sd.price === 910, '1 开单后落事实：出库 30／结算 29.4／均价 910（实得 ' + JSON.stringify(sd) + '，' + (r.msg || 'ok') + '）');
  let a = await rm('o-b', 'Q'), g = a && a[0];
  // 问1166 旧：g.cells.map(c => c.l + c.n).join() === '出库30.00,结算29.40,磅差0.60,少收546'（格标签 磅差／少收 已改为 少收吨／少收额）
  ok(g && g.cells.map(c => c.l + c.n).join() === '出库30.00,结算29.40,少收吨0.60,少收额546' && !/磅差|待核|‰/.test(JSON.stringify(g)) && g.title === '结算吨位比出库少，超出门槛' && g.label === '出库单 CK-Q 对照结算单' && g.th === 0.5, '2 公司领导读计划详情：四格 30.00／29.40／0.60／546、出处、门槛 0.5（实得 ' + JSON.stringify(g && [g.title, g.cells.map(c => c.l + c.n), g.label, g.th]) + '）');
  a = await rm('o-a', 'Q'); ok(a && a.length === 1, '2b 运维同样看得到');
  seed(BASE().concat([OUTP('Q', 30)]), [PLAN('Q')]);
  await call('o-s', { action: 'issueSaleBill', id: 'Q', rows: [{ spec: SPEC, weight: 29.9, price: 910 }] });
  a = await rm('o-b', 'Q'); ok(a && a.length === 0 && od('Q').scaleDiff && od('Q').scaleDiff.setT === 29.9, '3 磅差 0.33%（低于门槛 0.5%）不出条，事实照留');
  seed(BASE().concat([OUTP('Q', 30)]), [PLAN('Q')]);
  await call('o-s', { action: 'issueSaleBill', id: 'Q', rows: [{ spec: SPEC, weight: 29.4, price: 910 }] });
  a = await rm('o-s', 'Q'); ok(!a || a.length === 0, '4 业务经理读计划详情：没有磅差条');
  a = await rm('o-k', 'Q'); ok(!a || a.length === 0, '4b 库管：没有');
  as('o-s'); const q1 = await api.main({ action: 'qOrders' }); ok(!JSON.stringify(q1).includes('scaleDiff'), '4c 业务经理订单读口里没有 scaleDiff 字段');
  as('o-b'); const q2 = await api.main({ action: 'qOrders' }); ok(JSON.stringify(q2).includes('scaleDiff'), '4d 公司领导订单读口原样（有）');
  a = await rm('o-be', 'Q'); ok(!a || a.length === 0, '5 别单位领导读别单位的计划：不出条（实得 ' + JSON.stringify(a) + '）');
  await unitLeaders();   // 5b
  S.aiconfig = [{ _id: 'CONFIG', remind: { g14_scaleLoss: 5 } }];
  a = await rm('o-b', 'Q'); ok(a && a.length === 0, '6 领导把磅差门槛调到 5% 后条消失（门槛走配置，读时判）');
  { // 8 落点：出库单详情「销售结算」那一块（qOrderDoc 返回 scaleRemind；页面没有独立的结算审批卡，见交回）
    seed(BASE().concat([OUTP('Q', 30)]), [PLAN('Q')]);
    await call('o-s', { action: 'issueSaleBill', id: 'Q', rows: [{ spec: SPEC, weight: 29.4, price: 910 }] });
    const doc = async who => { const x = await call(who, { action: 'qOrderDoc', id: 'Q' }); return x.ok ? x.data.scaleRemind : null; };
    let t = await doc('o-b'), g8 = t && t[0];
    // 问1166 旧：g8.cells.map(c => c.l + c.n).join() === '出库30.00,结算29.40,磅差0.60,少收546'
    ok(g8 && g8.cells.map(c => c.l + c.n).join() === '出库30.00,结算29.40,少收吨0.60,少收额546' && !/磅差|待核|‰/.test(JSON.stringify(g8)) && g8.label === '出库单 CK-Q 对照结算单', '8 公司领导读出库单：四格、出处带单号（实得 ' + JSON.stringify(g8 && [g8.cells.map(c => c.l + c.n), g8.label]) + '）');
    t = await doc('o-a'); ok(t && t.length === 1, '8b 运维同样看得到');
    t = await doc('o-s'); ok(t && t.length === 0, '8c 业务经理读出库单：空，没有磅差条');
    t = await doc('o-k'); ok(!t || t.length === 0, '8d 库管：没有');
    t = await doc('o-be'); ok(!t, '8f 别的单位领导：整张单拒读，没有内容');
    const w2 = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8').split('\n');
    const iM = w2.findIndex(l => /class="dfold" bindtap="toggleAll"/.test(l)), iS = w2.findIndex(l => /<remind-strip[^>]*items="\{\{scaleRemind\}\}"/.test(l)), iV = w2.findIndex(l => /<block wx:if="\{\{dtAll\}\}">/.test(l));
    ok(iM > 0 && iS === iM - 1 && iV > iM && /scaleRemind:\s*Array\.isArray\(res\.scaleRemind\)/.test(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8')), '8g 页面：磅差条在首屏最后一块、紧贴「更多」之前（不用展开就看得见），脚本接了 res.scaleRemind'); }
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(/<remind-strip[^>]*plan\.scaleRemind/.test(wx), '7 计划详情页挂了磅差提醒条');
  ok(/scaleRemind:\s*Array\.isArray\(p\.scaleRemind\)/.test(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8')), '7b 详情页脚本把服务端的 scaleRemind 接进 plan 数据（原来只在 wxml 里引用、脚本没传，条永远不出）');
  console.log(bad ? ('\n❌ d1985 有 ' + bad + ' 处不对') : '\n✅ d1985 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
