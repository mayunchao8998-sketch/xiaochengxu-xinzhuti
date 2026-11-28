// d2037 · 2026-10-16 Z03 方案甲：单位改名迁移。
//   修前红：表里把「电商分公司」改名为新名、库里不迁移 → 劈池（新名下查不到旧名的寄存货、授权表里的旧名被 granted 滤掉、本单位业务经理被锁出）
//   迁移后：新名下查得到、授权人看得到；dryRun 只数不写；正式跑后各集合旧名为 0；再跑影响数 0；非 admin 被拒；周报快照不动；全停期间也能跑
//   反证：撤掉对应代码（load replace）断言立刻红，红的原因逐条打印
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
// 模拟「表里已改名」：在任何云函数加载前改 orgunits 的同一份导出（ORG_UNITS 就地改、ORG_RENAMED 登记旧→新）
const OLD = '电商分公司', NEW = '电商运营分公司', OTHER = '集采分公司';
const OU = require('../cloudfunctions/api/orgunits.js');
OU.ORG_UNITS[OU.ORG_UNITS.indexOf(OLD)] = NEW;
OU.ORG_RENAMED[OLD] = NEW;
OU.ORG_SHORT[NEW] = '电商';
OU.ORG_EVER.push(NEW); OU.ORG_BORN[NEW] = OLD;   // 改名流程要同步登记：新名因这次改名诞生（防误并闸认这个）
const { load, S, as } = require('./load');
const stub = require('./stubs/wx-server-sdk.js');
const SA = require('../cloudfunctions/api/stockagg.js');
const { specKey } = require('../cloudfunctions/api/speckey.js');
const WGAPI = require('../cloudfunctions/api/writegate.js');
const J = x => JSON.stringify(x);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', KEY = specKey(SPEC), DAY = '2026-10-07';
const balId = k => 'usb_' + crypto.createHash('sha1').update('unit_002|' + k).digest('hex').slice(0, 24);   // 固定单位 ID unit_002 算出，名字换了不变
const YM = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);   // 分发层每人每月第一次进来会写 seenYm（外壳噪声），种数据时就带上
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true, seenYm: YM }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('k', 'keeper'),
    U('s1', 'sales', { orgUnit: OLD, unitStockSubmitUnits: [OLD, OTHER], unitStockReadUnits: [OTHER, OLD] }),   // 本单位业务经理（授权表里也有旧名）
    U('s2', 'sales', { orgUnit: OTHER, unitStockReadUnits: [OLD] }),                                          // 别的单位、被授权看旧单位寄存货
    U('b1', 'boss', { orgUnit: OLD }), U('b0', 'boss', { orgUnit: '公司领导' })];
  const io = (id, mode, w, x) => Object.assign({ _id: id, code: id, mode: mode, date: DAY, voided: false, totalWeight: w, items: [{ spec: SPEC, weight: w, pieces: 0 }], orgUnit: OLD, stockOwner: OLD }, x || {});
  S.orders = [io('hin', 'in', 20), io('hout', 'out', 6), io('own', 'in', 5, { orgUnit: '', stockOwner: '' })];   // 两张寄存单、一张自营
  S.plans = [{ _id: 'pl1', schemeCode: 'JH-1', status: 'locked', mode: 'out', stockOwner: OLD, orgUnit: OLD, salesOpenid: 'o-s1', rows: [] },
    { _id: 'pl2', schemeCode: 'JH-2', status: 'pending', mode: 'out', stockOwner: '', orgUnit: OLD, salesOpenid: 'o-s1', rows: [] }];
  S.requests = [{ _id: 'rq1', kind: 'profile', orgUnit: OLD, status: 'pending' }];
  S.unit_stock_bal = [{ _id: balId(KEY), unit: OLD, unitId: 'unit_002', specKey: KEY, spec: SPEC, bookPieces: 0, book: 14, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [] }];
  S.unit_stock_jobs = [{ _id: 'usj_1', code: 'DW-CK-1', unit: OLD, orgUnit: OLD, unitId: 'unit_002', direction: 'out', status: 'completed', rows: [] }];
  S.unit_stock_ledger = [{ _id: 'usl_1', kind: 'opening', unit: OLD, unitId: 'unit_002', specKey: KEY, spec: SPEC }];
  S.unit_stock_fixes = [{ _id: 'usf_1', type: 'opening', unit: OLD, unitId: 'unit_002', status: 'approved' }];
  S.unit_stock_diffs = [{ _id: 'usd_1', kind: '现场异常', unit: OLD, unitId: 'unit_002', status: 'open' }];
  const AIOLD = { recipientScope: 'unit:' + OLD, recipientOrgUnit: OLD };
  S.ai_trade_tasks = [Object.assign({ _id: 'at1', userId: 'u-b1', state: 'open' }, AIOLD), { _id: 'at2', userId: 'u-b0', state: 'open', recipientScope: 'role:boss', recipientOrgUnit: '公司领导' }];
  S.ai_trade_outbox = [Object.assign({ _id: 'ao1', kind: 'notify', state: 'pending' }, AIOLD)];
  S.ai_trade_results = [Object.assign({ _id: 'ar1', taskId: 'at1' }, AIOLD)];
  S.ai_trade_feedback = [{ _id: 'af1', taskId: 'at1', note: '当时在 ' + OLD, recipientOrgUnit: OLD }];   // 历史记录：不迁
  S.ai_trade_audit = [{ _id: 'aa1', action: 'x', orgUnit: OLD }];
  S.ai_trade_cases = [{ _id: 'ac1', scopeKey: 'role:boss' }];
  S.weekly_report_snap = [{ _id: 'wk1', scopeKey: 'unit:' + OLD, orgUnit: OLD, snapshotStatus: 'sealed' }];
  S.counters = []; S.oplogs = []; S.prices = []; S.switches = [];
}
const count = (coll, f, v) => (S[coll] || []).filter(x => x[f] === v).length;
const arrCount = v => S.users.reduce((n, u) => n + ['unitStockSubmitUnits', 'unitStockReadUnits'].filter(f => (u[f] || []).includes(v)).length, 0);
const oldLeft = () => ({
  orders: count('orders', 'stockOwner', OLD) + count('orders', 'orgUnit', OLD), plans: count('plans', 'stockOwner', OLD) + count('plans', 'orgUnit', OLD),
  requests: count('requests', 'orgUnit', OLD), users: count('users', 'orgUnit', OLD), arrays: arrCount(OLD),
  jobs: count('unit_stock_jobs', 'unit', OLD) + count('unit_stock_jobs', 'orgUnit', OLD), ledger: count('unit_stock_ledger', 'unit', OLD),
  bal: count('unit_stock_bal', 'unit', OLD), fixes: count('unit_stock_fixes', 'unit', OLD), diffs: count('unit_stock_diffs', 'unit', OLD),
  aiTasks: count('ai_trade_tasks', 'recipientOrgUnit', OLD) + count('ai_trade_tasks', 'recipientScope', 'unit:' + OLD),
  aiOutbox: count('ai_trade_outbox', 'recipientOrgUnit', OLD) + count('ai_trade_outbox', 'recipientScope', 'unit:' + OLD),
  aiResults: count('ai_trade_results', 'recipientOrgUnit', OLD) + count('ai_trade_results', 'recipientScope', 'unit:' + OLD) });
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const stk = async owner => { const l = await SA.stockBySpec(stub.database(), DAY, owner); return l.map(x => x._id + ':' + (x.inW - x.outW)); };
// usage_active／usage_week 是 N03 使用记录（每次调用都记次数，不是业务数据），不算「库动了」
const snapAll = () => J(Object.keys(S).filter(k => !/^__/.test(k) && !/^usage_/.test(k)).sort().map(k => [k, S[k]]));

