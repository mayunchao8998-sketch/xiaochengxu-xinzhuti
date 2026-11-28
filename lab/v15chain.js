'use strict';
// V1-5 链路演练共用：六岗＋闻喜库的假人、调用、拒绝矩阵、提醒收件人、只读快照。
// 人名、手机号、openid、车牌一律 FAKE_ 前缀或运行时拼出，不写真值。
const fs = require('fs'), path = require('path');
const L = require('./load');
const { load, S, as, stub } = L;
stub.__setAppid && stub.__setAppid('wx120bc68c9dac2928');
const api = load('cloudfunctions/api/index.js');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; return !!c; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const IC = '山西建投物资贸易有限公司';
const UNIT = process.env.V15_UNIT || '集采分公司', OTHER_UNIT = '物资贸易总部';   // 问1081-45 三类夹具：主线（自营账）链路演练 d721 等把 V15_UNIT 设为「贸易分公司」（现行唯一非寄存分公司），本单位／外单位隔离仍用 OTHER_UNIT 对照；不设＝照旧寄存单位   // 问1081-39（问1085：分公司只剩集采、贸易、本部三家）：原仓储物流分公司、智慧物联已撤，演练人物改用现行寄存两单位
// 六岗（领导分本部公司领导、本单位分公司领导、外单位分公司领导）＋闻喜库；另有一个外公司客户、一个外单位业务经理做隔离反证
const PEOPLE = [
  ['FAKE_guest', 'guest', { company: 'FAKE_客户甲有限公司', companyKey: 'FAKE_客户甲有限公司', companyRole: 'owner', orgUnit: UNIT }],
  ['FAKE_guest2', 'guest', { company: 'FAKE_客户乙有限公司', companyKey: 'FAKE_客户乙有限公司', companyRole: 'owner', orgUnit: UNIT }],
  ['FAKE_sales', 'sales', { orgUnit: UNIT }],
  ['FAKE_sales2', 'sales', { orgUnit: OTHER_UNIT }],
  ['FAKE_boss', 'boss', { orgUnit: '公司领导' }],
  ['FAKE_bossU', 'boss', { orgUnit: UNIT }],
  ['FAKE_bossX', 'boss', { orgUnit: OTHER_UNIT }],
  ['FAKE_keeper', 'keeper', { orgUnit: '贸易分公司', unitStockReadUnits: [UNIT, OTHER_UNIT], unitStockSubmitUnits: [UNIT, OTHER_UNIT] }],
  ['FAKE_admin', 'admin', {}],
  ['FAKE_purchase', 'purchase', { orgUnit: '贸易分公司', unitStockReadUnits: [UNIT, OTHER_UNIT], unitStockSubmitUnits: [UNIT, OTHER_UNIT] }],
  ['FAKE_wenxi', 'wenxi', {}]
];
const ROLE_OF = {};
const NAME_OF = {};
let phoneSeq = 0;
// 运行时拼号：避免源码里出现手机号样式的字面量
const fakePhone = () => '1' + String(99000000000 - 1e10 + (++phoneSeq)).slice(-10);
function seed(extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.users = PEOPLE.map(([oid, role, x], i) => {
    ROLE_OF[oid] = role; NAME_OF[oid] = 'FAKE_人' + i;
    return Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + i, role, status: 'active', phoneVerified: true, phone: fakePhone(),
      company: role === 'guest' ? '' : IC }, x);
  });
  S.orders = [require('./seedstock').order()];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  for (const c of ['reqResults', 'reqVerify', 'customer_stock_jobs', 'cust_stock_applies', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'diff_cases', 'inbound_holds', 'pendingReassign', 'bizIntents']) S[c] = [];
  if (extra) extra(S);
  stub.__clearSent && stub.__clearSent();
}
const U = oid => S.users.find(u => u._openid === oid);
// 一个动作对一组人：除 allow 外全拒，且被拒前后库内容逐字不变
async function denyAll(ev, allow, label, who) {
  const all = who || PEOPLE.map(p => p[0]);
  const bads = [];
  for (const oid of all) {
    if (allow.indexOf(oid) >= 0) continue;
    const before = snap();
    // 每个越权人各带一个新提交编号：共用一个编号时第二个人起被「提交编号冲突」拦下，真权限闸没被测到（变异 M9 查出）
    const ev1 = Object.prototype.hasOwnProperty.call(ev, 'reqId') ? Object.assign({}, ev, { reqId: 'r' + require('crypto').randomBytes(16).toString('hex') }) : ev;
    const r = await call(oid, ev1);
    if (!(r && r.ok === false)) bads.push(oid + ' 放行');
    else if (/提交编号冲突/.test(r.msg || '')) bads.push(oid + ' 被编号冲突挡下、没测到权限闸');
    else if (snap() !== before) bads.push(oid + ' 被拒但库变了');
  }
  return ok(!bads.length, label + '：越权岗全拒且不留痕' + (bads.length ? '　' + bads.join('、') : ''));
}
const SNAP_COLS = ['orders', 'plans', 'requests', 'users', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'customer_stock_jobs', 'diff_cases', 'inbound_holds'];
// 每月首次进入记的 seenYm 是活跃统计，不算业务写
function snap() { return JSON.stringify(SNAP_COLS.map(c => S[c]), (k, v) => k === 'seenYm' ? undefined : v); }
// 提醒：取第 n0 条之后的订阅消息
let sentN = 0;
function sentReset() { sentN = (stub.__sent ? stub.__sent() : []).filter(x => x.api === 'subscribeMessage.send').length; }
function sentNew() {
  const all = (stub.__sent ? stub.__sent() : []).filter(x => x.api === 'subscribeMessage.send');
  const got = all.slice(sentN); sentN = all.length; return got;
}
const to = list => [...new Set(list.map(x => x.arg.touser))].sort();
const pageOf = (list, oid) => String((list.find(x => x.arg.touser === oid) || { arg: {} }).arg.page || '');
const MP = path.join(__dirname, '..', 'miniprogram');
const pageExists = p => fs.existsSync(path.join(MP, String(p).split('?')[0] + '.js'));
// 库存：某规格入减出（qStock 原始聚合，库管视角）
async function stockOf(spec) {
  const r = await call('FAKE_keeper', { action: 'qStock', start: '2026-01-01', end: '2026-12-31' });
  if (!r.ok) throw new Error('qStock 读不到：' + r.msg);
  const row = (r.data.stock || r.data.agg || r.data || []).find ? (r.data.stock || r.data.agg || []).find(x => x._id === spec) : null;
  return row ? { inW: row.inW, outW: row.outW, net: Math.round((row.inW - row.outW) * 1000) / 1000 } : null;
}
function finish(name) {
  console.log(bad ? '\n❌ ' + name + ' 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ ' + name + ' 全部通过（' + total + ' 项）');
  process.exit(bad ? 1 : 0);
}
module.exports = { api, S, as, stub, load, ok, call, seed, U, denyAll, snap, sentReset, sentNew, to, pageOf, pageExists, stockOf, finish,
  PEOPLE, ROLE_OF, NAME_OF, IC, UNIT, OTHER_UNIT, fakePhone, ALL: () => PEOPLE.map(p => p[0]) };
