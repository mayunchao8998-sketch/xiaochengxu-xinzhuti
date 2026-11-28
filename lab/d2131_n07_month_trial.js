// d2131 · 2026-10-16 N07 月末试结：三口径（业务发生日 / 资料收到日 / 调整后入账期间）、迟到发票/待收/跨月结算列差异项、可反复重算、不写库不锁账；
// 只公司领导（含贸易分公司领导）和运维能调，单位领导/业务/库管/物采/客户/闻喜库服务端拒；寄存货和作废单不进；页面注册、入口、分享隐藏、.lite 都在。
// 反证：临时改源码（不动仓库），对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const SRC = p => path.join(ROOT, p);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flag = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MT = SRC('cloudfunctions/api/monthtrial.js');
const API = SRC('cloudfunctions/api/index.js');

const it = (w, amt, inv) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt }, inv ? { invoiced: true, invoiceNo: inv[0], invoiceDate: inv[1] } : {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  // 2026-11-03 问499 全量新红：贸易分公司领导（无 bookAll）新口径只看自营账；本夹具测「同公司领导全看」，补 bookAll:true
  S.users = [u('b', 'boss'), u('tb', 'boss', { orgUnit: '贸易分公司', bookAll: true }), u('ad', 'admin'), u('ub', 'boss', { orgUnit: '华东分公司' }),
    u('s', 'sales'), u('k', 'keeper'), u('p', 'purchase'), u('g', 'guest', { company: '立昂' }), u('w', 'wenxi')];
  S.prices = []; S.plans = []; S.requests = []; S.oplogs = [];
  S.orders = [
    { _id: 'A', mode: 'in', date: '2026-09-28', items: [it(30, 60000, ['FP-0928', '2026-10-09'])] },     // 迟到发票
    { _id: 'I', mode: 'in', date: '2026-09-20', items: [it(5, 5000, ['FP-0920', '2026-10-15'])] },      // 第二张迟到发票
    { _id: 'B', mode: 'in', date: '2026-10-31', items: [it(10, 20000, ['FP-1031', '2026-11-01'])] },    // 跨月
    { _id: 'C', mode: 'in', date: '2026-10-12', items: [it(3, 6000)] },                                  // 未收票
    { _id: 'D', mode: 'in', date: '2026-10-05', items: [it(5, 10000, ['FP-1005', '2026-10-06'])] },     // 正常
    { _id: 'E', mode: 'out', date: '2026-10-10', totalSale: 30000, totalWeight: 10, freight: 50, saleSettleStatus: 'settled', saleSettleDate: '2026-10-20', saleSettleNo: 'JS-1' },
    { _id: 'F', mode: 'out', date: '2026-09-30', totalSale: 5000, totalWeight: 2, freight: 0, saleSettleStatus: 'settled', saleSettleDate: '2026-10-03', saleSettleNo: 'JS-0' },   // 迟到结算
    { _id: 'G', mode: 'in', date: '2026-10-08', stockOwner: '外单位', items: [it(9, 99999)] },         // 寄存货不进
    { _id: 'H', mode: 'out', date: '2026-10-09', totalSale: 77777, totalWeight: 7, voided: true }       // 作废不进
  ];
}
let DBG = null;
const call = (who, ev) => { as('o-' + who); return load('cloudfunctions/api/index.js').main(Object.assign({ action: 'qMonthTrial' }, ev || {})); };
// seenYm 是任何动作进门都会盖的「本月登录过」戳（api 统一入口），不是本接口写的，快照里剔掉
const snap = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k)).sort().map(k => [k, S[k]]), (k, v) => k === 'seenYm' ? undefined : v);
async function patched(file, from, to, fn) {
  const orig = fs.readFileSync, t0 = orig.call(fs, file, 'utf8');
  if (t0.indexOf(from) < 0) throw new Error('找不到原文：' + from);
  fs.readFileSync = function (p) { let t = orig.apply(this, arguments); if (String(p) === file && typeof t === 'string') t = t.split(from).join(to); return t; };
  try { return await fn(); } finally { fs.readFileSync = orig; }
}

