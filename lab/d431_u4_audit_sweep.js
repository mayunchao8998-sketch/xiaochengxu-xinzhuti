// d431 · 2026-09-27 代码：U4（第十一轮落实单；Codex E4）——审计对账追到底
// ① 身份：完成点落单时存 byUid / byName / byRole，补审计用事发时的；老记录没有就标「未知」，不回查现在的账号
// ② 不按 7 天截断：8 天、29 天前的未核完成点照补；游标一轮最多 5 页，扫到尾归零；没对成的不堵后面的；event.auditSweep===true 从头多翻
// ③ 30 天清理跳过还没 auditChk 的完成点；对上了下一轮照转墓碑；不是完成点的照清
// ④ 对象回查满 1000 条：不建 auditMiss、不记 auditChk，标 audPartial；999 条照补
// ⑤ 报警：switches/auditSweep 记积压、超 7 天未核、对象不全、okAt；定时没跑成记 failAt；运维待办出「审计对账异常」
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const D = 86400000;
let seq = 0;
const shipRow = (tk, truck) => ({ ticketNo: tk, date: '2026-08-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__throwNth = null;
  S.users = [U('a', 'admin', { name: '运维甲' }), U('p', 'purchase', { name: '物采员', orgUnit: '贸易分公司' }), U('k', 'keeper', { name: '库管乙', orgUnit: '贸易分公司' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'prices', 'auditMiss', 'reqVerify', 'switches'].forEach(c => { S[c] = []; });
}
const ship = (id) => { const k = ++seq; as('o-p'); return settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [shipRow('FH-D431-' + k, '晋A' + k)], reqId: id, _fv: 2 }); };
const tick = (ms, x) => { as(''); return api.main(Object.assign({ Type: 'Timer', nowMs: ms || Date.now() }, x || {})); };
const card = async () => { as('o-a'); const t = await api.main({ action: 'qTodo', _fv: 2 }); return ((t.data && t.data.mine) || []).filter(x => x.label === '审计对账异常')[0] || null; };
const itemsOf = c => c ? c.items.map(x => x.code).join('；') : '无卡';
const rr = id => (S.reqResults || []).find(x => x._id === id);
const am = id => (S.auditMiss || []).find(x => x._id === 'am_' + id);
const sw = () => (S.switches || []).find(x => x._id === 'auditSweep') || null;
// 手造完成点：atMs 指定，doneCols 指定；withOp 为真表示 oplogs 已有（对上）
const mk = (id, atMs, o) => { o = o || {}; S.reqResults.push(Object.assign({ _id: id, openid: 'o-p', action: 'shipImport', code: 'ok', data: { aud: 1, n: 1 }, at: new Date(atMs), atMs: atMs, doneCols: [] }, o.x || {}));
  if (o.withOp) S.oplogs.push({ _id: 'op_' + id }); };
(async () => {
  console.log('\n【d431】U4 审计对账追到底');
  const now = Date.now();

  // ① 身份快照
  base(); let R = rid();
  S.__addThrowOn = { oplogs: 'x', auditMiss: 'x' }; let r = await ship(R); S.__addThrowOn = null;
  const x0 = rr(R);
  ok(r.ok && x0 && x0.byUid === 'u-p' && x0.byName === '物采员' && x0.byRole === 'purchase', '★ 431-1 完成点落单时存操作者 ID、姓名、岗位（' + JSON.stringify(x0 && { u: x0.byUid, n: x0.byName, r: x0.byRole }) + '）');
  S.users = S.users.map(u => u._id === 'u-p' ? Object.assign({}, u, { name: '改了名', role: 'keeper' }) : u);
  await tick(now + 60000);
  let a = am(R);
  ok(a && a.by === '物采员' && a.byRole === 'purchase' && a.byUid === 'u-p' && a.byOpenid === 'o-p', '★ 431-2 事后改名改岗：补审计用事发时的姓名岗位（' + JSON.stringify(a && { by: a.by, r: a.byRole }) + '）');
  base(); R = rid(); mk(R, now - 60000);
  S.users = S.users.filter(u => u._id !== 'u-p');
  await tick(now);
  a = am(R);
  ok(a && a.by === '未知' && a.byRole === '未知' && a.byUid === '未知' && a.byOpenid === 'o-p', '★ 431-3 老完成点没存身份：标「未知」，不回查账号（' + JSON.stringify(a && { by: a.by, r: a.byRole }) + '）');
  base(); R = rid(); mk(R, now - 60000); S.users = S.users.map(u => u._id === 'u-p' ? Object.assign({}, u, { name: '现在的名字' }) : u);
  await tick(now); a = am(R);
  ok(a && a.by === '未知', '★ 431-4 账号还在也不拿现在的名字顶（' + (a && a.by) + '）');

  // ② 不按 7 天截断
  base(); const R8 = rid(), R29 = rid(); mk(R8, now - 8 * D); mk(R29, now - 29 * D);
  let t = await tick(now);
  ok(am(R8) && am(R29) && rr(R8).auditChk === true && rr(R29).auditChk === true, '★ 431-5 8 天、29 天前的未核完成点照补、照记 auditChk（made ' + (t.data.auditSweep && t.data.auditSweep.made) + '）');
  base(); for (let i = 0; i < 600; i++) mk('rq' + String(i).padStart(4, '0') + 'x'.repeat(26), now - 20 * D + i, { withOp: true });
  t = await tick(now);
  const c1 = sw() && sw().cur;
  ok(t.data.auditSweep.seen === 500 && c1 && c1.id === 'rq0499' + 'x'.repeat(26), '431-6 一轮最多 5 页（500 条），游标停在第 500 条（' + t.data.auditSweep.seen + '，' + (c1 && c1.id.slice(0, 6)) + '）');
  t = await tick(now + 3600000);
  ok(t.data.auditSweep.seen === 100 && sw().cur === null && S.reqResults.every(x => x.auditChk === true), '431-7 下一轮从游标接着扫，扫到尾游标归零，600 条全对上');
  base(); for (let i = 0; i < 1200; i++) mk('rq' + String(i).padStart(4, '0') + 'y'.repeat(26), now - 20 * D + i, { withOp: true });
  t = await tick(now, { auditSweep: true });
  ok(t.data.auditSweep.seen === 1200 && sw().cur === null, '431-8 手动触发（auditSweep:true）从头多翻，一轮对完 1200 条（' + t.data.auditSweep.seen + '）');
  base(); const RE = rid(); mk(RE, now - 20 * D);
  S.switches.push({ _id: 'auditSweep', cur: { atMs: now - D, id: 'zzz' }, okAt: now - 60000 });
  t = await tick(now);
  ok(!am(RE) && sw().cur === null, '431-8a 游标停在后面：普通一轮只扫游标之后，前面的这轮不补（扫到尾归零，下轮再补）');
  sw().cur = { atMs: now - D, id: 'zzz' };
  t = await tick(now, { auditSweep: true });
  ok(am(RE), '431-8b 手动触发（auditSweep:true）游标归零，从头补上');
  base(); const RA = rid(), RB = rid();
  mk(RA, now - 9 * D, { x: { doneCols: ['nocol'] } }); mk(RB, now - 8 * D, { x: { doneCols: ['orders'] } });
  S.__throwOn = { nocol: 'database request timeout' };
  t = await tick(now);
  ok(!am(RA) && rr(RA).auditChk !== true && am(RB) && rr(RB).auditChk === true && (t.data.auditSweep || {}).bad === 1, '★ 431-9 前面那条没对成，后面的照补，不堵（bad ' + (t.data.auditSweep || {}).bad + '）');
  ok(sw() && sw().late === 1 && sw().cur === null, '431-10 没对成的记进超 7 天未核，游标归零下轮从头再对（late ' + sw().late + '）');
  S.__throwOn = null; t = await tick(now + 3600000);
  ok(am(RA) && rr(RA).auditChk === true && sw() && sw().late === 0, '431-11 下一轮读得到了照补，超期数归零');

  // ③ 30 天清理跳过未核
  base(); const RO = rid(), RN = rid(), RP = rid(), RC = rid();
  mk(RO, now - 31 * D, { x: { doneCols: ['nocol'] } });
  mk(RC, now - 31 * D, { x: { auditChk: true } });
  S.reqResults.push({ _id: RN, openid: 'o-p', action: 'x', code: 'ok', data: { n: 1 }, at: new Date(now - 31 * D), atMs: now - 31 * D });
  S.reqResults.push({ _id: RP, openid: 'o-p', action: 'x', code: 'rejected', data: { aud: 1 }, at: new Date(now - 31 * D), atMs: now - 31 * D });
  S.__throwOn = { nocol: 'database request timeout' };
  await tick(now);
  ok(rr(RO).tomb !== true && rr(RO).data && rr(RO).data.aud === 1, '★ 431-12 31 天的未核完成点清理跳过，不转墓碑（内容留着给对账）');
  ok(rr(RC).tomb === true && rr(RN).tomb === true && rr(RP).tomb === true, '431-13 已核的完成点、不是完成点的、没办成的照转墓碑');
  S.__throwOn = null; await tick(now + 3600000);
  ok(am(RO) && rr(RO).auditChk === true, '431-14 下一轮对上了、补出 auditMiss');
  await tick(now + 2 * 3600000);
  ok(rr(RO).tomb === true, '431-15 对上以后下一轮照转墓碑');
  base(); R = rid(); S.__addThrowOn = { oplogs: 'x', auditMiss: 'x' }; await ship(R); S.__addThrowOn = null;
  rr(R).atMs = now - 40 * D;
  await tick(now);
  ok(rr(R).tomb !== true && am(R) && am(R).by === '物采员', '431-16 真发货完成点 40 天：同一轮先清理（跳过）后对账（补出）');
  await tick(now + 3600000);
  ok(rr(R).tomb === true, '431-16b 下一轮才转墓碑');

  // ④ 1000 上限
  base(); const RF = rid(), R9 = rid();
  mk(RF, now - D, { x: { doneCols: ['orders'] } }); mk(R9, now - D, { x: { doneCols: ['plans'] } });
  for (let i = 0; i < 1000; i++) S.orders.push({ _id: 'o' + i, doneReqs: [RF] });
  for (let i = 0; i < 999; i++) S.plans.push({ _id: 'p' + i, doneReqs: [R9] });
  t = await tick(now);
  ok(!am(RF) && rr(RF).auditChk !== true && rr(RF).audPartial === true && t.data.auditSweep.partial === 1, '★ 431-17 回查满 1000 条：不建 auditMiss、不记 auditChk，标 audPartial');
  ok(am(R9) && (am(R9).objs.plans || []).length === 999 && rr(R9).auditChk === true, '431-18 999 条照补，对象全列');
  ok(sw().partial === 1, '431-19 对象不全数写进 switches（' + sw().partial + '）');
  let c = await card();
  ok(c && /对象不全 1 笔/.test(itemsOf(c)), '★ 431-20 运维待办出「审计对账异常」：对象不全 1 笔（' + itemsOf(c) + '）');
  t = await tick(now + 3600000);
  ok(t.data.auditSweep.partial === 0 && !am(RF), '431-21 标了 audPartial 的不再自动扫');
  await tick(now + 31 * D);
  ok(rr(RF).tomb !== true, '431-22 对象不全的清理也跳过');

  // ⑤ 报警
  base(); for (let i = 0; i < 510; i++) mk('rb' + String(i).padStart(4, '0') + 'z'.repeat(26), now - D + i, { x: { doneCols: ['nocol'] } });
  S.__throwOn = { nocol: 'database request timeout' };
  await tick(now);
  c = await card();
  ok(sw().backlog === 510 && c && /积压 510 笔/.test(itemsOf(c)) && !/超 7 天/.test(itemsOf(c)), '431-23 积压 510 笔出卡，没超 7 天的不报超期（' + itemsOf(c) + '）');
  S.__throwOn = null;
  base(); R = rid(); mk(R, now - 8 * D, { x: { doneCols: ['nocol'] } }); S.__throwOn = { nocol: 'x' };
  await tick(now); c = await card();
  ok(c && /超 7 天未核 1 笔/.test(itemsOf(c)), '★ 431-24 超 7 天未核 1 笔出卡（' + itemsOf(c) + '）');
  S.__throwOn = null;
  base(); await tick(now); c = await card();
  ok(sw() && sw().okAt === now && !c, '431-25 对账正常：记 okAt，不出卡');
  S.__throwOn = { switches: 'database request timeout' };
  const errs = []; const ce = console.error; console.error = (...a0) => { errs.push(a0.join(' ')); };
  await tick(now + 3600000);
  console.error = ce; S.__throwOn = null;
  ok(sw() && sw().failAt > sw().okAt && /游标读不出/.test(sw().failMsg) && errs.some(x => /审计对账没跑成/.test(x)), '★ 431-26 定时没跑成：记 failAt、failMsg，打日志');
  c = await card();
  ok(c && /对账没跑成/.test(itemsOf(c)), '★ 431-27 运维待办出「对账没跑成」（' + itemsOf(c) + '）');
  base(); S.switches.push({ _id: 'auditSweep', cur: null, okAt: Date.now() - 4 * 3600000, backlog: 0, late: 0, partial: 0, failAt: 0 });
  c = await card();
  ok(c && /对账没跑成/.test(itemsOf(c)), '431-28 3 小时没成功过也出「对账没跑成」（' + itemsOf(c) + '）');
  base(); S.__throwOn = { switches: 'database request timeout' }; c = await card(); S.__throwOn = null;
  ok(c && /对账状态读不出/.test(itemsOf(c)), '431-29 开关读不出：出卡，不当成正常（' + itemsOf(c) + '）');
  base(); c = await card();
  ok(!c, '431-30 上线后还没跑过（没有 switches/auditSweep）：不出卡');
  base(); S.switches.push({ _id: 'auditSweep', okAt: Date.now(), late: 3, backlog: 0, partial: 0 });
  as('o-k'); const tk = await api.main({ action: 'qTodo', _fv: 2 });
  ok(!((tk.data && tk.data.mine) || []).some(x => x.label === '审计对账异常'), '431-31 只给运维：库管看不到');

  console.log(bad ? '❌ d431 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d431 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
