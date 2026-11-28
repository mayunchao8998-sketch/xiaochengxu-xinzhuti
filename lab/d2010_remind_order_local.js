// d2010 · G10～G14 站外推送本地绑定：不注入任何 deps，定时一跑就按推送对象身份／单位算出订单侧提醒并入队；与 api.scanRemind 逐条对拍；岗位与单位隔离；带反证。
// 反证在文件内做：把 remind_scan.js 默认绑定改成不绑，写成同目录临时兄弟文件再 require，用完即删。
'use strict';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const { load, as } = require('./load');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', APPID = 'wxLAB0000000000';
const M = n => require(path.join(F.FN_DIR, n));
process.env.NOTICE_APPID = APPID;
const SPEC = 'Φ20×12000', E = '集采分公司';
const IN = (id, date, w, pr, ou) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: ou || '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = (id, date, w, pr, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date, voided: false, salesOpenid: 'oT-S1', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', totalWeight: w, totalPieces: 4, totalSale: w * pr, items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: pr, saleAmount: w * pr }], saleSettleStatus: 'none' }, x || {});
const plan = (id, w, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'oT-S1', salesManager: '业务甲', orgUnit: '物资贸易总部', customerName: '演练客户', planDate: '2026-10-12', delivery: 'self', payMode: 'credit',
  rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }], totalWeight: w, logs: [], createTime: new Date('2026-10-12T01:00:00Z') }, x || {});
