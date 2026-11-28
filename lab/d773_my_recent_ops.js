// d773 · 乙档③ 操作回滚：「最近 7 天我的操作」只列、不新开直接撤销——每条给出现有的审批 / 反向路径和「现在还能不能撤」
// 只列本人（含旧微信）办成的；7 天外、没办成、别人的不列；回包不带 openid；客户、闻喜库调不到（白名单原样）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const H = 3600000, now = Date.now();
const rr = (id, openid, action, obj, ago, code) => ({ _id: id, openid: openid, action: action, obj: obj, code: code || 'ok', at: new Date(now - ago), atMs: now - ago, dv: 2 });

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-FAKEkeeper', oldOpenid: 'o-FAKEkeeper0', name: 'FAKE_库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-FAKEsales', name: 'FAKE_业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-FAKEguest', name: 'FAKE_客户', role: 'guest', status: 'active', phoneVerified: true, company: 'FAKE_客户公司', companyKey: 'fake_客户公司' },
    { _id: 'w', _openid: 'o-FAKEwenxi', name: 'FAKE_闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = [
    { _id: 'O1', code: 'CK-FAKE-1', mode: 'out', wbConfirmed: true },
    { _id: 'O2', code: 'CK-FAKE-2', mode: 'out', wbConfirmed: true, voided: true },
    { _id: 'O3', code: 'CK-FAKE-3', mode: 'out', saleSettleStatus: 'settled', saleSettleLog: [], logs: [{ act: '销售结算', at: new Date(now - 2 * H) }] },
    { _id: 'O4', code: 'CK-FAKE-4', mode: 'out', voided: true },
    { _id: 'O5', code: 'CK-FAKE-5', mode: 'out' }
  ];
  S.requests = [
    { _id: 'Q1', _openid: 'o-FAKEboss', type: 'void', orderId: 'O4', status: 'approved', createTime: new Date(now - 30 * H) },
    { _id: 'Q2', _openid: 'o-FAKEsales', type: 'void', orderId: 'O5', status: 'pending', createTime: new Date(now - 1 * H) },
    { _id: 'Q3', _openid: 'o-FAKEsales', type: 'void', orderId: 'O4', status: 'approved', createTime: new Date(now - 40 * H) },
    { _id: 'Q4', _openid: 'o-FAKEsales', type: 'void', orderId: 'O5', status: 'rejected', createTime: new Date(now - 9 * 24 * H) },
    { _id: 'Q5', _openid: 'o-FAKEsales', type: 'unsettle', orderId: 'O3', status: 'pending', createTime: new Date(now - 1 * H) }
  ];
  S.reqResults = [
    rr('R1', 'o-FAKEkeeper', 'keeperConfirmBill', 'O1', 1 * H),
    rr('R2', 'o-FAKEkeeper0', 'keeperConfirmBill', 'O2', 2 * H),          // 旧微信办的、单已作废 → 列、不能撤
    rr('R3', 'o-FAKEkeeper', 'keeperConfirmBill', 'O5', 3 * H, 'error'),  // 没办成 → 不列
    rr('R4', 'o-FAKEkeeper', 'keeperConfirmBill', 'O1', 8 * 24 * H),      // 7 天外 → 不列
    rr('R5', 'o-FAKEother', 'keeperConfirmBill', 'O1', 1 * H),            // 别人 → 库管看不到
    rr('R6', 'o-FAKEboss', 'settleSale', 'O3', 2 * H),
    rr('R7', 'o-FAKEboss', 'reviewRequest', 'Q1', 3 * H),
    rr('R8', 'o-FAKEboss', 'reviewPlan', 'P1', 1 * H),                     // 不在这一版的动作 → 不列
    rr('R9', 'o-FAKEsales', 'applyRequest', 'O5', 1 * H)                   // 申请按申请表出，不按这条
  ];
  S.plans = []; S.counters = []; S.oplogs = []; S.prices = [];
}

(async function () {
  console.log('\n【d773】乙档③ 最近 7 天我的操作');
  seed();
  let r;
  console.log('\n① 客户、闻喜库调不到（白名单原样）');
  r = await call('o-FAKEguest', { action: 'qMyRecentOps' });
  ok(!r.ok, '客户拒：' + r.msg);
  r = await call('o-FAKEwenxi', { action: 'qMyRecentOps' });
  ok(!r.ok, '闻喜库拒：' + r.msg);

  console.log('\n② 库管');
  r = await call('o-FAKEkeeper', { action: 'qMyRecentOps' });
  const k = r.ok ? r.data : [];
  ok(r.ok && k.length === 2, '只列本人办成的、7 天内的 2 条（含旧微信）：' + (r.ok ? k.map(x => x.code).join(',') : r.msg));
  ok(k[0] && k[0].code === 'CK-FAKE-1' && k[0].open === true && k[0].undo === 'reviewRetake', '确认实发 → 库管撤销确认，能撤');
  ok(k[1] && k[1].code === 'CK-FAKE-2' && k[1].open === false, '单已作废的 → 不能撤');
  ok(!JSON.stringify(k).includes('o-FAKE'), '回包里没有 openid');

  console.log('\n③ 领导');
  r = await call('o-FAKEboss', { action: 'qMyRecentOps' });
  const b = r.ok ? r.data : [];
  const ss = b.find(x => x.action === 'settleSale'), rv = b.find(x => x.action === 'reviewRequest'), ap = b.filter(x => x.action === 'applyRequest');
  ok(ss && ss.code === 'CK-FAKE-3' && ss.undo === 'unsettleSale', '销售结算 → 领导撤销销售结算：' + JSON.stringify(ss));
  ok(rv && rv.code === 'CK-FAKE-4' && rv.open === true && rv.undo === 'applyRequest:unvoid', '批准作废 → 申请恢复作废，能撤');
  ok(ap.length === 1 && ap[0].requestId === 'Q1' && ap[0].state === 'approved' && ap[0].undo === 'applyRequest:unvoid', '自己提的作废申请（已批）');
  ok(!b.some(x => x.action === 'reviewPlan'), '不在这一版的动作不列');
  ok(b.every((x, i) => i === 0 || b[i - 1].at >= x.at), '按时间倒序');
  ok(!JSON.stringify(b).includes('o-FAKE'), '回包里没有 openid');

  console.log('\n④ 业务经理：作废申请按申请表出');
  r = await call('o-FAKEsales', { action: 'qMyRecentOps' });
  const s = r.ok ? r.data : [];
  ok(r.ok && s.length === 2 && s.every(x => x.action === 'applyRequest'), '2 条作废申请（9 天前的、撤销结算申请不列，提交编号记录那条不重复）：' + s.length);
  const q2 = s.find(x => x.requestId === 'Q2'), q3 = s.find(x => x.requestId === 'Q3');
  ok(q2 && q2.open === true && q2.undo === 'cancelRequest', '没批的 → 撤回申请');
  ok(q3 && q3.open === true && q3.undo === 'applyRequest:unvoid', '批了的 → 申请恢复作废');

  console.log('\n⑤ 只读：什么都不写');
  const snap = JSON.stringify([S.orders, S.requests, S.plans]);
  await call('o-FAKEkeeper', { action: 'qMyRecentOps' });
  ok(JSON.stringify([S.orders, S.requests, S.plans]) === snap, '单、申请、计划一字不变');

  console.log('\n【d773】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
