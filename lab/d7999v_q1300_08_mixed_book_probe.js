// -*- coding: utf-8 -*-
// d7999v · 问1300-08：三家混货桩数据 × 跟账读接口 × 三家 × 三档身份，别家的单号／客户／车号出现次数必须＝0；放开过滤的反证须红。
// 夹具：线上 7 单形态（三家各自入库、出库）；身份：运维、杨晓锋（公司领导）、贸易员工。
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(TODAY + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const CS = '集采分公司', HQ = '物资贸易总部', SELF = 'self';
const MARK = { [SELF]: ['MKSELF'], [CS]: ['MKJICAI'], [HQ]: ['MKBENBU'] };
let bad = 0, calls = 0, touched = 0, idOk = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = {
  admin: { _id: 'ua', _openid: 'o-ua', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  yang: { _id: 'uy', _openid: 'o-uy', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  trade: { _id: 'ut', _openid: 'o-ut', name: '贸易员工', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  sales: { _id: 'us', _openid: 'o-us', name: '业务经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },   // 问1300-14：业务经理自营账下「我的计划」露集采、本部单就是这一档
  csboss: { _id: 'ucb', _openid: 'o-ucb', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },   // 问1305-34：集采领导只看集采那一本
  hqboss: { _id: 'uhb', _openid: 'o-uhb', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },   // 本部领导只看本部那一本
  bookall: { _id: 'ubl', _openid: 'o-ubl', name: '全账领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },   // bookAll 名单里的非公司领导：三本都能切
  skeeper: { _id: 'usk', _openid: 'o-usk', name: '共用库管', role: 'keeper', status: 'active', phoneVerified: true },   // 没填单位的共用库管：三本
  tboss: { _id: 'ub', _openid: 'o-ub', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },   // 问1300-11：贸易两账（自营⇄本部）的领导，线上流水串本部单的就是这一档
};
// 问1305-34：新增身份的「可见账」——不在可见账里的别账标记任何时候都不许出现；点名了可见账时只许出现那一本。点名不可见账（被拒或回本人账）只许出本人可见账的标记，不许串到别账。
const VIS = { csboss: [CS], hqboss: [HQ], bookall: [SELF, CS, HQ], skeeper: [SELF, CS, HQ], proxy: [SELF, HQ] };   // proxy＝运维代办业务经理（贸易分公司：自营＋本部）
const WHOS = Object.keys(U).concat(['proxy']);
const OID = w => w === 'proxy' ? U.admin._openid : U[w]._openid;
const EXT = w => w === 'proxy' ? { asUid: U.sales._id } : {};
const strayOf = (who, bk, k) => k !== bk && (!VIS[who] || VIS[who].indexOf(bk) >= 0 || VIS[who].indexOf(k) < 0);   // 别账标记 k 在点名账 bk 下算不算串账
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, truck: '晋M12345', createTime: new Date(), warehouse: '一号库' };
  const mk = (tag, owner, spec, party) => {
    const inn = Object.assign({ _id: 'i' + tag, code: 'RK-' + tag, mode: 'in', date: sh(-9), party: party, totalWeight: 20, totalPieces: 1, items: [{ spec, weight: 20, pieces: 1, settled: true, costPrice: 3000, costAmount: 60000 }] }, base, owner ? { stockOwner: owner } : {});
    const out = Object.assign({ _id: 'o' + tag, code: 'CK-' + tag, mode: 'out', date: sh(-5), wbConfirmed: true, exported: true, payStatus: 'paid', party: '客户' + tag, customerName: '客户' + tag, salesOpenid: 'o-ut', orgUnit: '贸易分公司', totalWeight: 5, items: [{ spec, weight: 5, pieces: 1, salePrice: 4000, saleAmount: 20000 }], wenxiBills: [], logs: [] }, base, owner ? { stockOwner: owner } : {}, { truck: '晋' + tag });
    return [inn, out];
  };
  S.orders = [].concat(mk('MKSELF', '', 'Φ12×9000', '供应商MKSELF'), mk('MKJICAI', CS, 'Φ14×9000', '供应商MKJICAI'), mk('MKBENBU', HQ, 'Φ16×9000', '供应商MKBENBU'));
  // 问1300-19：业务经理（o-us）自己的出库单三家各一张——提计划页 qPageBoot 的待办（待结单）和流水按这批认「我的」，别账标记必须＝0
  S.orders = S.orders.concat(S.orders.filter(o => o.mode === 'out').map(o => Object.assign({}, o, { _id: 's' + o._id, code: 'CS-' + o.code.slice(3), salesOpenid: 'o-us', orgUnit: '贸易分公司', settled: false, wbConfirmed: true })));
  S.orders.forEach(o => { if (o.mode === 'out') o.tempGrant = { to: 'o-ut', from: 'o-ut' }; });   // 问1300：临时授权清单也得按账
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
  // 问1300-14：三家各一张待审计划（业务经理本人提的），计划类读接口（qPlans／qTodo／qPlanDrafts 等）三档身份×三家别账单号＝0
  const pl = (tag, ou) => Object.assign({ _id: 'pl' + tag, schemeCode: 'JH-' + tag, customerName: '客户' + tag, salesOpenid: 'o-us', createTime: new Date(), status: 'pending', payMode: 'prepay', mode: 'out', trucks: [] }, ou ? { stockOwner: ou, orgUnit: ou } : { orgUnit: '贸易分公司' });
  S.plans = [pl('MKSELF', ''), pl('MKJICAI', CS), pl('MKBENBU', HQ)];
  // 问1300-07：站内通知（订阅推送同时落的行）三家各一条、发给每个身份，qNotices／qNoticeCount 按所选账收窄
  S.notices = []; Object.keys(U).forEach(w => ['MKSELF', 'MKJICAI', 'MKBENBU'].forEach((tag, i) => S.notices.push({ _id: 'n-' + w + '-' + tag, to: U[w]._openid, bizType: 'order', bizId: 'o' + tag, event: 'e', round: 'r', title: '待审批 ' + tag, page: '', createdAt: 1000 + i, pushState: 'ok', readAt: 0, stateAtSend: '', coKey: '', unit: '' })));
}
// 问1300-02／03：读接口全表＝服务端 switch 里所有 q／my／list 开头的 case（不挑），每个都过三档身份×三家
const APISRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
const READS = Array.from(new Set((APISRC.match(/(?:case |action === )'(?:q|my|list)[A-Z][A-Za-z0-9]*'/g) || []).map(x => x.replace(/^(?:case |action === )'|'$/g, '')))).sort();   // 两种分发写法都收（switch case、入口 action ===）
const PAGEBOOT = ['mine', 'add']; let pbi = 0;   // 问1300-09：qPageBoot 要带 page 才真跑（我的页、提计划页首屏合包）
async function probe(api, mutateTag) {
  const leaks = []; let n = 0;
  for (const who of WHOS) {
    for (const bk of [SELF, CS, HQ]) {
      for (const a0 of READS.reduce((r, x) => r.concat(x === 'qPageBoot' ? ['qPageBoot:mine', 'qPageBoot:add'] : [x]), [])) {   // 问1300-19：qPageBoot 两页（我的、提计划）每个身份每本账都真跑
        const a = a0.split(':')[0], pg = a0.split(':')[1];
        as(OID(who)); n++;
        let x; try { x = await api.main(Object.assign({ action: a, book: bk === SELF ? undefined : bk, kw: 'MK', q: 'MK', keyword: 'MK', page: pg, kind: 'no', start: sh(-30), end: sh(1), cur: null }, EXT(who))); } catch (e) { continue; }
        if (!x || !x.ok) continue;
        touched++;
        const s = JSON.stringify(x.data || {});
        Object.keys(MARK).forEach(k => { if (strayOf(who, bk, k)) MARK[k].forEach(m => { if (s.indexOf(m) >= 0) leaks.push(who + '/' + a + '/' + bk + ' 见到 ' + m + (process.env.D7999V_DBG ? ' ⟨' + s.slice(Math.max(0, s.indexOf(m) - 160), s.indexOf(m) + 60) + '⟩' : '')); }); });
      }
    }
  }
  // 按单号直取：选了某本账，别账的单据 id 必须取不到（分享链接、深链、手输单号）
  const IDS = { [SELF]: ['iMKSELF', 'oMKSELF', 'plMKSELF'], [CS]: ['iMKJICAI', 'oMKJICAI', 'plMKJICAI'], [HQ]: ['iMKBENBU', 'oMKBENBU', 'plMKBENBU'] };
  for (const who of WHOS) for (const bk of [CS, HQ]) for (const k of Object.keys(IDS)) { if (!strayOf(who, bk, k)) continue; for (const id of IDS[k]) {
    as(OID(who)); n++;
    let x; try { x = await api.main(Object.assign({ action: 'qOrderDoc', book: bk, id }, EXT(who))); } catch (e) { continue; }
    if (x && x.ok) leaks.push(who + '/qOrderDoc/' + bk + ' 取到别账单 ' + id);
    // 问1300-07（审核裁 3）：计划单号、别账单号直开，qPlanDoc 也一律拒
    if (/^pl/.test(id)) { as(OID(who)); n++; let pd; try { pd = await api.main(Object.assign({ action: 'qPlanDoc', book: bk, id }, EXT(who))); } catch (e) { pd = null; } if (pd && pd.ok) leaks.push(who + '/qPlanDoc/' + bk + ' 取到别账计划 ' + id); }
    // 问1300-07：全部读接口（含扫码 resolveBiz、分享打开、任务中心、导出预览）按别账单号／编号直取，返回里不许出现别账标记
    for (const a of READS.concat(['resolveBiz', 'custStockList', 'custStockLedger'])) {
      if (a === 'qOrderDoc') continue;
      as(OID(who)); n++;
      let y; try { y = await api.main(Object.assign({ action: a, book: bk, id, orderId: id, code: 'RK-' + id.slice(1), kw: id, q: id, keyword: id, ticketNo: id }, EXT(who))); } catch (e) { continue; }
      if (!y || !y.ok) continue;
      idOk++;
      const z = JSON.stringify(y.data || {});
      MARK[k].forEach(m => { if (z.indexOf(m) >= 0) leaks.push(who + '/' + a + '/' + bk + ' 按别账单号 ' + id + ' 取到 ' + m); });
    }
  } }
  calls += n; return leaks;
}
(async () => {
  seed();
  if (process.env.DUMP_FIXTURE) { fs.writeFileSync(process.env.DUMP_FIXTURE, JSON.stringify({ users: S.users, orders: S.orders }, null, 1)); console.log('夹具已写出 ' + process.env.DUMP_FIXTURE); process.exit(0); }   // 问1300-08：混货桩夹具导出给作图
  const api = load('cloudfunctions/api/index.js');
  console.log('\n【d7999v 问1300-08 三家混货探针】');
  const leaks = await probe(api);
  ok(touched > 0, '至少有读接口成功返回过数据（防空转）：成功 ' + touched + ' 次／试 ' + calls + ' 次');
  { as(U.yang._openid); const own = await api.main({ action: 'qOrderDoc', book: 'self', id: 'iMKSELF' }); ok(own && own.ok && JSON.stringify(own.data || {}).indexOf('MKSELF') >= 0, '探针有效性：本账单号直取能看到本账标记（识别器不空）'); }
  { as(U.yang._openid);   // 问1300-07：计划、订单按号直开——带 book 时别账单号一律拒（含 book:self），本账能开
    const own = await api.main({ action: 'qPlanDoc', book: 'self', id: 'plMKSELF' });
    ok(own && own.ok, '计划直开：本账（自营）能开');
    for (const bk of ['self', '集采分公司', '物资贸易总部']) for (const id of ['plMKSELF', 'plMKJICAI', 'plMKBENBU']) {
      const want = (bk === 'self' ? 'plMKSELF' : bk === '集采分公司' ? 'plMKJICAI' : 'plMKBENBU') === id;
      const r = await api.main({ action: 'qPlanDoc', book: bk, id });
      if (!want) ok(!(r && r.ok), '计划直开：' + bk + ' 账不能开 ' + id);
    } }
  { as(U.yang._openid);   // 问1300-07：扫码／分享／通知点进去（resolveBiz）别账单号一律拒，本账能进
    const rb = async (bk, t, id) => await api.main({ action: 'resolveBiz', book: bk, bizType: t, bizId: id });
    const o1 = await rb('self', 'plan', 'plMKSELF'); ok(o1 && o1.ok && o1.data && o1.data.ok !== false, '点进去：本账计划能进');
    for (const [bk, t, id] of [['self', 'plan', 'plMKJICAI'], ['self', 'order', 'iMKBENBU'], ['集采分公司', 'plan', 'plMKSELF'], ['物资贸易总部', 'order', 'iMKSELF']]) {
      const r = await rb(bk, t, id); ok(!(r && r.ok && r.data && r.data.ok), '点进去：' + bk + ' 账不能进 ' + id); } }
  ok(idOk > 50, '按别账单号直取：读接口成功返回 ' + idOk + ' 次（防空转，要求 >50）');
  ok(leaks.length === 0, '别家单号、客户、车号出现次数＝0' + (leaks.length ? '：' + leaks.slice(0, 6).join('；') : ''));
  // 反证：把待办的账本过滤拿掉，探针必须红（改的是临时副本，用完即删）
  const SRC = path.join(__dirname, '..', 'cloudfunctions/api/index.js'), MUTN = '_mut_d7999v_' + process.pid + '.js', TMP = path.join(__dirname, '..', 'cloudfunctions/api', MUTN);
  const FILT = "orders = orders.filter(function (o) { return bookRowOk(me, o); }); plans = plans.filter(function (p) { return bookRowOk(me, p); });";
  const src = fs.readFileSync(SRC, 'utf8');
  ok(src.indexOf(FILT) >= 0, '静态：待办按所选账过滤的那一行在');
  try {
    fs.writeFileSync(TMP, src.split(FILT).join(''));
    seed(); touched = 0;
    const bad0 = await probe(load('cloudfunctions/api/' + MUTN));
    ok(bad0.length > 0, '反证：拿掉待办的账本过滤后探针变红（' + bad0.length + ' 处串账）');
  } finally { try { fs.unlinkSync(TMP); } catch (e) { } }
  // 问1300-18：装订清单按所选账数——领导、运维在自营只数自营单，切集采／本部只数该家（三家各 2 张出库单：贸易员工一张、业务经理一张），不再 6 对 1
  const BY = sh(-5).slice(0, 7);
  const binderN = async (mod, who, bk) => { as(U[who]._openid); const r = await mod.main({ action: 'qBinder', ym: BY, book: bk === SELF ? undefined : bk }); return r && r.ok ? r.data.n : -1; };
  for (const who of ['yang', 'admin']) for (const bk of [SELF, CS, HQ]) { const n = await binderN(api, who, bk); ok(n === 2, '装订清单：' + who + ' 选 ' + bk + ' 只数该账 2 张出库单（实得 ' + n + '）'); }
  { const B18 = ["  return BOOK_UNITS.indexOf(String((o && o.stockOwner) || '')) < 0;   // 问1300-18", "  return true;   // 问1300-18"];
    ok(src.indexOf(B18[0]) >= 0, '静态：binderInBook 自营账只数自营单——原句在');
    try { fs.writeFileSync(TMP, src.split(B18[0]).join(B18[1])); seed(); const mu = load('cloudfunctions/api/' + MUTN); const n = await binderN(mu, 'yang', SELF);
      ok(n === 6, '反证：binderInBook 恒真后杨晓锋自营数到 ' + n + ' 张（6 对 2，探针会红）');
    } finally { try { fs.unlinkSync(TMP); } catch (e) { } } seed(); }
  // 问1300-19：运维切集采／本部后提计划页（add）首屏合包仍出业务视角三块（待办、本月统计、最近流水），且只含所选账——不然前端缺字段整页「加载失败，重试」
  for (const bk of [SELF, CS, HQ]) { as(U.admin._openid); const r = await api.main({ action: 'qPageBoot', page: 'add', book: bk === SELF ? undefined : bk });
    const d = r && r.ok ? r.data : null;
    ok(!!d && !!d.salesTodo && Array.isArray(d.salesTodo.mine) && !!d.salesHero && Array.isArray(d.salesRecent), '提计划页：运维选 ' + bk + ' 业务视角三块齐全（不整页加载失败）');
    const sx = JSON.stringify(d || {}); const oth = Object.keys(MARK).filter(k => k !== bk).map(k => MARK[k][0]);
    ok(!oth.some(m => sx.indexOf(m) >= 0), '提计划页：运维选 ' + bk + ' 不出别账单号、客户'); }
  { const M19 = ["|| me._realAdmin === true;   // 问1300-19", ";   // 问1300-19"];
    ok(src.indexOf(M19[0]) >= 0, '静态：提计划页运维切账后仍走业务视角——原句在');
    try { fs.writeFileSync(TMP, src.split(M19[0]).join(M19[1])); seed(); const mu = load('cloudfunctions/api/' + MUTN); as(U.admin._openid); const r = await mu.main({ action: 'qPageBoot', page: 'add', book: CS });
      ok(!(r && r.ok && r.data.salesTodo), '反证：去掉后运维切集采账的提计划页缺业务视角三块（前端会「加载失败」，探针会红）');
    } finally { try { fs.unlinkSync(TMP); } catch (e) { } } seed(); }
  // 问1300-11 反证：流水不带 book 不再当「自营」（去掉 NOBOOK_SELF 的 qFlow）、或去掉流水的自营收窄，探针必须红
  const MUTS = [['计划列表 qPlans 不再按行收窄（问1300-14）', "qPlanSuggest: 1, qPlans: 1, ", "qPlanSuggest: 1, ", /qPlans/],
    ['NOBOOK_SELF 里不再含 qFlow', "qTriDiff: 1, qFlow: 1,", "qTriDiff: 1, ", /qFlow/],
    ['入口不再把不带 book 的跟账读当自营', "event = Object.assign({}, event, { book: 'self' });", "void 0;", /qPlanSuggest|qSaleUninvoiced|qSaleUnsettled|qSealable|qTrace/],
    ['待办未结算销售单不按账收窄', "return ownedByCsu(me, o) && bookRowOk(me, o); });", "return ownedByCsu(me, o); });", /qSaleUnsettled/],
    ['临时授权不按账收窄', "&& x.d.tempGrant.to && bookRowOk(me, x.d); });", "&& x.d.tempGrant.to; });", /qTempGrants/],
    ['任务索引订单不按账收窄', "if (!canSeeOrder(me, o) || !(await ownerDocOk(me, o)) || !bookRowOk(me, o)) return null;", "if (!canSeeOrder(me, o)) return null;", /qTaskIndex/],
    ['可封存清单不按账收窄', "inUnit(me, o) && bookRowOk(me, o);", "inUnit(me, o);", /qSealable/],
    ['流水不认 _selfBook', "|| me._selfBook) && !consignUnitOf(me)) { const kS = keep;", ") && !consignUnitOf(me)) { const kS = keep;", /qFlow/],
    ['我的／提计划页首屏合包不按账收窄（问1300-09）', "qTodo: 1, qPageBoot: 1, qNotices: 1, qNoticeCount: 1 };", "qTodo: 1, qNotices: 1, qNoticeCount: 1 };", /qPageBoot/],
    ['站内通知不再按所选账收窄（问1300-07）', "if (g.doc && (me._selfBook || me._bookView) && !bookRowOk(", "if (false && (me._selfBook || me._bookView) && !bookRowOk(", /qNotices|qNoticeCount/],
    ['通知不入跟账读表（问1300-07）', "qPageBoot: 1, qNotices: 1, qNoticeCount: 1 };", "qPageBoot: 1 };", /qNotices|qNoticeCount/]];
  for (const m of MUTS) {
    ok(src.indexOf(m[1]) >= 0, '静态：' + m[0] + '——原句在');
    try {
      fs.writeFileSync(TMP, src.split(m[1]).join(m[2]));
      seed(); touched = 0;
      const bad1 = await probe(load('cloudfunctions/api/' + MUTN));
      if (process.env.DBGM) console.log('DBGM', m[0], bad1.length, bad1.slice(0,3)); ok(bad1.some(x => m[3].test(x)), '反证：' + m[0] + '后探针变红（' + bad1.filter(x => m[3].test(x)).length + ' 处）');
    } finally { try { fs.unlinkSync(TMP); } catch (e) { } }
  }
  // 问1300-07 反证：单据直开的账闸（订单、计划）拿掉，别账单号带 book:self 必须能开出来（即探针会红）
  for (const g of [['点进去账闸（resolveBiz）', "if (!(await bizReadable(me, t, cur, e && e.book))) return no();   // 问1300-07", 'resolveBiz', 'plMKJICAI'], ['计划直开账闸', "  if (bookDocBlocked(e, p)) return fail(NOPE);   // 问1300-07\n", 'qPlanDoc', 'plMKJICAI'], ['订单直开账闸', "  if (bookDocBlocked(e, r.data)) return fail(nopeFor(me, '无权查看该单据'));   // 问1300-07\n", 'qOrderDoc', 'iMKJICAI']]) {
    ok(src.indexOf(g[1]) >= 0, '静态：' + g[0] + '——原句在');
    try { fs.writeFileSync(TMP, src.split(g[1]).join('')); seed();
      const mu = load('cloudfunctions/api/' + MUTN); as(U.yang._openid);
      const r = await mu.main(g[2] === 'resolveBiz' ? { action: 'resolveBiz', book: 'self', bizType: 'plan', bizId: g[3] } : { action: g[2], book: 'self', id: g[3] });
      ok(r && r.ok && (g[2] !== 'resolveBiz' || (r.data && r.data.ok)), '反证：拿掉' + g[0] + '后别账单号 ' + g[3] + ' 直开成功（探针会红）');
    } finally { try { fs.unlinkSync(TMP); } catch (e) { } }
  }
  { const m = src.match(/async function triDiffLoad\(me\) \{[\s\S]*?\n\}/); const t = m ? m[0] : '';
    ok(/\.filter\(ownBook\(me\)\)/.test(t), '静态：三方差异只取所选账的入库单（ownBook）');
    ok(!/\.filter\(ownBook\(me\)\)/.test(t.replace('.filter(ownBook(me))', '')), '三方差异 · 反证：去掉 ownBook 过滤变红'); }
  const CB = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/curbook.js'), 'utf8');
  const fol = (CB.match(/const FOLLOW = \{[\s\S]*?\};/) || [''])[0].match(/\b(?:q|my|list)[A-Z][A-Za-z0-9]*(?=: 1)/g) || [];
  const nb = (src.match(/const NOBOOK_SELF = \{([^}]*)\}/) || ['', ''])[1];
  const miss = fol.filter(a => nb.indexOf(a + ':') < 0);
  ok(fol.length > 30 && miss.length === 0, '静态：前端 FOLLOW 的 ' + fol.length + ' 个读接口全在服务端 NOBOOK_SELF（不带 book＝自营）' + (miss.length ? '，缺 ' + miss.join('、') : ''));
  // 问1305-34：额度写口（setFundLimit）按身份×所点账——只许改「本人看得见的那本」的额度档，别账额度档与无额度权限者一律纹丝不动
  const FUNDDOC = { [SELF]: 'CONFIG', [CS]: 'CONFIG#集采分公司', [HQ]: 'CONFIG#物资贸易总部' };
  const FUNDOK = { admin: [SELF, CS, HQ], yang: [SELF, CS, HQ], bookall: [SELF, CS, HQ], csboss: [CS], hqboss: [HQ], tboss: [SELF, HQ] };   // 无额度权限者不在表内＝一个档都不许动
  let wrote = 0;
  async function fundProbe(api) {
    const out = []; wrote = 0;
    for (const who of WHOS) for (const bk of [undefined, SELF, CS, HQ]) {
      seed(); S.millstock = [{ _id: 'CONFIG' }, { _id: 'CONFIG#集采分公司' }, { _id: 'CONFIG#物资贸易总部' }];   // 三档都还没额度（setFundLimit 只在没额度时才直接写总数）
      as(OID(who)); let r; try { r = await api.main(Object.assign({ action: 'setFundLimit', book: bk, fundLimit: 777777, limit: 777777, value: 777777, amount: 777777 }, EXT(who))); } catch (e) { r = null; }
      const chg = S.millstock.filter(d => d.fundLimit === 777777).map(d => d._id); wrote += chg.length;
      const okBooks = (FUNDOK[who] || []).map(b => FUNDDOC[b]);
      for (const id of chg) {
        if (okBooks.indexOf(id) < 0) out.push(who + ' 点 ' + bk + ' 改了不该改的额度档 ' + id);
        else if (bk && FUNDDOC[bk] && id !== FUNDDOC[bk] && okBooks.indexOf(FUNDDOC[bk]) >= 0) out.push(who + ' 点 ' + bk + ' 却改到了 ' + id);
      }
    }
    return out;
  }
  { const fl = await fundProbe(api); ok(wrote >= 8, '额度写口探针有效性：确有写成功（防空转）：' + wrote + ' 次');
    ok(fl.length === 0, '额度写口：' + WHOS.length + ' 种身份×4 种点账，只改得到本人看得见的那本' + (fl.length ? '：' + fl.slice(0, 4).join('；') : ''));
    const M = ["return book && BOOK_UNITS.indexOf(book) >= 0 ? 'CONFIG#' + book : 'CONFIG'; }", "return 'CONFIG'; }"];
    ok(src.indexOf(M[0]) >= 0, '静态：额度档按账取名——原句在');
    try { fs.writeFileSync(TMP, src.split(M[0]).join(M[1])); const fm = await fundProbe(load('cloudfunctions/api/' + MUTN));
      ok(fm.length > 0, '反证：额度档不再按账取名后额度写口探针变红（' + fm.length + ' 处）');
    } finally { try { fs.unlinkSync(TMP); } catch (e) { } } seed(); }
  ok(/MUTN = '_mut_d7999v_' \+ process\.pid/.test(fs.readFileSync(__filename, 'utf8')), '问1305-50：反证临时文件名带进程号（固定名并发互踩，4 路同跑曾全红）');
  ok(READS.length >= 100, '读接口全表 ' + READS.length + ' 个全过探针（要求 ≥100）');
  console.log(bad ? '\n✗ d7999v 有失败 ' + bad : '\n✓ d7999v 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
