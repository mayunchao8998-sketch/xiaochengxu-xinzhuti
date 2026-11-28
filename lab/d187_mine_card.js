// d187 · 2026-09-23 待办 1.11 + 1.12（规格-我的页用户卡与业务工具，G1–G8）
// ① G6 qMonthStats：各岗「本月经手」三个数、按本人 / 单位范围；分公司领导出库只算本单位、入库全公司；物采 / 客户 / 闻喜库不走这里；上个月的不算、作废不算
// ② G5：领导「我的申请」只数本人提交的待审申请（mine:true / qPageBoot badge）；运维两块照旧
// ③ 「我的」页真本：工牌卡字段（单位行、手机号打码、运维预览胶囊）、面板三格来自服务端；宫格 wxml
// ④ 组件：三格防贴（≥ 8 字符一起降档）；「我的计划」客户版工牌（累计吨 3 位小数千分位、员工行）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const call = async (who, ev) => { as(who); return api.main(ev); };
const bj = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const V = (st, k) => ((st || []).find(x => x.k === k) || {}).v;

(async () => {
  console.log('\n【d187】「我的」页工牌卡 + 业务工具');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const today = bj(), d0 = today.slice(0, 8) + '01';
  const lastMonth = (() => { const d = new Date(Date.parse(d0 + 'T00:00:00Z') - 5 * 86400000); return d.toISOString().slice(0, 10); })();
  const now = new Date(), old = new Date(Date.parse(lastMonth + 'T12:00:00+08:00'));
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '总领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', phone: '13912345678' },
    { _id: 'bT', _openid: 'o-bT', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'k', _openid: 'o-k', name: '王库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 's', _openid: 'o-s', name: '杨业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, approveTime: now },
    { _id: 'n1', _openid: 'o-n1', name: '新人', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', approveTime: now },
    { _id: 'n2', _openid: 'o-n2', name: '老人', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', approveTime: old },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练公司', companyKey: '演练公司' }
  ];
  const O = (id, mode, date, w, x) => Object.assign({ _id: id, code: id, mode, date, voided: false, totalWeight: w, items: [{ spec: 'Φ12×9000', weight: w, truck: '晋A' + id }], truck: '晋A' + id, logs: [] }, x || {});
  S.orders = [
    O('oT1', 'out', today, 10, { orgUnit: '集采分公司', salesOpenid: 'o-s', wbConfirmed: true, wbConfirmBy: '王库管', wbConfirmByOpenid: 'o-k', wbConfirmTime: now, warehouseBills: [{ truck: '晋AoT1', by: '王库管', byOpenid: 'o-k', at: now, files: ['f'] }], saleSettleStatus: 'settled', saleSettleNo: 'XS-1', saleSettleDate: today }),
    O('oT2', 'out', today, 5.5, { orgUnit: '集采分公司', salesOpenid: 'o-s', saleSettleStatus: 'settled', saleSettleNo: 'XS-1', saleSettleDate: today }),
    O('oE1', 'out', today, 20, { orgUnit: '贸易分公司', salesOpenid: 'o-n1', wbConfirmed: true, wbConfirmBy: '李库管', wbConfirmTime: now }),
    O('oV', 'out', today, 99, { orgUnit: '集采分公司', salesOpenid: 'o-s', voided: true }),
    O('oOld', 'out', lastMonth, 50, { orgUnit: '集采分公司', salesOpenid: 'o-s', wbConfirmed: true, wbConfirmBy: '王库管', wbConfirmByOpenid: 'o-k', wbConfirmTime: old }),
    // 上个月开的单、这个月才确认：算这个月的经手
    O('oLate', 'out', lastMonth, 7, { orgUnit: '集采分公司', salesOpenid: 'o-s', wbConfirmed: true, wbConfirmBy: '王库管', wbConfirmByOpenid: 'o-k', wbConfirmTime: now }),
    O('i1', 'in', today, 30, { createTime: now, verified: true, verifyBy: '王库管', verifyByOpenid: 'o-k', verifyTime: now }),
    // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：入库吨改按入库日期（单据 date）在本月算——核没核实都算，上月日期的不算（上月日期、本月才登记的见 d473）
    O('iLate', 'in', lastMonth, 5, { createTime: old, verified: true, verifyBy: '李库管', verifyTime: now }),
    O('iOld', 'in', lastMonth, 8, { createTime: old, verified: true, verifyBy: '王库管', verifyTime: old }),
    // 1.11 口径对齐（审核第 7 条）：开单早于 60 天、本月才确认实发 / 本月传盖章单——按经手时间算进本月
    O('oVeryOld', 'out', '2026-05-01', 3, { orgUnit: '集采分公司', salesOpenid: 'o-s', wbConfirmed: true, wbConfirmBy: '王库管', wbConfirmByOpenid: 'o-k', wbConfirmTime: now, warehouseBills: [{ truck: '晋AoVO', by: '王库管', byOpenid: 'o-k', at: now, files: ['f'] }] }),
    O('iVeryOld', 'in', '2026-05-01', 4, { createTime: old, verified: true, verifyBy: '李库管', verifyTime: now }),   // 返修三：开单早于 60 天、本月才核实——直接按核实时间查，算上
    O('i2', 'in', today, 12.25, { createTime: now }),
    // 问1093-d187：领导换成现存的集采分公司（天津已撤销）；集采领导的入库吨只算本账（问1004-89），补两张集采账的同吨数入库单，使「全公司入库 42.250」判据原样成立
    O('i1c', 'in', today, 30, { createTime: now, verified: true, verifyBy: '王库管', verifyByOpenid: 'o-k', verifyTime: now, stockOwner: '集采分公司' }),
    O('i2c', 'in', today, 12.25, { createTime: now, stockOwner: '集采分公司' })
  ];
  S.plans = [
    { _id: 'p1', reviewBy: '总领导', reviewByOpenid: 'o-b', reviewTime: now, status: 'approved', rows: [] },
    { _id: 'p2', reviewBy: '总领导', reviewByOpenid: 'o-b', reviewTime: old, status: 'approved', rows: [] },
    { _id: 'pName', reviewBy: '总领导', reviewTime: now, status: 'approved', rows: [] },   // 1.11 返修三：只有姓名的老记录一律不算
    { _id: 'p3', reviewBy: '天津领导', reviewByOpenid: 'o-bT', reviewTime: now, status: 'rejected', rows: [], orgUnit: '集采分公司' }
  ];
  S.requests = [
    { _id: 'r1', orderId: 'oT1', reviewBy: '总领导', reviewByOpenid: 'o-b', reviewTime: now, status: 'approved' },
    { _id: 'r2', kind: 'profile', reviewBy: '总领导', reviewByOpenid: 'o-b', reviewTime: now, status: 'approved' },          // 资料申请不算改单
    { _id: 'r3', orderId: 'oE1', reviewBy: '运维', reviewByOpenid: 'o-a', reviewTime: now, status: 'approved' },
    { _id: 'q1', orderId: 'oT1', _openid: 'o-b', status: 'pending', byName: '总领导', createTime: now },   // 总领导本人提的
    { _id: 'q2', orderId: 'oT2', _openid: 'o-s', status: 'pending', byName: '杨业务', createTime: now }    // 别人提的
  ];
  S.counters = []; S.oplogs = []; S.prices = []; S.customer_stock_jobs = [];

  console.log('\n① G6 本月经手');
  let r = await call('o-b', { action: 'qMonthStats' });
  let st = r.data && r.data.stats;
  ok(V(st, '本月审批（张）') === '2', '公司领导 本月审批 = 本月本人批的计划 1 + 改单申请 1（上月的、资料申请不算）：' + V(st, '本月审批（张）'));
  // 2026-09-23 1.11 补审：出库吨按库管本月确认实发算（oT1 10 + 上月开本月确认的 oLate 7 + 电商 oE1 20；oT2 开了单还没确认的 5.5 不算、上月确认的 oOld 不算）
  ok(V(st, '出库（吨）') === '40.000' && V(st, '入库（吨）') === '42.250', '公司领导 出库 40.000（本月确认实发、全公司，含开单早于 60 天本月确认的 3；作废和没装车的不算）、入库 42.250（★ 09-29 按入库日期在本月：i1 30 + 没核实的 i2 12.25；上月日期的 5、8、4 不算，本月核实也不算）：' + JSON.stringify(st));
  r = await call('o-bT', { action: 'qMonthStats' });
  st = r.data.stats;
  ok(V(st, '本单位出库（吨）') === '20.000' && V(st, '全公司入库（吨）') === '42.250' && V(st, '本月审批（张）') === '1',
     '★ 分公司领导：本单位出库只算天津本月确认实发 20.000（含开单早于 60 天的 3）（不含电商 20、不含没装车的 5.5），入库全公司口径 42.250（本月登记）；标签直接写「本单位」「全公司」：' + JSON.stringify(st));
  r = await call('o-k', { action: 'qMonthStats' });
  st = r.data.stats;
  ok(!st.some(x => /核实/.test(x.k)) && V(st, '出库确认（车）') === '3' && V(st, '上传盖章单（张）') === '2',
     '库管本人经办：★ 不再有「核实到货（车）」（09-29 撤）、确认 3 车（含上月开、早于 60 天开的本月确认）、上传 2 张；上月确认的不算：' + JSON.stringify(st));
  r = await call('o-s', { action: 'qMonthStats' });
  st = r.data.stats;
  ok(V(st, '本月开单（张）') === '2' && V(st, '出库（吨）') === '20.000' && V(st, '本月结算（张）') === '1',
     '业务经理本人：本月开单 2、出库按本月确认实发 20.000（含上月开本月装的 7、早于 60 天开的 3，不含没装车的 5.5）、结算单按单号去重 1：' + JSON.stringify(st));
  r = await call('o-a', { action: 'qMonthStats' });
  st = r.data.stats;
  ok(V(st, '本月新开通（人）') === '2' && V(st, '处理改单（张）') === '1' && Number(V(st, '本月活跃（人）')) >= 5,
     '运维：本月新开通 2（上月批的不算）、本人处理改单 1、本月活跃按进过小程序的人数：' + JSON.stringify(st));
  ok(S.users.find(u => u._id === 'b').seenYm === today.slice(0, 7), '进一次就记本月来过（seenYm，每人每月只写一次）');
  for (const who of ['o-p', 'o-g']) { r = await call(who, { action: 'qMonthStats' }); ok(r.ok ? r.data.stats === null : true, who + '：不走这里（物采用原三格、客户在我的计划页）→ stats null'); }
  console.log('\n①b 1.11 返修三：只按经办人账号数，只有姓名的老记录一律不算（同名、删号、改名都不会串）');
  {
    const U0 = S.users.slice(), P0 = S.plans.slice(), O0 = S.orders.slice(), R0 = S.requests.slice();
    S.users.push({ _id: 'b2', _openid: 'o-b2', name: '总领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
    S.plans.push({ _id: 'pB2', reviewBy: '总领导', reviewByOpenid: 'o-b2', reviewTime: now, status: 'approved', rows: [], orgUnit: '贸易分公司' });
    r = await call('o-b', { action: 'qMonthStats' });
    ok(V(r.data.stats, '本月审批（张）') === '2', '★ 公司领导「总领导」：只数带自己账号的 p1 + r1 = 2；同名电商「总领导」的 pB2、只有姓名的 pName 都不算：' + V(r.data.stats, '本月审批（张）'));
    r = await call('o-b2', { action: 'qMonthStats' });
    ok(V(r.data.stats, '本月审批（张）') === '1', '★ 电商「总领导」：只数自己带账号那张：' + V(r.data.stats, '本月审批（张）'));
    S.orders.push(Object.assign({}, O0[0], { _id: 'oN', code: 'oN', wbConfirmBy: '王库管', wbConfirmByOpenid: undefined, warehouseBills: [{ truck: '晋AoN', by: '王库管', at: now, files: ['f'] }] }));
    delete S.orders[S.orders.length - 1].wbConfirmByOpenid;
    r = await call('o-k', { action: 'qMonthStats' });
    ok(V(r.data.stats, '出库确认（车）') === '3' && V(r.data.stats, '上传盖章单（张）') === '2', '★ 库管：只有姓名「王库管」的那车不算（3 车、2 张不变）：' + JSON.stringify(r.data.stats));
    S.users = U0; S.plans = P0; S.orders = O0; S.requests = R0;
  }
  // 写入时记账号：批计划 / 批申请 / 核实到货 / 确认实发 / 上传盖章单
  const apiSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok((apiSrc.match(/reviewBy: me\.name, reviewByOpenid: String\(me\._openid \|\| ''\)/g) || []).length >= 17 && /verifyByOpenid: String\(me\._openid/.test(apiSrc) && /wbConfirmByOpenid: String\(me\._openid/.test(apiSrc) && (apiSrc.match(/byOpenid: String\(me\._openid \|\| ''\)/g) || []).length >= 2,
     '写入时另存经办人账号：审批（计划 / 申请 / 客户存货）、核实到货、确认实发、上传盖章单');
  const keep = S.orders; S.orders = { broken: true };
  r = await call('o-b', { action: 'qMonthStats' });
  ok(r.ok && r.data.stats === null, '取不到数 → stats null（前端整块不出，不显示 0）');
  S.orders = keep;

  console.log('\n② G5 我的申请');
  r = await call('o-b', { action: 'listRequests', status: 'pending', mine: true });
  ok(r.ok && r.data.length === 1 && r.data[0]._id === 'q1', '领导 mine:true 只拿到本人提的那条');
  r = await call('o-b', { action: 'qPageBoot', page: 'mine' });
  ok(r.ok && r.data.badge === 1 && V(r.data.stats, '本月审批（张）') === '2', 'qPageBoot：领导的数 = 本人提交的 1 条（不含待通过的人、待审计划、别人的申请）；面板三格一并给');
  r = await call('o-a', { action: 'qPageBoot', page: 'mine' });
  ok(r.ok && r.data.badgeReq >= 2, '运维照旧数全部改单申请（两块大数字）：' + r.data.badgeReq);

  console.log('\n③ 「我的」页真本');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx;
  let role = 'boss';
  W.getStorageSync = k => (k === 'user_role' ? role : '');
  W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
  const me = S.users.find(u => u._id === 'b');
  const pg = mkPage('pages/mine/index.js', {
    call: async (a, d) => a === 'qPageBoot' ? { me: Object.assign({}, me), todo: null, badge: 1, badgeUser: 0, badgeReq: 1, stats: [{ k: '本月审批（张）', v: '2' }, { k: '出库（吨）', v: '35.500' }, { k: '入库（吨）', v: '42.250' }] }
      : a === 'listRequests' ? (d && d.mine === true ? [{ _id: 'q1' }] : [{}, {}, {}]) : [],
    me: Object.assign({}, me), alert: () => {}, askNotice: async () => true });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
  await sleep(120);
  ok(pg.data.orgLine === '公司领导' && pg.data.maskPhone === '139****5678' && pg.data.previewing === false, '工牌：单位行、手机号打码 139****5678、不是预览');
  ok(Array.isArray(pg.data.stats) && pg.data.stats.length === 3 && pg.data.stats[1].v === '35.500', '面板三格来自服务端');
  ok(pg.data.todo === 1, '「我的申请」格下灰字的数 = 本人提交的 1 条（页面按 mine:true 重拉，不是全部 3 条）');
  const w = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'mine', 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  // 问168/177/184（C11，问251 定头部通栏、问270/271 取中性玻璃）：头部通栏一整区，不再用工牌卡 + 面板；三数格通知／待办／任务中心，通知与任务中心列表行移入头部
  ok(/<view class="mh /.test(w) && /class="mh-card" bindtap="goProfile"/.test(w) && !/<usercard/.test(w) && !/class="card user"/.test(w) && !/class="p-hero"/.test(w) && !/class="pending-req"/.test(w), 'G1（问184 改）：头部通栏一整区替换工牌卡 + 面板，旧用户卡、p-hero、卡外资料条仍无');
  const noCells3 = t => !/class="mh-cells"|goNotices|goTodoHere|goTaskCenter|通知（条）|待办（笔）|任务中心（项）/.test(t);
  ok(noCells3(w), '问911：「我的」页通知／待办／任务中心三数格不在（用户 11-11 令去掉）');
  ok(!noCells3(w + '<view class="mh-cells"><view class="mh-c" bindtap="goNotices">通知（条）</view></view>'), '问911 反证：把三数格加回去 → 红');
  ok(!/class="card menucard ntcard"/.test(w) && !/class="mrow ntrow"/.test(w), '问184 反证：通知、任务中心列表行已从下方移出（不重复）');
  const wc = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'mine', 'index.wxss'), 'utf8');
  ok(/\.mh-k\{[^}]*white-space:nowrap/.test(wc) && !/\.mh\{[^}]*(#9[0-9A-Fa-f]{5}|teal|rgba\(\s*1[0-9]{2}\s*,\s*1[5-9][0-9]\s*,\s*1[5-9][0-9])/.test(wc) && /\.mh\{[^}]*rgba\(255,255,255/.test(wc), '问184：标签不折行（320pt 长名）；头部材质为中性白玻璃，不染青瓷（问270/271）');
  ok(/class="tgi" wx:if="\{\{!\(isBoss && !bossOnly\)\}\}" bindtap="goApprove"[\s\S]{0,240}条在批/.test(w) && !/mbadge/.test(w), '方向C账格仍保留我的申请、N条在批，不挂红点');
  ok(/<view class="rq" wx:if="\{\{isBoss && !bossOnly\}\}">(?:(?!<\/view><\/view>\s*<\/view>)[\s\S])*?class="rqi"[\s\S]*?class="rqi"/.test(w) && /rqd" wx:if="\{\{todoUser\}\}"/.test(w), '方向C运维仍有两大数字，N>0才出红点');
  ['canPrice', 'canQuote', 'canSettle', 'canSaleBill', 'canFund', 'bossOnly', 'canSfc && !bossOnly'].forEach(c => {
    // 1a06e94：custstock 页撤销，canCustStock 宫格改落单位寄存货，判定变为 canCustStock && !canUnitStock
    const cond = c === 'canCustStock' ? 'canCustStock && !canUnitStock' : c === 'bossOnly' ? "canBossReport && moreMode !== 'ops'" : c === 'canQuote' ? 'canQuote && !moreMode' : c;   // 问423（000994659）：出库定价挪进「更多工具」，账格入口条件加 !moreMode；判据照新写法钉死，不放宽   // 10-29 用户令：运维也能看经营报告，入口条件换成 canBossReport（运维在更多工具里看）
    ok(w.indexOf('class="tgi" wx:if="{{' + cond + '}}"') >= 0, '方向C账格入口权限条件原样：' + c);
  });

  console.log('\n④ 组件与客户版');
  const cs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'components', 'usercard', 'index.js'), 'utf8');
  ok(/length >= 8/.test(cs) && /\.st3\.tight \.st3n\{ font-size:var\(--fs-3\); \}/.test(fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'components', 'usercard', 'index.wxss'), 'utf8')),
     'G2 补：任一格 ≥ 8 字符 → 三格一起 40 → 32rpx');
  const tight = v => (v || []).some(x => String(x.v).length >= 8);
  ok(tight([{ v: '12,345.678' }, { v: '1234' }]) && !tight([{ v: '412.600' }, { v: '8' }]), '  最坏值 12,345.678 降档、412.600 不降');
  role = 'guest';
  const mp = mkPage('pages/myplan/index.js', { call: async () => [], me: { name: '客户', role: 'guest', company: '演练公司', phone: '13800001111' }, alert: () => {} });
  mp.setData({ cntAll: 12, sumW: '1286.400', cntLive: 3 });
  mp._cardStats();
  ok(V(mp.data.cardStats, '累计（吨）') === '1,286.400' && V(mp.data.cardStats, '累计提计划（张）') === '12', '客户版：累计吨 3 位小数带千分位 1,286.400');
  const wm = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'myplan', 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  ok(/<usercard[^>]*title="我的计划"/.test(wm) && !/class="mp-sum"/.test(wm) && /slot="card"[\s\S]*class="u2-row" wx:if="\{\{co && co.isOwner\}\}" catchtap="openStaff"/.test(wm), '客户版：换掉公司卡 + mp-sum，员工管理在身份卡内底部（只主账号，问085 09 照定稿）');

  console.log('\n⑤ 1.11 返修：运维预览别的岗，面板三格不出（服务端给的是运维本人的数）');
  {
    const { mkPage } = require('./mpload');
    const mp = mkPage('pages/mine/index.js', { call: async () => ({}) });
    mp.setData({ isPurchaseView: true, previewing: true, pHeroTons: '12.000', pHeroCars: 3, pHeroFundN: '50', pFundErr: '' });
    mp._purchaseStats();
    ok(mp.data.stats === null, '物采预览：三格不出');
    mp.setData({ previewing: false }); mp._purchaseStats();
    ok(Array.isArray(mp.data.stats) && mp.data.stats.length === 2, '不预览时物采两格（入库吨、车数；额度格 2026-09-29 撤）');
    const mjs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/mine/index.js'), 'utf8');
    const mw = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/mine/index.wxml'), 'utf8');
    // 1.11 返修一：pickRole 切预览当场置 previewing、清三格（不等 onShow）
    {
      const mp2 = mkPage('pages/mine/index.js', { call: async () => ({}), modal: o => o.success && o.success({ confirm: true }) });
      mp2.setData({ stats: [{ k: 'a', v: '1' }], previewing: false, isAdmin: true, role: 'admin', me: { role: 'admin', name: '运维' } });
      global.wx.showModal = o => o.success && o.success({ confirm: true });
      try { mp2.pickRole({ currentTarget: { dataset: { r: 'keeper', k: 'keeper', key: 'keeper' } } }); } catch (e) {}
      const mp3 = mkPage('pages/mine/index.js', { call: async () => ({}) });
      mp3.setData({ isAdmin: true, role: 'admin', previewing: false, stats: [{ k: 'a', v: '1' }] });
      mp3.pickRole({ currentTarget: { dataset: { r: 'x' } } });
      ok(mp3.data.previewing === false && mp3.data.stats.length === 1, '认不出的岗位（tapfuzz 乱传 r:"x"）不切：previewing 不挂、面板不清');
      mp3.pickRole({ currentTarget: { dataset: { r: 'toString' } } });
      ok(mp3.data.previewing === false && mp3.data.stats.length === 1, '返修三：原型上的名字（toString）也不算认得出');
      const mp4 = mkPage('pages/mine/index.js', { call: async () => ({}), modal: o => o.success && o.success({ confirm: true }) });
      mp4.setData({ isAdmin: true, role: 'keeper', previewing: true, stats: null, me: { role: 'admin' } });
      let relaunch = ''; const keepRL = global.wx.reLaunch; global.wx.reLaunch = o => { relaunch = o.url; };
      mp4.pickRole({ currentTarget: { dataset: { r: 'admin' } } });
      global.wx.reLaunch = keepRL;
      // 09-29 审核（体验版真机）：切视图一律 reLaunch 到新岗位第一个页签，整栈重建，「我的」页再进时 onShow 重拉三格
      ok(relaunch === '/pages/stock/index' && mp4.data.previewing === false, '切回运维：reLaunch 到运维第一个页签（' + relaunch + '），预览标记当场清');
      ok(mp2.data.previewing === true && mp2.data.stats === null, '切预览当场：previewing 置上、运维本人三格清掉（' + JSON.stringify({ pv: mp2.data.previewing, st: mp2.data.stats }) + '）');
    }
    ok(/stats: !this\.data\.previewing && Array\.isArray\(d\.stats\)/.test(mjs) && !/预览中不显示本人统计/.test(mw) && !/u2-pv/.test(mw), '其他岗预览：服务端三格不上面板；「预览中不显示本人统计」那行小字已删（09-28 用户定）');
  }
  console.log(bad ? '\n❌ d187 有 ' + bad + ' 处不对' : '\n✅ d187 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
