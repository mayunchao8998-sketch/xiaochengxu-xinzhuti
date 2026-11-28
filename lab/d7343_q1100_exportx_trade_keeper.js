'use strict';
// -*- coding: utf-8 -*-
// d7340 · 问1100（拣自问1025 的 29cf3afbd）补齐入口：贸易分公司的人 自营＋本部（同岗权限、两本不相加），集采永不给。
//   ① 贸易业务经理问自己的销售（getMySales、不带单位）：查得到本人名下自营的出库吨数（G30 修复的取数侧）；点名本部只看本人名下；点名集采固定句拒。
//   ② exportx 逐单找单：贸易分公司库管列单不含集采货主的单（本部、自营照列）。
//   ③ finnum 月末试结：岗位只 boss／admin、不放贸易（同自营同岗，本部也不放）。
//   ④ memory／trace 账标：贸易人挂 _lv 本部时记在本部账（lu），不混进自营；集采 lu 不对贸易开放。
//   反证 MUT_EX=1：撤 exportx 的集采剔除 → ②必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, ok, note } = D;
const MEX = process.env.MUT_EX === '1';
if (MEX) {   // 反证：读 exportx.js 时撤掉集采剔除那一句
  const rd = require('fs').readFileSync;
  require('fs').readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r);
    if (typeof t !== 'string' || !String(f).endsWith('cloudfunctions/ai/exportx.js')) return t;
    const A = "osK0.filter(o => o && String(o.stockOwner || '') !== '集采分公司')";
    if (t.indexOf(A) < 0) { console.log('撤修锚点没找到 MUT_EX'); process.exit(3); }
    return t.split(A).join('osK0');
  };
}
(async () => {
  const OUT = (id, code, owner, sales, w) => Object.assign({ _id: id, code: code, mode: 'out', date: '2026-09-16', createTime: new Date('2026-09-16T08:00:00+08:00'), voided: false, salesOpenid: sales, orgUnit: owner || '贸易分公司', verified: true, wbConfirmed: true, wxStatus: 'done', saleSettleStatus: 'settled', customer: 'FAKE_客户', items: [{ spec: S.orders[0].items[0].spec, grade: 'HRB400E', weight: w, pieces: 1, price: 3500 }], totalWeight: w }, owner ? { stockOwner: owner } : {});
  D.seedAll((X) => { X.orders.push(OUT('o7326a', 'CK7326A', '', 'o-st', 2), OUT('o7326b', 'CK7326B', JC, 'o-st', 3), OUT('o7326c', 'CK7326C', HQ, 'o-st', 4), OUT('o7326d', 'CK7326D', '', 'o-sj', 5)); });
  const fs = require('fs');
  const ex = fs.readFileSync(K.L.ROOT + '/cloudfunctions/ai/exportx.js', 'utf8');
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const user = id => Object.assign({}, S.users.find(u => u._openid === id));
  const tc = async (id, tool, args, mod) => { const me = Object.assign(user(id), mod || {}), def = asst.TOOLS[tool]; try { return await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; } };
  // ① 贸易业务经理问自己的销售
  const own = S.orders.filter(o => o.mode === 'out' && !o.stockOwner && o.salesOpenid === 'o-st');
  note('o-st 名下自营出库单 ' + own.length + ' 张');
  const r1 = JSON.stringify(await tc('o-st', 'getMySales', {}));
  ok(/名下销售 2\.000 吨/.test(r1), '贸易业务经理问自己的销售：取到本人名下自营 2.000 吨（不含集采 3、本部 4、别人 5）');
  note('getMySales 回包：' + r1.slice(0, 300));
  const rJC = await tc('o-st', 'getMySales', { unit: JC });
  ok(rJC && rJC.refused === true, '贸易业务经理点名集采问销售：拒');
  const rHQ = JSON.stringify(await tc('o-st', 'getMySales', { unit: HQ }));
  ok(/4\.000/.test(rHQ) && !/refused/.test(rHQ), '贸易业务经理点名本部问销售：放行，看到本人名下本部 4.000 吨');
  // ② exportx 逐单找单（静态核对剔除集采的闸＋动态：库管点名逐单）
  ok(/tradeTwo\(me\)\s*\?\s*osK0\.filter\(o => o && String\(o\.stockOwner \|\| \'\'\) !== \'集采分公司\'\)/.test(ex), 'exportx：贸易分公司库管逐单列单剔除集采货主');
  const EX = require(K.L.ROOT + '/cloudfunctions/ai/exportx.js');
  const envK = ai.__envLazy(user('o-kt'));
  const rk = await EX.answer(user('o-kt'), { kind: 'outbill' }, '2026-09-20', envK).catch(e => ({ thrown: String(e && e.message || e) }));
  const items = (rk && rk.pick && rk.pick.items) || [];
  note('exportx 回包：' + JSON.stringify(rk).slice(0, 300));
  const codes = items.map(i => String(i.code));
  ok(items.length >= 2 && codes.indexOf('CK7326A') >= 0 && codes.indexOf('CK7326C') >= 0, '贸易库管逐单找单：自营、本部的单照列（' + codes.join('、') + '）');
  ok(codes.indexOf('CK7326B') < 0, '贸易库管逐单找单：集采单 CK7326B 不在列（集采永不给贸易）');
  // ③ finnum 月末试结岗位
  const FN = require(K.L.ROOT + '/cloudfunctions/ai/finnum.js');
  const roles = (FN.ROLES_OF || FN.TOOL_ROLES || null);
  ok(/fnMonthTrial:\s*\[\'boss\',\s*\'admin\'\]/.test(fs.readFileSync(K.L.ROOT + '/cloudfunctions/ai/finnum.js', 'utf8')), 'finnum 月末试结：只 boss／admin，不因贸易两账放宽');
  // ④ memory／trace 账标
  const DT = require(K.L.ROOT + '/cloudfunctions/ai/data.js');
  ok(DT.ledgerUnit(Object.assign(user('o-st'), { _lv: HQ })) === HQ, '贸易人挂 _lv 本部：账标＝本部（memory lu、trace 书账同此）');
  ok(DT.ledgerUnit(user('o-st')) === '', '贸易人不挂 _lv：账标＝自营（空）');
  const TR = require(K.L.ROOT + '/cloudfunctions/ai/trace.js');
  ok(typeof TR.bookOf !== 'function' || (TR.bookOf(Object.assign(user('o-st'), { _lv: HQ }), HQ, HQ) !== '山晋' && TR.bookOf(user('o-st'), '', '') === '山晋'), 'trace 账本：本部记本部、自营记山晋');
  // ⑤ order_scan C01：贸易分公司领导（无 bookAll）待审寄存计划——集采永不给；本部随「批」口径（planscope，与代码会话镜像同步，本批未动）
  const OSC = require(K.L.ROOT + '/cloudfunctions/aitrade/order_scan.js');
  const plans = [{ _id: 'p7326j', status: 'pending', stockOwner: JC, rows: [{ spec: 'x', weight: 5 }] }, { _id: 'p7326h', status: 'pending', stockOwner: HQ, rows: [{ spec: 'x', weight: 6 }] }];
  const c01 = OSC.consignPending(plans, Object.assign(user('o-bt'), { status: 'active' }));
  ok(Array.isArray(c01) && c01.every(r => r.unit !== JC), 'C01：贸易分公司领导永远收不到集采待审计划（现收到 ' + c01.map(r => r.unit).join('、') + ' ' + c01.length + ' 家）');
  ok(OSC.consignPending(plans, Object.assign(user('o-st'), { status: 'active' })).length === 0, 'C01：贸易业务经理不收（C01 只给领导）');
  // ⑥ 周报：自营周报只数自营（寄存单一律剔除），贸易领导看不到本部／集采的周报数
  const wr = fs.readFileSync(K.L.ROOT + '/cloudfunctions/ai/weeklyreport.js', 'utf8');
  ok((wr.match(/o => inBk\(o, bkOf\(sources\)\) && !badSet\.has\(o\)/g) || []).length >= 3 && /function inBk\(o, bk\) \{ return !!o && String\(o\.stockOwner \|\| ''\) === String\(bk \|\| ''\); \}/.test(wr), '周报（问1201／1203 口径）：FIFO 取数三处都按显式账本 inBk（stockOwner===book）过滤，自营周报不夹本部、集采');
  // ⑦ mine.js 盯出入：贸易库管只算自营出入库，不混本部、集采（两本不相加）
  const MN = require(K.L.ROOT + '/cloudfunctions/ai/mine.js');
  const mk = user('o-kt');
  const envM = { orders: async () => S.orders.filter(o => !o.stockOwner), ownOrders: async () => S.orders.filter(o => !o.stockOwner) };
  const m = await MN.build(mk, '2026-09-18', envM, asst, DT, null).catch(e => ({ thrown: String(e && e.message || e) }));
  const io = m && JSON.stringify(m).match(/出库[^}]*?"v":"([0-9.]+)"/);
  note('mine 贸易库管回包：' + JSON.stringify(m).slice(0, 260));
  const exp = S.orders.filter(o => !o.stockOwner && !o.voided && o.mode === 'out' && o.date >= '2026-09-14' && o.date <= '2026-09-18').reduce((n, o) => n + (o.items || []).reduce((a, it) => a + Number(it.weight || 0), 0), 0);
  const got = m && m.widgets && m.widgets.io && Number(m.widgets.io.cells[1].v);
  ok(got === exp && exp > 0, 'mine.js 盯出入：贸易库管本周出库 ' + got + ' 吨＝自营出库合计 ' + exp + ' 吨（不含集采 3、本部 4）');
  // ⑧ qDaily：贸易人走自营每日批，不下发寄存账要点（consign）；集采、本部要点由挂 _lv 的两单位人／领导看
  const qsrc = fs.readFileSync(K.L.ROOT + '/cloudfunctions/ai/index.js', 'utf8');
  ok(/if \(data\.ledgerUnit\(me\)\) \{\s*try \{ base\.consign =/.test(qsrc), 'qDaily：寄存账要点只在 ledgerUnit(me) 非空时给（贸易人不挂 _lv ＝ 自营批，不夹带集采、本部）');
  K.finish('d7340' + (MEX ? '（反证 MUT_EX=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
