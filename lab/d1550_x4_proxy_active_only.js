// d1550 · X4 代录选人只认有效在册业务经理（审核代定 10-10 第 14 行；用户令 10-04「照原文」）
// 覆盖：选人名单（运维 qSalesNames people）不含已停用/待审/被拒；出库、直发构造调用选已停用被拒；
// 历史单（先在职时代录、之后离职）显示的经理名不受影响。
// 变异：MUTX4=1 把服务端 status 条件放回「放行已停用」，本演练必须变红（末尾自 spawn 核）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const _fs = require('fs'), _rd = _fs.readFileSync;
if (process.env.MUTX4) _fs.readFileSync = function (f) {
  const t = _rd.apply(_fs, arguments);
  if (!/cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return t;
  const x = String(t), A = "role: 'sales', status: 'active' };";
  if (x.indexOf(A) < 0) throw new Error('X4 变异钩子找不到原文');
  return x.replace(A, "role: 'sales', status: _.nin(['pending', 'rejected']) };");
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const E = '电商分公司';
const IT = [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sP', _openid: 'o-sP', name: '待审业务', role: 'sales', status: 'pending', phoneVerified: true, orgUnit: E },
    { _id: 'sX', _openid: 'o-sX', name: '被拒业务', role: 'sales', status: 'rejected', phoneVerified: true, orgUnit: E },
    { _id: 'sR', _openid: 'o-sR', name: '离职业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
    { _id: 'sD', _openid: 'o-sD', name: '停用业务', role: 'sales', status: 'disabled', phoneVerified: true, orgUnit: E },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' }
  ];
  S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
}
const ord = (mode, uid, n) => Object.assign({ mode, date: '2026-09-20', party: '演练客户', salesUid: uid, items: IT }, mode === 'out' ? { truck: '测A0' + n } : { address: '演练地点' });
(async function () {
  console.log('\n【d1550】X4 代录选人只认有效在册');
  seed();
  let r = await call('o-a', { action: 'qSalesNames', people: true });
  const ids = ((r.data && r.data.people) || []).map(x => x.uid);
  ok(r.ok && ids.indexOf('sE') >= 0 && ids.indexOf('sR') >= 0, '选人名单含在职业务经理');
  ok(r.ok && ['sP', 'sX', 'sD'].every(u => ids.indexOf(u) < 0), '选人名单不含待审、被拒、已停用');
  for (const mode of ['out', 'direct']) {
    const n0 = S.orders.length;
    r = await call('o-a', { action: 'addOrder', salesUid: 'sD', order: ord(mode, 'sD', 1) });
    ok(!r.ok && S.orders.length === n0, mode + ' 选已停用（disabled）：拒');
  }
  // 历史单：先在职代录，再离职，显示不变
  r = await call('o-a', { action: 'addOrder', order: ord('out', 'sR', 2) });
  const id = r.data && (r.data.id || r.data._id);
  ok(r.ok && !!S.orders.find(x => x._id === id), '在职时代录出库：放行');
  S.users.find(u => u._id === 'sR').status = 'retired';
  const o = S.orders.find(x => x._id === id);
  ok(!!o && o.salesManager === '离职业务' && o.salesOpenid === 'o-sR', '离职后历史单仍记原经理名与归属');
  r = await call('o-a', { action: 'qOrderDoc', id });
  ok(r.ok && JSON.stringify(r.data).indexOf('离职业务') >= 0, '离职后运维读历史单：经理名照常显示');
  const n1 = S.orders.length;
  r = await call('o-a', { action: 'addOrder', order: ord('out', 'sR', 3) });
  ok(!r.ok && S.orders.length === n1, '离职后再选他代录出库：拒');
  r = await call('o-a', { action: 'addOrder', order: ord('direct', 'sR', 4) });
  ok(!r.ok && S.orders.length === n1, '离职后再选他代录直发：拒');
  if (!process.env.MUTX4) {
    const m = require('child_process').spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUTX4: '1' }), encoding: 'utf8' });
    ok(m.status !== 0, '变异 X4：服务端放回「已停用也放行」→ 本演练变红');
  }
  console.log(bad ? '\n❌ FAIL ' + bad : '\n✅ PASS');
  process.exit(bad ? 1 : 0);
})();
