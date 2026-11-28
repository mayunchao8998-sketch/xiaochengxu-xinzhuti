'use strict';
// -*- coding: utf-8 -*-
// d7999w · 问1298-01 预付额度（资金）按三本账各一份：CONFIG（自营）／CONFIG#集采分公司／CONFIG#物资贸易总部
//   断言：getConfig／addFundBatch（记一笔、冲减、重分类、凭证去重）／delFundBatch／setFundLimit 按 book 只读写自己那份；
//         切账不串、集采本部没配过额度＝0（不套自营 480 万）、山晋（自营）原样、无 book＝自营；非领导运维带 book 被拒。
//   反证（改源码、撤即红）：M0 fundDocId 恒回 CONFIG；M1 撤 fundBookOf 的 null 拦；M2 P05 恒取自营额度；M3 撤 P01 payTerm=credit 豁免（环境变量 D7999W_MUT=0..3）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7999w_q1298_01_fund_three_books.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const MUTS = [
  ['M0 fundDocId 恒回自营 CONFIG', "return book && BOOK_UNITS.indexOf(book) >= 0 ? 'CONFIG#' + book : 'CONFIG'; }", "return 'CONFIG'; }"],
  ['M1 撤 fundBookOf 对 null 的拦', "if (fbk === null) return fail(NOPE_MSG);", "if (false) return fail(NOPE_MSG);"],
  ['M2 P05 恒取自营那份额度', "collection('millstock').doc(fundDocId(pbk))", "collection('millstock').doc(fundDocId(''))"],
  ['M3 撤 P01 payTerm=credit 豁免', "p.payMode === 'credit' || p.payTerm === 'credit' ||", "p.payMode === 'credit' ||"]
];
const MI = process.env.D7999W_MUT === undefined ? -1 : Number(process.env.D7999W_MUT);
const rep = [];
if (MI >= 0) { const m = MUTS[MI]; rep.push({ from: m[1], to: m[2] }); }
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const call = async (who, ev) => { as(who); return api.main(ev); };
const JC = '集采分公司', BB = '物资贸易总部';
const doc = id => (S.millstock || []).find(d => d._id === id);
const lim = id => { const d = doc(id); return d ? (d.fundBatches || []).reduce((s, b) => s + Number(b.amount || 0), 0) : null; };

