'use strict';
// -*- coding: utf-8 -*-
// d5991 · 问658-3（11-07）记打款凭证号去重改程序硬拦：以「单位＋本账＋客户＋归一凭证号」为唯一键，先占位（cust_pay_keys，固定 _id 的 add）再写打款
//   ① 两笔同号同时写（Promise.all，不同提交编号）只能成一笔，另一笔被拦；写法不同（大小写、空白、全半角）算同号
//   ② 不同单位（另一本账）／不同客户／凭证号为空：各自照收
//   ③ 同一提交编号重试（占位成了、打款没写上）不误拦；别的提交编号用同号仍拦
//   ④ 被拦的不写 cust_pays；占位不污染 cust_pays／cust_books
//   ⑤ 自愈（问658-3）：占位后写打款失败，catch 里撤自己的占位，换新编号重提能成；撤占位也失败（残留空占位）时新编号条件更新接管；
//      ⑥ 两笔同时接管空占位只成一笔；⑦ 占位里那笔打款在库：真重复照拦、占位不动
//   反证：D5991_MUT=序号 撤掉某条修复整条重跑，必须红；M0 即还原成先读后写；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5991_q658_pay_unique.js
const crypto = require('crypto');
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');

const KIDLINE = "const kid = 'cv_' + sha([sha(sc.unit), 'cash', sha(ck), sha(vkey)].join('|'));";
const MUTS = [
  ['M0 占位互不排斥（每笔各占各的位）', 'custbook', [["const kid = 'cv_' + sha([", "const kid = 'cv_' + pid + sha(["]]],
  ['M1 占位键不含单位', 'custbook', [["[sha(sc.unit), 'cash'", "['', 'cash'"]]],
  ['M2 占位键不含客户', 'custbook', [["sha(ck), sha(vkey)].join", "'', sha(vkey)].join"]]],
  ['M3 占位键用凭证号原文（不归一）', 'custbook', [["sha(ck), sha(vkey)].join", "sha(ck), sha(vno)].join"]]],
  ['M4 同提交编号重试也拦', 'custbook', [["if (cur.payId !== pid) {", "if (true) { if (cur.payId === pid) return FAIL(DUP);"]]],
  ['M5 空凭证号也占位', 'custbook', [["if (vkey) {\n      const got", "if (true) {\n      const got"]]],
  ['M6 老数据（无占位的旧打款）不查', 'custbook', [["if (had.some(", "if (false && had.some("]]],
  ['M7 去掉租约（不在库就接管）', 'custbook', [["if (!isFinite(age) || age <= LEASE_MS) return FAIL(DUP);", "if (!isFinite(age)) return FAIL(DUP);"]]],
  ['M8 接管的条件更新不带占位里的打款编号和时间', 'custbook', [["where({ _id: kid, payId: cur.payId, at: cur.at })", "where({ _id: kid })"]]],
  ['M9 写打款失败不撤自己的占位', 'custbook', [["if (vkey) { try { await db.collection(PK).where({ _id: kid, payId: pid }).remove();", "if (false) { try { await db.collection(PK).where({ _id: kid, payId: pid }).remove();"]]],
  ['M10 不查占位里的打款在不在（超租约一律接管）', 'custbook', [["if ((await readAll(PY, { _id: String(cur.payId || '') })).length) return FAIL(DUP);", ""]]],
  ['M11 去掉写前再确认占位', 'custbook', [["if (!cur2 || cur2.payId !== pid) return FAIL(DUP);", ""]]],
  ['M12 先截断再归一（尾巴不同同键）', 'custbook', [["vkey = vkeyOf(s_(e.voucherNo))", "vkey = vkeyOf(vno)"]]],
  ['M15 占位时间缺失／非数字也能接管', 'custbook', [["if (!isFinite(age) || age <= LEASE_MS) return FAIL(DUP);", "if (isFinite(age) && age <= LEASE_MS) return FAIL(DUP);"], ["const t0 = cur.at instanceof Date ? +cur.at : (typeof cur.at === 'number' ? cur.at : NaN);", "const t0 = +new Date(cur.at);"]]],
  ['M16 写前不按 30 秒放弃', 'custbook', [["if (!isFinite(mine) || +now() - mine > ABANDON_MS) {", "if (false) {"]]],
  ['M17 老打款比对不判本笔凭证号归一后为空', 'custbook', [["(vkeyOf(vno) !== '' && vkeyOf(r.voucherNo) === vkeyOf(vno))", "(vkeyOf(r.voucherNo) === vkeyOf(vno))"]]],
  ['M13 拼键不分段取摘要（分隔符歧义）', 'custbook', [[KIDLINE, "const kid = 'cv_' + sha(sc.unit + '|cash|' + ck + '|' + vkey);"]]]
];
const MI = process.env.D5991_MUT === undefined ? -1 : Number(process.env.D5991_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js');
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', {});
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const JC = '集采分公司', BB = '物资贸易总部', CA = 'FAKE_凭证甲客户', CB = 'FAKE_凭证乙客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const sha = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const VK = v => CK(v).toUpperCase();
const KV = (v, c, u) => 'cv_' + sha([sha(u || JC), 'cash', sha(CK(c || CA)), sha(VK(v))].join('|'));
const setAt = (v, ms) => { const k = keyOf(v); if (k) k.at = ms; };
const keyOf = (v, c, u) => (S.cust_pay_keys || []).find(x => x._id === KV(v, c, u));
let seq = 0;
const rid = () => 'rq-d5991-' + String(++seq).padStart(8, '0');
const pay = (unit, cust, v, r) => ({ action: 'addCustPay', ownerUnit: unit, customerName: cust, amountFen: 100, reqId: r || rid(), payDate: '2026-11-07', voucherNo: v });
const nPay = (unit, cust) => (S.cust_pays || []).filter(x => x.ownerUnit === unit && x.customerKey === CK(cust)).length;

(async () => {
  if (MI < 0) console.log('\n【d5991】问658-3 记打款凭证号占位硬拦：并发同号只成一笔、各维度隔离、同提交编号重试不误拦');
  seed(function (X) {
    let i = 0;
    for (const [oid, role, unit, ex] of [['FAKE_Jb', 'boss', JC], ['FAKE_Bb', 'boss', BB]]) {
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (90 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, ex || {}));
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    X.plans = (X.plans || []);
    for (const u of [JC, BB]) for (const c of [CA, CB]) X.plans.push({ _id: 'PH5991' + u + c, schemeCode: 'JH-H5991-' + u + c, stockOwner: u, status: 'closed', customerName: c, salesOpenid: 'FAKE_Jb', _openid: 'FAKE_Jb', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') });
  });
  // ① 并发两笔同号
  let [a, b] = await Promise.all([call('FAKE_admin', pay(JC, CA, 'PZ-9001')), call('FAKE_admin', pay(JC, CA, 'PZ-9001'))]);
  ok2([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /已经记过/.test(msg(x))).length === 1, '① 两笔同号同时写：一成一拦　' + msg(a) + '／' + msg(b));
  ok2(nPay(JC, CA) === 1, '① 只落一条打款（现 ' + nPay(JC, CA) + '）');
  [a, b] = await Promise.all([call('FAKE_admin', pay(JC, CA, 'AB-77')), call('FAKE_admin', pay(JC, CA, ' ａｂ-77 '))]);
  ok2([a, b].filter(x => x.ok === true).length === 1, '① 写法不同（大小写、全半角、空白）同时写：只成一笔　' + msg(a) + '／' + msg(b));
  ok2(nPay(JC, CA) === 2, '① 累计两条（现 ' + nPay(JC, CA) + '）');
  // ② 隔离
  const rs = await Promise.all([call('FAKE_admin', pay(BB, CA, 'PZ-9001')), call('FAKE_admin', pay(JC, CB, 'PZ-9001')), call('FAKE_admin', pay(JC, CA, '')), call('FAKE_admin', pay(JC, CA, '  '))]);
  ok2(rs[0].ok === true, '② 另一单位（另一本账）同客户同号：照收　' + msg(rs[0]));
  ok2(rs[1].ok === true, '② 同单位另一客户同号：照收　' + msg(rs[1]));
  ok2(rs[2].ok === true && rs[3].ok === true, '② 凭证号为空两笔并发：都收　' + msg(rs[2]) + '／' + msg(rs[3]));
  ok2(nPay(JC, CA) === 4 && nPay(BB, CA) === 1 && nPay(JC, CB) === 1, '② 落账条数：集采甲 4、本部甲 1、集采乙 1（现 ' + nPay(JC, CA) + '／' + nPay(BB, CA) + '／' + nPay(JC, CB) + '）');
  // ③ 同提交编号重试：占位成了、打款没写上（模拟断在中间）
  const rr = rid(), pid = 'cp_' + sha(JC + '|' + rr);
  S.cust_pay_keys = S.cust_pay_keys || [];
  S.cust_pay_keys.push({ _id: KV('PZ-RETRY'), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'x', payId: pid, at: Date.now() });
  let r = await call('FAKE_admin', pay(JC, CA, 'pz-retry', rr));
  ok2(r.ok === true && nPay(JC, CA) === 5, '③ 同提交编号重试（占位在、打款没写）：放行并补写　' + msg(r));
  r = await call('FAKE_admin', pay(JC, CA, 'PZ-RETRY'));
  ok2(r.ok === false && /已经记过/.test(msg(r)) && nPay(JC, CA) === 5, '③ 别的提交编号用同号：仍拦　' + msg(r));
  // ③b 上线前就记下的老打款（没有占位）：同号仍拦
  S.cust_pays.push({ _id: 'cp_OLD5991', ownerUnit: JC, customerKey: CK(CB), customerName: CB, amountFen: 100, payDate: '2026-10-30', voucherNo: 'OLD-1', reqId: 'old', at: new Date(), by: 'x' });
  r = await call('FAKE_admin', pay(JC, CB, ' old-1'));
  ok2(r.ok === false && /已经记过/.test(msg(r)), '③ 老打款（无占位）同号：仍拦　' + msg(r));
  // ⑤ 自愈：占位后写打款失败
  S.__addThrowOn = { cust_pays: 'database request timeout (stub)' };
  let thrown = false;
  try { r = await call('FAKE_admin', pay(JC, CA, 'HEAL-1')); thrown = r && r.ok === false; } catch (e) { thrown = true; }
  S.__addThrowOn = null;
  ok2(thrown && nPay(JC, CA) === 5, '⑤ 占位后写打款失败：这笔报失败、没落打款');
  ok2(!keyOf('HEAL-1'), '⑤ 写失败后自己的占位被撤掉');
  r = await call('FAKE_admin', pay(JC, CA, 'HEAL-1'));
  ok2(r.ok === true && nPay(JC, CA) === 6, '⑤ 换新提交编号重提同号：能成　' + msg(r));
  S.cust_pay_keys.push({ _id: KV('HEAL-2'), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'HEAL-2', payId: 'cp_GHOST2', at: Date.now() - 120000 });   // 残留空占位（撤占位也失败的情形）
  r = await call('FAKE_admin', pay(JC, CA, 'HEAL-2'));
  ok2(r.ok === true && nPay(JC, CA) === 7 && (keyOf('HEAL-2') || {}).payId !== 'cp_GHOST2', '⑤ 残留空占位（超 60 秒）：新编号条件更新接管并落打款　' + msg(r));
  // ⑥ 两笔同时接管
  S.cust_pay_keys.push({ _id: KV('HEAL-3'), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'HEAL-3', payId: 'cp_GHOST3', at: Date.now() - 120000 });
  [a, b] = await Promise.all([call('FAKE_admin', pay(JC, CA, 'HEAL-3')), call('FAKE_admin', pay(JC, CA, 'heal-3'))]);
  ok2([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /已经记过/.test(msg(x))).length === 1, '⑥ 两笔同时接管空占位：一成一拦　' + msg(a) + '／' + msg(b));
  ok2(nPay(JC, CA) === 8, '⑥ 只落一条打款（现 ' + nPay(JC, CA) + '）');
  // ⑦ 占位里那笔打款在库：真重复照拦，占位不动
  const before = keyOf('PZ-9001') && (keyOf('PZ-9001') || {}).payId;
  setAt('PZ-9001', Date.now() - 120000);   // 占位已过租约，但那笔打款在库：仍是真重复，占位不能被改
  r = await call('FAKE_admin', pay(JC, CA, 'PZ-9001'));
  ok2(r.ok === false && /已经记过/.test(msg(r)) && keyOf('PZ-9001') && (keyOf('PZ-9001') || {}).payId === before && nPay(JC, CA) === 8, '⑦ 占位对应的打款在库：真重复照拦、占位不动　' + msg(r));
  // ⑧ 接管竞态：A 已占位、查完占位还没写打款（卡住），B 同号在 60 秒内撞上 → 被拦；A 放开后只成一笔
  let rel; const gate = new Promise(res => { rel = res; });
  S.__hold = { col: 'cust_pay_keys', after: true, p: gate, skip: 0 };
  const pA = call('FAKE_admin', pay(JC, CA, 'RACE-1'));
  await new Promise(res => setTimeout(res, 80));
  const rB = await call('FAKE_admin', pay(JC, CA, 'race-1'));
  ok2(rB.ok === false && /已经记过/.test(msg(rB)) && nPay(JC, CA) === 8, '⑧ A 还在路上、B 同号在 60 秒内：被拦、此时无打款落库　' + msg(rB));
  rel(); const rA = await pA;
  ok2(rA.ok === true && nPay(JC, CA) === 9, '⑧ A 放开后写成，只成一笔　' + msg(rA));
  // ⑨ 租约：新占位（1 秒前）不许接管，超 60 秒才行
  S.cust_pay_keys.push({ _id: KV('LEASE-1'), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'x', payId: 'cp_GHOST4', at: Date.now() - 1000 });
  r = await call('FAKE_admin', pay(JC, CA, 'LEASE-1'));
  ok2(r.ok === false && /已经记过/.test(msg(r)) && (keyOf('LEASE-1') || {}).payId === 'cp_GHOST4' && nPay(JC, CA) === 9, '⑨ 空占位未满 60 秒：拦、占位不动　' + msg(r));
  setAt('LEASE-1', Date.now() - 61000);
  r = await call('FAKE_admin', pay(JC, CA, 'LEASE-1'));
  ok2(r.ok === true && nPay(JC, CA) === 10, '⑨ 同一占位满 60 秒且打款不在库：接管成功　' + msg(r));
  // ⑩ 拼键歧义：客户键 a|b＋凭证号 c 与 客户键 a＋凭证号 b|c 不同键
  const CC = 'FAKE_歧|乙', CD = 'FAKE_歧';
  for (const c of [CC, CD]) S.plans.push({ _id: 'PH5991x' + c, schemeCode: 'JH-H5991x-' + c, stockOwner: JC, status: 'closed', customerName: c, salesOpenid: 'FAKE_Jb', _openid: 'FAKE_Jb', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') });
  const rs2 = await Promise.all([call('FAKE_admin', pay(JC, CC, 'c')), call('FAKE_admin', pay(JC, CD, '乙|c'))]);
  ok2(rs2[0].ok === true && rs2[1].ok === true, '⑩ 拼键歧义两例：不互拦　' + msg(rs2[0]) + '／' + msg(rs2[1]));
  // ⑪ 归一后再截：前 40 位相同、尾巴不同，不同键
  const LONG = 'X'.repeat(45);
  const rs3 = await Promise.all([call('FAKE_admin', pay(JC, CA, LONG + '1')), call('FAKE_admin', pay(JC, CA, LONG + '2'))]);
  ok2(rs3[0].ok === true && rs3[1].ok === true, '⑪ 超 40 位、尾巴不同：各自照收　' + msg(rs3[0]) + '／' + msg(rs3[1]));
  r = await call('FAKE_admin', pay(JC, CA, LONG.toLowerCase() + '1'));
  ok2(r.ok === false && /已经记过/.test(msg(r)), '⑪ 超 40 位同尾巴同号：仍拦　' + msg(r));
  // ⑬ A 卡过了 60 秒（占位已超租约、打款还没写），B 同号接管并写成；A 放开后写前再确认发现占位已不是自己的 → 放弃
  const n0 = nPay(JC, CA);
  let rel2; const g2 = new Promise(res => { rel2 = res; });
  S.__hold = { col: 'cust_pays', after: true, p: g2, skip: 1, when: w => !!w.ownerUnit && !!w.customerKey };   // 第一次是「本单位有没有这个客户」的查询，第二次才是写前补读
  const pA2 = call('FAKE_admin', pay(JC, CA, 'SLOW-1'));
  await new Promise(res => setTimeout(res, 80));
  setAt('SLOW-1', Date.now() - 120000);
  const rB2 = await call('FAKE_admin', pay(JC, CA, 'slow-1'));
  ok2(rB2.ok === true && nPay(JC, CA) === n0 + 1, '⑬ A 卡过租约：B 同号接管并写成　' + msg(rB2));
  rel2(); const rA2 = await pA2;
  ok2(rA2.ok === false && /已经记过/.test(msg(rA2)) && nPay(JC, CA) === n0 + 1, '⑬ A 放开后写前再确认占位已易主：放弃、仍只一笔　' + msg(rA2));
  // ⑭ 条件更新：B 读完占位、查完打款不在库（卡住），A 抢先接管并卡在写前，B 放开后条件更新落空被拦；A 放开写成，只一笔
  const n1 = nPay(JC, CA);
  S.cust_pay_keys.push({ _id: KV('CAS-1'), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'x', payId: 'cp_GHOST9', at: Date.now() - 120000 });
  let relB, relA; const gB = new Promise(res => { relB = res; }), gA = new Promise(res => { relA = res; });
  S.__hold = { col: 'cust_pays', after: true, p: gB, skip: 0, when: w => w._id === 'cp_GHOST9' };
  const pB3 = call('FAKE_admin', pay(JC, CA, 'CAS-1'));
  await new Promise(res => setTimeout(res, 80));
  S.__hold = { col: 'cust_pay_keys', after: true, p: gA, skip: 1 };
  const pA3 = call('FAKE_admin', pay(JC, CA, 'cas-1'));
  await new Promise(res => setTimeout(res, 80));
  relB(); const rB3 = await pB3;
  relA(); const rA3 = await pA3;
  ok2([rA3, rB3].filter(x => x.ok === true).length === 1 && nPay(JC, CA) === n1 + 1, '⑭ 两笔先后接管同一空占位（一笔卡在写前）：只成一笔　' + msg(rA3) + '／' + msg(rB3));
  S.__hold = null;
  // ⑮ 占位时间缺失／null／非数字：不可接管
  for (const [v, atv] of [['AT-MISS', undefined], ['AT-NULL', null], ['AT-STR', 'abc']]) {
    const k = { _id: KV(v), ownerUnit: JC, book: 'cash', customerKey: CK(CA), vkey: 'x', payId: 'cp_GHOST_' + v };
    if (atv !== undefined) k.at = atv;
    S.cust_pay_keys.push(k);
    const nn = nPay(JC, CA);
    r = await call('FAKE_admin', pay(JC, CA, v));
    ok2(r.ok === false && /已经记过/.test(msg(r)) && (keyOf(v) || {}).payId === 'cp_GHOST_' + v && nPay(JC, CA) === nn, '⑮ 占位时间' + v + '：拦、占位不动、不落打款　' + msg(r));
  }
  // ⑯ 写前放弃：A 拿到位后卡 31 秒（未到租约，别人还接管不了），放开后写前自己放弃
  const n2 = nPay(JC, CA);
  let rel3; const g3 = new Promise(res => { rel3 = res; });
  S.__hold = { col: 'cust_pays', after: true, p: g3, skip: 1, when: w => !!w.ownerUnit && !!w.customerKey };
  const pA4 = call('FAKE_admin', pay(JC, CA, 'ABAN-1'));
  await new Promise(res => setTimeout(res, 80));
  setAt('ABAN-1', Date.now() - 31000);
  rel3(); const rA4 = await pA4;
  ok2(rA4.ok === false && /已经记过/.test(msg(rA4)) && nPay(JC, CA) === n2 && !keyOf('ABAN-1'), '⑯ 拿到位后卡 31 秒：写前放弃、不落打款、撤掉自己的占位　' + msg(rA4));
  r = await call('FAKE_admin', pay(JC, CA, 'ABAN-1'));
  ok2(r.ok === true && nPay(JC, CA) === n2 + 1, '⑯ 放弃后同号换新编号重提：能成　' + msg(r));
  // ⑰ 老打款（无 vkey）比对：本笔凭证号前 40 位全是空白、归一后非空，不拿「空凭证号的老打款」误拦
  S.cust_pays.push({ _id: 'cp_OLD5991b', ownerUnit: JC, customerKey: CK(CB), customerName: CB, amountFen: 100, payDate: '2026-10-30', voucherNo: '', reqId: 'old2', at: new Date(), by: 'x' });
  r = await call('FAKE_admin', pay(JC, CB, '\u200b'.repeat(40) + 'TAIL-17'));
  ok2(r.ok === true, '⑰ 前 40 位全是不可见字符的凭证号：不被空凭证号的老打款误拦　' + msg(r));
  // ④ 占位不污染
  ok2((S.cust_pays || []).every(x => /^cp_/.test(x._id)) && !(S.cust_books || []).length, '④ cust_pays 只有打款、cust_books 没动');
  if (MI >= 0 || process.env.D5991_ONLY) C.finish(MI >= 0 ? 'd5991〔反证 ' + MUTS[MI][0] + '〕' : 'd5991');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5991_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d5991');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
