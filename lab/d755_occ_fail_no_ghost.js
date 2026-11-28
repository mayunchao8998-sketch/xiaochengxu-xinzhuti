// d755 · 占用写成功、后续一步失败或结果未明：不留幽灵占用（wkc 2026-10-05，库存占用及时一致）
// MUT 环境变量＝变异编号，只在加载时去掉源码里的某段，证明演练抓得到；不改仓库文件
const L = require('./load'); const ol = L.load;
const MUTS = {
  pickupBack: ["status: 'locked', lockMode: true, issuing: false, planDate: plan.planDate || '', lockPlanDate: '',"],   // 出单没建成不放回已锁（停在出单中）
  normalBack: ["rev: _.inc(1), status: 'pending', reviewBy: '', reviewNote: '', reviewTime: null"]   // 建单 / 取号失败不回待审批
};
const MUT = process.env.MUT || '';
if (MUT && !MUTS[MUT]) throw new Error('没有这个变异：' + MUT);
L.load = (rel, o) => ol(rel, Object.assign({}, o, { drop: ((o && o.drop) || []).concat(/api\/index\.js$/.test(rel) && MUTS[MUT] ? MUTS[MUT] : []) }));
const C = require('./lk70/lk_common');
const { S, ok, call, reset, sub, DB } = C;
const QP = Object.getPrototypeOf(DB.collection('plans'));
const oUpd = QP.update;
let hook = null;   // (name, where, data) => 'throw' | undefined
QP.update = async function (o) { if (hook) { const h = hook(this.name, this.w || {}, (o && o.data) || {}); if (h === 'throw') { const e = new Error('database request timeout (d755)'); e.errCode = -501001; throw e; } } return oUpd.call(this, o); };
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const lockedW = () => S.plans.filter(p => p.mode !== 'direct' && (p.status === 'locked' || (p.issuing === true && ['pending', 'approved'].includes(p.status) && !p.orderId))).reduce((a, p) => a + (p.rows || []).reduce((b, r) => b + Number(r.weight || 0), 0), 0);
const phys = () => { let w = 0; S.orders.filter(x => !x.voided).forEach(x => (x.items || []).forEach(it => { if (it.spec !== C.SPEC) return; w += x.mode === 'in' ? Number(it.weight || 0) : x.mode === 'out' ? -Number(it.weight || 0) : 0; })); return Number(w.toFixed(3)); };
(async () => {
  // A：锁货批后核超了（别的领导同时锁了同一堆货），退回待审批那一笔写失败
  for (const mode of ['退回写失败一次', '退回写一直失败']) {
    reset(20);
    const a = await sub(12, { lockMode: true }); const b = await sub(11.5, { lockMode: true });
    const A = a.data.id, B = b.data.id;
    let fails = mode === '退回写失败一次' ? 1 : 99;
    hook = (name, w, d) => {
      // B 刚从待审批 CAS 成已锁：模拟另一位领导同时把 A 锁上（批前核两边都看到 20 吨可用）
      if (name === 'plans' && w._id === B && w.status === 'pending' && d.status === 'locked') { const pa = S.plans.find(x => x._id === A); pa.status = 'locked'; return; }
      if (name === 'plans' && w._id === B && w.status === 'locked' && d.status === 'pending' && fails > 0) { fails--; return 'throw'; }
    };
    const K = rid();
    let r; try { r = await call('o-b', { action: 'reviewPlan', id: B, pass: true, reqId: K, _fv: 2 }); } catch (e) { r = { thrown: e.message }; }
    hook = null;
    const pb = S.plans.find(x => x._id === B);
    const occ = Number(lockedW().toFixed(3)), ph = phys();
    const vcase = (S.reqVerify || []).find(z => z.rootReqId === K && z.status === 'open');
    const aud = (S.oplogs || []).some(l => l.kind === 'ovHold' && l.planId === B);
    console.log('  【' + mode + '】回 ' + JSON.stringify({ ok: r.ok, msg: r.msg, unknown: r.unknown, verify: r.verify, thrown: r.thrown }) + '｜B=' + pb.status + '｜结存 ' + ph + ' 已锁 ' + occ + '｜核实件 ' + !!vcase + ' 审计 ' + aud);
    ok(r.ok !== true, mode + '：不回「已锁货」');
    if (mode === '退回写失败一次') ok(pb.status === 'pending' && occ <= ph + 0.0005, '退回写失败一次：重写一次放回待审批，已锁不超结存（B=' + pb.status + '，已锁 ' + occ + '/结存 ' + ph + '）');
    else ok(pb.status === 'pending' || (aud && (vcase || /运维/.test(r.msg || ''))), '退回写一直失败：锁还挂着就必须留审计、交运维核实（B=' + pb.status + '，审计 ' + aud + '，核实件 ' + !!vcase + '）');
  }
  // B：锁货出提货单，建单那步抛错 → 放回已锁，占用不变、没有有效出库单
  {
    reset(20);
    const a = await sub(8, { lockMode: true }); const A = a.data.id;
    await call('o-b', { action: 'reviewPlan', id: A, pass: true });
    const pa = S.plans.find(x => x._id === A);
    (pa.trucks || []).forEach(t => { t.truckNo = 'FAKE_车牌'; t.driver = 'FAKE_司机'; t.driverPhone = 'FAKE_手机'; t.driverIdNo = 'FAKE_证件'; });
    const occ0 = lockedW();
    S.__addThrowOn = { orders: 'database request timeout (d755 add)' };
    let r; try { r = await call('o-s', { action: 'issuePickup', id: A }); } catch (e) { r = { thrown: e.message }; }
    delete S.__addThrowOn;
    const live = S.orders.filter(o => o.planId === A && !o.voided).length;
    console.log('  【出单建单抛错】回 ' + JSON.stringify({ ok: r.ok, msg: r.msg, thrown: r.thrown }) + '｜A=' + pa.status + ' issuing=' + pa.issuing + '｜已锁 ' + occ0 + '→' + lockedW() + '｜有效单 ' + live);
    ok(pa.status === 'locked' && pa.issuing === false && live === 0 && Math.abs(lockedW() - occ0) < 0.0005, '出单建单抛错：放回已锁、占用不变、没有有效出库单');
  }
  // C：普通计划批准，取号失败 → 回待审批，结存不扣、没有出库单
  {
    reset(20);
    const a = await sub(6); const A = a.data.id;
    S.__throwOn = { counters: 'database request timeout (d755 counter)' };
    let r; try { r = await call('o-b', { action: 'reviewPlan', id: A, pass: true }); } catch (e) { r = { thrown: e.message }; }
    delete S.__throwOn;
    const pa = S.plans.find(x => x._id === A);
    console.log('  【普通批准取号失败】回 ' + JSON.stringify({ ok: r.ok, msg: r.msg, thrown: r.thrown }) + '｜A=' + pa.status + '｜结存 ' + phys());
    ok(pa.status === 'pending' && phys() === 20 && !S.orders.some(o => o.planId === A && !o.voided), '取号失败：回待审批、结存不扣、没有出库单');
  }
  console.log(C.bad ? '\nd755 有 ' + C.bad + ' 处不对' + (MUT ? '（变异 ' + MUT + '）' : '') : '\nd755 全过' + (MUT ? '（变异 ' + MUT + '）' : ''));
  process.exit(C.bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
