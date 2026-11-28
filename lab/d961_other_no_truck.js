// d961 · A28 续：_other 车牌行去掉车牌（任务书定稿 10-03 甲二「_other 车牌行：去掉车牌，只留授权单号、状态和数量摘要」）
// 分公司领导拿到的别单位出库 / 直发单（_other）：单头、逐行都没有 truck；本单位的单、公司领导照旧带车牌；吨、件、状态照给。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
// 2026-10-05 终版合并期望值改（种子日期过时，不是为变绿）：wg 58bcd6f 月初设防（ucMonthAsOf）——每月 1～7 日分公司领导只看到上月底及以前的别单位单，
//   原种子单日期写死今天，月初那 7 天别单位的单整张不下发，d961-1/2/4 拿不到 _other 行。单据日期改为上月 1 日（任何一天都在可见范围内），判据不变。
const DAY = (() => { const d = new Date(Date.now() + 8 * 3600000); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); })();
const E = 'FAKE_电商分公司', TJ = 'FAKE_天津分公司';
const PE = 'FAKE晋AE001', PJ = 'FAKE晋AJ001', PJ2 = 'FAKE晋AJ002', PD = 'FAKE晋AD001';
const hasTruck = o => Object.prototype.hasOwnProperty.call(o, 'truck') || (o.items || []).some(it => Object.prototype.hasOwnProperty.call(it, 'truck'));

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '人T', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '人E', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sE', _openid: 'o-sE', name: '人sE', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '人sJ', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ }];
  const od = (id, mode, unit, sales, truck, items) => ({ _id: id, code: 'FAKE-' + id, mode: mode, voided: false, date: DAY, party: unit + '客户', truck: truck,
    salesOpenid: sales, orgUnit: unit, payStatus: 'unpaid', totalSale: 40000, totalWeight: 10, totalPieces: 4, exported: true, wxStatus: 'done', createTime: new Date(),
    items: items || [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 4000, saleAmount: 40000, truck: truck }] });
  S.orders = [
    od('oE', 'out', E, 'o-sE', PE),
    od('oJ', 'out', TJ, 'o-sJ', PJ + '、' + PJ2, [{ spec: 'Φ16×9000', weight: 6, pieces: 2, salePrice: 4000, saleAmount: 24000, truck: PJ }, { spec: 'Φ18×9000', weight: 4, pieces: 2, salePrice: 4000, saleAmount: 16000, truck: PJ2 }]),
    od('dJ', 'direct', TJ, 'o-sJ', PD)];
  S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  console.log('\n【d961】_other 行不带车牌');

  let r = await call('o-bE', { action: 'qOrders' });
  const by = {}; (r.data || []).forEach(o => { by[o._id] = o; });
  ok(r.ok && by.oJ && by.oJ._other === true && !hasTruck(by.oJ), 'd961-1 分公司领导 qOrders：别单位出库 _other 单头、逐行都没有 truck');
  ok(by.dJ && by.dJ._other === true && !hasTruck(by.dJ), 'd961-2 别单位直发 _other 同样没有 truck');
  const s = JSON.stringify(r.data || []);
  ok(![PJ, PJ2, PD].some(p => s.includes(p)), 'd961-3 qOrders 整个回包里没有别单位车牌');
  ok(by.oJ && by.oJ.totalWeight === 10 && by.oJ.totalPieces === 4 && by.oJ.items.length === 2 && by.oJ.items[0].weight === 6 && by.oJ.items[1].pieces === 2 && by.oJ.exported === true && by.oJ.wxStatus === 'done' && by.oJ.voided === false && by.oJ.code === '',
    'd961-4 数量摘要、状态照给，单号仍不给（code 空）');
  ok(by.oE && !by.oE._other && by.oE.truck === PE, 'd961-5 本单位的单照旧带车牌');

  r = await call('o-bE', { action: 'qSettled' });
  ok(!r.ok || ![PJ, PJ2, PD].some(p => JSON.stringify(r.data || []).includes(p)), 'd961-6 分公司领导 qSettled：没有别单位车牌（' + (r.ok ? 'ok' : r.msg) + '）');
  r = await call('o-bE', { action: 'qStock', start: DAY, end: today });
  const rec = (r.data && r.data.recent) || [];
  ok(r.ok && ![PJ, PJ2, PD].some(p => JSON.stringify(r.data).includes(p)) && rec.filter(o => o._other).every(o => !hasTruck(o)), 'd961-7 分公司领导看板 qStock（最近几车）：没有别单位车牌');

  const all = (await call('o-bT', { action: 'qOrders' })).data || [];
  ok(all.every(o => !o._other) && (all.find(o => o._id === 'oJ') || {}).truck === PJ + '、' + PJ2, 'd961-8 公司领导：没有 _other，车牌照旧');

  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const fn = (src.match(/function otherUnitMin\(o\) \{[\s\S]*?\n\}/) || [''])[0];
  ok(!!fn && !/truck/.test(fn), 'd961-9 静态：otherUnitMin 不读 truck');

  console.log(bad ? '\n❌ d961 有 ' + bad + ' 处不对' : '\n✅ d961 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
