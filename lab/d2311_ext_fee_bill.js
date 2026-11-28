// d2311 · 2026-10-17 外部单位寄存 · 仓储费计算、账单版本、费率只追加、欠出账、绑定账号
// 覆盖：手算对账（跨费率段、月中入出库、未来单和作废单不算、无费率日）、负库存拒出账并列单号、日期坏单拒；
//       只出已过完的月、issued/paid 不覆盖、重出新版 v(N+1) 带 replaces／replacedBy、作废要原因、非法状态跳转拒、rev 冲突拒、reqId 重放幂等；
//       费率只追加且不早于已出账月的次月；qExtFeeBill 对已出账单附只读重算与差额；qExtFeeDue；bindExtUser 规矩；
// 反证：撤掉每处保护，对应断言必须变红（MUTS 表对 extconsign.js 改写后注入，锚点找不到算失败）
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const SPEC = 'Φ20×12000', H = '物资贸易总部', T = '集采分公司'   /* 问1169：原天津分公司已按问1085 撤销（领导按没填单位算），对接单位乙改挂在用的集采分公司 */, X1 = '外部甲货栈', X2 = '外部乙货栈';
const EXTF = path.join(__dirname, '../cloudfunctions/api/extconsign.js');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d2311-' + String(++seq).padStart(8, '0');
const ord = (id, mode, date, w, owner, host, extra) => Object.assign({ _id: id, code: id.toUpperCase(), mode: mode, date: date, voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w, stockOwner: owner, orgUnit: host, stockHost: host }, extra || {});

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('bh', 'boss', { orgUnit: H }), U('bt', 'boss', { orgUnit: T }), U('sh', 'sales', { orgUnit: H }), U('st', 'sales', { orgUnit: T }),
    U('gp', 'guest', { company: '某客户', companyKey: 'kP' }), U('gq', 'guest', { company: '另一客户', companyKey: 'kQ' }), U('gn', 'guest', { company: '未启用客户', companyKey: 'kN', status: 'pending' })];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [{ from: '2026-09-01', fen: 50 }, { from: '2026-09-16', fen: 80 }], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [{ from: '2026-09-10', fen: 100 }], rev: 1, logs: [] },
    { _id: 'ext3', name: '外部丙货栈', short: '丙', hostUnit: H, status: 'closed', rates: [], rev: 1, logs: [] }
  ];
  S.orders = [
    ord('x1-in1', 'in', '2026-09-05', 10, X1, H), ord('x1-out1', 'out', '2026-09-20', 4, X1, H), ord('x1-in2', 'in', '2026-09-25', 2, X1, H),
    ord('x1-fut', 'in', '2026-12-01', 50, X1, H), ord('x1-void', 'in', '2026-09-10', 100, X1, H, { voided: true }),
    ord('x2-in1', 'in', '2026-09-01', 7, X2, T)
  ];
  S.ext_fee_bills = []; S.plans = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const call = (api, who, ev, id) => { as(who); return api.main(Object.assign({ reqId: id || rid() }, ev)); };
