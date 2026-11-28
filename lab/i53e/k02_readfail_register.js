// k02 X13 ①：userRecordCount 七个 count、guestsNoKey、同名公司、openidUse、coKeyHistory、新微信 pz/jz 读失败——每条注册路（新微信、重申、换公司、换岗、内部改客户、删人）都不许放行
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, PHONE } = H;
const { F } = require('./_fault');
const N = oid('newcomer');
const rgOk = r => r && r.ok && !(r.data && r.data.companyExists);
const snapU = () => J(S.users);
async function run(label, seed, ev, rules, who, expectMsg) {
  base([]); seed();
  PHONE.pk = '13900000999';
  const sp = await call(who || N, { action: 'bindPhone', code: 'pk' });
  const before = snapU();
  F.rules = rules.map(r => Object.assign({}, r));
  const r = await call(who || N, Object.assign({ action: 'register', phone: '13900000999', phoneSig: sp.data && sp.data.phoneSig, _fv: 2 }, ev));
  const fired = F.rules.length === 0 || F.rules.some(x => x.fired) || rules.some(x => x.once);
  F.rules = [];
  const same = snapU() === before;
  ok(!rgOk(r) && same && (!expectMsg || r.msg === expectMsg), label + ' → ' + (r.ok ? 'ok（放行）' + J(r.data).slice(0, 80) : r.msg) + (same ? '' : '（users 被改）'));
  return r;
}
const plansOf = (o, key, byRole) => [{ _id: 'pq', schemeCode: 'JH0Q01', status: 'completed', customerName: '甲钢铁有限公司', companyKey: key, byRole: byRole || 'guest', _openid: o, createTime: new Date() }];
(async () => {
  const CD = '暂时办不了，请稍后再试';
  const cols = ['plans', 'customer_stock_jobs', 'customer_stock_ledger', 'orders', 'requests'];
  // ① 新微信（!exist）名下有客户单据：七个 count 逐个坏
  for (const c of cols) for (const k of (c === 'plans' ? ['_openid', 'salesOpenid'] : c === 'orders' ? ['_openid', 'salesOpenid'] : [c.indexOf('customer_') === 0 ? 'customerOpenid' : '_openid'])) {
    await run('新微信·内部岗·' + c + '.' + k + ' count 坏', () => { S.plans = plansOf(N, '甲钢铁'); }, { name: '新人甲', role: 'sales', orgUnit: '贸易分公司' },
      [{ op: 'count', col: c, when: w => k in w }], null, CD);
  }
  // ② 新微信 openidUse 读坏
  await run('新微信·openidUse 读坏', () => {}, { name: '新人甲', role: 'sales', orgUnit: '贸易分公司' }, [{ op: 'get', col: 'users', when: w => JSON.stringify(w).indexOf('retiredOpenids') >= 0 || (w && w[Object.getOwnPropertySymbols(w)[0]]) }], null, null);
  // ③ 新微信 count 成功、pz / jz 读坏（名下有别家公司的计划 / 存货单）
  await run('新微信·客户·名下有乙公司计划·pz 读坏', () => { S.plans = plansOf(N, '乙钢铁'); }, { name: '新人甲', role: 'guest', company: '丙钢铁有限公司' },
    [{ op: 'get', col: 'plans', when: w => '_openid' in w }], null, null);
  await run('新微信·内部岗·名下有客户计划·pz 读坏', () => { S.plans = plansOf(N, '乙钢铁'); }, { name: '新人甲', role: 'sales', orgUnit: '贸易分公司' },
    [{ op: 'get', col: 'plans', when: w => '_openid' in w }], null, null);
  // 对照：不坏时这三条都应被 MOVE_MSG 拒
  await run('（对照）新微信·客户·名下有乙公司计划·不坏', () => { S.plans = plansOf(N, '乙钢铁'); }, { name: '新人甲', role: 'guest', company: '丙钢铁有限公司' }, [], null, null);
  await run('（对照）新微信·客户·名下有乙公司存货单·不坏', () => { S.customer_stock_jobs = [{ _id: 'j1', companyKey: '乙钢铁', company: '乙钢铁有限公司', customerOpenid: N, status: 'done' }]; }, { name: '新人甲', role: 'guest', company: '丙钢铁有限公司' }, [], null, null);
  await run('新微信·客户·名下有乙公司存货单·jz 读坏', () => { S.customer_stock_jobs = [{ _id: 'j1', companyKey: '乙钢铁', company: '乙钢铁有限公司', customerOpenid: N, status: 'done' }]; }, { name: '新人甲', role: 'guest', company: '丙钢铁有限公司' },
    [{ op: 'get', col: 'customer_stock_jobs', when: w => 'customerOpenid' in w }], null, null);
  // ④ 客户新开公司：同名 sameCo 读坏 / guestsNoKey 读坏 / coKeyHistory 里第二次 guestsNoKey 读坏（首次成功）
  const oldNoKey = () => { S.users.push({ _id: 'old', _openid: oid('oldowner'), name: '老主', role: 'guest', company: '丁钢铁有限公司', status: 'removed', companyRole: 'owner' }); };
  await run('新开公司·sameCo 读坏', oldNoKey, { name: '新人甲', role: 'guest', company: '丁钢铁有限公司' }, [{ op: 'get', col: 'users', when: w => 'companyKey' in w && 'status' in w }], null, CD);
  await run('新开公司·guestsNoKey 读坏', oldNoKey, { name: '新人甲', role: 'guest', company: '丁钢铁有限公司' }, [{ op: 'get', col: 'users', when: w => !('companyKey' in w) && JSON.stringify(w) === '{}' }], null, null);
  // guestsNoKey 的 where 是 _.and([...]) 顶层命令，桩里 this.w 是 op 对象：按「第 N 次 users 读」来坏
  for (let skip = 0; skip < 8; skip++) {
    base([]); oldNoKey(); PHONE.pk = '13900000999';
    const sp = await call(N, { action: 'bindPhone', code: 'pk' });
    const trace = []; F.rules = [{ op: 'get', col: 'users', skip: skip, once: true }];
    const Q = Object.getPrototypeOf(require('./_h').stub.database().collection('users'));
    const r = await call(N, { action: 'register', name: '新人甲', role: 'guest', company: '丁钢铁有限公司', phone: '13900000999', phoneSig: sp.data && sp.data.phoneSig, _fv: 2 });
    const fired = !F.rules.length; F.rules = [];
    ok(!rgOk(r), '新开公司（同名只有已移除、无 companyKey 的老主账号）· 第 ' + (skip + 1) + ' 次 users 读坏' + (fired ? '' : '（没走到）') + ' → ' + (r.ok ? 'ok（放行成新主账号）' : r.msg));
  }
  // ⑤ 重申（exist rejected）换公司：recCountSafe 读坏
  const rej = o => () => { S.users.push({ _id: 'rj', _openid: o || N, name: '旧客户', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'owner', status: 'removed', phone: '13900000999', phoneVerified: true }); S.plans = plansOf(N, '甲钢铁'); };
  for (const c of cols) await run('被移除客户换公司·' + c + ' count 坏', rej(), { name: '旧客户', role: 'guest', company: '戊钢铁有限公司' }, [{ op: 'count', col: c }], null, CD);
  for (const c of cols) await run('被移除客户改申请内部岗·' + c + ' count 坏', rej(), { name: '旧客户', role: 'sales', orgUnit: '贸易分公司' }, [{ op: 'count', col: c }], null, CD);
  // ⑥ 被移除内部岗换单位
  const remI = () => { S.users.push({ _id: 'ri', _openid: N, name: '前业务', role: 'sales', orgUnit: '贸易分公司', status: 'removed', phone: '13900000999', phoneVerified: true }); S.orders = [{ _id: 'ow', code: 'CK0W01', mode: 'out', salesOpenid: N, _openid: oid('keeper'), date: '2026-09-10', status: 'completed' }]; };
  for (const c of cols) await run('被移除业务经理换单位·' + c + ' count 坏', remI, { name: '前业务', role: 'sales', orgUnit: '集采分公司' }, [{ op: 'count', col: c }], null, CD);
  // ⑦ 重申同公司：sameCo / noKey 读坏
  const rejSame = () => { S.users.push({ _id: 'rj', _openid: N, name: '旧员工', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'staff', status: 'removed', phone: '13900000999', phoneVerified: true }); };
  await run('被移除员工重申同公司·sameCo 读坏', rejSame, { name: '旧员工', role: 'guest', company: '甲钢铁有限公司', join: true }, [{ op: 'get', col: 'users', when: w => 'companyKey' in w && 'status' in w }], null, CD);
  // ⑧ 内部改客户 setUserRole、删人 removeUser
  for (const c of cols) {
    base([{ _id: 'kx', _openid: oid('kx'), name: '库管丙', role: 'keeper', orgUnit: '贸易分公司', status: 'active', phone: '13900000301' }]);
    S.orders = [{ _id: 'o1', code: 'CK0K01', mode: 'out', _openid: oid('kx'), date: '2026-09-10', status: 'completed', saleSettleStatus: 'settled' }];
    const b = U('kx').role;
    F.rules = [{ op: 'count', col: c }];
    const r = await call(ADM, { action: 'setUserRole', id: 'kx', role: 'guest', company: '己钢铁有限公司' });
    F.rules = [];
    ok(!r.ok && U('kx').role === b, '内部改客户·' + c + ' count 坏 → ' + (r.ok ? 'ok（放行）' : r.msg));
    base([{ _id: 'kx', _openid: oid('kx'), name: '库管丙', role: 'keeper', orgUnit: '贸易分公司', status: 'active', phone: '13900000301' }]);
    S.orders = [{ _id: 'o1', code: 'CK0K01', mode: 'out', _openid: oid('kx'), date: '2026-09-10', status: 'completed', saleSettleStatus: 'settled' }];
    F.rules = [{ op: 'count', col: c }];
    const r2 = await call(ADM, { action: 'removeUser', id: 'kx' });
    F.rules = [];
    ok(!r2.ok && !!U('kx') && U('kx').status === 'active', '删人·' + c + ' count 坏 → ' + (r2.ok ? 'ok（' + (U('kx') ? U('kx').status : '物理删了') + '）' : r2.msg));
  }
  // ⑨ 要码 / 绑定
  for (const c of cols) {
    base([]); F.rules = [{ op: 'count', col: c }];
    const t = await call(N, { action: 'bindTicket' }); F.rules = [];
    ok(!t.ok, '要码·' + c + ' count 坏 → ' + (t.ok ? '给码' : t.msg));
  }
  base([]); F.rules = [{ op: 'get', col: 'users' }];
  const t2 = await call(N, { action: 'bindTicket' }); F.rules = [];
  ok(!t2.ok, '要码·openidUse 读坏 → ' + (t2.ok ? '给码' : t2.msg));
  H.end('k02');
})().catch(e => { console.error(e); process.exit(2); });
