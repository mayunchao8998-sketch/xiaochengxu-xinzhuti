// d349 · 2026-09-27 代码：第 83 条 A（规格-83 §二 A、§五 1，审核 5ev）多车申请开关关着
// 没主记录的新多车一律「暂请一车一单」、零副作用（新前端、旧前端、换 reqId、没注册、主记录读错、没带 reqId）；一车照常；
// 有主记录的（writing 半张 / accepted 有车没翻）同 reqId 再来照常续交；接着提交、整张撤回、运维整张撤回不受挡
const H = require('./h83_common');
const { S, stub, APP, RID, seed, setGate, snap, call, say } = H;
const ok = H.mkOk();
const MSG = '暂请一车一单';
const ACTIVE = ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm'];
const carsOf = k => S.customer_stock_jobs.filter(j => j.reqId === k || (Array.isArray(j.reqTrail) && j.reqTrail[0] === k));
const activeOf = k => carsOf(k).filter(j => ACTIVE.indexOf(j.status) >= 0);
const mst = k => (S.cust_stock_applies || []).find(x => x._id === 'csa_' + k) || null;
// 第二车写失败一次（同 d321 的故障桩）——造出「主记录 writing、第一车 applying」的半张
const P = Object.getPrototypeOf(stub.database().collection('x'));
let car2Fail = 0;
const add0 = P.add;
P.add = async function (o) { const d = o && o.data; if (car2Fail > 0 && this.name === 'customer_stock_jobs' && d && Number(d.carSeq) === 2 && d.applyCode) { car2Fail--; const e = new Error('timeout (d349 第二车)'); e.errCode = -501001; throw e; } return add0.call(this, o); };