// 日期不写死：「当月」「上月」跟真实北京日期走（与云函数 d.today() 同口径），不随月份翻页而变红
const BJM = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);
const prevM = m => { let y = +m.slice(0, 4), k = +m.slice(5, 7) - 1; if (!k) { y--; k = 12; } return y + '-' + String(k).padStart(2, '0'); };
const rosterRev = id => S.ext_consignors.find(x => x._id === id).rev;

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  // ── 手算 ──
  let r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  const b1 = r.ok && r.data.bill;
  ok(r.ok && b1.amountFen === 14940 && b1.tonDays === 228 && b1.noRateDays === 0 && r.data.id === 'efb_ext1_202609_v1', '1 手算对账：跨费率段、月中入出库、未来单与作废单不算＝14940 分／228 吨天（' + JSON.stringify(r.ok ? [b1.amountFen, b1.tonDays, r.data.id] : r.msg) + '）');
  r = await call(api, 'o-a', { action: 'genExtFeeBill', consignorId: 'ext2', month: '2026-09' });
  ok(r.ok && r.data.bill.noRateDays === 9, '2 无费率日：乙 9 月 1 到 9 日无费率，记 9 天（' + JSON.stringify(r.ok ? r.data.bill.noRateDays : r.msg) + '）');
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: BJM });
  ok(!r.ok && /没过完/.test(r.msg || ''), '3 当月（' + BJM + '）不能出账（' + (r.msg || '') + '）');
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-9' });
  ok(!r.ok && /格式/.test(r.msg || ''), '4 月份格式错拒');
  r = await call(api, 'o-bt', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  ok(!r.ok && r.msg === '无权限或不存在', '5 别的单位领导不能给甲出账');
  r = await call(api, 'o-sh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  ok(!r.ok && r.msg === '无权限或不存在', '6 业务经理不能出账');
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  ok(r.ok && r.data.id === b1.id && r.data.rev === 2, '7 草稿可重算覆盖（同号 rev+1）');
  const rr = rid(); const n0 = S.ext_fee_bills.length;
  await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-08' }, rr);
  const n1 = S.ext_fee_bills.length;
  await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-08' }, rr);
  ok(n1 === n0 + 1 && S.ext_fee_bills.length === n1, '8 同 reqId 重放不重复生成');
  // ── 状态流转 ──
  r = await call(api, 'o-b', { action: 'markExtFeePaid', id: 'efb_ext1_202609_v1', rev: 2, paidAt: '2026-10-01' });
  ok(!r.ok && /不能/.test(r.msg || ''), '9 草稿直接登记到账：拒（非法跳转）（' + (r.msg || '') + '）');
  r = await call(api, 'o-bh', { action: 'issueExtFeeBill', id: 'efb_ext1_202609_v1', rev: 1 });
  ok(!r.ok && /刷新/.test(r.msg || ''), '10 rev 过期出账拒');
  r = await call(api, 'o-bt', { action: 'issueExtFeeBill', id: 'efb_ext1_202609_v1', rev: 2 });
  ok(!r.ok && r.msg === '无权限或不存在', '11 别的单位领导不能出甲的账');
  r = await call(api, 'o-bh', { action: 'issueExtFeeBill', id: 'efb_ext1_202609_v1', rev: 2 });
  ok(r.ok && r.data.status === 'issued', '12 对接单位领导出账成功');
  r = await call(api, 'o-bh', { action: 'issueExtFeeBill', id: 'efb_ext1_202609_v1', rev: 3 });
  ok(!r.ok && /不能/.test(r.msg || ''), '13 已出再出：拒');
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-09' });
  ok(!r.ok && /已经出了/.test(r.msg || ''), '14 已出的月不能覆盖重算（' + (r.msg || '') + '）');
  const snap = JSON.stringify(S.ext_fee_bills.find(b => b._id === 'efb_ext1_202609_v1').days);
  ok(snap.length > 10, '15 已出账单的日明细在');
  r = await call(api, 'o-bh', { action: 'markExtFeePaid', id: 'efb_ext1_202609_v1', rev: 3, paidAt: '2026-10-01' });
  ok(!r.ok && r.msg === '无权限或不存在', '16 登记到账只有公司领导和运维（对接单位领导不行）');
  r = await call(api, 'o-b', { action: 'markExtFeePaid', id: 'efb_ext1_202609_v1', rev: 3, paidAt: '2026-12-31' });
  ok(!r.ok && /日期/.test(r.msg || ''), '17 到账日期不能晚于今天');
  r = await call(api, 'o-b', { action: 'markExtFeePaid', id: 'efb_ext1_202609_v1', rev: 3, paidAt: '2026-10-01', note: '转账' });
  ok(r.ok && r.data.status === 'paid', '18 公司领导登记到账');
  r = await call(api, 'o-b', { action: 'voidExtFeeBill', id: 'efb_ext1_202609_v1', rev: 4, reason: '重核数量' });
  ok(!r.ok && /不能/.test(r.msg || ''), '19 已到账的账单不能直接作废');
  // 8 月：作废 → 重出新版
  r = await call(api, 'o-bh', { action: 'issueExtFeeBill', id: 'efb_ext1_202608_v1', rev: 1 });
  ok(r.ok, '20 8 月出账');
  r = await call(api, 'o-bh', { action: 'voidExtFeeBill', id: 'efb_ext1_202608_v1', rev: 2, reason: '数量不对' });
  ok(!r.ok && r.msg === '无权限或不存在', '21 作废只有公司领导');
  r = await call(api, 'o-b', { action: 'voidExtFeeBill', id: 'efb_ext1_202608_v1', rev: 2, reason: '错' });
  ok(!r.ok && /原因/.test(r.msg || ''), '22 作废原因不足两字拒');
  r = await call(api, 'o-b', { action: 'voidExtFeeBill', id: 'efb_ext1_202608_v1', rev: 2, reason: '数量不对' });
  const v1 = S.ext_fee_bills.find(b => b._id === 'efb_ext1_202608_v1');
  ok(r.ok && v1.status === 'void' && v1.voidReason === '数量不对' && v1.voidBy && v1.voidAt, '23 作废记原因、操作人、时间');
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-08' });
  const v2 = S.ext_fee_bills.find(b => b._id === 'efb_ext1_202608_v2');
  ok(r.ok && v2 && v2.replaces === 'efb_ext1_202608_v1' && S.ext_fee_bills.find(b => b._id === 'efb_ext1_202608_v1').replacedBy === 'efb_ext1_202608_v2' && S.ext_fee_bills.find(b => b._id === 'efb_ext1_202608_v1').status === 'void', '24 作废后重出：v2 指回 v1，v1 指向 v2 且仍是作废、不被覆盖');
  // ── 费率只追加 ──
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext2', from: '2026-09-05', yuan: '0.9', rev: rosterRev('ext2') });
  ok(!r.ok && /往后加/.test(r.msg || '') && S.ext_consignors.find(x => x._id === 'ext2').rates.length === 1, '25 费率新段早于已有最后一段：拒，旧段不动（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext2', from: '2026-09-10', yuan: '0.9', rev: rosterRev('ext2') });
  ok(!r.ok && /往后加/.test(r.msg || ''), '25b 与最后一段同日也拒（不许改写旧段）');
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext1', from: '2026-09-30', yuan: '0.9', rev: rosterRev('ext1') });
  ok(!r.ok && /出过/.test(r.msg || ''), '26 已出过 9 月账单，新费率不能早于 10 月 1 日（' + (r.msg || '') + '）');
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext1', from: '2026-10-01', yuan: '0.9', rev: 1 });
  ok(r.ok && S.ext_consignors.find(x => x._id === 'ext1').rates.length === 3 && S.ext_consignors.find(x => x._id === 'ext1').rates[0].fen === 50, '27 追加新段成功，旧段不动');
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext1', from: '2026-11-01', yuan: '0.9', rev: 1 });
  ok(!r.ok && /刷新/.test(r.msg || ''), '28 rev 过期拒');
  r = await call(api, 'o-a', { action: 'setExtFeeRate', id: 'ext1', from: '2026-11-01', yuan: '1001', rev: rosterRev('ext1') });
  ok(!r.ok, '29 费率超上限拒');
  r = await call(api, 'o-bh', { action: 'setExtFeeRate', id: 'ext1', from: '2026-11-01', yuan: '1', rev: rosterRev('ext1') });
  ok(!r.ok && r.msg === '无权限或不存在', '30 对接单位领导不能改费率');
  // ── 负库存、坏日期 ──
  S.orders.push(ord('x2-out1', 'out', '2026-09-03', 9, X2, T));
  r = await call(api, 'o-a', { action: 'genExtFeeBill', consignorId: 'ext2', month: '2026-09' });
  ok(!r.ok && /X2-OUT1/.test(r.msg || ''), '31 日终为负：拒出账并列出要核的单号（' + (r.msg || '') + '）');
  S.orders.pop();
  S.orders.push(ord('x2-bad', 'in', '2026-02-31', 1, X2, T));
  r = await call(api, 'o-a', { action: 'genExtFeeBill', consignorId: 'ext2', month: '2026-09' });
  ok(!r.ok && /X2-BAD/.test(r.msg || ''), '32 日期不是真实日期的单：拒出账并列出（' + (r.msg || '') + '）');
  S.orders.pop();
  // ── 只读重算差额 ──
  S.orders.push(ord('x1-late', 'in', '2026-09-28', 1, X1, H));
  r = await call(api, 'o-bh', { action: 'qExtFeeBill', id: 'efb_ext1_202609_v1' });
  ok(r.ok && r.data.bill.recalc && r.data.bill.recalc.diffFen === 240 && S.ext_fee_bills.find(b => b._id === 'efb_ext1_202609_v1').amountFen === 14940, '33 已出账单附只读重算：补一张 9-28 入库 1 吨→差 240 分，账单本身不动（' + JSON.stringify(r.ok ? r.data.bill.recalc : r.msg) + '）');
  S.orders.pop();
  // ── 欠出账 ──
  r = await call(api, 'o-bh', { action: 'qExtFeeDue' });
  const owedM = []; for (let m = '2026-10'; m <= prevM(BJM); m = (+m.slice(5, 7) === 12 ? (+m.slice(0, 4) + 1) + '-01' : m.slice(0, 5) + String(+m.slice(5, 7) + 1).padStart(2, '0'))) owedM.push(m);
  ok(r.ok && r.data.list.length === (owedM.length ? 1 : 0) && (!owedM.length || (r.data.list[0].consignorId === 'ext1' && JSON.stringify(r.data.list[0].months) === JSON.stringify(owedM))), '34 对接单位领导看欠出账：甲 9 月已出，只欠 10 月起到上月（' + owedM.join(',') + '）；乙不是他的（' + JSON.stringify(r.ok ? r.data.list : r.msg) + '）');
  r = await call(api, 'o-bt', { action: 'qExtFeeDue' });
  ok(r.ok && r.data.list.length === 1 && r.data.list[0].name === X2 && r.data.list[0].months.indexOf('2026-09') >= 0, '35 T 领导只看到乙，且 9 月在欠出账内');
  r = await call(api, 'o-gp', { action: 'qExtFeeDue' });
  ok(!r.ok, '36 客户不能看欠出账');
  // ── 绑定账号 ──
  r = await call(api, 'o-sh', { action: 'bindExtUser', userId: 'u-gp', consignorId: 'ext1', extRole: 'sales' });
  ok(!r.ok && r.msg === '无权限或不存在', '37 业务经理不能绑');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-sh', consignorId: 'ext1', extRole: 'sales' });
  ok(!r.ok && /客户账号/.test(r.msg || ''), '38 内部账号不能绑');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gp', consignorId: 'ext3', extRole: 'sales' });
  ok(!r.ok && /停用/.test(r.msg || ''), '39 停用的货主不能绑');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gn', consignorId: 'ext1', extRole: 'sales' });
  ok(!r.ok && /未启用/.test(r.msg || ''), '40 未启用的账号不能绑');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gp', consignorId: 'nope' });
  ok(!r.ok, '41 不存在的货主拒');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gp', consignorId: 'ext1', extRole: 'sales' });
  ok(r.ok && S.users.find(u => u._id === 'u-gp').extConsignor === 'ext1', '42 绑定成功');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gp', consignorId: 'ext2', extRole: 'sales' });
  const gp = S.users.find(u => u._id === 'u-gp');
  ok(r.ok && gp.extConsignor === 'ext2' && gp.logs && gp.logs.length >= 2 && S.oplogs.some(o => /换绑/.test(JSON.stringify(o))), '43 换绑：一个账号只绑一家，账号日志和操作日志都有记录');
  r = await call(api, 'o-a', { action: 'bindExtUser', userId: 'u-gp', consignorId: '' });
  ok(r.ok && !S.users.find(u => u._id === 'u-gp').extConsignor && S.oplogs.some(o => /解绑/.test(JSON.stringify(o))), '44 解绑并留痕');
  return res;
}

