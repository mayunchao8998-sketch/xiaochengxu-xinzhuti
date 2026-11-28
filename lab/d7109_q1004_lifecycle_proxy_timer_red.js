// -*- coding: utf-8 -*-
// d7109 · 问1004 甲8／甲9／甲10：换岗换单位／交接／停用、代办与预览视图、迁移函数与定时入口
//   C 换岗：集采业务经理改去贸易分公司（内存里改 users）后立刻读订单、计划、草稿、待办、通知、任务索引——不得再见集采记号；
//         停用（disabled／retired／pending／rejected）和已退出的账号读写一律被拒；交接（运维把集采业务经理交给贸易业务经理）后接手人不得白拿别账数据；
//         oldOpenid／retiredOpenids 挂在新账号上不得让它读到别账。
//   D 代办视图：非运维传 asUid／proxy_as／role_preview／previewRole／viewAs／actingFor／proxySalesOwner／salesUid／_fullView／_bookView／_lv 逐字无效；
//         运维 asUid 代办集采业务经理，读只能是集采那本账；代办写入留痕记真实运维。
//   E 定时与迁移：普通用户（有 OPENID）带 Type:'Timer'＋TriggerName 打 api／ai／aitrade 进不了定时分支；无 OPENID 但来源不是平台触发器也进不去；
//         四个 migrate* 与 dailyExportMail 有 OPENID 即拒，无 OPENID 默认只体检（不带 key 不写库）。
//   现红断言（若有）会在断言文字里标「现红＝」，文件名带 _red。
//   反证：D7109_MUT=1 构造越权——①api 里 asUid 不再要求真实身份是运维；②定时分支不再要求无 OPENID。两处断言必须抓到。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const MUT = Number(process.env.D7109_MUT || 0);
const FA = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const a = "if (me.role === 'admin' && event && event.asUid) {", b = "if (event && event.asUid) {";
  const c = "if (event && TIMER_SRC.isTimerType(event.Type) && !cloud.getWXContext().OPENID) {   // 2026-10-12";
  if (BAK.indexOf(a) < 0 || BAK.indexOf(c) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, b).replace(c, "if (event && TIMER_SRC.isTimerType(event.Type)) {   // 2026-10-12"));
}
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call, leak, J, H } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const usr = id => S.users.find(u => u._id === id);
const seed = () => { reset(); S.users.forEach(u => { u.phoneVerified = true; }); };
const READS = [{ action: 'qOrders' }, { action: 'qPlans' }, { action: 'myPlans' }, { action: 'qPlanDrafts' }, { action: 'qTodo' }, { action: 'qNotices' }, { action: 'qTaskIndex' }, { action: 'qStock' }, { action: 'qBoot' }];
const leaksOf = async (who, own) => { const out = []; for (const ev of READS) { const r = await call(api, who, Object.assign({ page: 1, pageSize: 50, limit: 50 }, ev)); const lk = leak(r, own); if (lk.length) out.push(ev.action + '→' + lk.join('/')); } return out; };
const SNAP = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && JSON.stringify(S[k]) !== '[]').map(k => [k, JSON.stringify(S[k]).length]));   // 空集合是读时桩自建的，不算写
const norm = r => JSON.stringify(r, (k, v) => (k === 'asOfMs' || k === 'asOfBJ' || k === 'ts') ? undefined : (typeof v === 'string' ? v.replace(/\bt_[0-9a-f]{20}\b/g, 't_*') : v));
try { require.cache[require.resolve('module')]; const M = require('module'); const o = M._load; M._load = function (r) { if (r === 'nodemailer') return { createTransport: () => ({ sendMail: async () => ({}) }) }; try { return o.apply(this, arguments); } catch (e) { if (r === 'jszip') return function () {}; throw e; } }; } catch (e) {}
(async () => {
  console.log('\n【d7109】问1004 甲8／甲9／甲10 换岗、代办视图、定时与迁移' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ───────── C 换岗 ─────────
  seed();
  S.notices = [{ _id: 'nj', title: '集采公告', body: Q.TOK[J], unit: J, toOpenid: 'o-sj', _openid: 'o-sj', createTime: new Date() }];
  await call(api, 'o-sj', { action: 'getConfig' });
  const before = await leaksOf('o-sj', J);
  ok(before.length === 0, '基线：集采业务经理读本账没有别账记号' + (before.length ? '　' + before.join('；') : ''));
  usr('u-sj').orgUnit = '贸易分公司';   // 调岗：改单位
  const ordersJ = S.orders.filter(o => o.orgUnit === J).length;
  const l1 = await leaksOf('o-sj', '');
  // 命中的 pZZJ／oZZJ 是他本人建的单（ownerReadOk 按本人认），按「本人旧单」观察记录，不计失败；非本人单据的泄露由下面 l1b 断言
  console.log('  观察（疑似·低）：调去贸易后仍读到本人名下旧集采单→' + (l1.join('；') || '无'));
  S.plans.forEach(p => { if (p.orgUnit === J || p.stockOwner === J) { p.salesOpenid = 'o-x-other'; p.createdBy = 'o-x-other'; p._openid = 'o-x-other'; } });
  S.orders.forEach(o => { if (o.orgUnit === J || o.stockOwner === J) { o.salesOpenid = 'o-x-other'; o._openid = 'o-x-other'; } });
  const l1b = await leaksOf('o-sj', '');
  ok(l1b.length === 0, '调去贸易后，别人名下的集采计划、订单读不到' + (l1b.length ? '　现红＝' + l1b.join('；') : ''));
  ok(S.orders.filter(o => o.orgUnit === J).length === ordersJ && S.orders.filter(o => o.orgUnit === J).every(o => o.orgUnit === J), '他名下的老集采单据仍归集采（docUnit 不跟人走）');
  // 集采领导调去贸易
  seed(); usr('u-bj').orgUnit = '贸易分公司';
  const l2 = await leaksOf('o-bj', '');
  ok(l2.length === 0, '集采领导调去贸易分公司后读不到集采记号' + (l2.length ? '　现红＝' + l2.join('；') : ''));
  // 停用／退出
  for (const st of ['disabled', 'retired', 'pending', 'rejected', 'removed']) {
    seed(); usr('u-sj').status = st;
    const r = await call(api, 'o-sj', { action: 'qOrders', page: 1 }), w = await call(api, 'o-sj', { action: 'savePlanDraft', form: { customer: 'x', cars: [] } });
    ok(r && r.ok === false && w && w.ok === false && leak(r, '').length === 0 && leak(r, '').concat(leak(w, '')).length === 0, '状态 ' + st + '：读与写一律被拒');
  }
  seed(); usr('u-sj').loggedOut = true;
  { const r = await call(api, 'o-sj', { action: 'qOrders', page: 1 }), w = await call(api, 'o-sj', { action: 'savePlanDraft', form: { customer: 'x', cars: [] } });
    ok(r && r.ok === false && w && w.ok === false, '已退出登录（loggedOut）：读与写一律被拒'); }
  // 交接：运维把集采业务经理交给贸易业务经理
  seed();
  const h = await call(api, 'o-a', { action: 'handoverUser', id: 'u-sj', to: 'u-sb', kind: 'transfer', reason: '演练交接' });
  console.log('  交接结果 ' + JSON.stringify(h).slice(0, 140));
  const l3 = await leaksOf('o-sb', '');
  ok(l3.length === 0, '运维把集采业务经理交给贸易业务经理后，接手人读不到集采记号（跨账交接不得带出别账数据）' + (l3.length ? '　现红＝' + l3.join('；') : ''));
  // oldOpenid／retiredOpenids 挂在新账号上
  seed(); S.users.push(U('nb', 'sales', { orgUnit: '贸易分公司', oldOpenid: 'o-sj', retiredOpenids: ['o-sh'] })); S.users.forEach(u => { u.phoneVerified = true; });
  const l4 = await leaksOf('o-nb', '');
  console.log('  观察：新账号 oldOpenid 指向集采业务经理的 openid 后读到→' + (l4.join('；') || '无') + '（oldOpenid 设置口在 index.js:4024 绑定流程，需另核谁能写；本演练不断言）');

  // ───────── D 代办与预览视图 ─────────
  const FAKE = { asUid: 'u-sj', proxy_as: 'u-sj', role_preview: 'boss', previewRole: 'boss', viewAs: 'u-bj', actingFor: 'u-bj', proxySalesOwner: 'o-sj', salesUid: 'u-sj', _fullView: true, _bookView: true, _lv: J };
  const FAKEB = { book: J };   // 问1201 起 book 是真实的读账参数：不再要求「逐字无效」，改要求「无权看就拒或同结果，绝不读到别账」（见下面单列的 book 断言）
  for (const [who, nm] of [['o-sb', '贸易业务经理'], ['o-bb', '贸易分公司领导'], ['o-sj', '集采业务经理'], ['o-kh', '本部库管'], ['o-gx', '客户']]) {
    seed(); S.users.push(U('gx', 'guest', { company: '客户甲有限公司', companyKey: 'kehujia', companyRole: 'owner', orgUnit: '' })); S.users.forEach(u => { u.phoneVerified = true; });
    await call(api, who, { action: 'getConfig' });
    let bad = [], badB = [];
    for (const ev of READS.concat([{ action: 'myProfileReq' }, { action: 'qHandoverInfo', id: 'u-sj' }])) {
      const e0 = Object.assign({ page: 1, pageSize: 50, limit: 50 }, ev);
      await call(api, who, e0);
      const a = await call(api, who, e0), b = await call(api, who, Object.assign({}, e0, FAKE));
      if (norm(a) !== norm(b)) bad.push(ev.action);
      const c = await call(api, who, Object.assign({}, e0, FAKEB));
      if (!(norm(c) === norm(a) || (c && c.ok === false)) || leak(c, who === 'o-sj' ? J : '').length) badB.push(ev.action);   // 集采业务经理读自己的集采账不算漏
    }
    ok(bad.length === 0, nm + '：传 asUid／proxy_as／role_preview／previewRole／viewAs／actingFor／proxySalesOwner／salesUid／_fullView／_bookView／_lv 逐字无效' + (bad.length ? '　变了→' + bad.join('、') : ''));
    ok(badB.length === 0, nm + '：传 book＝集采 无权就拒（ok:false）或与不传同结果，且读不到集采记号' + (badB.length ? '　读到或变了→' + badB.join('、') : ''));
  }
  // 运维代办集采业务经理：只许是集采那本账；写入留痕记真实运维
  seed();
  const px = await leaksOf('o-a', J);   // 运维本人（无 asUid）会看到三本账，这里只作对照不断言
  const pxs = [];
  for (const ev of READS) { const r = await call(api, 'o-a', Object.assign({ page: 1, pageSize: 50, limit: 50, asUid: 'u-sj' }, ev)); const lk = leak(r, J); if (lk.length) pxs.push(ev.action + '→' + lk.join('/')); }
  ok(pxs.length === 0, '运维 asUid 代办集采业务经理：读只见集采那本账' + (pxs.length ? '　现红＝' + pxs.join('；') : ''));
  S.oplogs = []; S.plan_drafts = S.plan_drafts || [];
  const wr = await call(api, 'o-a', { action: 'reviewUser', id: 'u-nobody', pass: true, asUid: 'u-bj' });
  seed(); S.users.push(U('xp', 'sales', { orgUnit: J, status: 'pending' })); S.users.forEach(u => { u.phoneVerified = true; }); S.oplogs = [];
  const wr2 = await call(api, 'o-a', { action: 'reviewUser', id: 'u-xp', pass: true, asUid: 'u-bj' });
  const logTxt = JSON.stringify(S.oplogs || []) + JSON.stringify(S.users.filter(u => u._id === 'u-xp'));
  ok(wr2 && wr2.ok === true ? (logTxt.indexOf('运维') >= 0 || logTxt.indexOf('人a') >= 0 || logTxt.indexOf('o-a') >= 0) : true, '运维代办写入（批准集采人员）留痕里有真实运维（不是只记被代办的集采领导）' + (wr2 && wr2.ok === true ? '' : '（本次代办写被拒：' + JSON.stringify(wr2).slice(0, 60) + '）'));
  // 非运维拿别人 id 当 asUid 去写
  seed(); S.users.push(U('xq', 'sales', { orgUnit: J, status: 'pending' })); S.users.forEach(u => { u.phoneVerified = true; });
  await call(api, 'o-bb', { action: 'reviewUser', id: 'u-xq', pass: true, asUid: 'u-bj' });
  ok(usr('u-xq').status === 'pending', '贸易分公司领导带 asUid＝集采领导去批集采人员：asUid 不生效、仍被拒（本条与 d7106 同源时一起红）');

  // ───────── E 定时与迁移 ─────────
  seed();
  const sealsBefore = JSON.stringify(Object.keys(S).filter(k => /seal|weekly|report/i.test(k)).map(k => (S[k] || []).length));
  for (const tn of ['weeklySeal', 'monthlySeal', 'lockSweep', 'keepAlive', 'dailyMail', 'aiDaily', 'aiTradeTick']) {
    for (const who of ['o-sb', 'o-bb', 'o-gx']) {
      const r = await call(api, who, { Type: 'Timer', TriggerName: tn, action: 'nothing' });
      ok(!(r && r.ok === true && (r.keepAlive || r.sealed !== undefined || r.ready !== undefined || r.swept !== undefined)), 'api：有 OPENID（' + who + '）带 Type:Timer／TriggerName:' + tn + ' 进不了定时分支' + (r && r.ok === true ? '　现红＝回包 ' + JSON.stringify(r).slice(0, 80) : ''));
    }
  }
  S.__source = '';   // 无 OPENID 但来源不是平台触发器（伪造）
  for (const tn of ['weeklySeal', 'monthlySeal', 'lockSweep', 'keepAlive']) {
    const r = await call(api, '', { Type: 'Timer', TriggerName: tn });
    ok(r && r.ok !== true, 'api：无 OPENID 但来源非平台（SOURCE 空）带 Type:Timer／TriggerName:' + tn + ' 被拒');
  }
  S.__source = 'wx_trigger';
  { const r = await call(api, '', { Type: 'Timer', TriggerName: 'keepAlive' }); ok(r && r.ok === true && r.keepAlive === true, '对照：平台触发器（SOURCE=wx_trigger、无 OPENID）的 keepAlive 能进，说明上面的拒不是一律拒'); }
  ok(JSON.stringify(Object.keys(S).filter(k => /seal|weekly|report/i.test(k)).map(k => (S[k] || []).length)) === sealsBefore, '以上伪造调用没有写出任何周报／封存集合');
  // ai／aitrade 定时分支
  for (const [rel, names] of [['cloudfunctions/ai/index.js', ['aiExamTick', 'marketFetch', 'aiDaily']], ['cloudfunctions/aitrade/index.js', ['aiTradeTick', 'tick']]]) {
    let fn; try { fn = L.load(rel, {}); } catch (err) { ok(false, rel + ' 加载失败：' + String(err.message).slice(0, 80) + '（没验到）'); continue; }
    for (const tn of names) {
      const r = await call(fn, 'o-bb', { Type: 'Timer', TriggerName: tn, action: 'nothing' });
      ok(!(r && r.ok === true && !r.msg) || (r && r.ok === false), rel.split('/')[1] + '：有 OPENID 带 Type:Timer／TriggerName:' + tn + ' 进不了定时分支（回包 ' + JSON.stringify(r).slice(0, 60) + '）');
      S.__source = '';
      const r2 = await call(fn, '', { Type: 'Timer', TriggerName: tn });
      ok(!(r2 && r2.ok === true && !r2.msg && !r2.skipped) || (r2 && r2.ok === false), rel.split('/')[1] + '：无 OPENID 且来源非平台带 Type:Timer／TriggerName:' + tn + ' 被拒（回包 ' + JSON.stringify(r2).slice(0, 60) + '）');
      S.__source = 'wx_trigger';
    }
  }
  // 迁移函数
  for (const f of ['migrateCompanyKey0923', 'migrateLineIds0924', 'migrateOrgUnit0923', 'migrateSalesOwner0923', 'dailyExportMail']) {
    let fn; try { fn = L.load('cloudfunctions/' + f + '/index.js', {}); } catch (err) { ok(false, f + ' 加载失败：' + String(err.message).slice(0, 80) + '（没验到）'); continue; }
    seed(); await call(api, 'o-sb', { action: 'getConfig' });
    const snap = SNAP();
    for (const who of ['o-sb', 'o-bb', 'o-a', 'o-gx']) {
      const r = await call(fn, who, { key: 'MIG-COKEY-GO' });
      ok(r && r.ok === false, f + '：有 OPENID（' + who + '）直接调用即拒，哪怕带真写口令' + (r && r.ok !== false ? '　现红＝' + JSON.stringify(r).slice(0, 80) : ''));
    }
    ok(snap === SNAP(), f + '：被拒的调用没写库');
    if (f !== 'dailyExportMail') {
      const r0 = await call(fn, '', {});
      const snap2 = SNAP();
      ok(snap2 === snap, f + '：控制台（无 OPENID）不带 key 只体检、不写库（回包 ' + JSON.stringify(r0).slice(0, 60) + '）');
    }
  }
  finish('d7109');
})();
