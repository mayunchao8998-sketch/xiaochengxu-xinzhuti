'use strict';
// -*- coding: utf-8 -*-
// d7999zz · 问1298-13 换账后下发给页面的 me 必须是登录人真身（岗位、单位），不是 bookMe 的「看那本账」副本
//   走真 dispatch：运维、公司领导（贸易分公司杨晓锋档）带 book=集采／本部调 qPageBoot(mine／add)，回包 me 的 role／orgUnit 与登录人一致、副本标记全不带；
//   取数仍按所切账（todo 等不动）；员工（库管、物采）切不了账，仍原样；集采领导自己的账原样。
//   --dump：把回包 me 以 JSON 打出，供 d3800 真路径（页面 render 真 me）取用；环境变量 D7999Y_MUT=0 复原改前写法（回包直接下发副本）。
//   同类扫全站：qLeadStrip 库存条、qTaskIndex 运维卡（本人是运维按 isRealAdmin 判，副本带 _realAdmin）换账后不丢。
//   反证（改源码、撤即红）：M0 回包不还原（publicUser(me)）；M1 还原时不恢复 orgUnit；M2 还原时不恢复 role；M3 库存条判 fundSeeOk(me)；M4 isRealAdmin 不认 _realAdmin。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7999zz_q1298_13_real_me.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { ok, as, seed } = C;
const L = require('./load');
const MUTS = [
  ['M0 回包不还原（直接下发换账副本）', "      me: publicUser(realMeOf(me)),\n      todo: todo,", "      me: publicUser(me),\n      todo: todo,"],
  ['M1 还原时不恢复 orgUnit', "else c.orgUnit = me._realOrgUnit;", "else c.orgUnit = c.orgUnit;"],
  ['M2 还原时不恢复 role', "c.role = me._realRole;", "c.role = c.role;"],
  ['M3 库存条仍按换账副本判 fundSeeOk', ": !fundBookSee(me))) return fail('无权查看');", ": !fundSeeOk(me))) return fail('无权查看');"],
  ['M4 本人是否运维不认 _realAdmin', "function isRealAdmin(me) { return !!me && (me.role === 'admin' || me._realAdmin === true); }", "function isRealAdmin(me) { return !!me && me.role === 'admin'; }"],
  ['M5 额度档位恒真（fundBookSee 恒真，问1305-24）', 'function fundBookSee(me) { return fundSeeOk(me) ||', 'function fundBookSee(me) { return true ||'],
];
const MI = (process.env.D7999Y_MUT === undefined || process.env.D7999Y_MUT === '') ? -1 : Number(process.env.D7999Y_MUT);
const rep = [];
if (MI >= 0) { const m = MUTS[MI]; rep.push({ from: m[1], to: m[2] }); }
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const JC = '集采分公司', BB = '物资贸易总部';
const FLAGS = ['_bookView', '_realAdmin', '_fundSee', '_twoView', '_ownUnit', '_realRole', '_realOrgUnit'];
const boot = async (who, page, book) => { as(who); return api.main(Object.assign({ action: 'qPageBoot', page: page }, book ? { book: book } : {})); };
(async () => {
  const dump = process.argv.indexOf('--dump') >= 0;
  const log = console.log; if (dump) console.log = () => {};
  log(dump ? '' : '\n【d7999zz】问1298-13 换账后回包 me 是登录人真身' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed();
  const out = {};
  for (const [who, role, unit] of [['FAKE_admin', 'admin', ''], ['FAKE_boss', 'boss', '公司领导']]) {
    for (const book of [JC, BB]) {
      for (const page of ['mine', 'add']) {
        const r = await boot(who, page, book);
        const me = r && r.data && r.data.me;
        out[who + '|' + book + '|' + page] = me || null;
        if (dump) continue;
        ok(r && r.ok === true && !!me, who + ' 选' + book + ' 取' + page + '首屏成功');
        ok(me && me.role === role && String(me.orgUnit || '') === unit, who + ' 选' + book + ' ' + page + ' 回包 me 仍是 ' + role + '／「' + unit + '」（实际 ' + (me && me.role) + '／「' + (me && me.orgUnit) + '」）');
        ok(me && FLAGS.every(k => me[k] === undefined), who + ' 选' + book + ' ' + page + ' 回包 me 不带换账副本标记');
      }
    }
  }
  if (dump) { console.log = log; log(JSON.stringify(out)); return; }
  // 取数仍按所切账：mine 首屏返回的 todo 在集采账与自营账下各自成立（回包 me 还原不影响取数）
  const rs = await boot('FAKE_admin', 'mine', 'self'), rj = await boot('FAKE_admin', 'mine', JC);
  ok(rs.ok && rj.ok && rs.data.todo !== undefined && rj.data.todo !== undefined, '取数照常：运维选自营、选集采 mine 首屏都带 todo');
  // 同类扫全站：库存条、任务中心运维卡换账后仍在
  for (const [who, isAdm] of [['FAKE_admin', true], ['FAKE_boss', false]]) for (const bk of [JC, BB]) {
    as(who); const r = await api.main({ action: 'qLeadStrip', page: 'inventory', book: bk });
    ok(r && r.ok === true, who + ' 选' + bk + '：qLeadStrip 库存条放行（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
  }
  as('FAKE_admin'); const ti = await api.main({ action: 'qTaskIndex', book: JC }); as('FAKE_admin'); const ti0 = await api.main({ action: 'qTaskIndex', book: 'self' });
  ok(ti && ti.ok === true && ti0 && ti0.ok === true, '运维选集采、选自营 qTaskIndex 都成功');
  for (const bk of ['self', JC, BB]) { as('FAKE_admin'); const td = await api.main({ action: 'qTodo', book: bk }); ok(td && td.ok === true && td.data && td.data.role === 'admin', '运维选' + bk + '：待办仍按运维身份出（实际 ' + (td && td.data && td.data.role) + '）'); }
  // 不切账的人原样
  for (const [who, role] of [['FAKE_keeper', 'keeper'], ['FAKE_purchase', 'purchase'], ['FAKE_bossU', 'boss']]) {
    const r = await boot(who, 'mine', JC); const me = r.data && r.data.me;
    ok(r.ok === false || (me && me.role === role && FLAGS.every(k => me[k] === undefined)), who + ' 带 book 取 mine：被拒，或岗位 ' + role + ' 原样、无副本标记');
  }
  const bu = (await boot('FAKE_bossU', 'mine', '')).data.me;
  ok(bu && bu.orgUnit === JC, '集采领导自己的账：单位仍是集采分公司');
  // 问1305-24 反向：档位跟登录人真身走——库管、物采、业务经理、集采领导、客户、闻喜库带不带账都不给库存条（fundBookSee 改恒真即红）
  for (const who of ['FAKE_keeper', 'FAKE_purchase', 'FAKE_sales', 'FAKE_bossU', 'FAKE_guest', 'FAKE_wenxi']) for (const bk of [undefined, 'self', JC, BB]) {
    as(who); const r = await api.main(Object.assign({ action: 'qLeadStrip', page: 'inventory' }, bk ? { book: bk } : {}));
    ok(r && r.ok === false, who + ' 带账 ' + (bk || '无') + '：qLeadStrip 库存条被拒（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
  }
  C.finish('d7999zz');
})().catch(e => { console.error(e); process.exit(2); });
