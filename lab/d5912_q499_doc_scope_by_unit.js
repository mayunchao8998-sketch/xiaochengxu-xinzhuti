// -*- coding: utf-8 -*-
// d5912 · 问499 修补三 第一节：单据、导出、待办按单位收口，与 bookCanOf 同源（orgunits.docScopeOf）
//   人：贸易分公司领导（无 bookAll）、没填单位的领导、杨晓锋档（贸易分公司＋bookAll＋planUnits）、公司领导、运维；三家各一张出库单（带 costPrice/salePrice/salesOpenid）
//   口：qOrderDoc、qOrders（带 stockOwner 参数）、qTodo、qTaskIndex、qSearch、qPlanSuggest、export outbill／inbill／settle
//   应得：贸易无 bookAll 领导只见自营出库；空单位领导什么都不见；杨晓锋档、公司领导、运维三家都见；别家记号一律不得出现在回包里
// 反证：D5912_MUT=1 撤 api unitScope 的同源判定（回到 isFullUnit）；2 撤 export unitScopeOf；3 撤 ai ownOrdersOf 的单位口。4 撤 ai ownOrdersOf 的客户口；5 撤 ai/index.js 客户回答的出处剥除。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5912_MUT || 0);
const F = { dt: path.join(ROOT, 'cloudfunctions/ai/data.js'), api: path.join(ROOT, 'cloudfunctions/api/index.js'), ex: path.join(ROOT, 'cloudfunctions/export/index.js'), as: path.join(ROOT, 'cloudfunctions/ai/assistant.js'), ai: path.join(ROOT, 'cloudfunctions/ai/index.js') };
const BAK = {}; Object.keys(F).forEach(k => { BAK[k] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(F).forEach(k => fs.writeFileSync(F[k], BAK[k])); });
function swap(k, a, b) { if (BAK[k].indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } fs.writeFileSync(F[k], BAK[k].replace(a, b)); }
if (MUT === 1) swap('api', 'return OD.docScopeOf(me);', "{ const u = String(me.orgUnit || ''); return OU.isFullUnit(u) ? null : u; }");
if (MUT === 2) swap('ex', "return require('./orgdoc.js').docScopeOf(u);", "{ const x = String(u.orgUnit || ''); return require('./orgunits.js').isFullUnit(x) ? null : x; }");
if (MUT === 6) swap('dt', "return require('./orgdoc.js').docScopeOf(me);", "return require('./orgunits.js').isFullUnit(String(me.orgUnit || '')) ? null : String(me.orgUnit || '');");
if (MUT === 4) swap('as', "if (me && me.role === 'guest') return [];", '');
if (MUT === 5) swap('ai', "if (me && me.role === 'guest') { csrc = {}; rsrc = undefined; vers0 = undefined; }", '');
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, reset, leak, hasOwn, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
const WHO = [['o-bb', '贸易分公司领导（无 bookAll）', ['']], ['o-be', '没填单位的领导', []], ['o-yx', '杨晓锋档', FAM], ['o-bt', '公司领导', FAM], ['o-a', '运维', FAM]];
(async () => {
  console.log('\n【d5912】问499 修补三 单据按单位收口' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset();
  S.users.push(U('be', 'boss', { orgUnit: '' }), U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['贸易分公司', H] }), U('bt', 'boss', { orgUnit: '公司领导' }));
  S.orders.forEach(o => { if (o.mode === 'in') o.items.forEach(it => { it.settled = false; }); });
  for (const [who, nm, want] of WHO) {
    const lk = (r, w2) => FAM.filter(f => (w2 || want).indexOf(f) < 0 && hasOwn(r, f)).map(f => NAME[f]);
    // ① qOrderDoc 逐张出库单
    for (const ow of FAM) {
      const r = await call(api, who, { action: 'qOrderDoc', id: 'o' + TOK[ow], book: ow || 'self' });   // 问1300-07：前端带当前账（curbook），单据须属该账
      if (want.indexOf(ow) >= 0) {
        ok(r && r.ok === true, nm + ' 看' + NAME[ow] + '出库单 能看（带该账）');
        if (ow && who !== 'o-bb') { const r2 = await call(api, who, { action: 'qOrderDoc', id: 'o' + TOK[ow], book: 'self' }); ok(r2 && r2.ok === false, nm + ' 看' + NAME[ow] + '出库单 在自营账下直开 拒（问1300-07 别账单号不串）'); }
      }
      else ok(r && r.ok === false && !leak(r, ow === '' ? 'x' : '').length || (r && r.ok === false), nm + ' 看' + NAME[ow] + '出库单 拒　' + (r && (r.msg || (r.ok ? '放行了' : ''))));
    }
    // ② qOrders 带 stockOwner
    for (const ow of FAM) {
      const r = await call(api, who, { action: 'qOrders', stockOwner: ow || undefined });
      const s = lk(r && r.data, who === 'o-bb' ? want.concat([H]) : null);   // 问1025：贸易两账——贸易分公司领导可看本部一本（集采仍不许）
      ok(r && !s.length, nm + ' qOrders(stockOwner=' + NAME[ow] + ') 不带别家' + (s.length ? '　漏→' + s.join('、') : ''));
    }
    // ③ qTodo、qTaskIndex、qPlanSuggest 不带别家；qSearch 逐个出库单号、入库单号搜
    for (const ev of [{ action: 'qTodo' }, { action: 'qTaskIndex' }, { action: 'qPlanSuggest' }]) {
      const r = await call(api, who, ev);
      const s = lk(r && r.data);
      ok(r && !s.length, nm + ' ' + ev.action + ' 不带别家' + (s.length ? '　漏→' + s.join('、') : ''));
    }
    for (const ow of FAM) for (const pre of ['CK', 'RK']) {
      const r = await call(api, who, { action: 'qSearch', kind: 'no', q: pre + TOK[ow], book: ow || 'self' });   // 问1300：不带 book＝自营，查哪家的单号就切到哪家账
      const seen = hasOwn(r && r.data, ow);
      if (pre === 'CK' && want.indexOf(ow) >= 0) ok(seen, nm + ' qSearch(' + pre + TOK[ow] + ') 本家出库单号照出');
      else if (want.indexOf(ow) < 0) ok(!seen, nm + ' qSearch(' + pre + TOK[ow] + ') 别家不出');
    }
  }
  // ⑤ export：逐单 outbill／inbill，settle
  const ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
  const runEx = async (who, ev) => { Q.as(who); try { return await ex.main(ev); } catch (e) { return { thrown: String(e && e.message) }; } };
  for (const [who, nm, want] of WHO) {
    for (const ow of FAM) {
      for (const [type, id] of [['outbill', 'o' + TOK[ow]], ['inbill', 'i' + TOK[ow]]]) {
        const r = await runEx(who, { type, orderId: id });
        const pass = !!(r && r.ok);
        // 入库单归公司：只有全公司档（want 含全部三家）能导；贸易领导、空单位一律不放
        const allow = type === 'outbill' ? want.indexOf(ow) >= 0 : want.length === 3;
        if (!allow) ok(!pass, nm + ' 导' + NAME[ow] + (type === 'outbill' ? '出库单' : '入库单') + ' 拒（实 ' + (pass ? '放行' : (r && (r.msg || r.thrown)) || '拒') + '）');
        else ok(!/无权限/.test(String((r && r.msg) || '')), nm + ' 导' + NAME[ow] + (type === 'outbill' ? '出库单' : '入库单') + ' 不被单位闸拦（' + ((r && r.msg) || '出表') + '）');
      }
    }
    const r = await runEx(who, { type: 'settle' });
    const settleAllow = who === 'o-bb' || want.length === 3;
    if (settleAllow) ok(!(r && /无权限/.test(String(r.msg || ''))), nm + ' settle 不被权限闸拦（' + ((r && r.msg) || '出表') + '）');
    else ok(r && r.ok === false && /无权限/.test(String(r.msg || '')), nm + ' settle 拒（' + ((r && r.msg) || '') + '）');
  }
  // ⑥ 越权二：客户（guest）问 AI，不出内部单据，回答里不带出处／行出处／版本条
  {
    const asst = require(path.join(ROOT, 'cloudfunctions/ai/assistant.js'));
    const rows = S.orders.slice();
    const gOwn = await asst.ownOrdersOf({ orders: async () => rows }, { role: 'guest', openid: 'o-guest' });
    ok(Array.isArray(gOwn) && gOwn.length === 0, '客户 ownOrdersOf 不给内部单据（实 ' + (gOwn && gOwn.length) + ' 张）');
    // 2026-11-03 问499 修补四 2：按线上 env 形态测——线上 env 永远带 ownOrders（ai/index.js＝data.scopedOrders），判口落在 data.scopedOrders
    const dataM = require(path.join(ROOT, 'cloudfunctions/ai/data.js'));
    const onlineEnv = me => ({ orders: async () => rows, ownOrders: () => dataM.scopedOrders(me, rows) });
    const beMe = { role: 'boss', orgUnit: '' };
    const beOwn = await asst.ownOrdersOf(onlineEnv(beMe), beMe);
    ok(Array.isArray(beOwn) && beOwn.length === 0, '没填单位的领导 线上 env ownOrdersOf 不给任何单据（实 ' + (beOwn && beOwn.length) + ' 张）');
    const btMe = { role: 'boss', orgUnit: '贸易分公司' };
    const btOwn = await asst.ownOrdersOf(onlineEnv(btMe), btMe);
    ok(btOwn.length > 0 && btOwn.every(o => o.mode !== 'in' && (!o.stockOwner || o.stockOwner === require(path.join(ROOT, 'cloudfunctions/ai/orgunits.js')).INTERNAL_COMPANY)), '贸易分公司领导（无 bookAll）线上 env 只得自营出库、不给入库单（实 ' + btOwn.length + ' 张）');
    const idx = fs.readFileSync(F.ai, 'utf8');
    ok(/if \(me && me\.role === 'guest'\) \{ csrc = \{\}; rsrc = undefined; vers0 = undefined; \}/.test(idx) && idx.indexOf("role === 'guest') { csrc = {}") > idx.indexOf('let vers0;') && idx.indexOf("role === 'guest') { csrc = {}") < idx.indexOf('csrc, rsrc, cells:'), 'ai 回答：客户的 csrc／rsrc／vers0 在下发前清空');
  }
  finish('d5912 问499 修补三 单据按单位收口');
})();