(async () => {
  console.log('\n【d349】83 A 多车申请开关关着');
  const cases = [
    ['新前端 _fv 2 + reqId', ev => Object.assign({ _fv: 2, reqId: RID('new') }, ev), 'o-g'],
    ['旧前端（没 _fv、没 reqId）', ev => Object.assign({ _fv: undefined, reqId: undefined }, ev), 'o-g'],
    ['旧前端带 reqId 没 _fv', ev => Object.assign({ _fv: undefined, reqId: RID('old') }, ev), 'o-g'],
    ['新前端没带 reqId', ev => Object.assign({ _fv: 2, reqId: undefined }, ev), 'o-g'],
    ['没注册的微信', ev => Object.assign({ reqId: RID('anon') }, ev), 'o-nobody'],
    ['别家客户', ev => Object.assign({ reqId: RID('b') }, ev), 'o-h'],
    ['库管直调', ev => Object.assign({ reqId: RID('k') }, ev), 'o-k']
  ];
  for (const [name, mk, who] of cases) {
    seed('closed');
    const s0 = snap();
    const r = await call(who, mk(Object.assign({ action: 'submitCustStock' }, APP())));
    ok(!r.ok && r.msg === MSG && snap() === s0, '★ A-1 ' + name + '：两车回「' + MSG + '」、库和通知零变化（' + say(r) + '）');
  }
  // 换 reqId：同内容先后两个新编号都拒
  seed('closed');
  let s0 = snap();
  const ra = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('x1') }, APP()));
  const rb = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('x2') }, APP()));
  ok(!ra.ok && !rb.ok && ra.msg === MSG && rb.msg === MSG && snap() === s0, 'A-2 同内容换 reqId 再交：两次都拒、零变化');
  // 主记录读错（集合读抛错）、集合没建 → 拒
  for (const [name, f] of [['主记录读抛错', () => { S.__throwOn = { cust_stock_applies: 'timeout (d349)' }; }], ['主记录集合没建', () => { S.__missing = ['cust_stock_applies']; }]]) {
    seed('closed'); f();
    s0 = snap();
    const r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('rf') }, APP()));
    ok(!r.ok && r.msg === MSG && snap() === s0, 'A-3 ' + name + '：拒、零变化（' + say(r) + '）');
  }
  // 三车也拒；一车照常受理
  seed('closed');
  s0 = snap();
  let r = await call('o-g', { action: 'submitCustStock', reqId: RID('three'), direction: 'out', trucks: [H.car('晋测A0001', 5), H.car('晋测A0002', 5), H.car('晋测A0003', 5)] });
  ok(!r.ok && r.msg === MSG && snap() === s0, 'A-4 三车同样拒（' + say(r) + '）');
  r = await call('o-g', { action: 'submitCustStock', reqId: RID('one'), direction: 'out', trucks: [H.car('晋测A0001', 10)] });
  ok(r.ok && activeOf(RID('one')).length === 1, 'A-5 一车（trucks 一辆）照常受理（' + say(r) + '）');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('one2'), direction: 'out' }, H.car('晋测A0003', 8)));
  ok(r.ok && activeOf(RID('one2')).length === 1, 'A-6 一车（老写法 truck/rows）照常受理（' + say(r) + '）');

  // 有主记录：开着时交了半张（第二车失败），关闸后同 reqId 再来 → 续交补齐
  seed('open');
  const K = RID('half');
  car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  ok(mst(K) && mst(K).state === 'writing' && carsOf(K).length === 1, 'A-7（前提）开着时第二车失败：主记录 writing、一车 applying');
  setGate('closed');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP()));
  ok(r.ok && mst(K).state === 'accepted' && activeOf(K).length === 2, '★ A-8 关闸后同 reqId 再来：有主记录放行，续交补齐两车（' + say(r) + '）');
  // accepted 但有一车还 applying（车没翻完）→ 同 reqId 再来：关着和开着走的一模一样（闸只放行，续交的事归 56 的流程）
  const j2 = carsOf(K)[1]; j2.status = 'applying';
  const base = JSON.stringify([S.customer_stock_jobs, S.cust_stock_applies]);
  const runOnce = async g => { S.customer_stock_jobs = JSON.parse(base)[0]; S.cust_stock_applies = JSON.parse(base)[1]; setGate(g); const x = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K }, APP())); return JSON.stringify([say(x), carsOf(K).map(j => j.status), mst(K).state]); };
  const wOpen = await runOnce('open'), wClosed = await runOnce('closed');
  ok(wOpen === wClosed && !/暂请一车一单/.test(wClosed), 'A-9 主记录 accepted、有车还 applying：关着同 reqId 再来与开着结果一致（' + wClosed + '）');
  setGate('closed');
  // 同 reqId 放行，但换了编号的同内容照拒
  s0 = snap();
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('half-new') }, APP()));
  ok(!r.ok && r.msg === MSG && snap() === s0, 'A-10 有主记录的那张换个 reqId 来：没主记录，拒');

  // 接着提交、客户整张撤回、运维整张撤回：动作名不同，不受挡
  seed('open');
  const K2 = RID('resume');
  car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  const c2 = (mst(K2) || {}).applyCode;
  setGate('closed');
  r = await call('o-g', { action: 'resumeCustApply', applyCode: c2 });
  ok(r.ok && activeOf(K2).length === 2, 'A-11 关着时客户「接着提交」照常补齐（' + say(r) + '）');
  seed('open');
  const K3 = RID('withdraw');
  car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K3 }, APP()));
  setGate('closed');
  r = await call('o-g', { action: 'withdrawCustApply', applyCode: (mst(K3) || {}).applyCode });
  ok(r.ok && mst(K3).state === 'voided', 'A-12 关着时客户「整张撤回」照常（' + say(r) + '）');
  seed('open');
  const K4 = RID('opsw');
  car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K4 }, APP()));
  await call('o-g', { action: 'reqVerifyOpen', id: K4 });
  setGate('closed');
  const lv = await call('o-a', { action: 'qReqVerify' });
  const it = lv.ok ? (lv.data.list || [])[0] : null;
  r = await call('o-a', { action: 'reqVerifyWithdraw', caseId: it ? it._id : '', why: '半张不要了' });
  ok(!!it && r.ok && mst(K4).state === 'voided', 'A-13 关着时运维核实页「整张撤回」照常（' + say(r) + '）');

  // 客户列表下发开关：关 / 没建 → false，开 → true
  for (const [g, want] of [['closed', false], ['absent', false], ['open', true], [{ multiCar: 'true' }, false]]) {
    seed(g);
    r = await call('o-g', { action: 'custStockList' });
    ok(r.ok && r.data.multiCarOpen === want, 'A-14 开关 ' + JSON.stringify(g) + '：客户列表 multiCarOpen=' + (r.ok && r.data.multiCarOpen));
  }
  // 开着时多车照常（护栏：闸不是一刀切）
  seed('open');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('open2') }, APP()));
  ok(r.ok && activeOf(RID('open2')).length === 2, 'A-15 开着时两车照常受理（' + say(r) + '）');
  // 前端的 A-16～A-19（客户存货页的多车按钮／草稿拦截）随客户存货页撤销（10-04）退役；服务端闸 A-1～A-15 照旧
  ok.end('d349');
})().catch(e => { console.error(e); process.exit(1); });
