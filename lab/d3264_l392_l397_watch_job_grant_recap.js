// d3264 · 2026-10-19 问088 L392 我让 AI 盯的、L393 AI 多步任务清单、L396 AI 授权、L397 月度回顾（ai/p088ef.js、miniprogram/pages/taskcenter/taskjob.js）
//   1 L392：只列本人的盯任务；三格 盯着/已触发/已暂停 计数对；卡面三格按类型（周期/超时/低库存，阈值吨 3 位）；暂停、恢复只改本人的，改别人的拒
//   2 L393：步骤 done/doing/todo → 清单项 done/now/todo，数格 已完成（项）/总数（项），状态写当前步骤；没有任务不出卡
//   3 L396：只列本人放行的白名单类别（放行日期 MM-DD、已用次数、最近使用）；撤销后列表没了、历史多一条撤销；白名单外类别、没放行的类别拒
//   4 L397：没开记忆只给 off；开了按本人当月留痕数次数（排除无痕、待定），不出任何钱数；别人的留痕、别的月份不算；超过 12 个月拒
//   5 越权：各动作按岗位拦（客户、库岗、未登录拒；授权给内部五岗；回顾只给业务经理和领导）
//   6 反证：去掉 userId 隔离、计数不排除无痕、清单状态对错、白名单失效 —— 各自必须变红
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const T = ms => Date.parse(ms);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-s2', _openid: 'o-s2', name: '业务二', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '库岗', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.ai_memory = [
    { _id: 'w1', kind: 'watch', userId: 'u-s', type: 'cycle', title: '查库存 / 三级螺纹 25', sub: '每周一 8:00', cycle: '每周一', time: '8:00', fired: 6, paused: false, createdAt: T('2026-10-03T01:00:00Z') },
    { _id: 'w2', kind: 'watch', userId: 'u-s', type: 'overdue', title: '盯审批超时', sub: '提货计划', hours: 24, fired: 2, paused: false, createdAt: T('2026-10-05T01:00:00Z') },
    { _id: 'w3', kind: 'watch', userId: 'u-s', type: 'low', title: '盘螺 8 低库存', thresholdTons: 10, fired: 0, paused: true, createdAt: T('2026-09-20T01:00:00Z') },
    { _id: 'w9', kind: 'watch', userId: 'u-s2', type: 'cycle', title: '别人的', cycle: '每天', time: '9:00', fired: 99, paused: false, createdAt: T('2026-10-06T01:00:00Z') },
    { _id: 'g1', kind: 'grant', userId: 'u-s', cat: '起草提货计划', at: T('2026-10-02T02:00:00Z'), used: 5, lastAt: T('2026-10-14T02:00:00Z') },
    { _id: 'g2', kind: 'grant', userId: 'u-s', cat: '设置提醒', at: T('2026-10-04T02:00:00Z'), used: 1, lastAt: 0 },
    { _id: 'g3', kind: 'grant', userId: 'u-s', cat: '删库', at: T('2026-10-04T02:00:00Z'), used: 1 },
    { _id: 'g9', kind: 'grant', userId: 'u-s2', cat: '发送站内通知', at: T('2026-10-04T02:00:00Z'), used: 3 },
    { _id: 'l1', kind: 'grantLog', userId: 'u-s', cat: '起草提货计划', act: '放行', at: T('2026-10-02T02:00:00Z') },
    { _id: 'r1', kind: 'recapOn', userId: 'u-s', at: T('2026-10-01T02:00:00Z') }
  ];
  const L = (o, a, day, intent, ext) => Object.assign({ openid: o, action: a, day, intent, ok: true, at: T(day + 'T03:00:00Z') }, ext || {});
  S.ailogs = [
    L('o-s', 'assistant', '2026-10-02', 'getStock'), L('o-s', 'assistant', '2026-10-03', 'stock'), L('o-s', 'assistant', '2026-10-05', 'getMyPlans,draftPlan'),
    L('o-s', 'assistant', '2026-10-06', 'getUnbilled'), L('o-s', 'assistant', '2026-10-07', 'chat'),
    L('o-s', 'assistant', '2026-10-08', 'getStock', { incog: true }), L('o-s', 'assistant', '2026-10-09', 'getStock', { pending: true }),
    L('o-s', 'exportTable', '2026-10-10', '', { refunded: true, tokens: 0, saleAmount: 123456 }), L('o-s', 'exportTable', '2026-10-11', '', { ok: false }),
    L('o-s', 'assistant', '2026-09-28', 'getStock'), L('o-s2', 'assistant', '2026-10-05', 'getStock')
  ];
}
const call = async (ai, o, action, ext) => { as(o); return ai.main(Object.assign({ action }, ext || {})); };

