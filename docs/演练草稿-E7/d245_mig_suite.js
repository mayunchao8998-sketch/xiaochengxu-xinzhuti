// d245 · E7 三个迁移函数成套（演练断言-C7E4E5批 §六 M-1～M-9；E8 §三、§四、§八之二 UNDO 三条件；设计 09-24 草稿，给代码抄进 lab/）
// 已有 d149（SalesOwner）、d206（缺集合闸）；本份把三个函数的共同规矩一起核。先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MIG = [['migrateSalesOwner0923', 'MIG-SALES'], ['migrateOrgUnit0923', 'MIG-UNIT'], ['migrateCompanyKey0923', 'MIG-COKEY']].map(([n, k]) => ({ n, k, m: load('cloudfunctions/' + n + '/index.js') }));
const A = '山西测试甲钢铁有限公司';
// 字段写全：lab 的 load() 会给没写的 phoneVerified / company / orgUnit 补默认值，不写全的话「空跑前后比」会误报变了
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true },
  role === 'guest' ? {} : { company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('s1', 'sales', { name: '王磊' }), U('g', 'guest', { company: A, companyRole: 'owner' }),   // 老客户：没 companyKey
    U('g0', 'guest', { company: '#internal', companyRole: 'owner' }),   // 归一后 # 打头：进人工清单
    U('gn', 'guest', { company: A, companyKey: null, companyRole: 'staff' })];   // companyKey 为 null（隔离返修 33）
  S.plans = [{ _id: 'P1', _openid: 'o-g', customerName: A, salesName: '王磊', status: 'pending', rows: [], trucks: [], logs: [] }];
  S.orders = [{ _id: 'O1', mode: 'out', salesName: '王磊', customerName: A, voided: false, items: [], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'cs1', customerOpenid: 'o-g', company: A, status: 'completed', rows: [], logs: [] }];
  S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.__openid = '';   // 控制台云端测试：没有 OPENID
}
const snap = () => JSON.stringify({ u: S.users, p: S.plans, o: S.orders, c: S.customer_stock_jobs });
(async () => {
  console.log('\n【d245】E7 迁移成套');
  for (const x of MIG) {
    console.log('\n' + x.n);
    seed(); let before = snap();
    let r = await x.m.main({});
    ok(r && r.ok && snap() === before, 'M-1 空跑 {}：一条都不变，回清单');
    r = await x.m.main({ key: x.k + '-GOO' });
    ok(r && snap() === before, 'M-2 口令错：不写（当空跑处理或拒都行）');
    S.__openid = 'o-a'; r = await x.m.main({ key: x.k + '-GO' }); S.__openid = '';
    ok(r && !r.ok && snap() === before, '小程序端调（带 OPENID）：拒「只能在云开发控制台运行」，不写');
    r = await x.m.main({ key: x.k + '-GO' }); const after1 = snap();
    ok(r && r.ok, 'GO 真写成功');
    r = await x.m.main({ key: x.k + '-GO' });
    ok(snap() === after1, 'M-4 真写跑两次：第二次不重复写（幂等）');
    r = await x.m.main({ key: x.k + '-UNDO' });
    ok(r && r.ok, 'M-5 UNDO 能跑（只撤本函数写的，带标记的字段）');
  }
  console.log('\nM-8 companyKey 回填账号表、null 也覆盖、# 打头进人工清单');
  seed(); const ck = MIG[2].m;
  let r = await ck.main({});
  const rep = JSON.stringify(r && r.report || {});
  ok(/u-g0|#internal/.test(rep), '空跑清单里 # 打头的账号进人工清单');
  await ck.main({ key: 'MIG-COKEY-GO' });
  const g = S.users.find(u => u._id === 'u-g'), gn = S.users.find(u => u._id === 'u-gn'), g0 = S.users.find(u => u._id === 'u-g0');
  ok(g.companyKey === A, '老客户账号回填 companyKey');
  ok(gn.companyKey === A, 'companyKey 为 null 的账号也回填（隔离返修 33）');
  ok(!g0.companyKey, '# 打头的不回填');

  console.log(bad ? '\n❌ d245 有 ' + bad + ' 处不对' : '\n✅ d245 全部通过');
  process.exit(bad ? 1 : 0);
})();
