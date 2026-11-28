// d804 · 2026-10-04 X-14（I-05 / I-08）：分公司领导对别单位的单，各类逐单导出一律「无权限或不存在」、一份不上传
// d466 管 sfc/ledger/inbill/arrival 四类，d157 管 salebill；这里补其余逐单类型 outbill / salebilldata / jtoutbill / finrecon / tracks，
// 并核：不存在的单号与别单位的同一句；本单位的单照常；finrecon / arrival / inbill 即使本单位也拒（FIFO 进价层）；
// 贸易分公司领导按公司领导口径，别单位也导得出。样本 FAKE_ 前缀，本地桩
const H = require('./h83_common');
const { S, as, ex } = H;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DENY = '无权限或不存在', TJ = '物资贸易总部', DS = '集采分公司', TR = '贸易分公司';
const U = (id, role, unit) => ({ _id: id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bj', 'boss', TJ), U('bt', 'boss', TR), U('top', 'boss', '公司领导'), U('s1', 'sales', '公司领导')];
  const O = (id, code, unit) => ({ _id: id, code, mode: 'out', wxStatus: 'done', voided: false, date: '2026-09-12', orgUnit: unit, stockOwner: unit, party: 'FAKE_客户', salesOpenid: 'o-s1', saleSettleStatus: 'settled', exported: true,
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3500, saleAmount: 35000, truck: '晋A11111' }], totalWeight: 10, trucks: [{ truck: '晋A11111' }] });
  const I = (id, code, unit) => ({ _id: id, code, mode: 'in', voided: false, date: '2026-09-12', orgUnit: unit, stockOwner: unit, party: 'FAKE_供应商', truck: '晋A22222',
    items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, costPrice: 3000, costAmount: 30000, settled: true, truck: '晋A22222' }], totalWeight: 10, trucks: [{ truck: '晋A22222' }] });
  S.orders = [O('oTJ', 'FAKE-TJ', TJ), O('oDS', 'FAKE-DS', DS), I('iTJ', 'FAKE-RK-TJ', TJ), I('iDS', 'FAKE-RK-DS', DS), Object.assign(O('oTR', 'FAKE-TR', TR), { stockOwner: '' })];
  if (global.__d804OnlyIn) S.orders = S.orders.filter(o => o._id === global.__d804OnlyIn);
  S.prices = [];
}
const run = async (who, ev) => { seed(); S.__uploads = []; as(who); let r; try { r = await ex.main(Object.assign({ start: '2026-09-01', end: '2026-09-30' }, ev)); } catch (e) { r = { ok: false, msg: '抛错 ' + e.message }; } return { r, n: (S.__uploads || []).length }; };
(async () => {
  console.log('\n【d804】X-14 分公司领导的逐单导出类型');
  for (const ty of ['outbill', 'salebill', 'salebilldata', 'jtoutbill', 'finrecon', 'tracks']) {
    const x = await run('o-bj', { type: ty, orderId: 'oDS' });
    ok(x.r.ok === false && x.r.msg === DENY && x.n === 0, '天津领导导电商的单 ' + ty + '：拒「' + x.r.msg + '」，上传 ' + x.n);
  }
  const g = await run('o-bj', { type: 'salebill', orderId: 'oNOPE' });
  ok(g.r.msg === DENY && g.n === 0, '不存在的单号：与别单位同一句');
  for (const ty of ['outbill', 'salebill', 'salebilldata', 'jtoutbill']) {
    const x = await run('o-bj', { type: ty, orderId: 'oTJ' });
    ok(x.r.ok === true && x.n === (ty === 'salebilldata' ? 0 : 1), '天津领导导本单位的单 ' + ty + '：能（' + (x.r.ok ? (ty === 'salebilldata' ? '回数据，不上传' : '出 1 份') : x.r.msg) + '）');
  }
  // finrecon（FIFO 逐批进价层）：本部领导导本单位的单仍拒，由公司领导或运维代导
  for (const ty of ['finrecon']) {
    const x = await run('o-bj', { type: ty, orderId: 'oTJ' });
    ok(x.r.ok === false && x.r.msg === DENY && x.n === 0, '天津领导导本单位的单 ' + ty + '（含逐批进价）：拒，由公司领导代导');
  }
  // 手算（export/index.js 2440-2442 问524／问753：集采、本部领导开放入库单 inbill、到货通知单 arrival，货主由 inDocOwnerOk 钉死本单位 so===csu）：
  //   库里有本部入库单 iTJ（货主＝本部）与集采入库单 iDS 时，本部领导导 inbill／arrival 各出 1 份；只剩集采的 iDS 时，本部领导一份也不出（别家货主的入库单不给）
  for (const ty of ['arrival', 'inbill']) {
    global.__d804OnlyIn = null;
    const x = await run('o-bj', { type: ty });
    ok(x.r.ok === true && x.n === 1, '本部领导导 ' + ty + '（库里本部、集采入库单各 1 张）：能，出 1 份（' + (x.r.ok ? '出 ' + x.n + ' 份' : x.r.msg) + '）');
    global.__d804OnlyIn = 'iDS';
    const y = await run('o-bj', { type: ty });
    if (ty === 'inbill') { global.__d804OnlyIn = null; continue; }   // inbill 是按区间出的入库单表格（空库也出 25 行空表），按「有无入库单」测不出隔离，只测 arrival
    ok(y.r.ok === false && y.n === 0, '本部领导导 ' + ty + '（库里只剩集采入库单 iDS）：货主钉死本单位，不出一份（' + JSON.stringify(y.r).slice(0, 80) + '）');
    global.__d804OnlyIn = null;
  }
  // 手算（问499 修补三／问1004 账本隔离：贸易分公司领导无 bookAll 只得贸易自营账，集采账的单货主＝集采分公司，既非货主空也非本单位）：
  //   贸易领导导集采单 oDS 的 salebill／finrecon 一律拒、不上传（原「按公司领导口径别单位也能导」已被取代）
  for (const ty of ['salebill', 'finrecon']) {
    const x = await run('o-bt', { type: ty, orderId: 'oDS' });
    ok(x.r.ok === false && x.r.msg === DENY && x.n === 0, '贸易分公司领导（无 bookAll）导集采账单 oDS 的 ' + ty + '：拒「' + x.r.msg + '」，上传 ' + x.n);
  }
  console.log(bad ? '\n❌ d804 有 ' + bad + ' 条不过' : '\n✅ d804 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
