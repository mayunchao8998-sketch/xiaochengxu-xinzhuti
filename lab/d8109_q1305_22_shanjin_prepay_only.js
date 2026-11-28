'use strict';
// -*- coding: utf-8 -*-
// d8109 · 问1305-22：山晋国贸「只先款后货、无应收」服务端硬拒（事前可以拦）
//   山晋＝没货主、不带付款方式的单位（贸易分公司业务经理）。下面几条任一要先货后款，提交都必须被拒、库里不留计划：
//   ① channel=internal＋payMode=credit　② payTerm=credit（不论对内对外）　③ channel=internal＋payTerm=credit
//   对照：山晋 internal＋prepay 照常；集采、本部 payTerm=credit 照常（问1297「除山晋外两家可选」）。
//   反证：D8109_MUT=0 撤 index.js 的 shanjinCreditMsg 判断 → ① 必红；D8109_MUT=1 撤 arbook planPayTerm 的 credit 硬拒 → ② 必红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8109_q1305_22_shanjin_prepay_only.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const fs = require('fs');
const MUT = !process.env.D8109_MUT ? -1 : Number(process.env.D8109_MUT);
let arbookPatched = null;
if (MUT === 1) {
  const f = path.join(__dirname, '..', 'cloudfunctions/api/arbook.js');
  arbookPatched = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, arbookPatched.replace("s_(e && e.payTerm) === 'credit' ? { err: SJ_CREDIT_MSG } : { set: null }", '{ set: null }'));
  process.on('exit', () => fs.writeFileSync(f, arbookPatched));
}
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const rep = [];
if (MUT === 0) rep.push({ from: "if (OU.unitPayTerm(owner)) return '';\n  return (payModeIn", to: "return '';\n  return (payModeIn" });
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const call = async (who, ev) => { as(who); return api.main(ev); };
const SPEC = 'Φ16×12000', JC = '集采分公司', TRADE = '贸易分公司';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const truck = () => ({ truckNo: 'FAKE_车S' + (++seq), driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2, quotePrice: 4000 }] });
async function sub(who, extra) {
  const ev = Object.assign({ action: 'submitPlan', salesManager: C.NAME_OF[who], customerName: 'FAKE_客户甲有限公司', projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', trucks: [truck()] }, extra || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
const TERMS = { days: 90, startBy: 'invoice', rateUnit: 'year', rate: 8 };
const CUST = 'FAKE_客户甲有限公司';
(async () => {
  console.log('\n【d8109】问1305-22 山晋只先款后货、服务端硬拒' + (MUT >= 0 ? '　〔反证 M' + MUT + '〕' : ''));
  seed(function (X) {
    X.orders = []; X.cust_books = X.cust_books || []; X.cust_pays = X.cust_pays || [];
    X.cust_books.push({ _id: 'CB_D8109_JC', ownerUnit: JC, customerKey: require('../cloudfunctions/api/arcalc.js').ckNorm(CUST), customerName: CUST, mgrOpenid: 'FAKE_JCs', limitFen: 100000000 });
    for (const [k, owner] of [['S', ''], ['J', JC]]) X.orders.push({ _id: 'IN-' + k, code: 'RK-' + k, mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', stockOwner: owner, truck: 'FAKE_入库车' + k, party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 200, pieces: 100, settled: true, costPrice: 3000, costAmount: 600000 }], totalWeight: 200, totalCost: 600000 });
    let i = 0;
    for (const u of [{ key: 'JC', unit: JC }, { key: 'TR', unit: TRADE }]) {
      const oid = 'FAKE_' + u.key + 's';
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i++), role: 'sales', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = 'sales'; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
  });
  const n0 = () => S.plans.length;
  const reject = async (tag, extra) => {
    const b = n0(); const r = await sub('FAKE_TRs', extra);
    ok(r && r.ok === false && /只能先款后货/.test(msg(r)) && n0() === b, tag + '：被拒且库里不留计划　' + msg(r));
  };
  await reject('① 山晋 internal＋payMode=credit', { channel: 'internal', payMode: 'credit' });
  await reject('② 山晋 payTerm=credit（对外）', { payTerm: 'credit', creditTerms: TERMS });
  await reject('③ 山晋 internal＋payTerm=credit', { channel: 'internal', payTerm: 'credit', creditTerms: TERMS });
  // 对照
  let b = n0(); let r = await sub('FAKE_TRs', { channel: 'internal', payMode: 'prepay' });
  ok(r && r.ok && n0() === b + 1, '对照：山晋 internal＋prepay 照常提交　' + msg(r));
  b = n0(); r = await sub('FAKE_JCs', { stockOwner: JC, payTerm: 'credit', creditTerms: TERMS });
  ok(r && r.ok && n0() === b + 1 && S.plans[S.plans.length - 1].payTerm === 'credit', '对照：集采 payTerm=credit 照常提交（可选先货后款）　' + msg(r));
  // 静态钉：两处硬拒都在
  const ar = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/arbook.js'), 'utf8');
  ok(MUT === 1 || /\{ err: SJ_CREDIT_MSG \}/.test(ar), 'arbook planPayTerm：非 payTerm 单位传 credit 返回 err（不再静默忽略）');
  C.finish('d8109');
})().catch(e => { console.error(e); process.exit(2); });
