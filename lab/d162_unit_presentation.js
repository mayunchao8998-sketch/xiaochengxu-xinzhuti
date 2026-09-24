// d162 · 按单位隔开后的呈现（2026-09-23 待办 1.7 收尾；规格-按单位隔开后的呈现 + 审核裁定）
// 分公司领导：别单位出库只剩实物（_other）、利润只算本单位、周转全公司、回款本单位、范围小标；公司领导一个数不变。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram');
const KPI = require(path.join(MP, 'utils', 'kpi.js'));
const OU = require(path.join(MP, 'utils', 'orgunits.js'));
const asst = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const E = '电商分公司', TJ = '天津分公司';

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get() { return async (arg) => { S.__sent.push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } }); } });
  S.config = [{ _id: 'subscribe', id: 'T1', result: 'thing1', code: 'character_string2', time: 'time3', title: 'thing4' }];
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '天津业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ }
  ];
  const out = (id, unit, sales, sale, payStatus) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: today, party: unit + '客户', truck: '晋A' + id,
    salesOpenid: sales, orgUnit: unit, payStatus: payStatus, totalSale: sale, totalWeight: 10, exported: true,
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: sale / 10, saleAmount: sale }] });
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: today.slice(0, 8) + '01', party: '山西建龙实业', settleStatus: 'settled',
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }], totalWeight: 100 },
    out('oE', E, 'o-sE', 40000, 'unpaid'),
    out('oJ', TJ, 'o-sJ', 55500, 'unpaid')
  ];
  S.plans = [{ _id: 'pJ', schemeCode: 'SH-J', status: 'pending', salesOpenid: 'o-sJ', orgUnit: TJ, customerName: '天津客户', rows: [], totalWeight: 1, createTime: new Date() }];
  S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  console.log('\n【d162】按单位隔开后的呈现');

  console.log('\n① 分公司领导拿到的单据：别单位出库只剩实物');
  let r = await call('o-bE', { action: 'qOrders' });
  const byId = {}; (r.data || []).forEach(o => { byId[o._id] = o; });
  ok(r.ok && byId.oE && !byId.oE._other && byId.oE.items[0].saleAmount === 40000, '本单位的出库单：照原样（带钱）');
  ok(byId.oJ && byId.oJ._other === true && byId.oJ.items[0].weight === 10 && JSON.stringify(byId.oJ).indexOf('55500') < 0 && JSON.stringify(byId.oJ).indexOf('天津分公司客户') < 0,
     '天津的出库单：还在（吨、车照算），钱和客户拿掉，打 _other');
  ok(byId.in1 && byId.in1.items[0].costAmount === 300000, '入库单照原样（库存、进货成本、预付要用）');
  const all = (await call('o-bT', { action: 'qOrders' })).data;
  ok(all.every(o => !o._other) && all.find(o => o._id === 'oJ').items[0].saleAmount === 55500, '公司领导：一个 _other 都没有，数不变');

  console.log('\n② 利润只算本单位、周转全公司');
  const kE = KPI.monthKpi(r.data, [], today), kT = KPI.monthKpi(all, [], today);
  ok(kE.sale === 40000 && kT.sale === 95500, '销售额：电商领导 40000（本单位），公司领导 95500');
  ok(kE.outW === 20 && kT.outW === 20 && kE.turns === kT.turns, '周转：两人一样（全公司口径，出货 20 吨）');
  ok(Math.abs(kE.cost - 30000) < 0.01 && Math.abs(kT.cost - 60000) < 0.01, '成本也只算本单位那 10 吨（别单位的吨不算进本单位成本）');

  console.log('\n③ 看板回款、范围小标');
  r = await call('o-bE', { action: 'qStock', start: today.slice(0, 8) + '01', end: today });
  const unpaidE = (r.data.saleAgg || []).filter(x => x._id === 'unpaid').reduce((s, x) => s + x.s, 0);
  ok(r.ok && unpaidE === 40000 && r.data.scopeTag === E, '分公司领导看板：应收只有本单位 40000；scopeTag=' + r.data.scopeTag);
  r = await call('o-bT', { action: 'qStock', start: today.slice(0, 8) + '01', end: today });
  ok(r.ok && (r.data.saleAgg || []).filter(x => x._id === 'unpaid').reduce((s, x) => s + x.s, 0) === 95500 && r.data.scopeTag === '', '公司领导看板：应收全公司，没有范围小标');
  ok(OU.scopeTag({ role: 'boss', orgUnit: '山西建投智慧物联科技有限公司' }) === '智慧物联' && OU.scopeTag({ role: 'boss', orgUnit: '' }) === '' && OU.scopeTag({ role: 'keeper', orgUnit: E }) === '', '小标：超 8 字用简称；老领导没填单位、非领导都不标');

  console.log('\n④ 审批页：公司领导看得出单位、回落给他批的标出来');
  r = await call('o-bT', { action: 'qPlans', status: 'pending' });
  const pj = (r.data || []).find(p => p._id === 'pJ') || {};
  ok(pj.unitTag === TJ && pj.noUnitBoss === true, '天津的计划：带单位小标；天津没有领导账号 → noUnitBoss（「天津分公司暂无领导账号，由你审批」）');
  r = await call('o-bE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !(r.data || []).length, '电商领导：天津的计划看不到（空态「电商分公司暂无待审批」）');

  console.log('\n⑤ 通知标题带单位简称');
  S.__sent = [];
  await call('o-sE', { action: 'submitPlan', salesManager: '电商业务', customerName: '某客户', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: 3100 }] });
  const titles = S.__sent.map(x => Object.values((x.arg && x.arg.data) || {}).map(v => v && v.value).find(v => /需用计划/.test(String(v || '')))).filter(Boolean);
  ok(titles.length && titles.every(t => /^电商 · /.test(t) && t.length <= 20), '推给领导的「需用计划」标题：' + titles.join('、'));

  console.log('\n⑥ AI、「我的」、页面');
  const sysE = asst.agentSystem({ role: 'boss', name: '电商领导', orgUnit: E });
  ok(sysE.indexOf('「' + E + '」的经营数据') >= 0 && sysE.indexOf('这个数属于其他单位，你这边看不到。需要的话请公司领导查看。') >= 0, 'AI：分公司领导回答带单位名、问别单位用规格那句话');
  ok(asst.agentSystem({ role: 'boss', name: '总经理', orgUnit: '公司领导' }).indexOf('经营数据') < 0, 'AI：公司领导不加这段');
  const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
  ok(/本月利润<text class="kscope" wx:if="\{\{scopeTag\}\}">\{\{scopeTag\}\}/.test(R('pages/stock/index.wxml')) && (R('pages/stock/index.wxml').match(/>全公司</g) || []).length === 2, '看板：利润卡标单位，两张周转卡标「全公司」');
  ok(/入库单由公司统一管理/.test(R('pages/list/index.wxml')) && /scopeTag \+ '本月暂无单据'/.test(R('pages/list/index.wxml')), '流水：范围说明、空态带单位名');
  ok(/scopeTag \+ '暂无待审批'/.test(R('pages/planapprove/index.wxml')) && /暂无领导账号，由你审批/.test(R('pages/planapprove/index.wxml')), '审批页：空态、回落那行');
  // 2026-09-23 1.11 第 8 条：入口改按权限表推（permtable.entryOk），行为见 d199 ③
  const PT8 = require('../miniprogram/utils/permtable.js');
  ok(/canCustStock: [^\n]*permtable\.js'\)\.entryOk\(/.test(R('pages/mine/index.js')) && !PT8.entryOk({ role: 'boss', orgUnit: '华东分公司' }, 'custstock') && PT8.entryOk({ role: 'boss', orgUnit: '公司领导' }, 'custstock'), '「我的」：分公司领导不出客户存货这一行');
  ok(/经营报告 · ' \+ this\.data\.scopeTag/.test(R('pages/report/index.js')) && /const live = liveAll\.filter\(o => !o\._other\)/.test(R('pages/report/index.js')), '经营报告：标题带单位；经营口径只算本单位、库存预付全公司');

  console.log(bad ? ('\n❌ d162 有 ' + bad + ' 处不对') : '\n✅ d162 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
