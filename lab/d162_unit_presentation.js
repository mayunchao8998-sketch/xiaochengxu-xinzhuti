// d162 · 按单位隔开后的呈现（2026-09-23 待办 1.7 收尾；规格-按单位隔开后的呈现 + 审核裁定）
// 分公司领导：别单位出库只剩实物（_other）、入库单只剩实物（10-02）、利润只算本单位、周转全公司、回款本单位、范围小标；公司领导一个数不变。
const path = require('path'), fs = require('fs');
require('./clock_fixed');   // 10-04 月初设防补口：固定月中（月初头 7 天本月停在上月末，另见 d880），本演练验的是月中常态，不随真实日期漂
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
const E = '贸易分公司', TJ = '集采分公司';

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get() { return async (arg) => { S.__sent.push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } }); } });
  S.config = [{ _id: 'subscribe', id: 'T1', result: 'thing1', code: 'character_string2', time: 'time3', title: 'thing4' }];
  S.users = [
    { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sE', _openid: 'o-sE', name: '贸易业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sJ', _openid: 'o-sJ', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: TJ }
  ];
  // 2026-11-14 问1081-26：一切出库以闻喜库填的数为准（10-25），夹具出库单补 wxStatus:'done'，否则不计出货、销售额（手算：40000+55500=95500、出货 10+10=20 吨、成本 20×3000=60000 都靠它）
  const out = (id, unit, sales, sale, payStatus) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: today, party: unit + '客户', truck: '晋A' + id,
    salesOpenid: sales, orgUnit: unit, payStatus: payStatus, totalSale: sale, totalWeight: 10, exported: true,
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: sale / 10, saleAmount: sale }] });
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', voided: false, date: today.slice(0, 8) + '01', party: '山西建龙实业', settleStatus: 'settled',
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }], totalWeight: 100 },
    out('oE', E, 'o-sE', 40000, 'unpaid'),
    Object.assign(out('oJ', TJ, 'o-sJ', 55500, 'unpaid'), { stockOwner: TJ })
  ];
  S.plans = [{ _id: 'pJ', schemeCode: 'SH-J', status: 'pending', salesOpenid: 'o-sJ', orgUnit: TJ, stockOwner: TJ, customerName: '集采客户', rows: [], totalWeight: 1, createTime: new Date() }];
  S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  console.log('\n【d162】按单位隔开后的呈现');

  console.log('\n① 分公司领导拿到的单据：别单位出库只剩实物');
  let r = await call('o-bE', { action: 'qOrders' });
  const byId = {}; (r.data || []).forEach(o => { byId[o._id] = o; });
  ok(r.ok && byId.oE && !byId.oE._other && byId.oE.items[0].saleAmount === 40000, '本单位的出库单：照原样（带钱）');
  // 问1085／问1203 三本账隔离后：贸易分公司领导（无 bookAll）只得自营账，集采寄存单（货主＝集采）整张不给，连实物壳子（_other）也不出——比原来「只剩实物」更严；_other 壳子只在自营账内「别单位出库」才出，现行单位下自营账归贸易领导整本可见，无壳子可测
  ok(!byId.oJ && JSON.stringify(r.data).indexOf('55500') < 0 && JSON.stringify(r.data).indexOf('集采分公司客户') < 0 && JSON.stringify(r.data).indexOf('SJTH-oJ') < 0,
     '集采的寄存出库单：贸易领导一张都拿不到（壳子、钱、客户都没有）');
  // 2026-10-02 待办 1.7（审核报越权，d468）：入库单不再照原样，只留实物——进价、供应商、单号分公司领导拿不到
  // 越5（审核 10-02 下令）：入库单 _id 不透明、不带 date，按 _trim 认
  const in1 = (r.data || []).find(o => o._trim === true && o.mode === 'in');
  ok(in1 && !byId.in1 && in1.items[0].weight === 100 && in1.items[0].costAmount === undefined && in1.party === undefined && in1.code === undefined && in1.date === undefined, '入库单只剩实物（吨在，进价、供应商、单号、日期没有）');
  const all = (await call('o-bT', { action: 'qOrders' })).data;
  ok(all.every(o => !o._other) && all.find(o => o._id === 'oE').items[0].saleAmount === 40000 && !all.find(o => o._id === 'oJ'), '公司领导：一个 _other 都没有，自营账数不变（集采寄存单归集采账，不混入自营）');
  const bJ = { _id: 'bJ', _openid: 'o-bJ', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: TJ };
  S.users.push(bJ);
  const rJ = await call('o-bJ', { action: 'qOrders' });
  ok(rJ.ok && (rJ.data || []).filter(o => o.mode === 'out').map(o => o._id).join() === 'oJ' && (rJ.data || []).find(o => o._id === 'oJ').items[0].saleAmount === 55500 && JSON.stringify(rJ.data).indexOf('40000') < 0, '集采领导：只得集采账那张（带钱），贸易的单一张不给');
  const rJs = await call('o-bJ', { action: 'qStock', start: today.slice(0, 8) + '01', end: today });   // ③ 用
  S.users = S.users.filter(u => u._id !== 'bJ');   // 其后「集采没有领导账号」的回落场景照旧

  console.log('\n② 利润只算本单位、周转全公司');
  const kE = KPI.monthKpi(r.data, [], today), kT = KPI.monthKpi(all, [], today);
  // 2026-10-11 终审复核 P1-X2（口径变，不是为变绿）：分公司领导前端拿到的入库单被裁掉单号（BAD_EVENT）→ 先进先出来源不可靠，前端不再静默退回合并口径算出 40000／成本 0，而是 ready:false、钱 null（页面写「待核」；看板实际用服务端 uc.kpi）。公司领导整库数据照旧。
  ok(kE.ready === false && kE.sale === null && kE.gross === null && kT.sale === 40000, '销售额：贸易领导前端裁过的数据 → 待核（null，不是 40000 也不是 0），公司领导（自营账）40000');
  // 越5（审核 10-02 下令）：入库单不带日期后前端算不出周转，周转改服务端算（qUnitCost kpi，看板用的就是这份）
  // 2026-10-03 V1-3 甲①（口径变，不是为变绿）：qUnitCost 不再出 kpi（钱只认封存周），看板周转走 qBoot.unitCost.kpi——周转是吨，照实时（甲② bootServe 只换金额）
  const uk = (((await call('o-bE', { action: 'qBoot', start: '', end: '', today: today })).data || {}).unitCost || {}).kpi || {};
  ok(kE.outW === null && kT.outW === 10 && uk.turns === kT.turns && uk.turnDays === kT.turnDays, '周转：服务端 qBoot 与公司领导一致（全公司口径，出货 10 吨；分公司领导前端裁过的数据不算，取服务端 ' + uk.turns + '）');
  // 2026-10-02 待办 1.7：分公司领导拿不到进价，成本按当日指导价暂估；本例没指导价 → 成本 0、10 吨记「无进价」（noAvgW）。公司领导照旧
  // 2026-10-02 待办 1.7 补丁乙第 1 条：这里测的是前端 kpi.js 拿裁过的入库单直接算会怎样（成本 0）；看板实际用服务端 qBoot.unitCost.kpi 按真实进价算的（d490 验）
  // 2026-10-11 终审复核 P1-X2：同上，前端裁过的数据成本不再算成 0，改 null＋待核；公司领导 30000 不变。
  ok(kE.cost === null && kE.noAvgW === null && Math.abs(kT.cost - 30000) < 0.01, '成本：分公司领导前端裁过的数据 → 待核（null，不是 0）；公司领导 30000');

  console.log('\n③ 看板回款、范围小标');
  r = await call('o-bE', { action: 'qStock', start: today.slice(0, 8) + '01', end: today });
  const unpaidE = (r.data.saleAgg || []).filter(x => x._id === 'unpaid').reduce((s, x) => s + x.s, 0);
  ok(r.ok && unpaidE === 40000 && r.data.scopeTag === '', '贸易分公司领导看板：应收只有自营账 40000（集采寄存账不相加）；贸易分公司属 FULL_UNITS，无范围小标；scopeTag=' + r.data.scopeTag);
  const unpaidJ = (rJs.data.saleAgg || []).filter(x => x._id === 'unpaid').reduce((s, x) => s + x.s, 0);
  ok(rJs.ok && unpaidJ === 55500 && rJs.data.scopeTag === '' && rJs.data.bookShown === TJ, '集采分公司领导看板：应收只有本账 55500；寄存账视角不标范围小标（卡头写本账名）；scopeTag=' + rJs.data.scopeTag);
  r = await call('o-bT', { action: 'qStock', start: today.slice(0, 8) + '01', end: today });
  ok(r.ok && (r.data.saleAgg || []).filter(x => x._id === 'unpaid').reduce((s, x) => s + x.s, 0) === 40000 && r.data.scopeTag === '', '公司领导看板：自营账应收 40000（集采账归集采，不相加），没有范围小标');
  ok(OU.scopeTag({ role: 'boss', orgUnit: '山西建投智慧物联科技有限公司' }) === '智慧物联' && OU.scopeTag({ role: 'boss', orgUnit: '' }) === '' && OU.scopeTag({ role: 'keeper', orgUnit: E }) === '' && OU.scopeTag({ role: 'boss', orgUnit: TJ }) === TJ && OU.scopeTag({ role: 'boss', orgUnit: E }) === '', '小标：超 8 字用简称；老领导没填单位、非领导都不标');

  console.log('\n④ 审批页：公司领导看得出单位、回落给他批的标出来');
  r = await call('o-bT', { action: 'qPlans', status: 'pending' });
  const pj = (r.data || []).find(p => p._id === 'pJ') || {};
  ok(pj.unitTag === TJ && pj.noUnitBoss === true, '集采的计划：带单位小标；集采没有领导账号 → noUnitBoss（「集采分公司暂无领导账号，由你审批」）');
  r = await call('o-bE', { action: 'qPlans', status: 'pending' });
  ok(r.ok && !(r.data || []).length, '贸易领导：集采的计划看不到（空态「贸易分公司暂无待审批」）');

  console.log('\n⑤ 通知标题带单位简称');
  S.__sent = [];
  await call('o-sE', { action: 'submitPlan', salesManager: '贸易业务', customerName: '某客户', projectName: '项目', address: '山西省运城市闻喜县', delivery: 'self',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 5, pieces: 2, quotePrice: 3100 }] });
  const titles = S.__sent.map(x => Object.values((x.arg && x.arg.data) || {}).map(v => v && v.value).find(v => /需用计划/.test(String(v || '')))).filter(Boolean);
  ok(titles.length && titles.every(t => /^贸易 · /.test(t) && t.length <= 20), '推给领导的「需用计划」标题：' + titles.join('、'));

  console.log('\n⑥ AI、「我的」、页面');
  const sysE = asst.agentSystem({ role: 'boss', name: '集采领导', orgUnit: TJ });
  const ctxE = asst.agentContext({ role: 'boss', name: '集采领导', orgUnit: TJ });   // 问043：分单位限制挪到末尾 user 消息（agentContext），system 对同岗位固定
  ok(ctxE.indexOf('「' + TJ + '」的经营数据') >= 0 && ctxE.indexOf('这个数属于其他单位，你这边看不到。需要的话请公司领导查看。') >= 0 && sysE.indexOf('「' + TJ + '」的经营数据') < 0, 'AI：分公司领导回答带单位名、问别单位用规格那句话（在末尾 user 消息的身份段，不在 system）');
  ok(asst.agentContext({ role: 'boss', name: '贸易领导', orgUnit: E }).indexOf('经营数据') < 0, 'AI：贸易分公司领导（FULL_UNITS）同公司领导，不加分单位限制');
  ok(asst.agentContext({ role: 'boss', name: '总经理', orgUnit: '公司领导' }).indexOf('经营数据') < 0 && asst.agentSystem({ role: 'boss', name: '总经理', orgUnit: '公司领导' }).indexOf('经营数据') < 0, 'AI：公司领导不加这段（身份段、system 都没有）');
  const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
  // 2026-10-27 问150：问146 在「本月利润」后插入单位「万元」（8ce6d5f4），正则精确写出这一节点，其余不变
  // 2026-11-14 问1081-26：问499 丙／三家各自一本账（11-02 用户令，按人隔离）——看板已改成「每本账一张卡」，卡头 bfn 写本账名（cardName＝单位简称／自营），利润、毛利率、销售额、出货、平均在库、周转次数、周转天数同在这一张卡里，都是本账口径；不再有「利润卡标单位 scopeTag、两张周转卡标全公司」。
  //   手算：同一张卡（<view class="bfront"…> 到其收尾的 kwarn 之前）内须同时出现卡头 cardName、「本月利润（万元）」「周转次数（次）」「周转天数（天）」各 1 次；全 wxml 不得再有「>全公司<」标（周转不再跨账）
  { const wx = R('pages/stock/index.wxml'), bf = wx.slice(wx.indexOf('<view class="bfront"'), wx.indexOf('</block>', wx.indexOf('<view class="bfront"')));   // 问1166 删了 kwarn 灰字块，原收尾标记 class="kwarn" 找不到（indexOf＝-1 会把后面整页都圈进来）；收尾改到 bfront 所在 block 结束，圈的范围更窄、断言不变
    const cnt = (t, k) => t.split(k).length - 1;
    ok(bf.indexOf('{{cardOn ? cardOn.n : cardName}}') >= 0 && cnt(bf, '本月利润（万元）') === 1 && cnt(bf, '周转次数（次）') === 1 && cnt(bf, '周转天数（天）') === 1 && (wx.match(/>全公司</g) || []).length === 0 && !/本月利润<text class="fhu m">万元<\/text><text class="kscope"/.test(wx), '看板：每本账一张卡，卡头写本账名，利润与周转同卡本账口径，不再有「全公司」周转标'); }
  ok(!/入库单由公司统一管理/.test(R('pages/list/index.wxml')) && />\{\{scopeTag\}\}的单据<\/view>/.test(R('pages/list/index.wxml')) && /scopeTag \+ '本月暂无单据'/.test(R('pages/list/index.wxml')), '流水：范围小标只留单位名（问054-11 删解释尾巴）、空态带单位名');
  ok(/scopeTag \+ '暂无待审批'/.test(R('components/pg-approve/index.wxml')) && /暂无领导账号，由你审批/.test(R('components/pg-approve/index.wxml')), '审批页：空态、回落那行');
  // 2026-09-23 1.11 第 8 条：入口改按权限表推（permtable.entryOk），行为见 d199 ③
  const PT8 = require('../miniprogram/utils/permtable.js');
  ok(/canCustStock: [^\n]*permtable\.js'\)\.entryOk\(/.test(R('pages/mine/index.js')) && !PT8.entryOk({ role: 'boss', orgUnit: '集采分公司' }, 'custstock') && PT8.entryOk({ role: 'boss', orgUnit: '公司领导' }, 'custstock'), '「我的」：分公司领导不出客户存货这一行');
  // 10-04 18 号周报改由服务端 qWeeklyReport 出数：页面只剩标题带单位；「只算本单位」改在服务端断言（分公司领导只读本单位封存快照，别单位快照拒）
  ok(/title: tag \? '经营报告　' \+ tag : '经营报告'/.test(R('pages/report/index.js')) && /scopeTag\(me\)/.test(R('pages/report/index.js')), '经营报告：标题带单位');
  {
    const WR = require('../cloudfunctions/api/weeklyreport.js'), asked = [];
    // 问1081-34：周报闸改白名单（问1085），已撤的单位领导必拒，单位领导样本换现行集采分公司
    const UB = { _id: 'u3', role: 'boss', status: 'active', orgUnit: '集采分公司' };
    const r1 = await WR.serve(UB, { period: { kind: 'lastWeek' } }, { today: '2026-10-05', readSnapshot: async (k, w) => { asked.push(k); return { scopeKey: 'unit:' + E, period: { kind: 'lastWeek', current: w, compare: w }, snapshotStatus: 'sealed', ready: true, complete: true }; } });
    ok(asked.join() === 'unit:集采分公司' && r1 && r1.ready !== true && r1.code === 'SNAPSHOT_SCOPE_INVALID', '经营报告：分公司领导只读本单位快照，给别单位快照拒（上周）');
    // 问094-6-13（用户定 A）：自选不给单位领导，直接拒、一次快照也不读（原「自选落本单位上周」改成更严的直接拒）
    const asked2 = [], r2 = await WR.serve(UB, { period: { kind: 'custom', start: '2026-09-01', end: '2026-09-30' } }, { today: '2026-10-05', readSnapshot: async k => { asked2.push(k); return null; } });
    ok(asked2.length === 0 && r2 && r2.ready !== true && r2.code === 'NO_PERMISSION', '经营报告：分公司领导自选被拒且不读任何快照（实得 ' + (r2 && r2.code) + '）');
  }

  console.log(bad ? ('\n❌ d162 有 ' + bad + ' 处不对') : '\n✅ d162 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