async function suite(ai, JOB, quiet) {
  let f = 0;
  const ok = (c, m) => { if (!quiet) { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; } if (!c) f++; };
  seed();
  // 1 L392
  const w = await call(ai, 'o-s', 'watchList');
  const d = w.ok ? w.data : { tiles: [], on: [], off: [] };
  ok(w.ok && JSON.stringify(d.tiles) === JSON.stringify([{ k: '盯着', v: '2' }, { k: '已触发', v: '8' }, { k: '已暂停', v: '1' }]), '1 三格：盯着 2、已触发 8、已暂停 1（只算本人）');
  ok(d.on.length === 2 && d.off.length === 1 && !JSON.stringify(d).includes('别人的'), '1 只列本人的盯任务');
  const c1 = d.on.filter(x => x.id === 'w1')[0], c2 = d.on.filter(x => x.id === 'w2')[0], c3 = d.off[0];
  ok(c1 && JSON.stringify(c1.cells) === JSON.stringify([{ k: '周期', v: '每周一' }, { k: '时间', v: '8:00' }, { k: '已触发（次）', v: '6' }]) && c1.mark === '提醒' && c1.btn === '暂停', '1 周期卡三格、提醒、暂停钮');
  ok(c2 && JSON.stringify(c2.cells) === JSON.stringify([{ k: '超时（小时）', v: '24' }, { k: '已提醒（次）', v: '2' }, { k: '状态', v: '盯着' }]) && c2.type === 'overdue', '1 超时卡三格');
  ok(c3 && c3.id === 'w3' && c3.sub === '低于 10.000 吨提醒' && c3.cells[0].v === '10.000' && c3.cells[1].v === '暂不可用' && c3.mark === '已暂停' && c3.btn === '恢复', '1 低库存卡：阈值 3 位、在库读不到写暂不可用、恢复钮');
  const p1 = await call(ai, 'o-s', 'watchPause', { id: 'w3', pause: false });
  const p2 = await call(ai, 'o-s', 'watchPause', { id: 'w9', pause: true });
  ok(p1.ok && S.ai_memory.filter(x => x._id === 'w3')[0].paused === false, '1 恢复本人的成功');
  ok(!p2.ok && S.ai_memory.filter(x => x._id === 'w9')[0].paused === false, '1 改别人的拒、库里不变');
  // 2 L393
  const jc = JOB.jobCard({ title: '周报研判', step: 4, steps: [{ n: '取数', s: 'done' }, { n: '核对', s: 'done' }, { n: '研判', s: 'done' }, { n: '成文', s: 'doing' }, { n: '交付', s: 'todo' }] });
  ok(jc && jc.items.map(x => x.s).join() === 'done,done,done,now,todo' && jc.segs.join() === 'dn,dn,dn,cu,', '2 清单项 done/now/todo、步骤条段');
  ok(jc && JSON.stringify(jc.cells) === JSON.stringify([{ k: '已完成（项）', v: '3' }, { k: '总数（项）', v: '5' }]) && jc.status === '成文中', '2 数格 已完成 3／总数 5，状态写当前步骤');
  ok(JOB.jobCard(null) === null && JOB.jobCard({ steps: [] }) === null, '2 没有任务不出卡');
  const jg = await call(ai, 'o-s', 'aiJobGet');
  ok(!jg.ok, '2 业务经理取不到 AI 多步任务');
  // 3 L396
  const g = await call(ai, 'o-s', 'grantList');
  const gd = g.ok ? g.data : { on: [], hist: [] };
  ok(g.ok && gd.on.map(x => x.cat).join() === '设置提醒,起草提货计划', '3 只列本人白名单类别（倒序）');
  const gq = gd.on.filter(x => x.cat === '起草提货计划')[0];
  ok(gq && JSON.stringify(gq.cells) === JSON.stringify([{ k: '放行日期', v: '10-02' }, { k: '已用（次）', v: '5' }, { k: '最近使用', v: '10-14' }]), '3 三格：放行日期、已用次数、最近使用');
  const r1 = await call(ai, 'o-s', 'grantRevoke', { cat: '起草提货计划' });
  const g2 = await call(ai, 'o-s', 'grantList');
  ok(r1.ok && g2.ok && g2.data.on.length === 1 && g2.data.hist[0].act === '撤销' && g2.data.hist[0].cat === '起草提货计划' && /^\d\d-\d\d \d\d:\d\d$/.test(g2.data.hist[0].at), '3 撤销后不在已放行、历史多一条撤销');
  const r2 = await call(ai, 'o-s', 'grantRevoke', { cat: '删库' });
  const r3 = await call(ai, 'o-s', 'grantRevoke', { cat: '发送站内通知' });
  ok(!r2.ok && !r3.ok && S.ai_memory.some(x => x._id === 'g9'), '3 白名单外类别拒、没放行的拒、别人的放行不动');
  // 4 L397
  const off = await call(ai, 'o-b', 'recap');
  ok(off.ok && off.data.off === true && !off.data.cells, '4 没开记忆只给 off');
  const rc = await call(ai, 'o-s', 'recap');
  const rd = rc.ok ? rc.data : {};
  ok(rc.ok && rd.label === '2026 年 10 月' && rd.canNext === false && rd.canPrev === true, '4 本月右箭头置灰');
  ok(JSON.stringify(rd.cells) === JSON.stringify([{ k: '提问（次）', v: '5' }, { k: 'AI 帮了（件）', v: '4' }, { k: '导出（张）', v: '1' }]), '4 三格：提问 5、AI 帮了 4（1 计划＋1 导出＋2 提醒）、导出 1');
  ok(JSON.stringify(rd.top) === JSON.stringify([{ k: '查库存（次）', v: '2' }, { k: '提计划（次）', v: '1' }, { k: '待开票（次）', v: '1' }]), '4 我问得最多：查库存 2、提计划 1、待开票 1（无痕、待定、上月、别人不算）');
  ok(JSON.stringify(rd.did) === JSON.stringify([{ k: '起草提货计划（份）', v: '1' }, { k: '导出表格（张）', v: '1' }, { k: '设置提醒（条）', v: '2' }]), '4 AI 帮我做了三行');
  ok(!/123456|1,234|元/.test(JSON.stringify(rd)), '4 不出钱数');
  const sep = await call(ai, 'o-s', 'recap', { ym: '2026-09' });
  ok(sep.ok && sep.data.cells[0].v === '1' && sep.data.canNext === true, '4 翻到 9 月只算 9 月');
  const old = await call(ai, 'o-s', 'recap', { ym: '2025-10' });
  const fut = await call(ai, 'o-s', 'recap', { ym: '2026-11' });
  ok(!old.ok && !fut.ok, '4 超过 12 个月、未来月份拒');
  const on = await call(ai, 'o-b', 'recapMemOn');
  const on2 = await call(ai, 'o-b', 'recap');
  ok(on.ok && on2.ok && on2.data.off === false && on2.data.cells[0].v === '0', '4 开启后领导看到自己的（0 次）');
  // 5 越权
  const plan = [['watchList', ['o-k', 'o-p', 'o-g', 'o-w', 'o-none']], ['watchPause', ['o-k', 'o-g', 'o-w', 'o-none']], ['grantList', ['o-g', 'o-w', 'o-none']], ['grantRevoke', ['o-g', 'o-w', 'o-none']], ['recap', ['o-k', 'o-p', 'o-g', 'o-w', 'o-none']], ['recapMemOn', ['o-k', 'o-g', 'o-w', 'o-none']]];
  let deny = true;
  for (const [a, os] of plan) for (const o of os) { const r = await call(ai, o, a, { id: 'w1', cat: '设置提醒' }); if (r.ok) { deny = false; if (!quiet) console.log('    越权放行：', o, a); } }
  ok(deny, '5 各动作按岗位拦（客户、库岗、未登录一律拒；回顾不给库管物采；运维 10-29 用户令放开，见下一条）');
  { const ra = await call(ai, 'o-a', 'recapMemOn'), rb = await call(ai, 'o-a', 'recap'); ok(ra.ok && rb.ok, '5 运维（10-29 用户令）回顾、开启回顾都放行（' + (ra.ok ? '' : ra.msg) + (rb.ok ? '' : rb.msg) + '）'); }
  ok(!(S.ailogs || []).some(x => ['watchList', 'grantList', 'recap', 'grantRevoke'].indexOf(x.action) >= 0), '5 不占额度、不进留痕');
  return f;
}