// 反证：[锚点, 撤掉后]；注入的是 extconsign.js 改写后的副本
const MUTS = {
  void_counted: [['o.voided === true || (o.mode', '(o.mode'], ['voided: _.neq(true), ', '']],
  rate_boundary: ["String(r.from) <= day) fen", "String(r.from) < day) fen"],
  neg_gate: ['if (calc.negDays.length) return fail(', 'if (false) return fail('],
  month_gate: ['if (month >= today.slice(0, 7)) return fail(', 'if (false) return fail('],
  overwrite_issued: ["if (ex && (ex.status === 'issued' || ex.status === 'paid')) return fail(", 'if (false) return fail('],
  version_stuck: ['ex ? verOf(ex) + 1 : 1', '1'],
  rate_append: ['if (rates.length && from <= last) return fail(', 'if (false) return fail('],
  rate_month_guard: ['if (lm && from < nextMonthFirst(lm)) return fail(', 'if (false) return fail('],
  rev_check: ["if (e.rev === undefined || e.rev === null || Number(e.rev) !== Number(b.rev || 0)) return fail('这张账单刚被改过，请刷新后再试');", ''],
  state_jump: ['if (b.status !== cfg.from) return fail(', 'if (false) return fail('],
  void_reason: ['return r.length < 2 ?', 'return r.length < 0 ?'],
  bind_guest_only: ["if (!u || u.role !== 'guest')", 'if (!u)'],
  gen_unit_check: ['if (!(isAdmin(me) || topBoss(me) || hostBoss(me, cur.hostUnit))) return nope();', ''],
  due_filter: ['if (!got[m]) miss.push(m);', 'miss.push(m);'],
  recalc_none: ["if (b.status === 'issued' || b.status === 'paid') {   // 只读", "if (false) {   // 只读"]
};
function loadWith(mut) {
  let src = fs.readFileSync(EXTF, 'utf8');
  if (mut) { (Array.isArray(mut[0]) ? mut : [mut]).forEach(function (p) { if (src.indexOf(p[0]) < 0) throw new Error('锚点没找到：' + p[0]); src = src.split(p[0]).join(p[1]); }); }
  const m = new Module(EXTF, null); m.filename = EXTF; m.paths = Module._nodeModulePaths(path.dirname(EXTF)); m._compile(src, EXTF);
  global.__EXTMOD = m.exports;
  return load('cloudfunctions/api/index.js', { replace: [{ from: "require('./extconsign.js')", to: 'global.__EXTMOD' }] });
}
(async () => {
  console.log('\n【d2311】外部单位寄存：仓储费计算、账单版本、费率只追加、欠出账、绑定账号');
  let bad = 0;
  const base = await run(loadWith(null));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(MUTS)) {
    let m;
    try { m = await run(loadWith(MUTS[k])); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  console.log(bad ? '\n❌ d2311 有 ' + bad + ' 处不对' : '\n✅ d2311 全部通过');
  process.exit(bad ? 1 : 0);
})();
