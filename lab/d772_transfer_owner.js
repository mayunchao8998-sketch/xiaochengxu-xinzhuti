// d772 · 乙档②b 转交归属（原业务经理不在职，名下在途单、计划转给同单位在职的业务经理）
// 只给运维；原人在职的拒（走人员交接）；接手人须在职、业务经理、同单位；只改 salesOpenid、salesManager；已作废 / 封账的单、终态计划不转；
// 单上留 handover、logs；审计一条；回包不带 openid
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U1 = '物资贸易总部', U2 = 'FAKE_贸易分公司';

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'A', _openid: 'o-FAKEold', oldOpenid: 'o-FAKEold0', name: 'FAKE_原业务', role: 'sales', status: 'removed', phoneVerified: true, company: '公司', orgUnit: U1 },
    { _id: 'B', _openid: 'o-FAKEnew', name: 'FAKE_接手', role: 'sales', status: 'active', phoneVerified: true, company: '公司', orgUnit: U1 },
    { _id: 'C', _openid: 'o-FAKEother', name: 'FAKE_别单位', role: 'sales', status: 'active', phoneVerified: true, company: '公司', orgUnit: U2 },
    { _id: 'D', _openid: 'o-FAKEstay', name: 'FAKE_在职业务', role: 'sales', status: 'active', phoneVerified: true, company: '公司', orgUnit: U1 },
    { _id: 'K', _openid: 'o-FAKEkeeper', name: 'FAKE_库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: U1 },
    { _id: 'E', _openid: 'o-FAKEgone', name: 'FAKE_停用', role: 'sales', status: 'disabled', phoneVerified: true, company: '公司', orgUnit: U1 }
  ];
  S.orders = [
    { _id: 'O1', code: 'CK-FAKE-1', mode: 'out', salesOpenid: 'o-FAKEold', salesManager: 'FAKE_原业务', totalAmount: 31000, rev: 1 },
    { _id: 'O2', code: 'CK-FAKE-2', mode: 'out', salesOpenid: 'o-FAKEold0', salesManager: 'FAKE_原业务' },
    { _id: 'O3', code: 'CK-FAKE-3', mode: 'out', salesOpenid: 'o-FAKEold', voided: true },
    { _id: 'O4', code: 'CK-FAKE-4', mode: 'out', salesOpenid: 'o-FAKEold', items: [{ settled: true }] },
    { _id: 'O5', code: 'CK-FAKE-5', mode: 'out', salesOpenid: 'o-FAKEstay' }
  ];
  S.plans = [
    { _id: 'P1', schemeCode: 'JH-FAKE-1', status: 'pending', salesOpenid: 'o-FAKEold', salesManager: 'FAKE_原业务', rev: 2 },
    { _id: 'P2', schemeCode: 'JH-FAKE-2', status: 'canceled', salesOpenid: 'o-FAKEold' },
    { _id: 'P3', schemeCode: 'JH-FAKE-3', status: 'locked', salesOpenid: 'o-FAKEold0' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.reqResults = [];
}
const O = id => S.orders.find(o => o._id === id), P = id => S.plans.find(p => p._id === id);
const tr = x => Object.assign({ action: 'transferSalesOwner', from: 'A', to: 'B', reason: '离职转交' }, x || {});

(async function () {
  console.log('\n【d772】乙档②b 转交归属');
  seed();
  let r;
  console.log('\n① 只给运维（领导、业务经理都拒）');
  for (const w of ['o-FAKEboss', 'o-FAKEnew']) {
    r = await call(w, { action: 'qTransferOwner', from: 'A', to: 'B' });
    ok(!r.ok, w + ' 预览被拒：' + r.msg);
    r = await call(w, tr());
    ok(!r.ok && O('O1').salesOpenid === 'o-FAKEold', w + ' 转交被拒：' + r.msg);
  }

  console.log('\n② 拒绝的几种');
  r = await call('o-FAKEadmin', tr({ from: 'D' }));
  ok(!r.ok && /人员交接/.test(r.msg) && O('O5').salesOpenid === 'o-FAKEstay', '原人在职拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ to: 'C' }));
  ok(!r.ok && /同单位/.test(r.msg), '接手人别单位拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ to: 'E' }));
  ok(!r.ok && /在职/.test(r.msg), '接手人不在职拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ to: 'K' }));
  ok(!r.ok, '接手人不是业务经理拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ to: 'A' }));
  ok(!r.ok, '转给自己拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ from: 'K' }));
  ok(!r.ok, '原人不是业务经理拒：' + r.msg);
  r = await call('o-FAKEadmin', tr({ reason: '' }));
  ok(!r.ok && O('O1').salesOpenid === 'o-FAKEold', '不写原因拒：' + r.msg);

  console.log('\n③ 预览');
  r = await call('o-FAKEadmin', { action: 'qTransferOwner', from: 'A', to: 'B' });
  ok(r.ok && JSON.stringify(r.data.orders) === '["CK-FAKE-1","CK-FAKE-2"]' && JSON.stringify(r.data.plans.sort()) === '["JH-FAKE-1","JH-FAKE-3"]', '要转的：' + JSON.stringify(r.ok ? r.data : r.msg));
  ok(!JSON.stringify(r.data).includes('o-FAKE'), '回包里没有 openid');

  console.log('\n④ 转交');
  r = await call('o-FAKEadmin', tr());
  ok(r.ok && r.data.orders === 2 && r.data.plans === 2, '转了 2 单 2 计划：' + JSON.stringify(r.ok ? r.data : r.msg));
  ok(!JSON.stringify(r.data).includes('o-FAKE'), '回包里没有 openid');
  ok(O('O1').salesOpenid === 'o-FAKEnew' && O('O2').salesOpenid === 'o-FAKEnew' && O('O1').salesManager === 'FAKE_接手', '旧微信名下的单也转了');
  ok(O('O3').salesOpenid === 'o-FAKEold' && O('O4').salesOpenid === 'o-FAKEold' && O('O5').salesOpenid === 'o-FAKEstay', '作废、封账、别人的单不动');
  ok(P('P1').salesOpenid === 'o-FAKEnew' && P('P3').salesOpenid === 'o-FAKEnew' && P('P2').salesOpenid === 'o-FAKEold', '终态计划不转');
  ok(O('O1').totalAmount === 31000 && O('O1').rev === 2 && (O('O1').handover || []).length === 1 && O('O1').handover[0].kind === '转交归属' && (O('O1').logs || []).some(l => l.act === '转交归属'), '金额不动、留 handover / logs、rev +1');
  const au = S.oplogs.filter(x => x.action === 'transferSalesOwner' && x.result === 'ok');
  ok(au.length === 1 && au[0].before && au[0].before.orders.length === 2, '审计一条：' + au.length);
  ok(!JSON.stringify(au).includes('o-FAKEnew') && !JSON.stringify(au).includes('o-FAKEold'), '审计里不带 openid');
  r = await call('o-FAKEadmin', tr());
  ok(r.ok && r.data.orders === 0 && r.data.plans === 0, '再转一次没有可转的');

  console.log('\n【d772】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
