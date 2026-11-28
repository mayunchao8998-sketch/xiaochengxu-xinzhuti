'use strict';
// -*- coding: utf-8 -*-
// d7999zzy · 问1298-14 运维带账本调读接口时 me 是换账副本（role 记 boss），按「本人是谁」判的闸要认真身份（isRealAdmin）
//   ① qReqVerify（运维专用）带 book 不再被拒；② qCustStockDoc：运维带 book 仍能打开非「待批入库」的客户存货单（原来被领导档 csBossDocOk 挡）；
//   ③ 领导（真 boss）带 book 看同一张仍按领导档被挡（不放宽）；④ actsOf／stateView 的运维判认真身份。
//   反证：M0 qReqVerify 回到 me.role!=='admin'；M1 canReadCs 不认运维真身份；M2 csInternalDocOk 回到 me.role==='admin'。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7999zzy_q1298_14_real_admin_gates.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const { load, S, as } = require('./load');
const MUTS = [
  ['M0 qReqVerify 回到 me.role 判', "if (!isActive(me) || !isRealAdmin(me)) return fail(NOPE_MSG);   // 问1298-14", "if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);   // 问1298-14"],
  ['M1 canReadCs 不认运维真身份', "me.role === 'boss' && !isRealAdmin(me) && !csBossDocOk(me, j)", "me.role === 'boss' && !csBossDocOk(me, j)"],
  ['M2 csInternalDocOk 回到 me.role 判', "me.role === 'keeper' || isRealAdmin(me)) return true;   // 问1298-14", "me.role === 'keeper' || me.role === 'admin') return true;   // 问1298-14"],
  ['M3 actsOf 的「运维可自批」回到 me.role 判', "!(isRealAdmin(me) || me.__proxyAdmin)) return acts.filter", "!(me.role === 'admin' || me.__proxyAdmin)) return acts.filter"],
  ['M4 stateView 的「运维算我的」回到 me.role 判', "mine && (me.role === st.role || isRealAdmin(me));", "mine;"]
];
const MI = process.env.D7999ZY_MUT === undefined ? -1 : Number(process.env.D7999ZY_MUT);
const rep = []; if (MI >= 0) rep.push({ from: MUTS[MI][1], to: MUTS[MI][2] });
const api = load('cloudfunctions/api/index.js', { replace: rep });
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' }
  ];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  console.log('\n【d7999zzy】问1298-14 运维带账本读接口认真身份' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0446', driver: '袁艳', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  const J = S.customer_stock_jobs[0];
  ok(!!J, '造一张客户存货单');
  J.status = 'confirmed'; J.direction = 'in'; J.gapPending = false; J.stockOwner = '集采分公司'; J.orgUnit = '集采分公司';   // 不是「待批入库」：领导档不放行，运维必须放行
  const r0 = await call('o-a', { action: 'qCustStockDoc', id: J._id, book: '集采分公司' });
  const r1 = await call('o-a', { action: 'qCustStockDoc', id: J._id, book: '集采分公司' });
  ok(r0.ok === true, '运维带账本能开这张单（第一次）');
  ok(r1.ok === true, '运维带 book=集采 仍能开这张单（实际 ' + (r1.ok ? '放行' : r1.msg) + '）');
  const rb = await call('o-b', { action: 'qCustStockDoc', id: J._id, book: '集采分公司' });
  ok(rb.ok !== true, '领导带账本看同一张仍按领导档被挡（不放宽）');
  const v0 = await call('o-a', { action: 'qReqVerify' });
  const v1 = await call('o-a', { action: 'qReqVerify', book: '集采分公司' });
  ok(v0.ok === true && v1.ok === true, '运维 qReqVerify 不带、带账本都成功（实际 ' + (v1.ok ? '成功' : v1.msg) + '）');
  const vb = await call('o-b', { action: 'qReqVerify', book: '集采分公司' });
  ok(vb.ok !== true, '领导调 qReqVerify 仍被拒');
  // 这三处不好从外面造出换账副本的现场，按源码钉（反证 M2～M4 把写法改回即红）
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const mutSrc = MI >= 2 ? src.split(MUTS[MI][1]).join(MUTS[MI][2]) : src;
  ok(mutSrc.indexOf(MUTS[2][1]) >= 0, 'csInternalDocOk：运维按真身份放行');
  ok(mutSrc.indexOf(MUTS[3][1]) >= 0, 'actsOf：运维自批判认真身份');
  ok(mutSrc.indexOf(MUTS[4][1]) >= 0, 'stateView：运维算我的认真身份');
  console.log(bad ? '\n❌ ' + bad + ' 项未过' : '\n✅ d7999zzy 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
