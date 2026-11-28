// d186 · 2026-09-23 待办 1.14 + 1.15（总表 D15 / D14，用户定）：每日指导价 · 报价；客户今日报价；领导看板看库存。
// ① 算法（utils/dailyquote.js，与 api 逐字镜像）：自提 = 建龙价 − 90 + 加价（默认 15）、送货 = 建龙价 + 加价 + 地区运费（09-29 用户令改，数由 d477 钉）；未更新 / 节假日口径
// ② 客户接口 qGuestQuotes：只给算好的自提价 / 送货价 / 涨跌——**没有建龙价和加价**；地区可选、没选按地址带出
// ③ 看板真本（mkPage）：领导、业务经理、运维有这块，库管 / 物采没有；调加价只在页面内存（不存、不发），测算中琥珀提示，离开看板回 +15
// ④ D14：首屏没动（preflight【三十九】另钉）；1.15 规格结存领导看得到、没有导出钮
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const DQ = require('../miniprogram/utils/dailyquote.js');
const { FREIGHT } = require('../miniprogram/utils/freight.js');
const H = require('../miniprogram/utils/holiday.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bj = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

(async () => {
  console.log('\n【d186】每日指导价 · 报价');
  console.log('\n① 算法');
  const P = (date, cat, dia, mill) => ({ date, category: cat, diameter: dia, mill });
  let info = DQ.latest([P('2026-09-22', '螺纹钢', 12, 3540), P('2026-09-23', '螺纹钢', 12, 3560), P('2026-09-23', '螺纹钢', 14, 3500), P('2026-09-23', '盘螺', 8, 3700)], '2026-09-23');
  let rs = DQ.rows(info, '螺纹钢', null, 5);
  ok(info.date === '2026-09-23' && !info.stale, '今天的价录了：不算未更新');
  ok(rs[0].dia === 12 && rs[0].p1 === 3485 && rs[0].p2 === 3580 && rs[0].chg === 20, 'Φ12：自提 = 3560 − 90 + 15 = 3485，送货 = 3560 + 15 + 5 = 3580，较昨日 +20');
  ok(rs[1].dia === 14 && rs[1].chg === 0, 'Φ14 只有一期：涨跌不瞎算');
  rs = DQ.rows(info, '螺纹钢', dia => (dia === 12 ? 100 : -20), 0);
  ok(rs[0].p1 === 3570 && rs[1].p1 === 3390, '加价按规格给、可正可负（+100 / −20，自提再减 90）');
  info = DQ.latest([P('2026-09-21', '螺纹钢', 12, 3530), P('2026-09-22', '螺纹钢', 12, 3540)], '2026-09-23');
  ok(info.stale && info.date === '2026-09-22' && DQ.rows(info, '螺纹钢', null, 0)[0].chg === 0, '工作日今天没录：未更新、显示最近一期、涨跌不给');
  ok(H.isWorkday('2026-09-26') === false && H.prevWorkday('2026-09-26') === '2026-09-24', '（日历：09-26 非工作日，归 09-24）');
  info = DQ.latest([P('2026-09-24', '螺纹钢', 12, 3550), P('2026-09-26', '螺纹钢', 12, 9999)], '2026-09-26');
  ok(!info.stale && info.date === '2026-09-24' && info.byKey['螺纹钢|12'].mill === 3550, '非工作日：看前一个工作日的价、不算未更新；非工作日录的价不认');
  ok(DQ.regionOf('山西省忻州市忻府区某工地', FREIGHT) === '忻州市 忻府区' && DQ.regionOf('', FREIGHT) === '客户自提' && DQ.regionOf('太原市小店区', FREIGHT) === '太原市区', '地址 → 运费地区；对不上回客户自提');
  ok(DQ.freightOf('忻州市 忻府区', FREIGHT) === 5 && DQ.signed(-9) === '−9' && DQ.money(12345) === '12,345', '运费、带符号、千分位');

  console.log('\n② 客户接口：只给结果，不给建龙价和加价');
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const today = bj();
  const w0 = H.isWorkday(today) === false ? H.prevWorkday(today) : today;
  const w1 = H.prevWorkday((() => { const d = new Date(w0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })());
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户公司', companyKey: '演练客户公司' },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  S.orders = [{ _id: 'i1', mode: 'in', voided: false, date: w1, items: [{ spec: 'Φ12×9000', weight: 30 }] }];
  S.prices = [{ _id: 'p1', date: w1, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3540 }] },
              { _id: 'p2', date: w0, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3561 }, { category: '盘螺', diameter: 8, mill: 3707 }] }];
  S.plans = [{ _id: 'pl', _openid: 'o-g', address: '山西省忻州市忻府区演练工地', createTime: new Date(), rows: [] }];
  as('o-g');
  let r = await api.main({ action: 'qGuestQuotes' });
  const dq = r.data && r.data.dq;
  const row = dq && dq.cats[0].rows[0];
  ok(r.ok && dq && dq.region === '忻州市 忻府区', '地区按本公司最近一张计划的地址带出：' + (dq && dq.region));
  ok(row && row.p1 === '3,486' && row.p2 === '3,581' && row.chg === '+21' && row.up === true, '客户看到的：自提 3561−90+15 = 3,486、送到忻府 3561+15+5 = 3,581、较昨日 +21');
  const js = JSON.stringify(dq);
  ok(!/"(mill|add|base|spread)"/.test(js) && js.indexOf('3561') < 0 && js.indexOf('3,561') < 0 && js.indexOf('3707') < 0,
     '★ 下发里没有建龙价、加价、价差字段，建龙价数值本身也不出现');
  ok(Object.keys(row).sort().join() === 'chg,p1,p2,s,up', '每行只这五格（白名单）：' + Object.keys(row).join());
  ok(!/未更新|没录/.test(js), '客户那块不说「未更新」');
  r = await api.main({ action: 'qGuestQuotes', region: '阳泉市 平定' });
  ok(r.data.dq.region === '阳泉市 平定' && r.data.dq.cats[0].rows[0].p2 === '3,567', '客户自己改地区：按那里的运费（平定 −9 → 3,567）');
  r = await api.main({ action: 'qGuestQuotes', region: '不存在的地方' });
  ok(r.data.dq.region === '忻州市 忻府区', '乱传地区：不认，回到按地址带出');
  // 隔离审查 09-23 ②：有价但没库存的规格（盘螺 Φ8 有建龙价、库里没有）客户这边不列；内部看板照旧全列
  ok(!r.data.dq.cats.some(c => c.k === '盘螺'), '客户只列有库存的规格：盘螺 Φ8 有价没货，不出现');
  // 隔离审查 09-23 ①：业务经理代建的计划（_openid 是业务经理），按购货单位 = 本公司全称认出来
  S.users.push({ _id: 'g2', _openid: 'o-g2', name: '丙客户', role: 'guest', status: 'active', phoneVerified: true, company: '丙演练公司', companyKey: '丙演练公司' },
               { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true });
  S.plans.push({ _id: 'plS', _openid: 'o-s', customerName: '丙演练公司', address: '山西省阳泉市平定县演练工地', createTime: new Date(), rows: [] },
               { _id: 'plX', _openid: 'o-s', customerName: '别家公司', address: '山西省大同市城区', createTime: new Date(Date.now() + 1000), rows: [] });
  as('o-g2');
  r = await api.main({ action: 'qGuestQuotes' });
  ok(r.data.dq.region === '阳泉市 平定', '业务经理代建的计划：按购货单位认出本公司，地区带出「阳泉市 平定」（别家更新的计划不认）：' + r.data.dq.region);
  // 审核 09-23：两边都过 normCompanyKey——计划上写的是全角字母 / 带空格的同一家，照样认；名字只差一个字的别家不认
  S.users.push({ _id: 'g3', _openid: 'o-g3', name: '丁客户', role: 'guest', status: 'active', phoneVerified: true, company: '丁ABC 演练公司', companyKey: '丁abc演练公司' });
  S.plans.push({ _id: 'plD', _openid: 'o-s', customerName: '丁ＡＢＣ演练 公司', address: '山西省晋中市平遥县演练工地', createTime: new Date(Date.now() - 1000), rows: [] },
               { _id: 'plD2', _openid: 'o-s', customerName: '丁ABC演练公司二', address: '山西省大同市城区', createTime: new Date(Date.now() + 2000), rows: [] });
  as('o-g3');
  r = await api.main({ action: 'qGuestQuotes' });
  ok(r.data.dq.region === '晋中市 平遥', '公司名规范化后比：全角「ＡＢＣ」、多空格照样认出本公司；差一个字的别家不认：' + r.data.dq.region);
  as('o-g');

  console.log('\n③ 看板真本：谁有这块、调加价只在本机');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx;
  let role = 'boss', store = {};
  W.getStorageSync = k => (k === 'user_role' ? role : store[k]);
  W.setStorageSync = (k, v) => { store[k] = v; };
  W.removeStorageSync = k => { delete store[k]; };
  W.pageScrollTo = () => {};
  W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }) }) });
  let sent = 0;
  const call = async (a) => { if (a === 'qBoot') return { orders: [], prices: S.prices }; if (/set|save/i.test(a)) sent++; return []; };
  const boardOf = async r0 => {
    role = r0;
    const pg = mkPage('pages/stock/index.js', { call, alert: () => {}, askNotice: async () => true });
    pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow();
    await sleep(120);
    return pg;
  };
  const views = {};
  for (const r0 of ['boss', 'sales', 'keeper', 'purchase', 'admin']) views[r0] = await boardOf(r0);
  const vis = pg => !!(pg.data.dp && pg.data.dpRole);
  ok(vis(views.boss) && vis(views.sales) && vis(views.admin), '领导、业务经理、运维：有「每日指导价 · 报价」（审核 D15 定稿）');
  ok(!vis(views.keeper) && !vis(views.purchase), '库管、物采：没有（库管不看钱；物采的进货价格照旧）');
  const b = views.boss;
  const r12 = (b.data.dp.rows || []).find(x => x.dia === 12) || {};
  ok(r12.base === '3,561' && r12.add === '+15' && r12.p1 === '3,486' && r12.p2 === '3,576', '内部看得到指导价、默认加价 +15、自提 3,486（减 90）、送货 3,576（默认客户自提、运费 0）');
  b.onDpRegion({ detail: { value: FREIGHT.findIndex(x => x.label === '忻州市 忻府区') } });
  await sleep(10);
  ok(((b.data.dp.rows || []).find(x => x.dia === 12) || {}).p2 === '3,581' && /\+5/.test(b.data.dp.frText), '切地区：送货价按那里的运费');
  b.openDpAdd();
  b.onDpCatAdd({ currentTarget: { dataset: { i: 0 } }, detail: { value: '40' } });
  b.addDpSpec();
  const k12 = (b._dpSpecKeys || []).indexOf('螺纹钢|12');
  b.onDpSpecPick({ currentTarget: { dataset: { i: 0 } }, detail: { value: k12 } });
  b.onDpSpecAdd({ currentTarget: { dataset: { i: 0 } }, detail: { value: '-10' } });
  ok(b.data.dpDirty === true, '改了没应用：✕ 前会问一句（confirm-close 跟着 dpDirty）');
  b.applyDpAdd();
  await sleep(10);
  const a12 = (b.data.dp.rows || []).find(x => x.dia === 12) || {};
  ok(a12.add === '−10' && a12.p1 === '3,461' && b._dpAdd && b._dpAdd.cat['螺纹钢'] === 40, '规格覆盖品类（Φ12 −10 → 3561−90−10 = 3,461）');
  ok(!Object.keys(store).some(k => /^dp|^dq|quote|加价/.test(k)) && !JSON.stringify(store).includes('"螺纹钢":40'), '★ 只在页面内存：本地存储里没有加价（键：' + Object.keys(store).join('、') + '）');
  ok(b.data.dp.trying && /正在按 调过的加价测算$/.test(b.data.dp.dateText) && b.data.dp.act === '恢复默认 +15', '测算中：标题右侧琥珀字、底部按钮变「恢复默认 +15」：' + b.data.dp.dateText);
  ok(sent === 0, '★ 调加价一个请求都没发（不上服务端、不影响别人和客户）');
  as('o-g');
  r = await api.main({ action: 'qGuestQuotes' });
  ok(r.data.dq.cats[0].rows[0].p1 === '3,486', '领导本机调了加价，客户看到的还是 建龙价 − 90 + 15');
  b.onDpAct();   // 测算中底部按钮 = 恢复默认
  await sleep(10);
  ok(!b._dpAdd && !b.data.dp.trying && b.data.dp.act === '调加价' && ((b.data.dp.rows || []).find(x => x.dia === 12) || {}).add === '+15', '点「恢复默认 +15」：回到默认、按钮变回「调加价」');
  b.openDpAdd(); b.onDpCatAdd({ currentTarget: { dataset: { i: 0 } }, detail: { value: '40' } }); b.applyDpAdd(); await sleep(10);
  ok(/正在按 \+40 测算/.test(b.data.dp.dateText), '只调品类：写出「正在按 +40 测算」');
  b.onHide(); b.onShow(); await sleep(120);
  ok(!b._dpAdd && ((b.data.dp.rows || []).find(x => x.dia === 12) || {}).add === '+15', '离开看板再回来：回到默认 +15（免得忘了自己改过）');

  console.log('\n④ 首屏不动、1.15 规格结存');
  const w = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'stock', 'index.wxml'), 'utf8');
  const snap = fs.readFileSync(path.join(__dirname, '_快照', 'stock-首屏-D14.wxml'), 'utf8');
  ok(w.indexOf(snap) === 0, 'D14：文件头到在库合计与快照逐字一致');
  ok(w.indexOf('class="card dp"') > w.indexOf('class="kpiwrap"') && w.indexOf('class="card dp"') < w.indexOf('<view class="grid"'), '报价块在利润卡之后、快捷入口之前');
  ok(/<view class="card speccard">/.test(w) && /<view class="expbtn" bindtap="exportCard">/.test(w) && !/class="expbtn"[^>]*wx:if/.test(w), '1.15：规格结存领导看得到（原位原样）；问879 用户令：导出按钮人人有、不挂条件');

  console.log(bad ? '\n❌ d186 有 ' + bad + ' 处不对' : '\n✅ d186 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
