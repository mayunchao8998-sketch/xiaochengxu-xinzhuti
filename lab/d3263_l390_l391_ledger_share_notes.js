// d3263 · 2026-10-19 问088 L390 出账稿版本分享、L391 批注线程交给 AI（ai/p088ef.js，index.js 末尾独立块合并）
// 样本：g56_fixture 封存 10-05～10-11 一期，第 1 版（10-12 09:00 封存）＋第 2 版（10-13 17:40 重封）；上期 09-28～10-04。
//   亏损单 O1：Φ25 10 吨售 8,500，毛利 −500 元 → 售价 850.00、差额 −50.00、成本层 900.00（元/吨）。
//   1 版本列表：按版本倒序，最新一版带「最新」，封存时间 MM-DD HH:mm
//   2 分享：指定第 1 版 → 打开得第 1 版；「始终分享最新」→ 打开得第 2 版；不存在的版本拒
//   3 批注：写一条亏损单批注 → 线程里有名字、首字头像、时间；交给 AI → 三格每吨数逐分对上；再交不重算
//   4 认不出单号的批注交给 AI 不给数；跌价块批注同样不给数
//   5 越权：分公司领导、业务经理、库管、物采、客户、库岗一律拒、返回无数；公司领导（含贸易分公司）和运维放行
//   6 只读不改账：调用前后订单、快照不变；写入只进 ai_memory，且带 userId
//   7 反证：去掉分公司领导拒、差额符号反、分享不认版本、批注不认单号 —— 各自必须变红
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const clone = x => JSON.parse(JSON.stringify(x));
const ords = () => { const o = F.orders(); o.forEach(x => { if (x._id === 'O1') { x.customerName = '演练客户'; x.salesManager = '业务甲'; } }); return o; };
const prevDoc = () => { const d = F.sealed({ orders: ords() });
  d._id = 'role:boss|2026-09-28|2026-10-04|1'; d.period = Object.assign({}, d.period, { current: ['2026-09-28', '2026-10-04'], compare: ['2026-09-21', '2026-09-27'] });
  d.risk.lossOrders = []; return d; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 只看自营账（审核已裁），本夹具表达「贸易分公司领导＝公司领导」，加 bookAll:true
    { _id: 'u-bT', _openid: 'o-bT', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '库岗', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const v1 = F.sealed({ orders: ords() });
  const v2 = clone(v1); v2._id = 'role:boss|2026-10-05|2026-10-11|2'; v2.revision = 2; v2.resealedAt = Date.parse('2026-10-13T09:40:00Z');
  S.weekly_report_snap = [v1, v2, prevDoc()]; S.orders = ords(); S.plans = F.plans(); S.ai_memory = [];
}
const call = async (ai, o, action, ext) => { as(o); return ai.main(Object.assign({ action }, ext || {})); };

async function suite(ai, quiet) {
  let f = 0;
  const ok = (c, m) => { if (!quiet) { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; } if (!c) f++; };
  seed();
  const before = JSON.stringify([S.orders, S.weekly_report_snap]);
  // 1 版本列表
  const v = await call(ai, 'o-b', 'ldVersions');
  const L = (v && v.ok && v.data.list) || [];
  ok(v.ok && L.length === 2 && L[0].rev === 2 && L[0].latest === true && L[1].rev === 1 && L[1].latest === false, '1 版本倒序 2、1，最新一版带最新标');
  ok(L[0] && L[0].at === '10-13 17:40 封存' && L[1] && L[1].at === '10-12 09:00 封存', '1 封存时间 MM-DD HH:mm（重封取重封时刻）');
  // 2 分享
  const s1 = await call(ai, 'o-b', 'ldShare', { rev: 1 });
  const o1 = s1.ok ? await call(ai, 'o-bT', 'ldOpen', { sid: s1.data.sid }) : {};
  ok(o1.ok && o1.data.revision === 1 && o1.data.shared && o1.data.shared.rev === 1 && o1.data.status === 'ok', '2 指定第 1 版分享，贸易分公司领导打开得第 1 版');
  const sL = await call(ai, 'o-b', 'ldShare', { latest: true });
  const oL = sL.ok ? await call(ai, 'o-a', 'ldOpen', { sid: sL.data.sid }) : {};
  ok(oL.ok && oL.data.revision === 2 && oL.data.shared.latest === true, '2 始终分享最新，运维打开得第 2 版');
  const s9 = await call(ai, 'o-b', 'ldShare', { rev: 9 });
  ok(!s9.ok, '2 不存在的版本拒');
  const oX = await call(ai, 'o-b', 'ldOpen', { sid: 'nope' });
  ok(!oX.ok, '2 不存在的分享拒');
  // 3 批注
  const a1 = await call(ai, 'o-b', 'ldNoteAdd', { block: 'loss', text: 'O1 为什么亏' });
  const ns = await call(ai, 'o-b', 'ldNotes');
  const t = (ns.ok && ns.data.loss) || [];
  ok(a1.ok && t.length === 1 && t[0].name === '马超' && t[0].av === '马' && /^\d\d-\d\d \d\d:\d\d$/.test(t[0].at) && t[0].toAi === false, '3 亏损单线程一条，名字、首字头像、时间');
  const g1 = a1.ok ? await call(ai, 'o-a', 'ldNoteToAi', { id: a1.data.id }) : {};
  const ai1 = g1.ok && g1.data.ai;
  ok(ai1 && ai1.code === 'O1' && ai1.sale === '850.00' && ai1.cost === '900.00' && ai1.diff === '-50.00', '3 交给 AI：售价 850.00、成本层 900.00、差额 -50.00（元/吨）');
  const g2 = a1.ok ? await call(ai, 'o-b', 'ldNoteToAi', { id: a1.data.id }) : {};
  ok(g2.ok && g2.data.again === true && g2.data.ai && g2.data.ai.diff === '-50.00', '3 再交不重算');
  const ns2 = await call(ai, 'o-b', 'ldNotes');
  ok(ns2.ok && ns2.data.loss[0].toAi === true && ns2.data.loss[0].ai && ns2.data.loss[0].ai.sale === '850.00', '3 线程里显示已交给 AI 和回应');
  // 4 认不出单号
  const a2 = await call(ai, 'o-b', 'ldNoteAdd', { block: 'loss', text: '这周亏得多' });
  const g3 = a2.ok ? await call(ai, 'o-b', 'ldNoteToAi', { id: a2.data.id }) : {};
  ok(g3.ok && g3.data.ai && !g3.data.ai.sale && !g3.data.ai.diff, '4 认不出单号不给数');
  const a3 = await call(ai, 'o-b', 'ldNoteAdd', { block: 'drop', text: 'O1 跌价' });
  const g4 = a3.ok ? await call(ai, 'o-b', 'ldNoteToAi', { id: a3.data.id }) : {};
  ok(g4.ok && g4.data.ai && !g4.data.ai.sale, '4 跌价块批注不给每吨数');
  const ns3 = await call(ai, 'o-b', 'ldNotes');
  ok(ns3.ok && ns3.data.loss.length === 2 && ns3.data.drop.length === 1, '4 各块条数：亏损单 2、跌价 1');
  const bad1 = await call(ai, 'o-b', 'ldNoteAdd', { block: 'cash', text: 'x' });
  const bad2 = await call(ai, 'o-b', 'ldNoteAdd', { block: 'loss', text: '   ' });
  ok(!bad1.ok && !bad2.ok, '4 批注位置不对、空批注拒');
  // 5 越权
  const acts = [['ldVersions', {}], ['ldShare', { rev: 1 }], ['ldOpen', { sid: s1.ok ? s1.data.sid : 'x' }], ['ldNotes', {}], ['ldNoteAdd', { block: 'loss', text: 'O1' }], ['ldNoteToAi', { id: a1.ok ? a1.data.id : 'x' }]];
  let deny = true;
  for (const o of ['o-bE', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w', 'o-none']) for (const [a, e] of acts) {
    const r = await call(ai, o, a, e);
    if (r.ok || (r.data && JSON.stringify(r.data).indexOf('850') >= 0)) { deny = false; if (!quiet) console.log('    越权放行：', o, a); }
  }
  ok(deny, '5 分公司领导、业务经理、库管、物采、客户、库岗、未登录调六个动作一律拒');
  const pv = [];
  for (const o of ['o-b', 'o-bT', 'o-a']) pv.push((await call(ai, o, 'ldVersions')).ok && (await call(ai, o, 'ldNotes')).ok);
  ok(pv.every(Boolean), '5 公司领导、贸易分公司领导、运维放行');
  // 6 只读不改账
  ok(JSON.stringify([S.orders, S.weekly_report_snap]) === before, '6 订单、快照调用前后不变');
  ok(S.ai_memory.length > 0 && S.ai_memory.every(x => x.userId && ['ldShare', 'ldNote'].indexOf(x.kind) >= 0), '6 写入只进 ai_memory、带 userId 和 kind');
  ok(!(S.ailogs || []).some(x => /^ld/.test(String(x.action || ''))), '6 不占额度、不进留痕');
  return f;
}

(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  console.log('d3263 正例');
  await suite(ai, false);
  const EFSRC = 'cloudfunctions/ai/p088ef.js';
  const mut = async (tag, from, to) => {
    let a2;
    try {
      global.__EFM = load(EFSRC, { replace: [{ from, to }] });
      a2 = load('cloudfunctions/ai/index.js', { replace: [{ from: "const EF = require('./p088ef.js');", to: 'const EF = global.__EFM;' }] });
    } catch (e) { n++; bad++; console.log('  ❌ 反证 ' + tag + ' 加载失败：' + e.message); return; }
    const f = await suite(a2, true);
    n++; console.log((f > 0 ? '  ✅ ' : '  ❌ ') + '反证 ' + tag + ' 变红（' + f + ' 项）'); if (!(f > 0)) bad++;
  };
  console.log('d3263 反证');
  await mut('去掉分公司领导拒', "const unitDenied = (me, data) => me.role === 'boss' && !!data.unitScope(me);", 'const unitDenied = () => false;');
  await mut('差额符号反', 'diffPer = (Number(hit.grossFen) || 0) / 100 / w', 'diffPer = -(Number(hit.grossFen) || 0) / 100 / w');
  await mut('分享不认版本', 'const doc = s.latest ? (verList(rows) || { docs: [] }).docs[0] :', 'const doc = true ? (verList(rows) || { docs: [] }).docs[0] :');
  await mut('批注不认单号', "const hit = lo.filter(x => x && x.code && String(text || '').indexOf(String(x.code)) >= 0)[0];", 'const hit = lo[0];');
  console.log((bad ? '❌ d3263 有 ' + bad + ' 项不过' : '✅ d3263 全过') + '（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
