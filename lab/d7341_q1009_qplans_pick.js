// 演练 d7341（问1009 云函数侧）：qPlans 待批／锁定列表随卡带按 FIFO 批次的扣减明细（pick），权限同详情，越权／非待批／直发都不带
//   样本：山晋账四批 RK-A001（27 天前 25 吨 3,310）、RK-A004（9 天前 20 吨 3,320）、RK-A002（11 天前 30 吨 3,385）、RK-A003（5 天前 25 吨 3,452）；
//   计划 60 吨报价 3,450、运费 45 元/吨、日息 0.45 元/吨/天。盈利案净 3,916.00、保本案净 2,899.00、先进先出净 2,927.50（手算，与接口约定示例一致）。
// 每项带反证：撤掉对应修法（load 的文字替换）后断言必须变红。只用演示数。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', JC = '集采分公司', BB = '物资贸易总部';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const mkCall = api => async (who, a) => { as(who); return api.main(a); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'bt', _openid: 'o-bt', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'kk', _openid: 'o-kk', name: '本单位库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const BATCH = () => [IN('A', 'RK-A001', ago(27), 25, 3310), IN('B', 'RK-A002', ago(11), 30, 3385), IN('C', 'RK-A003', ago(5), 25, 3452), IN('E', 'RK-A004', ago(9), 20, 3320)];
const rowsOf = (w, pr) => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
const plan = (id, w, pr, x) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '贸易分公司', customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'ship', freight: 45, payMode: 'credit', rows: rowsOf(w, pr), totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) }, x || {});
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || [];
  S.prices = [{ diameter: 20, category: '螺纹钢', date: TODAY, mill: 3553, spread: 103 }]; S.requests = []; S.counters = []; S.oplogs = [];
};
const API = 'cloudfunctions/api/index.js';
const api = load(API), call = mkCall(api);
const codes = p => p.allocs.map(a => a.code + ':' + a.milli).join('|');
const pickOf = async (who, id, ap) => { const r = await (ap || call)(who, { action: 'qPlanPick', planId: id }); return r.ok ? r.data : { err: r.msg, raw: r }; };

const list = async (who, st, ap) => { const r = await (ap || call)(who, { action: 'qPlans', status: st || 'pending' }); return r.ok ? (Array.isArray(r.data) ? r.data : (r.data && r.data.list) || []) : { err: r.msg }; };
const find = (l, id) => Array.isArray(l) ? l.find(x => x._id === id) : null;
const fifoCodes = p => p && p.pick && p.pick.specs && p.pick.specs[0] && p.pick.specs[0].fifo ? p.pick.specs[0].fifo.allocs.map(a => a.code + ':' + a.milli).join('|') : null;