(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  const JOB = load('miniprogram/pages/taskcenter/taskjob.js');
  console.log('d3264 正例');
  await suite(ai, JOB, false);
  const mut = async (tag, file, from, to) => {
    let a2 = ai, j2 = JOB;
    try {
      if (file === 'job') j2 = load('miniprogram/pages/taskcenter/taskjob.js', { replace: [{ from, to }] });
      else { global.__EFM = load('cloudfunctions/ai/p088ef.js', { replace: [{ from, to }] }); a2 = load('cloudfunctions/ai/index.js', { replace: [{ from: "const EF = require('./p088ef.js');", to: 'const EF = global.__EFM;' }] }); }
    } catch (e) { n++; bad++; console.log('  ❌ 反证 ' + tag + ' 加载失败：' + e.message); return; }
    const f = await suite(a2, j2, true);
    n++; console.log((f > 0 ? '  ✅ ' : '  ❌ ') + '反证 ' + tag + ' 变红（' + f + ' 项）'); if (!(f > 0)) bad++;
  };
  console.log('d3264 反证');
  await mut('盯任务去掉本人隔离', 'ef', "const r = await mem().where({ _id: id, kind: 'watch', userId: uid(me) })", "const r = await mem().where({ _id: id, kind: 'watch' })");
  await mut('列表去掉本人隔离', 'ef', 'const r = await mem().where(Object.assign({ kind, userId: uid(me) }, extra || {}))', 'const r = await mem().where(Object.assign({ kind }, extra || {}))');
  await mut('计数不排除无痕', 'ef', "if (!l || l.incog === true || l.pending === true) return;", 'if (!l) return;');
  await mut('清单状态对错', 'job', "s: s && s.s === 'done' ? 'done' : (s && s.s === 'doing' ? 'now' : 'todo')", "s: s && s.s === 'done' ? 'done' : 'todo'");
  await mut('白名单失效', 'ef', "if (GRANT_CATS.indexOf(cat) < 0) return fail('没有这个类别');", '');
  console.log((bad ? '❌ d3264 有 ' + bad + ' 项不过' : '✅ d3264 全过') + '（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