(async () => {
  console.log('【d2131】N07 月末试结');
  seed();
  const r = await call('b', { month: '2026-10' });
  ok(r.ok === true, '1 公司领导调通');
  const d = r.data || {};
  const T = n => (d.table || []).find(x => x.name === n) || {};
  ok(T('销售收入').occ === 30000 && T('销售收入').recv === 35000 && T('销售收入').adj === 35000, '2 销售收入三口径 30000／35000／35000（F 在 9 月发生、10 月才结算，调整后入 10 月）');
  ok(T('采购成本').occ === 36000 && T('采购成本').recv === 75000 && T('采购成本').adj === 101000, '3 采购成本三口径 36000／75000／101000（迟到两张票入 10 月，跨月和待收仍在 10 月）');
  ok(T('运费').occ === 500 && T('运费').recv === 500 && T('运费').adj === 500, '4 运费三口径都是 500（50 元/吨×10 吨，随销售结算日）');
  const tags = (d.diffs || []).map(x => x.tag + ':' + x.doc + ':' + x.amount).sort().join('|');
  ok(tags === ['迟到发票:FP-0928:60000', '迟到发票:FP-0920:5000', '迟到结算:JS-0:5000', '采购入库:C:6000', '跨月结算:FP-1031:20000'].sort().join('|'), '5 差异项五条：两张迟到发票、一条迟到结算、一条未收入库、一条跨月结算（' + tags + '）');
  ok(d.head && d.head.count === 5 && d.head.amount === 96000 && d.head.lateInvoices === 2, '6 表头：差异项 5、差异金额 96000、迟到发票 2 张');
  ok(d.foot && d.foot.amount === 96000 && d.foot.lateInvoices === 2 && d.foot.missing === 1, '7 合计：96000、迟到发票 2 张、待收资料 1 项');
  const miss = (d.diffs || []).find(x => x.doc === 'C');
  ok(miss && miss.recv === '' && miss.adjMonth === '2026-10', '8 未收的入库收到日为空（前端显示「未收」），入账期间仍是 10 月');
  ok(!(d.diffs || []).some(x => /G|H/.test(x.orderId)), '9 寄存货和作废单不进');

  // 反复重算、不写库、不锁账
  const s0 = snap();
  DBG = JSON.parse(s0);
  const r2 = await call('b', { month: '2026-10' }), r3 = await call('ad', { month: '2026-10' });
  ok(JSON.stringify(r2.data) === JSON.stringify(r.data) && JSON.stringify(r3.data) === JSON.stringify(r.data), '10 反复重算（含运维）结果一致');
  if (snap() !== s0) { const n = JSON.parse(snap()); n.forEach((e, i) => { if (JSON.stringify(e) !== JSON.stringify(DBG[i])) console.log('   变了的集合：', e[0], JSON.stringify(e[1]).slice(0, 400), JSON.stringify(DBG[i][1]).slice(0, 400)); }); }
  ok(snap() === s0, '11 重算前后所有集合逐字不变（不落库）');
  ok(d.lock === false && !Object.keys(S).some(k => /lock|closing|monthclose/i.test(k)), '12 返回 lock:false，库里没有锁账类集合');
  const mtSrc = fs.readFileSync(MT, 'utf8');
  ok(!/weeklyreport|ucweek|kpi|board|collection\(|\.add\(|\.update\(|\.set\(|\.remove\(/.test(mtSrc), '13 计算模块不碰周报、看板，也没有任何写库调用');
  const actSrc = fs.readFileSync(API, 'utf8'); const a0 = actSrc.indexOf('async function actQMonthTrial'); const aBody = actSrc.slice(a0, actSrc.indexOf('async function actQMyCredit'));
  ok(!/\.add\(|\.update\(|\.set\(|\.remove\(|db\.collection/.test(aBody), '14 接口函数里没有写库调用');

  // 越权
  for (const [who, name, want] of [['tb', '贸易分公司领导', true], ['ad', '运维', true], ['ub', '单位领导（华东分公司）', false], ['s', '业务经理', false], ['k', '库管', false], ['p', '物采', false], ['g', '客户', false], ['w', '闻喜库', false]]) {
    const x = await call(who, { month: '2026-10' });
    ok((x.ok === true) === want, '15 ' + name + (want ? ' 能调' : ' 被拒') + (want ? '' : '（回包无数据：' + !(x.data && x.data.table) + '）'));
  }
  const bm = await call('b', { month: '2026-13' }), bm2 = await call('b', { month: 'abc' });
  ok(bm.ok === false && bm2.ok === false, '16 月份格式不对被拒');
  const def = await call('b', {});
  ok(def.ok === true && /^\d{4}-\d{2}$/.test(def.data.month), '17 不传月份＝当月');
  const salesBody = JSON.stringify((await call('s', { month: '2026-10' })));
  ok(!/60000|FP-0928/.test(salesBody), '18 被拒回包里没有金额和票号');

  // 前端
  const aj = JSON.parse(fs.readFileSync(SRC('miniprogram/app.json'), 'utf8'));
  ok((aj.subpackages || aj.subPackages || []).some(p => p.root === 'pages/monthtrial' && p.pages.indexOf('index') >= 0 && p.pages.indexOf('diff') >= 0), '19 app.json 注册了 monthtrial/index 和 diff');
  // app.js 属冻结树（d1881），不往 SHARE_HIDE 里加；两页自己在 onLoad 里隐藏分享菜单
  ok(['index', 'diff'].every(f => /hideShareMenu\(\{ menus: \['shareAppMessage', 'shareTimeline'\] \}\)/.test(fs.readFileSync(SRC('miniprogram/pages/monthtrial/' + f + '.js'), 'utf8'))), '20 两页自己隐藏分享菜单（不动冻结的 app.js）');
  const mw = fs.readFileSync(SRC('miniprogram/pages/mine/index.wxml'), 'utf8');
  // 问117：月末试结收进「更多工具」二级页，仍与预付额度同一开关 canFund（预付额度格在我的页 wx:if canFund 原样）
  const mtw = fs.readFileSync(SRC('miniprogram/pages/aimem/moretools.wxml'), 'utf8'), mtj = fs.readFileSync(SRC('miniprogram/pages/aimem/moretools.js'), 'utf8');
  ok(/wx:if="\{\{trial\}\}" bindtap="goMonthTrial"/.test(mtw) && /trial: !!\(\(m === 'fund' \|\| m === 'ops'\) && f\.canFund\)/.test(mtj) && /wx:if="\{\{canFund\}\}" bindtap="goClimit"/.test(mw) && /wx:if="\{\{showMore\}\}" bindtap="goMoreTools"/.test(mw), '21 月末试结（更多工具页）与预付额度同一开关 canFund');
  const pj = fs.readFileSync(SRC('miniprogram/pages/monthtrial/index.js'), 'utf8');
  ok(/vr !== 'boss' && vr !== 'admin'/.test(pj) && /fundSeeOk/.test(pj), '22 列表页进门按岗位和 fundSeeOk 挡');
  const dw = fs.readFileSync(SRC('miniprogram/pages/monthtrial/diff.wxml'), 'utf8'), iw = fs.readFileSync(SRC('miniprogram/pages/monthtrial/index.wxml'), 'utf8');
  ok(/未收/.test(dw) && /待收资料/.test(dw) && /迟到发票/.test(dw), '23 差异清单页有「未收」「待收资料」「迟到发票」');
  ok(!/·/.test(dw + iw), '24 两页都没有「·」串数');
  const ws = fs.readFileSync(SRC('miniprogram/pages/monthtrial/index.wxss'), 'utf8');
  ok(/\.lite \.card\{[^}]*backdrop-filter:none/.test(ws) && /lite \? 'lite'/.test(iw) && /lite \? 'lite'/.test(dw), '25 .lite 降级帧：实底、无 blur，两页都挂 lite 类');

  // 反证
  console.log('\n反证');
  {
    const x = await patched(API, 'if (!fundSeeOk(me) && !bkUnit) return fail(NOPE_MSG);\n  const cur = beijingToday', '\n  const cur = beijingToday', () => call('s', { month: '2026-10' }));
    flag(x.ok === true, '反证 a 撤掉 fundSeeOk 闸 → 业务经理能调（断言 15 变红）');
  }
  {
    const m = load('cloudfunctions/api/monthtrial.js');
    const run = () => m.trial({ orders: S.orders, prices: [], month: '2026-10', lineCost: (i) => ({ amount: i.costAmount || 0 }) });
    const base = run();
    const m2 = await patched(MT, "const r = recv || occ; const lo = r < M ? r : M; return occ > lo ? occ : lo;", "return occ;", async () => load('cloudfunctions/api/monthtrial.js'));
    const y = m2.trial({ orders: S.orders, prices: [], month: '2026-10', lineCost: (i) => ({ amount: i.costAmount || 0 }) });
    flag(base.table[1].adj === 101000 && y.table[1].adj !== 101000, '反证 b 调整后入账改成=发生月 → 采购成本调整后不再是 101000（断言 3 变红）');
    const z = await patched(MT, "if (!o || o.voided === true || String(o.stockOwner || '') !== String(opts.book || '')) return;", "if (!o) return;", async () => load('cloudfunctions/api/monthtrial.js'));
    const zz = z.trial({ orders: S.orders, prices: [], month: '2026-10', lineCost: (i) => ({ amount: i.costAmount || 0 }) });
    flag(zz.table[0].occ !== 30000 || zz.table[1].occ !== 36000, '反证 c 撤掉寄存货／作废单剔除 → 发生日口径变数（断言 2／3／9 变红）');
    const w = await patched(MT, "else if (oM === M && !rM) tag", "else if (false) tag", async () => load('cloudfunctions/api/monthtrial.js'));
    const ww = w.trial({ orders: S.orders, prices: [], month: '2026-10', lineCost: (i) => ({ amount: i.costAmount || 0 }) });
    flag(ww.head.count !== 5, '反证 d 撤掉「当月发生、没收到」差异分支 → 差异项数少一条（断言 6 变红）');
    const v = await patched(MT, "month: M, lock: false,", "month: M, lock: true,", async () => load('cloudfunctions/api/monthtrial.js'));
    flag(v.trial({ orders: [], prices: [], month: '2026-10', lineCost: () => ({ amount: 0 }) }).lock === true, '反证 e 改成 lock:true → 断言 12 变红');
  }
  {
    const x = await patched(API, "  // pii-whitelist: 只回月度汇总金额和单号、日期、差异类型，以及本月利润最大／拖累三单的客户名（仅公司领导和运维可调，本就看全部客户）；不带人员、电话、车牌\n", "  await db.collection('monthtrial_log').add({ data: { at: Date.now() } });\n", async () => {
      seed(); const a = snap(); await call('b', { month: '2026-10' }); return snap() !== a;
    });
    flag(x === true, '反证 f 让接口写一条日志 → 库前后不一致（断言 11 变红）');
  }
  console.log(bad ? '\n❌ d2131 有 ' + bad + ' 项红' : '\n✅ d2131 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d2131 异常', e); process.exit(2); });
