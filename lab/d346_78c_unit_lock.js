// 问1085：电商分公司已撤销（ORG_CANCELLED，其领导按没填单位算，什么单都不归），本演练的「分公司领导」改用在册的集采分公司（装订分账要货主＝本单位）
// d346 · 2026-09-26 代码：第 78c 条（审核 5fe / 5ff）
// ①库房对账异常对分公司领导不给（和不存在同一句）；同类查出：装订清单分公司领导只数本单位
// ②旧版登记核后入库 与 新版入库登记 抢同一把同车同日锁：两条路径交错，只建得出一张
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
const OLD = ev => Object.assign({ _fv: undefined }, ev);
const NEW = ev => Object.assign({ _fv: 2 }, ev);
const msgOf = r => r ? (r.ok ? 'ok' : r.msg) : 'undefined';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const SP = 'Φ16×9000';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('k2', 'keeper'), U('admin', 'admin'), U('bb', 'boss', { company: '山西建投物资贸易有限公司', orgUnit: '集采分公司' })];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.recon_exceptions = []; S.inbound_holds = []; S.binder_marks = [];
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.switches = [{ _id: 'newGate', open: true }];
}
const INO = () => ({ mode: 'in', stockOwner: '', date: '2026-09-24', party: '建龙', truck: '晋A00009', ticketNo: '', photos: ['cloud://in/p1.jpg'], items: [{ spec: SP, cat: '螺纹钢', weight: 30, pieces: 15 }] });
const insN = () => S.orders.filter(o => o.mode === 'in' && o.truck === '晋A00009').length;
const locks = () => (S.counters || []).filter(c => /^inlk_/.test(String(c._id))).length;