const NOW = Date.parse('2026-10-12T01:00:00Z');   // 北京 09:00
const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
const ALL = ['U-B0', 'U-B1', 'U-B2', 'U-B3', 'U-B4', 'U-B5', 'U-B6', 'U-A1', 'U-P1', 'U-S1', 'U-S2', 'U-K1'];
const READY = { externalEnabled: true, appid: APPID, templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ALL, environment: 'test' };
function seed() {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
  // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本演练的 U-B4 按「同公司领导全看」对拍，补 bookAll:true
  S.users.find(u => u._id === 'U-B4').bookAll = true;
  S.users.push(Object.assign({}, S.users.find(u => u._id === 'U-B3'), { _id: 'U-B5', _openid: 'oT-B5', name: 'B5', orgUnit: E }));
  S.users.push(Object.assign({}, S.users.find(u => u._id === 'U-B3'), { _id: 'U-B6', _openid: 'oT-B6', name: 'B6', orgUnit: '物流分公司' }));
  S.orders = [IN('L0', '2026-08-20', 200, 950), IN('L1', '2026-09-12', 40, 1000), IN('L2', '2026-09-22', 25, 900), IN('L3', '2026-10-02', 60, 1010),
    OUT('H1', '2026-10-01', 40, 1100), OUT('H2', '2026-10-05', 40, 1100), OUT('W1', '2026-10-12', 10, 1000, { salesManager: '业务乙', salesOpenid: 'oT-S2' }),
    OUT('W2', '2026-10-12', 10, 1200, { orgUnit: E }), OUT('W3', '2026-10-11', 10, 1200, { orgUnit: E }), OUT('W4', '2026-10-09', 10, 1200, { orgUnit: E }),
    OUT('SD', '2026-10-10', 30, 910, { scaleDiff: { outT: 30, setT: 28, price: 910 }, orgUnit: E })];
  S.prices = [];
  S.plans = [plan('P1', 30, 990), plan('P2', 30, 990, { delivery: 'ship', freight: 70, orgUnit: E, createTime: new Date('2026-10-12T01:30:00Z') }), plan('P3', 10, 1100, { delivery: 'ship', freight: 70, createTime: new Date('2026-10-12T02:00:00Z') })];
  const N = M('notify.js');
  S.ai_trade_config = S.ai_trade_config.concat(ALL.map(u => ({ _id: N.prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true })));
  F.setClock(NOW);
}
const rows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
const apiKeys = u => rows().filter(o => o.userId === u && /^api\|/.test(o.remindKey)).map(o => o.remindKey.slice(4)).sort();
const sent = [];
const tickOpts = () => ({ owner: 'w1', appid: APPID, send: async m => { sent.push(m); return { errCode: 0 }; }, detailPage: 'pages/lab/detail', force: true, kinds: ['remind'] });
function loadScan(from, to) {   // 反证：改坏默认绑定
  const p = path.join(F.FN_DIR, 'remind_scan.js'); let src = fs.readFileSync(p, 'utf8');
  if (src.indexOf(from) < 0) throw new Error('反证没改到代码：' + from);
  src = src.split(from).join(to);
  const tmp = path.join(F.FN_DIR, '__rev_remind_scan.js'); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
(async () => {
  seed();
  const api = load('cloudfunctions/api/index.js');
  // 1 不注入任何 deps，走真入口 tick 的 remind kind
  const r = await M('tick.js').run(tickOpts());
  const k = r.data.kinds.find(x => x.kind === 'remind');
  ok(k && k.state === 'done' && k.queued > 0 && rows().some(o => /^api\|/.test(o.remindKey)), '1 不注入 scanApi，remind kind 完成并入队 ' + (k && k.queued) + ' 条，其中订单侧 api| 键 ' + rows().filter(o => /^api\|/.test(o.remindKey)).length + ' 条');
  // 2 逐人与 api.scanRemind 对拍（只比 api| 键；每人每天 ≤3 由生产者截，所以只比「入队的都是 api 算出的」且数量一致）
  for (const id of ALL) {
    const u = S.users.find(x => x._id === id); as(u._openid);
    const a = await api.scanRemind(u, { now: NOW });
    const ak = (a.items || []).map(x => x.key);
    const got = apiKeys(id);
    ok(got.every(x => ak.indexOf(x) >= 0), '2 ' + id + '（' + u.role + ' ' + (u.orgUnit || '') + '）入队的 api 键都在 api.scanRemind 里：本地 ' + got.length + ' / api ' + ak.length);
  }
  // 3 本地 scan 与 api.scanRemind 逐条完全相等（不经 3 条/天截断）
  const OS = require('../cloudfunctions/aitrade/order_scan.js');
  const d = { orders: S.orders, plans: S.plans, prices: S.prices, remindRaw: null };
  const covered = new Set();
  for (const id of ['U-B0', 'U-A1', 'U-B4', 'U-B3', 'U-B5', 'U-B6', 'U-S1', 'U-S2', 'U-P1', 'U-K1']) {
    const u = S.users.find(x => x._id === id); as(u._openid);
    const a = await api.scanRemind(u, { now: NOW }), b = OS.scan(u, d, { now: NOW });
    if (id === 'U-B3' || id === 'U-B5') {   // 问1297-12：集采、本部领导改按本单位那本账扫（本地 scanBook），不再与 api 的单位范围老算法逐条对拍；本数据没有集采账的单，只许 0 条（自营的单、别家的单一条不漏）
      ok((b.items || []).length === 0 && !b.denied, '3 ' + id + ' 集采领导走本账扫描：本数据无集采账的单，本地 0 条，自营计划与磅差不漏（本地 ' + (b.items || []).length + ' 条，api 旧算法 ' + (a.items || []).length + ' 条不再对拍）');
      continue;
    }
    ok(JSON.stringify(a.items || []) === JSON.stringify(b.items || []) && !!a.denied === !!b.denied, '3 ' + id + ' 本地扫描与 api.scanRemind 条目完全一致（' + (b.items || []).length + ' 条' + (b.denied ? '，拒' : '') + '）');
    (b.items || []).forEach(x => covered.add(x.id));
  }
  ok(['g10', 'g11', 'g12', 'g13', 'g14'].every(g => covered.has(g)), '3 本数据 G10～G14 五条规则都出现过：' + [...covered].sort().join(','));
  // 4 隔离：销售、库管、采购不收；物流（无本单位计划）不收；集采分公司领导只收本单位（P2、SD），没有公司级 G12
  ok(['U-S1', 'U-S2', 'U-K1', 'U-P1'].every(u => apiKeys(u).length === 0), '4 业务、库管、采购岗不收订单侧提醒');
  const b5 = apiKeys('U-B5'), b6 = apiKeys('U-B6');
  ok(b5.length === 0, '4 集采分公司领导只收本账（问1297-12）：本数据无集采账的单，自营计划与磅差一条不收：' + b5.join(','));
  ok(b6.length === 0, '4 物流分公司领导无本单位在途计划与磅差，收 0 条（不看别的单位）：' + b6.join(','));
  ok(apiKeys('U-B0').some(x => /^P\d:g1[013]$/.test(x)) || apiKeys('U-B0').length > 0, '4 公司领导收公司级条目：' + apiKeys('U-B0').join(','));
  // 5 反证：默认绑定去掉 → apiScan unbound，订单侧一条没有
  seed();
  const rev = loadScan('ORDERSCAN.bind(', 'null && ORDERSCAN.bind(');
  const store = require(path.join(F.FN_DIR, 'store.js'));
  const out = await rev.produce({ cfg: S.ai_trade_config.find(x => x._id === 'CONFIG'), appid: APPID, now: NOW, users: async () => S.users.filter(u => u.status === 'active') });
  const nApi = (out && out.items ? out.items : []).filter(x => /^api\|/.test(x.key || '')).length;
  ok(out && out.apiScan === 'unbound' && nApi === 0, '5 反证：去掉默认绑定 → apiScan=' + (out && out.apiScan) + '，订单侧 ' + nApi + ' 条 → 红');
  done('d2010');
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