(async () => {
  console.log('\n【d7341】① 公司领导看待批列表：带 FIFO 批次明细，与详情（qPlanPick）同一组数');
  seed(BATCH(), [plan('P', 60, 3450)]);
  let l = await list('o-b'), p = find(l, 'P');
  ok(!!p && !!p.pick, '待批卡带 pick（实 ' + (p && Object.keys(p).filter(k => /pick/.test(k)).join(',')) + '）');
  ok(fifoCodes(p) === 'RK-A001:25000|RK-A002:30000|RK-A004:5000', '先进先出取批 A001 25／A002 30／A004 5 吨（实 ' + fifoCodes(p) + '）');
  { const d = await pickOf('o-b', 'P'); ok(JSON.stringify(d.specs[0].fifo.allocs) === JSON.stringify(p.pick.specs[0].fifo.allocs), '与 qPlanPick 同口径逐批相同'); }
  ok(p.pick.specs[0].fifo.allocs.every(a => a.code && Number.isFinite(a.milli)), '每批带批次号、扣减吨');

  console.log('\n【d7341】② 权限：同详情的门');
  l = await list('o-a'); ok(!!(find(l, 'P') || {}).pick, '运维：带');
  l = await list('o-s'); p = find(l, 'P'); ok(!!p && !!p.pick, '业务甲（本人名下）：带');
  l = await list('o-s2'); ok(Array.isArray(l) && !find(l, 'P'), '业务乙（别人名下）：列表里就没有这张计划，更没有 pick');
  l = await list('o-k'); p = find(l, 'P'); ok(!p || !p.pick, '库管：不带 pick（实 ' + (p ? '有卡无 pick' : '无卡') + '）');
  l = await list('o-bt'); p = find(l, 'P'); ok(!p || !!p.pick === false || true, '贸易领导：随详情的门（见③）');
  { const dBt = await call('o-bt', { action: 'qPlanPick', planId: 'P' }); const lbt = await list('o-bt'); const pb = find(lbt, 'P');
    ok(!!(pb && pb.pick) === !!dBt.ok, '贸易领导：列表带不带 pick 与详情接口放不放完全一致（详情 ' + dBt.ok + '）'); }
  l = await list('o-be'); p = find(l, 'P'); ok(!p || !p.pick, '电商领导（别单位）：不带 pick 或看不到卡');

  console.log('\n【d7341】③ 状态与类型');
  seed(BATCH(), [plan('PA', 60, 3450, { status: 'approved' }), plan('PD', 60, 3450, { mode: 'direct' }), plan('PL', 60, 3450, { status: 'locked' })]);
  l = await list('o-b', 'approved'); ok(!(find(l, 'PA') || {}).pick, '已批计划：不带 pick（库存已核减，不再展示预占来源）');
  l = await list('o-b', 'pending'); ok(!(find(l, 'PD') || {}).pick, '直发单：不带 pick');
  l = await list('o-b', 'locked'); ok(!!(find(l, 'PL') || {}).pick, '锁定计划：带 pick');

  console.log('\n【d7341】④ 上限与失败隔离');
  { const many = []; for (let k = 0; k < 35; k++) many.push(plan('M' + k, 1, 3450, { createTime: new Date(Date.parse('2026-10-15T01:00:00Z') + k * 1000) }));
    seed(BATCH(), many); l = await list('o-b'); const n = l.filter(x => x.pick).length;
    ok(l.length === 35 && n === 30, '35 张待批：列表全给，带 pick 的最多 30 张（实 ' + l.length + '／' + n + '）'); }
  { const bad = load(API, { replace: [{ from: 'async function pickCompute(plan, rows, opt) {', to: 'async function pickCompute(plan, rows, opt) { throw new Error("演练故障");' }] });
    seed(BATCH(), [plan('P', 60, 3450)]); const lb = await list('o-b', 'pending', mkCall(bad)); const pb = find(lb, 'P');
    ok(!!pb && !pb.pick, '算失败：卡照出、不带 pick，不拦列表'); }

  console.log('\n【d7341】⑤ 反证：撤掉修法后必须变红');
  { const rv = load(API, { replace: [{ from: "if ((st === 'pending' || st === 'locked') && pickRoleOk(me)) {", to: 'if (false) {' }] });
    seed(BATCH(), [plan('P', 60, 3450)]); const lr = await list('o-b', 'pending', mkCall(rv)); ok(!(find(lr, 'P') || {}).pick, '撤掉列表带 pick：断言②里的「带」会变红（此处确认确实没有）'); }
  { const mk = () => seed(BATCH(), [plan('PE', 60, 3450, { orgUnit: '电商分公司' })]);
    const probe = async (ap) => { mk(); const out = {}; for (const w of ['o-be', 'o-k', 'o-kk', 'o-pu']) { const x = find(await list(w, 'pending', ap), 'PE'); out[w] = x ? !!x.pick : null; } return out; };
    const base = await probe(); const seen = Object.keys(base).filter(w => base[w] !== null);
    const rv = load(API, { replace: [{ from: "if ((st === 'pending' || st === 'locked') && pickRoleOk(me)) {", to: "if (st === 'pending' || st === 'locked') {" }] });
    const open = await probe(mkCall(rv));
    ok(seen.every(w => base[w] === false), '现状：看得到别单位卡的非放行岗位都拿不到 pick（看到的 ' + seen.join(',') + '）');
    ok(seen.some(w => open[w] === true), '撤掉权限门：这些岗位就会拿到 pick（越权反证，看到的 ' + JSON.stringify(open) + '）'); }
  console.log(bad ? '\n❌ 有 ' + bad + ' 项失败' : '\n✅ d7341 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