// 跑一整套；opts.replace 用来做反证（把对应代码撤掉）。返回每条检查的真假
async function scenario(opts) {
  const api = load('cloudfunctions/api/index.js', opts || {});
  const R = {};
  seed();
  // ── 修前红：表里已改名、库没迁移 ──
  R.splitNewEmpty = J(await stk(NEW)) === '[]';                       // 新名下查不到旧名的寄存货
  R.splitOldStillThere = J(await stk(OLD)) === J([SPEC + ':14']);       // 货还挂在旧名下（对不上任何有效单位）
  as('o-s1'); let r = await api.main({ action: 'qUnitStockBal' });
  R.splitOwnerLocked = r.ok === false;                                  // 本单位业务经理 orgUnit 是旧名 → 被锁出
  as('o-s2'); r = await api.main({ action: 'qUnitStockBal', unit: NEW, spec: SPEC });
  R.splitGrantedDropped = r.ok === false;                               // 授权表只有旧名 → granted() 滤掉，看不到
  // ── 试跑：只数不写 ──
  const before = snapAll();
  as('o-a'); r = await api.main({ action: 'migrateOrgRename' });
  R.dryOk = r.ok && r.data.dryRun === true && r.data.found > 0 && r.data.updated === 0;
  R.dryNoWrite = snapAll() === before;
  R.dryFound = r.ok ? r.data.found : -1;
  const dryFound = R.dryFound;
  as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: true });
  R.dryExplicit = r.ok && r.data.updated === 0 && snapAll() === before;
  // ── 非 admin 被拒、库不动 ──
  R.nonAdminDenied = true;
  for (const o of ['o-k', 'o-s1', 'o-b1', 'o-b0']) { as(o); r = await api.main({ action: 'migrateOrgRename', dryRun: false }); if (r.ok || snapAll() !== before) R.nonAdminDenied = false; }
  // ── 全停期间也能跑（改名流程＝先停写入再迁移）──先试跑一次（不写）确认全停下也放行
  S.switches = [{ _id: 'entry', paused: true }];
  as('o-a'); r = await api.main({ action: 'migrateOrgRename' });
  R.runsWhilePaused = r.ok && r.data.found === dryFound;
  // ── 正式跑 ──
  as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: false });
  R.realOk = r.ok && r.data.dryRun === false && r.data.updated === dryFound && r.data.more === false;
  R.realUpdated = r.ok ? r.data.updated : -1;
  S.switches = [];
  R.oldLeft = oldLeft();
  R.oldZero = sum(R.oldLeft) === 0;
  R.snapUntouched = J(S.weekly_report_snap) === J([{ _id: 'wk1', scopeKey: 'unit:' + OLD, orgUnit: OLD, snapshotStatus: 'sealed' }]);
  R.selfNotTouched = S.orders.find(o => o._id === 'own').stockOwner === '' && S.users.find(u => u._id === 'u-s2').orgUnit === OTHER && S.users.find(u => u._id === 'u-b0').orgUnit === '公司领导';
  R.arrayShape = J(S.users.find(u => u._id === 'u-s1').unitStockSubmitUnits) === J([NEW, OTHER]) && J(S.users.find(u => u._id === 'u-s1').unitStockReadUnits) === J([OTHER, NEW]) && J(S.users.find(u => u._id === 'u-s2').unitStockReadUnits) === J([NEW]);
  R.aiMigrated = S.ai_trade_tasks[0].recipientScope === 'unit:' + NEW && S.ai_trade_tasks[0].recipientOrgUnit === NEW && S.ai_trade_outbox[0].recipientOrgUnit === NEW && S.ai_trade_outbox[0].recipientScope === 'unit:' + NEW && S.ai_trade_results[0].recipientScope === 'unit:' + NEW && S.ai_trade_results[0].recipientOrgUnit === NEW;
  R.aiOthersKept = J(S.ai_trade_tasks[1]) === J({ _id: 'at2', userId: 'u-b0', state: 'open', recipientScope: 'role:boss', recipientOrgUnit: '公司领导' });
  R.aiHistoryUntouched = J(S.ai_trade_feedback) === J([{ _id: 'af1', taskId: 'at1', note: '当时在 ' + OLD, recipientOrgUnit: OLD }]) && J(S.ai_trade_audit) === J([{ _id: 'aa1', action: 'x', orgUnit: OLD }]) && J(S.ai_trade_cases) === J([{ _id: 'ac1', scopeKey: 'role:boss' }]);
  R.oplogged = S.oplogs.some(l => /单位改名迁移/.test(String(l.act || l.action || l.type || '') + String(l.note || '')) );
  // ── 迁移后：不再劈池 ──
  R.nowNewFound = J(await stk(NEW)) === J([SPEC + ':14']) && J(await stk(OLD)) === '[]';
  as('o-s1'); r = await api.main({ action: 'qUnitStockBal', unit: NEW, spec: SPEC });
  R.ownerSeesBal = r.ok && r.data && r.data.book === 14;                // bal 的 _id 由固定单位 ID 算，名字换了仍是同一份账
  as('o-s2'); r = await api.main({ action: 'qUnitStockBal', unit: NEW, spec: SPEC });
  R.grantedSeesBal = r.ok && r.data && r.data.book === 14;
  // ── 再跑一遍：影响数 0 ──
  const after1 = snapAll();
  as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: false });
  R.secondZero = r.ok && r.data.found === 0 && r.data.updated === 0 && snapAll() === after1;
  return R;
}

