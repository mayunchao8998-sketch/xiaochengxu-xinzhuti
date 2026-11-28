// d521 · 2026-10-03 V1-3 U24（Codex 定 B）：字段登记闸（cloudfunctions/api/fieldreg.js）
//   a 闸本身：已登记 D/M 放行；漏登记的字段报警（console.error + ALARMS）；S（服务端自用）出现＝违规；only 之外的岗位收到＝违规
//   b 高风险出口（申请列表）白名单：漏登记 / S 字段直接拿掉，不下发；其余出口（订单 / 计划 / 客户存货）只报警不拿（不做全局机械白名单）
//   c 现行下发不误报：一张常规申请、一张常规订单走完出口，ALARMS 为空
//   d 源码核：api/index.js 里每个 PII.piiScrub 调用处都标了出口种类（fk 或 kind），新增出口不标会红
//   g 10-04 审核第三条：openid / 内部记账字段（tempGrant 等 11 个）三个详情出口六个岗位都收不到、登 S
//   反证（内存改一刀重跑）：M1 闸不挂在 piiScrub 上 → b 红；M2 申请列表不拿 → b 红；M3 不认 S → a 红；M4 piiScrub 调用处去掉标记 → d 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D521_MUT ? JSON.parse(process.env.D521_MUT) : null;
if (MUT && !process.env.D521_CHILD) {
  const Mod = require('module'), rf = fs.readFileSync;
  fs.readFileSync = function (f, ...a) {
    let s = rf.call(this, f, ...a);
    if (typeof f === 'string' && typeof s === 'string' && f.endsWith(MUT.file)) {
      (MUT.pairs || [[MUT.from, MUT.to]]).forEach(p => { if (s.indexOf(p[0]) < 0) { console.log('反证锚点没找到'); process.exit(3); } s = s.replace(p[0], p[1]); });
    }
    return s;
  };
}
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const FR = require('../cloudfunctions/api/fieldreg.js');
const errs = []; const oe = console.error; console.error = function () { errs.push([].slice.call(arguments).join(' ')); };
const api = load('cloudfunctions/api/index.js');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('keeper', 'keeper')];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
  FR.ALARMS.length = 0; errs.length = 0;
}
(async () => {
  console.log('\n【d521】U24 字段登记闸');
  console.log('\na 闸本身');
  FR.ALARMS.length = 0;
  let o = FR.guard('order', 'boss', { code: 'X', driverPhone: '138****2222' });
  ok('a1', FR.ALARMS.length === 0 && o.code === 'X', '已登记（D / M）的字段放行、不报警');
  o = FR.guard('order', 'boss', { code: 'X', zzNew: 1 });
  ok('a2', FR.ALARMS.some(k => k === 'order|boss|zzNew|unregistered') && o.zzNew === 1 && errs.some(e => /字段未登记/.test(e) && /zzNew/.test(e)), '漏登记的字段：报警（ALARMS + console.error），订单出口不拿（只报警）');
  FR.ALARMS.length = 0;
  o = FR.guard('order', 'boss', { code: 'X', reqId: 'r1' });
  ok('a3', FR.ALARMS.indexOf('order|boss|reqId|server_only') >= 0, '服务端自用字段（S）出现在下发里＝违规，报警');
  FR.REG.order.__t = { c: 'D', only: ['admin'] };
  o = FR.guard('order', 'boss', { __t: 1 });
  const a4 = FR.ALARMS.indexOf('order|boss|__t|role_not_allowed') >= 0;
  FR.ALARMS.length = 0; FR.guard('order', 'admin', { __t: 1 });
  ok('a4', a4 && FR.ALARMS.length === 0, 'only 限定岗位：别的岗位收到＝违规，指定岗位不报');
  delete FR.REG.order.__t;
  ok('a5', Object.keys(FR.guard('nokind', 'boss', { a: 1 })).length === 0 && FR.guard('order', 'boss', null) === null && Array.isArray(FR.guard('order', 'boss', [1])), '未登记种类失败关闭；空值/非单据数组不抛');

  console.log('\nb 出口');
  seed();
  S.requests = [{ _id: 'R1', _openid: 'o-keeper', status: 'pending', kind: 'order', type: 'edit', byRole: 'keeper', byName: 'keeper', orgUnit: '公司领导', createTime: new Date(), reason: '改', changes: {}, diffs: [], newSecretField: 'abc', undo: { items: [{ salePrice: 4000 }] }, rev: 1 }];
  as('o-boss'); let r = await api.main({ action: 'listRequests' });
  const q = (r.data || [])[0] || {};
  ok('b1', r.ok && q._id === 'R1' && q.newSecretField === undefined, '★ 申请列表：漏登记的新字段不下发（白名单）');
  ok('b2', FR.ALARMS.indexOf('request|boss|newSecretField|unregistered') >= 0, '★ 同时报警，运维看得到');
  ok('b3', q.undo === undefined && q.reason === '改', '改前快照（undo，S）不下发，常规字段照给');
  seed();
  S.orders = [{ _id: 'O1', code: 'CK-1', mode: 'out', date: '2026-09-10', orgUnit: '公司领导', party: 'P', customerName: 'P', items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], zzBrandNew: 7, createTime: new Date() }];
  as('o-boss'); r = await api.main({ action: 'qOrderDoc', id: 'O1' });
  const od = r.order || (r.data && r.data.order) || r.data || {};
  ok('b4', r.ok && od.zzBrandNew === 7 && FR.ALARMS.indexOf('order|boss|zzBrandNew|unregistered') >= 0, '订单出口：漏登记只报警、不拿（不做全局机械白名单）');

  console.log('\nc 常规下发不误报');
  seed();
  S.requests = [{ _id: 'R2', _openid: 'o-keeper', status: 'pending', kind: 'order', type: 'edit', byRole: 'keeper', byName: 'keeper', orgUnit: '公司领导', createTime: new Date(), reason: '改', changes: {}, diffs: [], rev: 1 }];
  as('o-boss'); r = await api.main({ action: 'listRequests' });
  ok('c1', r.ok && (r.data || []).length === 1 && FR.ALARMS.length === 0, '常规申请走申请列表：不报警');

  console.log('\ne O1～O4（审核 10-03 建议）');
  // O1/O3：订单里的售价 / 供应商 / 归属 openid 只许内部岗位收到；客户（guest）、闻喜库（wenxi）收到＝违规。scrubOrder 将来被改坏时闸会响
  FR.ALARMS.length = 0;
  FR.guard('order', 'guest', { code: 'X', saleSettlePrice: 1, supplier: 'S', salesOpenid: 'o', _openid: 'o' });
  ok('e1', ['saleSettlePrice', 'supplier', '_openid'].every(k => FR.ALARMS.indexOf('order|guest|' + k + '|role_not_allowed') >= 0) && FR.ALARMS.indexOf('order|guest|salesOpenid|server_only') >= 0, '非内部岗位（客户）收到的订单带 saleSettlePrice / supplier / _openid ＝ 违规报警；salesOpenid 任何岗位都不下发（server_only）');
  FR.ALARMS.length = 0;
  FR.guard('order', 'purchase', { code: 'X', saleSettlePrice: 1, salesOpenid: 'o' });
  ok('e2', FR.ALARMS.indexOf('order|purchase|saleSettlePrice|role_not_allowed') >= 0 && FR.ALARMS.indexOf('order|purchase|salesOpenid|server_only') >= 0, '物采收到售价结算价 / 业务经理归属＝违规（scrubOrder 对物采的出库单本该去掉）');
  FR.ALARMS.length = 0;
  ['admin', 'boss', 'keeper', 'sales'].forEach(r => FR.guard('order', r, { code: 'X', saleSettlePrice: 1, supplier: 'S', _openid: 'o' }));
  FR.guard('order', 'purchase', { code: 'X', supplier: 'S', _openid: 'o' });
  ok('e3', FR.ALARMS.length === 0, '现行允许的岗位收到售价 / 供应商 / _openid：不报警（反证：e1 e2 在改坏后红）');
  FR.ALARMS.length = 0;
  ['admin', 'boss', 'keeper', 'sales'].forEach(r => FR.guard('order', r, { code: 'X', salesOpenid: 'o' }));
  ok('e3b', ['admin', 'boss', 'keeper', 'sales'].every(r => FR.ALARMS.indexOf('order|' + r + '|salesOpenid|server_only') >= 0), '业务员 openid：领导、运维、库管、业务经理收到也报警（10-28 起任何岗位都不下发）');
  // O2：申请的 changes / snap / diffs 标 M；客户收到的里面带成本 / 进价类子键＝报警，内部岗位不查
  ok('e4', ['changes', 'snap', 'diffs'].every(k => FR.REG.request[k].c === 'M'), '申请 changes / snap / diffs 标 M');
  FR.ALARMS.length = 0;
  FR.guard('request', 'guest', { reason: 'x', changes: { fields: { name: 'a' } }, diffs: [{ item: 'a', costPrice: 1 }] });
  ok('e5', FR.ALARMS.indexOf('request|guest|diffs.costPrice|cost_in_subkey') >= 0 && FR.ALARMS.length === 1, '客户收到的申请 diffs 里带 costPrice：报警（子键检查）；changes.fields.name 不报');
  FR.ALARMS.length = 0;
  FR.guard('request', 'guest', { reason: 'x', snap: { items: [{ unitCost: 2 }] } });
  ok('e6', FR.ALARMS.indexOf('request|guest|snap.unitCost|cost_in_subkey') >= 0, '客户收到的 snap 深一层的 unitCost 也查得到');
  FR.ALARMS.length = 0;
  FR.guard('request', 'boss', { reason: 'x', diffs: [{ costPrice: 1 }] }, { actor: { role: 'boss', orgUnit: '公司领导' }, action: 'listRequests' });
  ok('e7', FR.ALARMS.length === 0, '公司领导的成本权限保留；单位领导另由d654核');
  // O4：出口没标种类（kind 缺省）不静默放行
  FR.ALARMS.length = 0; errs.length = 0;
  const kd = FR.guard(undefined, 'boss', { a: 1 });
  ok('e8', Object.keys(kd).length === 0 && FR.ALARMS.indexOf('[字段闸未标种类]') >= 0 && errs.some(e => /字段闸未标种类/.test(e)), '没标种类：失败关闭并报警「[字段闸未标种类]」');
  FR.ALARMS.length = 0;

  console.log('\nf 登记欠账补齐（10-04 U24 接手：r2scan 列出的写库字段）');
  seed();
  const R7 = { autoVoid: true, cancelBy: 'FAKE_甲', cancelTime: new Date(), correctCode: 'CK-FAKE-2', correctOrderId: 'O-FAKE-2', orgUnitAt: new Date(), orgUnitFrom: '公司领导' };
  const R2 = { stBy: 'FAKE_乙', stHist: [{ from: 'pending', to: 'canceled', at: new Date(), by: 'FAKE_乙', role: 'keeper', reason: '撤' }] };
  S.requests = [Object.assign({ _id: 'R9', _openid: 'o-keeper', status: 'canceled', kind: 'order', type: 'edit', byRole: 'keeper', byName: 'keeper', orgUnit: '公司领导', createTime: new Date(), reason: '改', changes: {}, diffs: [], rev: 1 }, R7, R2)];
  as('o-boss'); r = await api.main({ action: 'listRequests', status: 'canceled' });
  if (!(r.data || []).length) { as('o-boss'); r = await api.main({ action: 'listRequests' }); }
  const q9 = (r.data || []).filter(x => x._id === 'R9')[0] || {};
  const miss9 = Object.keys(R7).filter(k => q9[k] === undefined);
  ok('f1', r.ok && q9._id === 'R9' && miss9.length === 0 && FR.ALARMS.length === 0, '★ 申请列表：autoVoid / cancelBy / cancelTime / correctCode / correctOrderId / orgUnitAt / orgUnitFrom 照常下发、不报警（原先 ENFORCE 误剥；缺 ' + (miss9.join(',') || '无') + '）');
  ok('f1b', q9.stBy === undefined && q9.stHist === undefined, '申请列表 stBy / stHist 照旧不下发（dropStRaw 先拿掉）');
  FR.ALARMS.length = 0;
  const g9 = FR.guard('request', 'boss', { reason: 'x', stBy: 'FAKE_乙', stHist: [] }, { actor: { role: 'boss', orgUnit: '公司领导' } });
  ok('f1c', g9.stBy === undefined && g9.stHist === undefined && g9.reason === 'x', '申请的 stBy / stHist 登 S：万一漏过 dropStRaw 到了闸，也拿掉不下发（照现行，不放宽）');
  FR.ALARMS.length = 0;
  const o9 = FR.guard('order', 'boss', { code: 'X', voidTime: 1, voidBy: 'FAKE_甲', voidKind: 'x' }, { actor: { role: 'boss', orgUnit: '公司领导' } });
  const p9 = FR.guard('plan', 'sales', { code: 'X', withdrawn: true });
  const c9 = FR.guard('custstock', 'keeper', { code: 'X', returnTo: 'keeper', stHist: [] });
  ok('f2', FR.ALARMS.length === 0 && o9.voidBy === 'FAKE_甲' && p9.withdrawn === true && c9.returnTo === 'keeper', 'order.voidTime / voidBy、plan.withdrawn、custstock.returnTo / stHist 已登记，不报警（ALARMS ' + FR.ALARMS.join(',') + '）');
  FR.ALARMS.length = 0;

  console.log('\ng openid / 内部记账字段不下发（10-04 审核第三条：红线，按缺陷修）');
  // 三个详情出口（qOrderDoc / qPlanDoc / qCustStockDoc）× 六个岗位：读得到这张单的，收到的单里一个也没有；读不到的是被拒（也收不到）
  const IK = { tempGrant: { to: 'FAKE_o1', from: 'FAKE_o2', fromIds: ['FAKE_o2'], toName: 'FAKE_甲' }, gapByOpenid: 'FAKE_o1', returnByOpenid: 'FAKE_o1', salesMigratedFrom: 'FAKE_o1', excByOpenid: 'FAKE_o1',
    correctedId: 'O-FAKE-9', wenxiBillHist: [{ ver: 1 }], lineTombs: [{ lineId: 'L1' }], orgUnitFrom: '公司领导', companyKeyFrom: 'FAKE_旧', keysMigratedAt: new Date() };
  const CO = 'FAKE_客户甲有限公司', G6 = ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest'];
  seed();
  S.users = [U('admin', 'admin'), U('boss', 'boss', { orgUnit: '公司领导' }), U('keeper', 'keeper'), U('sales', 'sales'), U('purchase', 'purchase'), U('guest', 'guest', { company: CO, companyKey: CO })];
  S.orders = [Object.assign({ _id: 'O7', code: 'CK-7', mode: 'out', date: '2026-09-10', orgUnit: '物资贸易总部', party: CO, customerName: CO, companyKey: CO, customerOpenid: 'o-guest', salesOpenid: 'o-sales', items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], createTime: new Date() }, IK),
    Object.assign({ _id: 'O8', code: 'RK-8', mode: 'in', date: '2026-09-10', orgUnit: '物资贸易总部', supplier: 'FAKE_供', items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], createTime: new Date() }, IK)];
  S.plans = [Object.assign({ _id: 'P7', schemeCode: 'JH-7', status: 'approved', orgUnit: '物资贸易总部', _openid: 'o-guest', customerOpenid: 'o-guest', company: CO, companyKey: CO, salesOpenid: 'o-sales', trucks: [], createTime: new Date() }, IK)];
  S.customer_stock_jobs = [Object.assign({ _id: 'C7', code: 'KC-7', direction: 'in', status: 'pending_approval', orgUnit: '物资贸易总部', _openid: 'o-guest', company: CO, companyKey: CO, rows: [], createTime: new Date() }, IK)];
  const gLeak = [], gSeen = [];
  for (const who of G6) {
    for (const [act, key, id] of [['qOrderDoc', 'order', who === 'purchase' ? 'O8' : 'O7'], ['qPlanDoc', 'plan', 'P7'], ['qCustStockDoc', 'job', 'C7']]) {
      as('o-' + who); const x = await api.main({ action: act, id });
      const d = x.ok && x.data && x.data[key];
      if (d) { gSeen.push(who + '·' + act); const lk = Object.keys(IK).filter(f => d[f] !== undefined); if (lk.length) gLeak.push(who + '·' + act + '：' + lk.join(',')); }
      else if (x.ok) gLeak.push(who + '·' + act + '：ok 却没有单');
    }
  }
  ok('g1', gSeen.length >= 12 && G6.every(w => gSeen.some(c => c.indexOf(w + '·') === 0)) && !gLeak.length, '★ 六个岗位读三个详情出口：tempGrant / gapByOpenid / returnByOpenid / salesMigratedFrom / excByOpenid 及内部记账字段一个都收不到（读到 ' + gSeen.length + ' 处' + (gLeak.length ? '；漏 ' + gLeak.join('；') : '') + '）');
  ok('g2', ['order', 'plan', 'custstock'].every(k => Object.keys(IK).every(f => FR.REG[k][f] && FR.REG[k][f].c === 'S')) && FR.REG.order.correctedBy.c === 'D' && FR.REG.order.unsealHistory.c === 'D' && FR.REG.request.orgUnitFrom.c === 'D',
    '订单 / 计划 / 客户存货三种这 11 个字段登 S；correctedBy（订正单号）、unsealHistory（人名时刻）前端在读仍 D；申请的 orgUnitFrom 不动');
  FR.ALARMS.length = 0;
  for (const k of ['order', 'plan', 'custstock']) FR.guard(k, 'boss', Object.assign({ code: 'X' }, IK), { actor: { role: 'boss', orgUnit: '公司领导' } });
  ok('g3', ['order', 'plan', 'custstock'].every(k => Object.keys(IK).every(f => FR.ALARMS.indexOf(k + '|boss|' + f + '|server_only') >= 0)), '万一哪个出口漏剥、到了闸：三种单这 11 个字段都按 S 报警（server_only）');
  FR.ALARMS.length = 0;

  console.log('\nd 源码核');
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const calls = src.split('\n').filter(l => /PII\.piiScrub\(/.test(l) && !/rawScrub/.test(l));
  const segs = []; calls.forEach(l => { l.split('PII.piiScrub(').slice(1).forEach(s => segs.push(s)); });
  const miss = segs.filter(s => !/^[^;]*?(fk: '|kind: 'custstock')/.test(s));
  ok('d1', segs.length >= 14 && miss.length === 0, '每个 piiScrub 调用处都标了出口种类（共 ' + segs.length + ' 处，未标 ' + miss.length + '）');
  console.error = oe;
  if (MUT) { process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n❌ d521 有 ' + bad + ' 处不对'); process.exit(1); }
  console.log('\n反证（子进程，内存改一刀）');
  const F = 'cloudfunctions/api/fieldreg.js';
  const muts = [
    { id: 'M5', file: F, from: "saleSettlePrice: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales'] }", to: "saleSettlePrice: { c: 'D' }", expect: ['e1', 'e2'] },
    { id: 'M6', file: F, from: "supplier: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales', 'purchase'] }", to: "supplier: { c: 'D' }", expect: ['e1'] },
    { id: 'M7', file: F, from: "INTERNAL_KEYS.push('salesOpenid');", to: "INTERNAL_KEYS.push('__off');", expect: ['e1', 'e2', 'e3b'] },
    { id: 'M8', file: F, from: "_openid: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales', 'purchase'] }", to: "_openid: { c: 'D' }", expect: ['e1'] },
    { id: 'M9', file: F, from: "var hit = costKeyIn(doc[f], 0);", to: "var hit = '';", expect: ['e5', 'e6'] },
    { id: 'M10', file: F, from: "alarm('[字段闸未标种类]', context);", to: "", expect: ['e8'] },
    { id: 'M11', file: F, from: "snap: { c: 'M' }", to: "snap: { c: 'D' }", expect: ['e4'] },
    { id: 'M12', file: F, from: "stBy: { c: 'S' }, stHist: { c: 'S' }", to: "stBy: { c: 'D' }, stHist: { c: 'D' }", expect: ['f1c'] },
    { id: 'M13', file: F, from: "autoVoid: { c: 'D' }, ", to: "", expect: ['f1'] },
    { id: 'M14', file: F, from: "salesMigratedAt: { c: 'D' }, withdrawn: { c: 'D' }", to: "salesMigratedAt: { c: 'D' }", expect: ['f2'] },
    { id: 'M15', file: F, from: "voidBy: { c: 'D' }, voidKind", to: "voidKind", expect: ['f2'] },
    { id: 'M16', file: 'cloudfunctions/api/index.js', from: "const out = FREG.stripInternal(fk, rawScrub.apply(this, arguments));", to: "const out = rawScrub.apply(this, arguments);", expect: ['g1'] },
    { id: 'M17', file: F, from: "REG[k][f] = { c: 'S' };", to: "REG[k][f] = { c: 'D' };", expect: ['g2', 'g3'] },
    { id: 'M18', file: F, from: "'salesMigratedFrom', 'excByOpenid', ", to: "'salesMigratedFrom', ", expect: ['g1', 'g2'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D521_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 180000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\S+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '\n❌ d521 反证有 ' + mbad + ' 项没红' : '\n✅ d521 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
})();