(async () => {
  console.log('\n【d7999w】问1298-01 额度三本账' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) { X.millstock = (X.millstock || []).filter(d => !/^CONFIG/.test(String(d._id))); });
  // 初始：自营没配过 → 期初 480 万；集采、本部没配过 → 0
  let g = await call('FAKE_boss', { action: 'getConfig', book: 'self' });
  ok(g.ok && g.data.fundLimit === 4800000, '自营 初始 480 万（实际 ' + (g.data && g.data.fundLimit) + '）');
  for (const b of [JC, BB]) { g = await call('FAKE_boss', { action: 'getConfig', book: b }); ok(g.ok && g.data.fundLimit === 0, b + ' 没配过额度＝0（实际 ' + (g.data && g.data.fundLimit) + '）'); }
  // 各记一笔，金额不同
  const AMT = { self: 1000, [JC]: 2000, [BB]: 3000 };
  for (const b of ['self', JC, BB]) {
    const r = await call('FAKE_boss', { action: 'addFundBatch', book: b, date: '2026-11-01', amount: AMT[b], payRef: 'REF-' + b });
    ok(r.ok === true, b + ' 记一笔成功　' + (r.msg || ''));
  }
  ok(lim('CONFIG') === 1000 && lim('CONFIG#' + JC) === 2000 && lim('CONFIG#' + BB) === 3000, '三份各记各的：自营 ' + lim('CONFIG') + '／集采 ' + lim('CONFIG#' + JC) + '／本部 ' + lim('CONFIG#' + BB));
  for (const b of ['self', JC, BB]) { g = await call('FAKE_boss', { action: 'getConfig', book: b }); ok(g.ok && g.data.fundLimit === AMT[b] && g.data.fundBatches.length === 1, b + ' 读回自己那份 ' + AMT[b]); }
  g = await call('FAKE_boss', { action: 'getConfig' });
  ok(g.ok && g.data.fundLimit === 1000, '无 book＝自营（实际 ' + (g.data && g.data.fundLimit) + '）');
  // 凭证去重：按账隔离——同凭证号在别账不算重复；同账重记被拦
  let r = await call('FAKE_boss', { action: 'addFundBatch', book: JC, date: '2026-11-02', amount: 50, payRef: 'REF-' + BB });
  ok(r.ok === true, '集采 记本部那张凭证号：不算重复（凭证去重按账）　' + (r.msg || ''));
  r = await call('FAKE_boss', { action: 'addFundBatch', book: JC, date: '2026-11-03', amount: 60, payRef: 'REF-' + JC });
  ok(!r.ok && r.dup === true, '集采 同账同凭证号：被拦（dup）');
  // 冲减、重分类：按账
  const jcB = doc('CONFIG#' + JC).fundBatches;
  r = await call('FAKE_boss', { action: 'addFundBatch', book: JC, kind: 'reverse', of: jcB[0].id, date: '2026-11-04', amount: -100, reason: '录错' });
  ok(r.ok === true && lim('CONFIG#' + JC) === 1950 && lim('CONFIG') === 1000 && lim('CONFIG#' + BB) === 3000, '集采 冲减只动集采（集采 ' + lim('CONFIG#' + JC) + '）');
  r = await call('FAKE_boss', { action: 'addFundBatch', book: BB, kind: 'reverse', of: jcB[0].id, date: '2026-11-04', amount: -100, reason: '录错' });
  ok(!r.ok, '本部 拿集采的批次号冲减：找不到原批被拦　' + (r.msg || ''));
  const jb2 = doc('CONFIG#' + JC).fundBatches;
  r = await call('FAKE_boss', { action: 'addFundBatch', book: JC, kind: 'reclass', from: jb2[0].id, to: jb2[1].id, date: '2026-11-05', amount: 10, reason: '调批次' });
  ok(r.ok === true && lim('CONFIG#' + JC) === 1950, '集采 重分类净 0（' + lim('CONFIG#' + JC) + '）');
  // 删批：按账
  const delId = doc('CONFIG#' + BB).fundBatches[0].id;
  r = await call('FAKE_boss', { action: 'delFundBatch', book: JC, id: delId });
  ok(lim('CONFIG#' + BB) === 3000, '集采 账下删本部的批次号：本部不动（' + lim('CONFIG#' + BB) + '）');
  // 非领导运维带 book：被拒
  g = await call('FAKE_bossU', { action: 'getConfig', book: JC });
  ok(!g.ok || !g.data || g.data.fundLimit === undefined, '非领导运维（单位领导）带 book 读额度：不给（' + JSON.stringify(g).slice(0, 80) + '）');
  r = await call('FAKE_bossU', { action: 'addFundBatch', book: JC, date: '2026-11-06', amount: 7 });
  ok(!r.ok && lim('CONFIG#' + JC) === 1950, '单位领导带 book 记一笔：被拒、集采不动');
  g = await call('FAKE_boss', { action: 'getConfig', book: '不存在的账' });
  ok(!g.ok, '未知账：被拒');
  // 运维同样能分账读写
  r = await call('FAKE_admin', { action: 'addFundBatch', book: BB, date: '2026-11-07', amount: 11, payRef: 'ADM-1' });
  ok(r.ok === true && lim('CONFIG#' + BB) === 3011 && lim('CONFIG') === 1000, '运维 记本部一笔：只动本部（' + lim('CONFIG#' + BB) + '）');

  // —— P05／P01：计划检查（qPlanCheck）按计划所在账取额度和在库占用 ——
  {
    const SPEC = 'Φ20×12000';
    const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
    const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
    let PD = TODAY; for (let i = 0; i < 7; i++) { const dt = new Date(Date.parse(PD + 'T00:00:00Z')); if (dt.getUTCDay() % 6) break; PD = bj(Date.parse(PD + 'T00:00:00Z') - 86400e3); }
    const IN = (id, owner, w, pr) => ({ _id: id, code: id, mode: 'in', date: ago(30), voided: false, totalWeight: w, stockOwner: owner, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
    const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10, quotePrice: 1100 }];
    const plan = (id, owner, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: 's', orgUnit: owner || '贸易分公司', stockOwner: owner, customerName: '演练客户', projectName: '项目', address: '山西',
      delivery: 'self', payMode: 'prepay', rows, trucks: [{ truckNo: '晋A12345', driver: '司', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: 10, logs: [], createTime: new Date() }, x || {});
    S.orders = [IN('A', '', 40, 1000), IN('JA', JC, 30, 1000), IN('BA', BB, 20, 1000)];
    S.prices = [{ diameter: 20, category: '螺纹钢', date: PD, mill: 1130, spread: 103, createTime: new Date() }];
    S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }, { _id: 'CONFIG#' + JC, fundLimit: 800000 }, { _id: 'CONFIG#' + BB, fundLimit: 1500000 }];
    S.plans = [plan('PS', ''), plan('PJ', JC), plan('PB', BB), plan('PC', JC, { payTerm: 'credit' })];
    S.requests = S.requests || []; S.cust_credit_ledger = [];
    const left = async id => { const r = await call('FAKE_boss', { action: 'qPlanCheck', id }); const d = r.data || r; const it = (d.items || []).filter(x => x.id === 'P05')[0]; const c = it && it.cells.filter(c => c.k.indexOf('剩余') === 0)[0]; return c && c.v; };
    // 手算：自营 500 万 − 40 吨×1000 ＝ 496.000；集采 80 万 − 30 吨×1000 ＝ 77.000；本部 150 万 − 20 吨×1000 ＝ 148.000（万元）
    const ls = await left('PS'), lj = await left('PJ'), lb = await left('PB');
    ok(ls === '496.000', 'P05 自营计划：剩余 ' + ls + '（手算 496.000）');
    ok(lj === '77.000', 'P05 集采计划：剩余 ' + lj + '（手算 77.000，取集采那份额度、只扣集采在库）');
    ok(lb === '148.000', 'P05 本部计划：剩余 ' + lb + '（手算 148.000）');
    const rc = await call('FAKE_boss', { action: 'qPlanCheck', id: 'PC' }); const dc = rc.data || rc;
    const p01 = (dc.items || []).filter(x => x.id === 'P01')[0];
    console.log('  P01 credit：' + JSON.stringify(p01));
    ok(!p01 || (p01.cells || []).length === 0, 'P01 payTerm=credit 的集采计划：不算先款后货（无应付／到账格）');
  }
  // 前端：额度四个接口跟所选账（读写都带 book）
  {
    const CB = require('../miniprogram/utils/curbook.js');
    ok(['getConfig', 'addFundBatch', 'delFundBatch', 'setFundLimit'].every(a => CB.follow(a)), '前端 curbook 跟账表含 getConfig／addFundBatch／delFundBatch／setFundLimit');
  }
  // 问1298-02：额度页（climit）按所选账读——运维、公司领导选集采／本部仍留 climit；看不了额度的人照问597 分流到 custbook；climit 源码不写死 book、不再无条件跳走
  {
    const fs2 = require('fs'), CBsrc = fs2.readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/curbook.js'), 'utf8');
    const climit = fs2.readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/climit/index.js'), 'utf8');
    const mk = src => { const m = { exports: {} }; const rq = n => n === './bookunits.js' ? require('../miniprogram/utils/bookunits.js') : n === './permtable.js' ? require('../miniprogram/utils/permtable.js') : n === './orgunits.js' ? require('../miniprogram/utils/orgunits.js') : { dropCache() {} }; new Function('module', 'exports', 'require', 'wx', src)(m, m.exports, rq, { removeStorageSync() {} }); return m.exports; };
    const probe = src => {
      const X = mk(src); const J = '集采分公司', B = '物资贸易总部', out = [];
      X.set(J); out.push(X.cbTarget({ role: 'admin', orgUnit: '' }) === null, X.cbTarget({ role: 'boss', orgUnit: '公司领导' }) === null);
      X.set(B); out.push(X.cbTarget({ role: 'admin', orgUnit: '' }) === null);
      X.set(J); out.push(X.cbTarget({ role: 'boss', orgUnit: J }) === J, X.cbTarget({ role: 'sales', orgUnit: '建投物贸用户' }) === J);
      return out.every(Boolean);
    };
    ok(probe(CBsrc), '额度页入口：运维、公司领导选集采／本部留在 climit（读所选账额度）；集采领导、业务经理仍分流 custbook');
    ok(!probe(CBsrc.replace("return (!me || require('./permtable.js').fundEditOk(me)) ? null : cur;", 'return cur;')), '反证：撤掉额度页按所选账留页的判据（一律分流）即红');
    ok(/call\('getConfig'\)/.test(climit) && !/book\s*:/.test(climit.split('load(fromPull)')[1].split('loadUsage')[0]), 'climit 读额度走 getConfig、页内不自带账（账由 curbook 跟）');
  }
  // 问1298-11：页内算额度已用（climit 页顶、批次块，inventory、stock）一律带所选账（curbook.bookArg），三本账已用各归本账；
  //   原来 fundUsed(orders, prices) 不带 book，混着几本账的单子只算自营，切到集采、本部页顶「已用」还是自营的数
  {
    const fs3 = require('fs'), pth = require('path'), MP3 = pth.join(__dirname, '..', 'miniprogram');
    const PR = require('../miniprogram/utils/price.js'), CB3 = require('../miniprogram/utils/curbook.js');
    const mkO = (own, w, i) => ({ _id: 'o' + i, code: 'IN' + i, mode: 'in', date: '2026-11-01', stockOwner: own, items: [{ weight: w, settled: true, costPrice: 1000, costAmount: w * 1000, spec: 'A' }] });
    const orders = [mkO('', 6, 1), mkO(JC, 2, 2), mkO(BB, 4, 3)];   // 自营 6000、集采 2000、本部 4000
    const usedOf = bk => { CB3.set(bk); try { return PR.fundUsed(orders, [], CB3.bookArg()); } finally { CB3.reset(); } };
    ok(usedOf('self') === 6000 && usedOf(JC) === 2000 && usedOf(BB) === 4000, '问1298-11：三本账已用各归本账（自营 ' + usedOf('self') + '、集采 ' + usedOf(JC) + '、本部 ' + usedOf(BB) + '）');
    ok(PR.fundUsed(orders, []) === 6000, '问1298-11 反证（行为）：不带账算＝只得自营 6000，页顶「已用」在集采、本部错成自营的数，上面断言抓得到');
    ok(CB3.bookArg() === undefined, '问1298-11：选自营不传账（单位员工的单子不被滤空）');
    const rd = f => fs3.readFileSync(pth.join(MP3, f), 'utf8');
    const SITES = [
      ['pages/climit/index.js', /fundUsed\(orders \|\| \[\], prices \|\| \[\], require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.bookArg\(\)\)/],
      ['pages/climit/index.js', /allocFundEvents\(raw, orders, prices, require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.bookArg\(\)\)/],
      ['pages/climit/index.js', /fundLedger\(raw, orders, prices, require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.bookArg\(\)\)/],
      ['pages/inventory/index.js', /fundUsed\(orders, prices, require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.bookArg\(\)\)/]
    ];
    SITES.forEach(x => ok(x[1].test(rd(x[0])), '问1298-11：' + x[0] + ' 的 ' + x[1].source.slice(0, 22) + '… 带所选账'));
    ok(!/\.bookArg\(\)/.test(rd('pages/climit/index.js').replace(/, require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.bookArg\(\)/g, '')), '问1298-11 反证（源码）：撤掉 climit 的 bookArg → 三处断言为红');
    // 全站页面侧扫一遍：price.fundUsed 的调用必须带第三个参数（brief 用日报账 MAIL_BOOK）
    const walk = d => fs3.readdirSync(d, { withFileTypes: true }).reduce((a2, e) => e.isDirectory() ? a2.concat(walk(pth.join(d, e.name))) : /\.js$/.test(e.name) ? a2.concat(pth.join(d, e.name)) : a2, []);
    const bare = [];
    walk(MP3).forEach(f => { if (/utils[\\/]price\.js$/.test(f) || /pages[\\/]stock[\\/]index\.js$/.test(f)) return;   /* 看板 pages/stock 冻结（d869 只许 bookepoch 一行）：它的订单由服务端 qOrders 按所选账给，单一账，bookOnly 照传入的算 */ rd(pth.relative(MP3, f)).split('\n').forEach((ln, i) => { if (/\bfundUsed\(/.test(ln) && !/^\s*\/\//.test(ln) && !/function fundUsed/.test(ln)) { const m = ln.match(/\bfundUsed\(([^;]*?)\)(?:;|\s*:|\s*\)|\s*,|$)/); if (!m || m[1].split(',').length < 3) bare.push(pth.relative(MP3, f) + ':' + (i + 1)); } }); });
    ok(bare.length === 0, '问1298-11：页面侧 fundUsed 调用全带账（缺的：' + bare.join('、') + '）');
  }
  // 问1298-10：「我的」页运维、公司领导选集采／本部补「客户额度」一格（进所选账 custbook），选自营不出；行为断言在 d3800
  {
    const fs4 = require('fs'), pth = require('path');
    const mj = fs4.readFileSync(pth.join(__dirname, '..', 'miniprogram/pages/mine/index.js'), 'utf8'), mw = fs4.readFileSync(pth.join(__dirname, '..', 'miniprogram/pages/mine/index.wxml'), 'utf8');
    const has = (js, wx) => /canCustLimit: fund && require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.get\(\) !== 'self'/.test(js) && /goCustLimit\(\) \{ const CB = require\('\.\.\/\.\.\/utils\/curbook\.js'\); go\('navigateTo', CB\.cbUrl\(CB\.get\(\)\)/.test(js) && /wx:if="\{\{canCustLimit\}\}" bindtap="goCustLimit">[^\n]*客户额度/.test(wx);
    ok(has(mj, mw), '问1298-10：「我的」页有「客户额度」入口（旗标按所选账、点进 cbUrl(所选账)、wxml 有格）');
    ok(!has(mj, mw.replace(/<view class="tgi" wx:if="\{\{canCustLimit\}\}"[^\n]*\n/, '')), '问1298-10 反证：撤掉 wxml 的格 → 无入口，断言为红');
    ok(!has(mj.replace("fund && require('../../utils/curbook.js').get() !== 'self'", 'fund'), mw), '问1298-10 反证：旗标不看所选账 → 断言为红');
  }
  C.finish('d7999w');
})().catch(e => { console.error(e); process.exit(2); });