(async () => {
  console.log('\n【d346】第 78c 条 · 对账异常与装订按单位切；入库两条路径同一把锁');

  console.log('\n① 分公司领导');
  seed();
  S.recon_exceptions = [{ _id: 'R1', status: 'open', kind: 'wxLate', dir: 'out', date: '2026-09-24', truck: '晋B11111', orderIds: ['O1'] }];
  const rb = await call('o-bb', NEW({ action: 'qReconExceptions' }));
  ok(!rb.ok && rb.msg === '无权限或不存在', '78c-1 分公司领导调库房对账异常：回「无权限或不存在」，不给车号、单号（' + msgOf(rb) + '）');
  const rt = await call('o-boss', NEW({ action: 'qReconExceptions' })), rk = await call('o-k', NEW({ action: 'qReconExceptions' })), ra = await call('o-admin', NEW({ action: 'qReconExceptions' }));
  ok(rt.ok && rk.ok && ra.ok && rt.data.length === 1 && rk.data.length === 1, '78c-2 护栏：公司领导、库管、运维照旧看得到');
  S.orders = [{ _id: 'X1', mode: 'out', voided: false, date: '2026-09-10', orgUnit: '集采分公司', stockOwner: '集采分公司', truck: 'a', items: [] },
    { _id: 'X2', mode: 'out', voided: false, date: '2026-09-11', orgUnit: '公司领导', truck: 'b', items: [] },
    { _id: 'X3', mode: 'out', voided: false, date: '2026-09-12', orgUnit: '太原分公司', truck: 'c', items: [] }];
  const bn = await call('o-bb', NEW({ action: 'qBinder', ym: '2026-09' })), bt = await call('o-boss', NEW({ action: 'qBinder', ym: '2026-09' }));
  const bj = await call('o-boss', NEW({ action: 'qBinder', ym: '2026-09', book: '集采分公司' }));   // 问1300-18：公司领导按所选账数，自营只数自营单（不再三家混数）
  ok(bn.ok && bn.data.n === 1 && bt.ok && bt.data.n === 2 && bj.ok && bj.data.n === 1, '78c-3 装订清单：分公司领导只数本单位（' + (bn.data && bn.data.n) + ' 张），公司领导选自营数自营 2 张、选集采数集采 1 张（' + (bt.data && bt.data.n) + '／' + (bj.data && bj.data.n) + '）');

  console.log('\n② 两条入库路径交错');
  // A：旧版登记核后入库先走到查重那一读、卡住；这时新版登记同一车进来
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hid = S.inbound_holds[0]._id;
  let rel; S.__hold = { col: 'orders', skip: 0, p: new Promise(r => { rel = r; }) };
  const pRev = call('o-k2', NEW({ action: 'reviewInboundHold', id: hid, pass: true }));
  await new Promise(r => setTimeout(r, 30));
  const rNew = await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  rel(); const rRev = await pRev;
  ok(insN() === 1, '★ 78c-4 核后入库查重之后、建单之前，新版登记同一车：只建成 1 张（核 ' + msgOf(rRev) + ' / 新版 ' + msgOf(rNew) + '）');
  // A2：更贴窗口——核后入库已查完重、正在占待核那一条（inbound_holds 条件更新）的那一刻，新版登记同一车整个跑完
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hidA2 = S.inbound_holds[0]._id;
  const QP = Object.getPrototypeOf(require('wx-server-sdk').database().collection('inbound_holds'));
  const up0 = QP.update; let armed = true, rMid = null;
  QP.update = async function () { if (armed && this.name === 'inbound_holds') { armed = false; rMid = await call('o-k', NEW({ action: 'addOrder', order: INO() })); as('o-k2'); } return up0.apply(this, arguments); };
  const rA2 = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hidA2, pass: true }));
  QP.update = up0;
  ok(insN() === 1, '★ 78c-4b 核后入库查完重、正占待核那一条时，新版登记同一车插进来：只建成 1 张（核 ' + msgOf(rA2) + ' / 插进来的新版 ' + msgOf(rMid) + '）');
  // B：反过来，新版登记先卡在查重，核的人这时点入库
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hid2 = S.inbound_holds[0]._id;
  S.__hold = { col: 'orders', skip: 0, p: new Promise(r => { rel = r; }) };
  const pNew = call('o-k', NEW({ action: 'addOrder', order: INO() }));
  await new Promise(r => setTimeout(r, 30));
  const rRev2 = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hid2, pass: true }));
  rel(); const rNew2 = await pNew;
  ok(insN() === 1 && S.inbound_holds[0].status === 'open', '★ 78c-5 新版登记查重之后、建单之前，核的人点入库：只建成 1 张，待核那条仍待核（新版 ' + msgOf(rNew2) + ' / 核 ' + msgOf(rRev2) + '）');
  S.__hold = null;
  ok(locks() === 0, '78c-6 办完锁都放掉（counters 里没有残留的同车同日锁）');
  const rNo = await call('o-k', NEW({ action: 'addOrder', order: Object.assign(INO(), { items: [] }) }));
  ok(!rNo.ok && locks() === 0, '78c-7 登记没过校验：锁也放掉（' + msgOf(rNo) + '）');
  seed();
  const lk = 'inlk_' + require('crypto').createHash('sha1').update('2026-09-24|晋A00009').digest('hex').slice(0, 24);
  S.counters = [{ _id: lk, kind: 'bindLock', owner: 'zzz', t: Date.now() - 120000 }];
  const rSt = await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  ok(rSt.ok && insN() === 1 && locks() === 0, '78c-8 上一把锁超时没放（进程崩了）：60 秒后能接管，不卡死（' + msgOf(rSt) + '）');

  console.log('\n③ 正向与集合（审核 5fi、5fj）');
  seed();
  const r91 = await call('o-k', NEW({ action: 'addOrder', order: INO() }));
  const r92 = await call('o-k', NEW({ action: 'addOrder', order: Object.assign(INO(), { items: [{ spec: SP, cat: '螺纹钢', weight: 28.5, pieces: 14 }] }) }));
  ok(r91.ok && r92.ok && insN() === 2 && locks() === 0, '78c-9 同车同日先后两趟、吨数不同：两张都建成（' + msgOf(r91) + ' / ' + msgOf(r92) + '）');
  seed(); S.__missing = ['counters'];
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hidM = S.inbound_holds[0]._id;
  const rM1 = await call('o-k', NEW({ action: 'addOrder', order: Object.assign(INO(), { items: [{ spec: SP, cat: '螺纹钢', weight: 25, pieces: 12 }] }) }));
  const rM2 = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hidM, pass: true }));
  S.__missing = [];
  ok(rM1.ok && rM2.ok && insN() === 2, '78c-10 counters 集合没建：新版登记、核后入库都照常建单（不加锁，记一行错误）（' + msgOf(rM1) + ' / ' + msgOf(rM2) + '）');
  seed();
  await call('o-k', OLD({ action: 'addOrder', order: INO() }));
  const hidE = S.inbound_holds[0]._id;
  const CP = Object.getPrototypeOf(require('wx-server-sdk').database().collection('counters'));
  const add0 = CP.add;
  CP.add = async function (o) { if (this.name === 'counters' && o && o.data && o.data.kind === 'bindLock') { const e = new Error('database request timeout (d346)'); e.errCode = -501001; throw e; } return add0.apply(this, arguments); };
  const rE1 = await call('o-k', NEW({ action: 'addOrder', order: Object.assign(INO(), { items: [{ spec: SP, cat: '螺纹钢', weight: 25, pieces: 12 }] }) }));
  const rE2 = await call('o-k2', NEW({ action: 'reviewInboundHold', id: hidE, pass: true }));
  CP.add = add0;
  ok(!rE1.ok && !rE2.ok && insN() === 0 && S.inbound_holds[0].status === 'open', '78c-11 counters 读写报别的错（超时）：两条入库路径都失败关闭，不建单、待核那条仍待核（' + msgOf(rE1) + ' / ' + msgOf(rE2) + '）');

  console.log('\n' + (bad ? '❌ d346 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d346 全部通过（' + good + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