(async () => {
  console.log('\n【d2037】单位改名：修前劈池、迁移后合一');
  const R = await scenario();
  console.log('  试跑数到 ' + R.dryFound + ' 处，正式改了 ' + R.realUpdated + ' 处；迁移后旧名剩余 ' + J(R.oldLeft));
  ok(R.splitNewEmpty && R.splitOldStillThere, '1 修前：表里改了名没迁移 → 新名下 stockBySpec 查不到、货还挂在旧名下（劈池）');
  ok(R.splitOwnerLocked, '2 修前：本单位业务经理 orgUnit 还是旧名 → 被锁出（qUnitStockBal 拒）');
  ok(R.splitGrantedDropped, '3 修前：别的单位被授权的人，授权表里只有旧名 → granted() 滤掉，看不到新名账');
  ok(R.dryOk && R.dryNoWrite && R.dryExplicit, '4 dryRun（默认＝true、显式 true）：只数不写，库一字不动');
  ok(R.nonAdminDenied, '5 非 admin（库管、业务经理、分公司领导、公司领导）调用被拒，库不动');
  ok(R.runsWhilePaused, '6 全停写（switches entry.paused）期间，运维迁移动作照常放行（改名流程＝先停写入再迁移）');
  ok(R.realOk, '7 dryRun:false 正式跑：改了试跑数到的全部处数');
  ok(R.oldZero, '8 正式跑后：orders / plans / requests / users(orgUnit 与两个授权数组) / unit_stock 五个集合 旧名全为 0');
  ok(R.arrayShape, '9 授权数组：旧名原位换新名、保序；没有旧名的人不动');
  ok(R.snapUntouched, '10 weekly_report_snap 不改写（仍是旧名）');
  ok(R.selfNotTouched, '11 自营单、别的单位的人、公司领导 不动');
  ok(R.nowNewFound, '12 迁移后：新名下 stockBySpec 查得到寄存货 14 吨，旧名下为空');
  ok(R.ownerSeesBal && R.grantedSeesBal, '13 迁移后：本单位业务经理、被授权人都能读到同一份单位寄存货账（bal 文档 _id 没变）');
  ok(R.secondZero, '14 再跑一遍：找到 0、改了 0，库不变（可重复跑）');
  ok(R.aiMigrated && R.aiOthersKept, '15b 智能体现状类（ai_trade_tasks／outbox／results）：recipientOrgUnit 与 recipientScope 的 unit:<旧名> 都换成新名；公司领导那条任务不动');
  ok(R.aiHistoryUntouched, '15c 智能体历史/日志类（feedback、audit、cases）不改写，仍是旧名');
  ok(R.oplogged, '15 正式跑留了一条「单位改名迁移」运维日志（oplogs）');

  // ── 反证：撤掉对应代码，对应断言必红 ──
  console.log('\n【d2037 反证】');
  const rp = (from, to) => ({ replace: [{ from: from, to: to }] });
  const GATE = "if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);\n  const write = !!(e";
  const cases = [
    ['撤掉 admin 闸', rp(GATE, "if (false) return fail(NOPE_MSG);\n  const write = !!(e"), R2 => !R2.nonAdminDenied],
    ['dryRun 默认改成写', rp("e.dryRun === false);   // 只有明确", "e.dryRun !== true);   // 只有明确"), R2 => !(R2.dryOk && R2.dryNoWrite)],
    ['撤掉写入（update 改成不改）', rp("update({ data: { [f]: nv } })", "update({ data: { [f]: ov } })"), R2 => !R2.oldZero],
    ['不迁移授权数组', rp("arrays: ['unitStockSubmitUnits', 'unitStockReadUnits'] }", "arrays: [] }"), R2 => !R2.oldZero || !R2.grantedSeesBal],
    ['orders 不迁移 stockOwner', rp("{ coll: ORDERS, scalars: ['stockOwner', 'orgUnit'] }", "{ coll: ORDERS, scalars: ['orgUnit'] }"), R2 => !R2.nowNewFound],
    ['plans 不迁移', rp("{ coll: PLANS, scalars: ['stockOwner', 'orgUnit'] },", ""), R2 => !R2.oldZero],
    ['users 不迁移 orgUnit', rp("{ coll: USERS, scalars: ['orgUnit'], arrays", "{ coll: USERS, scalars: [], arrays"), R2 => !R2.oldZero || !R2.ownerSeesBal],
    ['单位寄存货账不迁移', rp("{ coll: 'unit_stock_bal', scalars: ['unit'] },", ""), R2 => !R2.oldZero],
    ['误把周报快照也改写', rp("{ coll: 'unit_stock_diffs', scalars: ['unit'] },\n", "{ coll: 'unit_stock_diffs', scalars: ['unit'] },\n  { coll: 'weekly_report_snap', scalars: ['orgUnit'] },\n"), R2 => !R2.snapUntouched],
    ['智能体任务不迁移（撤掉 ai_trade_tasks 一行）', rp("  { coll: 'ai_trade_tasks', scalars: ['recipientOrgUnit'], prefixed: [{ f: 'recipientScope', pre: 'unit:' }] },\n", ""), R2 => !R2.aiMigrated],
    ['智能体任务只换 recipientOrgUnit、不换 unit: 范围（撤掉 prefixed）', rp("{ coll: 'ai_trade_tasks', scalars: ['recipientOrgUnit'], prefixed: [{ f: 'recipientScope', pre: 'unit:' }] }", "{ coll: 'ai_trade_tasks', scalars: ['recipientOrgUnit'] }"), R2 => !R2.aiMigrated],
    ['发件箱不迁移', rp("  { coll: 'ai_trade_outbox', scalars: ['recipientOrgUnit'], prefixed: [{ f: 'recipientScope', pre: 'unit:' }] },\n", ""), R2 => !R2.aiMigrated],
    ['结果不迁移', rp(",\n  { coll: 'ai_trade_results', scalars: ['recipientOrgUnit'], prefixed: [{ f: 'recipientScope', pre: 'unit:' }] }", ""), R2 => !R2.aiMigrated],
    ['误把智能体反馈/审计历史也改写', rp("  { coll: 'ai_trade_results',", "  { coll: 'ai_trade_feedback', scalars: ['recipientOrgUnit'] },\n  { coll: 'ai_trade_audit', scalars: ['orgUnit'] },\n  { coll: 'ai_trade_results',"), R2 => !R2.aiHistoryUntouched],
    ['不留运维日志', rp("await oplog(me, '单位改名迁移'", "await Promise.resolve(me, '单位改名迁移'"), R2 => !R2.oplogged]
  ];
  for (const [name, o, redWhen] of cases) {
    let R2; try { R2 = await scenario(o); } catch (e) { R2 = null; console.log('    （' + name + ' 跑崩：' + String(e && e.message).slice(0, 80) + '）'); }
    ok(R2 && redWhen(R2), '反证 ' + name + ' → 对应断言变红（' + (R2 ? 'aiMigrated=' + R2.aiMigrated + ' aiHist=' + R2.aiHistoryUntouched + ' oldZero=' + R2.oldZero + ' nonAdminDenied=' + R2.nonAdminDenied + ' dryNoWrite=' + R2.dryNoWrite + ' snapUntouched=' + R2.snapUntouched + ' nowNewFound=' + R2.nowNewFound + ' ownerSeesBal=' + R2.ownerSeesBal + ' grantedSeesBal=' + R2.grantedSeesBal + ' oplogged=' + R2.oplogged : '崩') + '）');
  }
  // 全停下能跑：把动作归回「库存」类（会被全停拦）→ 第 6 条变红
  WGAPI.TABLE.api.migrateOrgRename = 'stock';
  { const R2 = await scenario(); ok(!R2.runsWhilePaused, '反证 动作归「库存」类 → 全停期间被拦，第 6 条变红（runsWhilePaused=' + R2.runsWhilePaused + '）'); }
  WGAPI.TABLE.api.migrateOrgRename = 'safe';
  // bal 的 _id：撤掉 unitstock 里新名沿用旧名 ID 的那段 → 新名算出的 _id 变了，账找不到
  const U0 = load('cloudfunctions/api/unitstock.js');
  const U1 = load('cloudfunctions/api/unitstock.js', { replace: [{ from: 'if (d[k] && !d[r[k]]) { d[r[k]] = d[k]; moved = true; }', to: '' }] });
  ok(U0.balId(NEW, KEY) === balId(KEY) && U0.US_UNIT_DICT[NEW] === 'unit_002', '16 新名沿用旧名固定单位 ID：balId(新名) 与旧名时代算出的 _id 逐字相同');
  ok(U1.balId(NEW, KEY) !== balId(KEY), '反证 撤掉沿用旧名 ID 的那段 → balId(新名) 变了，旧账找不到');
  // ── 分页与分批：超过一页（1000）也读全；limit 小于总数时回 more:true，重复跑到 0 ──
  {
    const api = load('cloudfunctions/api/index.js'); seed();
    for (let i = 0; i < 2300; i++) S.orders.push({ _id: 'bulk' + String(i).padStart(5, '0'), code: 'B' + i, mode: 'in', date: DAY, items: [], stockOwner: OLD, orgUnit: '' });
    as('o-a'); let r = await api.main({ action: 'migrateOrgRename' });
    ok(r.ok && r.data.found === 25 + 2300 && r.data.rows.some(x => x.coll === 'orders' && x.field === 'stockOwner' && x.found === 2302), '17 试跑跨页（2302 条 stockOwner 旧名，三页）一条不漏（found=' + (r.ok && r.data.found) + '）');
    as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: false, limit: 1000 });
    ok(r.ok && r.data.more === true && r.data.updated === 1000, '18 limit=1000：只写 1000 条，回 more:true（updated=' + (r.ok && r.data.updated) + '）');
    let rounds = 1, last = r;
    while (last.ok && last.data.more && rounds < 10) { as('o-a'); last = await api.main({ action: 'migrateOrgRename', dryRun: false, limit: 1000 }); rounds++; }
    ok(last.ok && !last.data.more && S.orders.filter(o => o.stockOwner === OLD).length === 0 && rounds === 3, '19 重复跑 ' + rounds + ' 次后旧名清零、不再 more');
    as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: false });
    ok(r.ok && r.data.found === 0 && r.data.updated === 0, '20 之后再跑：0');
  }

  // ── 防误并 / FULL_UNITS 闸 / 中途出错留痕 ──
  console.log('\n【d2037 防误并与留痕】');
  const guard = async (o, label, mut, re, expectOk) => {
    const api = load('cloudfunctions/api/index.js', o || {});
    seed(); const undo = mut();
    try {
      const biz = () => J(Object.keys(S).filter(k => !/^__|^users$|^oplogs$|^counters$|^switches$/.test(k)).sort().map(k => [k, S[k]])); const before = biz(); const logs0 = S.oplogs.length; const out = [];
      for (const dry of [undefined, false]) { as('o-a'); const r = await api.main(dry === undefined ? { action: 'migrateOrgRename' } : { action: 'migrateOrgRename', dryRun: false }); out.push(r); }
      if (expectOk) return { ok: out.every(r => r.ok), msg: '', same: true };
      return { ok: out.every(r => r.ok === false && re.test(String(r.msg || r.message || r.error || ''))), same: biz() === before && S.oplogs.length === logs0, msg: String(out[0].msg || out[0].message || '') };
    } finally { undo(); }
  };
  const R_ = OU.ORG_RENAMED, FU = OU.FULL_UNITS;
  const mutMerge = () => { R_[OLD] = OTHER; return () => { R_[OLD] = NEW; }; };
  const mutDup = () => { R_['旧乙'] = NEW; return () => { delete R_['旧乙']; }; };
  const mutFullOld = () => { const i = OU.ORG_UNITS.indexOf('贸易分公司'); OU.ORG_UNITS.splice(i, 1); delete R_[OLD]; R_['贸易分公司'] = NEW; return () => { OU.ORG_UNITS.splice(i, 0, '贸易分公司'); delete R_['贸易分公司']; R_[OLD] = NEW; }; };
  const mutFullNew = () => { R_['旧丙'] = '公司领导'; OU.ORG_BORN['公司领导'] = '旧丙'; return () => { delete R_['旧丙']; delete OU.ORG_BORN['公司领导']; }; };
  const MID = OLD + '乙';
  const mutChain = () => { R_[OLD] = MID; R_[MID] = NEW; OU.ORG_EVER.push(MID); OU.ORG_BORN[MID] = OLD; OU.ORG_BORN[NEW] = MID; return () => { R_[OLD] = NEW; delete R_[MID]; OU.ORG_EVER.pop(); delete OU.ORG_BORN[MID]; OU.ORG_BORN[NEW] = OLD; }; };
  let g;
  g = await guard(null, 'merge', mutMerge, /不是因改名诞生/); ok(g.ok && g.same, '21 误并：新名是原本就在用的单位（「' + OLD + '」→「' + OTHER + '」）→ 动作拒绝、库一字不动（试跑与正式跑都拒）');
  g = await guard(null, 'dup', mutDup, /同一个最终新名/); ok(g.ok && g.same, '22 误并：两个旧名改成同一个最终新名 → 拒绝、库不动');
  g = await guard(null, 'fullOld', mutFullOld, /FULL_UNITS/); ok(g.ok && g.same, '23 FULL_UNITS 里的「贸易分公司」被当旧名改 → 拒绝、库不动');
  g = await guard(null, 'fullNew', mutFullNew, /FULL_UNITS/); ok(g.ok && g.same, '24 FULL_UNITS 里的「公司领导」被当新名 → 拒绝、库不动');
  g = await guard(null, 'chain', mutChain, null, true); ok(g.ok, '25 链式改名 A→B→C（B、C 各自诞生于上一步）→ 照常放行（试跑与正式跑都成功）');
  { // 反证：撤掉对应校验行，反例变成「放行」
    const cut = (from) => rp(from, '');
    const gm = await guard({ replace: [{ from: "ever.indexOf(raw[o]) < 0 || !Object.prototype.hasOwnProperty.call(born, raw[o])", to: 'false' }] }, 'merge', mutMerge, null, true);
    ok(gm.ok, '反证 撤掉「新名必须因改名诞生」校验 → 误并反例被放行（闸失效，演练判红）');
    const gd = await guard({ replace: [{ from: 'if (seen[map[o]]) return fail(', to: 'if (false) return fail(' }] }, 'dup', mutDup, null, true);
    ok(gd.ok, '反证 撤掉「最终新名两两不同」校验 → 并池反例被放行');
    const FULLCHK = "if (full.indexOf(o) >= 0 || full.indexOf(raw[o]) >= 0 || full.indexOf(map[o]) >= 0) return fail(";
    const g1 = await guard({ replace: [{ from: FULLCHK, to: 'if (false) return fail(' }] }, 'fullOld', mutFullOld, null, true);
    const g2 = await guard({ replace: [{ from: FULLCHK, to: 'if (false) return fail(' }] }, 'fullNew', mutFullNew, null, true);
    ok(g1.ok && g2.ok, '反证 撤掉 FULL_UNITS 校验 → 当旧名、当新名的反例都被放行');
    const gc = await guard({ replace: [{ from: "if (Object.keys(raw).some(function (k) { return raw[k] === o; })) continue;", to: '' }] }, 'chain', mutChain, /同一个最终新名/, false);
    ok(gc.ok, '反证 撤掉「链式只数链头」那行 → 链式改名被误拒（说明这行是链式放行的依据）');
  }
  { // 中途抛错：已改的部分要留痕（集合.字段、旧→新、处数）加错误码；再跑能接着完成
    const api = load('cloudfunctions/api/index.js'); seed();
    S.__updThrowOn = { plans: 'boom' };
    as('o-a'); let r = await api.main({ action: 'migrateOrgRename', dryRun: false });
    delete S.__updThrowOn;
    const lg = S.oplogs.filter(l => /中途出错/.test(J(l)));
    const ordersDone = S.orders.filter(o => o.stockOwner === OLD || o.orgUnit === OLD).length === 0;
    ok(r.ok === false && ordersDone && S.plans.some(p => p.orgUnit === OLD) && lg.length === 1 && /orders\.stockOwner/.test(J(lg[0])) && /501001/.test(J(lg[0])) && new RegExp(OLD + ' → ' + NEW).test(J(lg[0])),
      '26 迁移中途抛错：已改的 orders 留了一条「中途出错」运维日志（集合.字段、旧→新、处数、错误码），错误照常回给调用方');
    as('o-a'); r = await api.main({ action: 'migrateOrgRename', dryRun: false });
    ok(r.ok && sum(oldLeft()) === 0, '27 修好后再跑一次：接着完成，旧名清零');
    const api2 = load('cloudfunctions/api/index.js', { replace: [{ from: "await oplog(me, '单位改名迁移（中途出错）'", to: "await Promise.resolve(me, '单位改名迁移（中途出错）'" }] }); seed();
    S.__updThrowOn = { plans: 'boom' }; as('o-a'); await api2.main({ action: 'migrateOrgRename', dryRun: false }); delete S.__updThrowOn;
    ok(S.orders.filter(o => o.stockOwner === NEW).length > 0 && !S.oplogs.some(l => /中途出错/.test(J(l))), '反证 撤掉中途留痕那行 → 订单已改成新名却没有任何日志（演练判红）');
  }
  console.log(bad ? '\n❌ d2037 有 ' + bad + ' 条没过' : '\n✅ d2037 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
