// d1998b · G15～G20 推送生产者（aitrade 定时 remind kind）：定时一跑就入队；每人每天 ≤3；22～7 不推；岗位隔离（分公司领导只收本单位）；规则共享镜像不复制；每条带反证。
// REVERT 全部在文件内做（把改坏的 remind_scan.js 写成同目录临时兄弟文件再 require），用完即删。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const { mk, ROOT } = require('./d1800_base');
const G = require('./g56_fixture');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000, APPID = 'wxLAB0000000000';
const M = n => require(path.join(F.FN_DIR, n));
function loadScan(from, to) {
  const p = path.join(F.FN_DIR, 'remind_scan.js');
  if (!from) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  (Array.isArray(from) ? from : [[from, to]]).forEach(pr => { const a = Array.isArray(pr) ? pr[0] : pr, b = Array.isArray(pr) ? pr[1] : to; if (src.indexOf(a) < 0) throw new Error('反证没改到代码：' + a); src = src.split(a).join(b); });
  const tmp = path.join(F.FN_DIR, '__rev_remind_scan.js'); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
process.env.NOTICE_APPID = 'wxLAB0000000000';   // 定时入口不传 appid，取运行环境的（线上同）
(async () => {
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const ALL = ['U-B0', 'U-B1', 'U-B2', 'U-B3', 'U-B4', 'U-B5', 'U-A1', 'U-P1', 'U-S1', 'U-S2', 'U-K1'];
  const READY = { externalEnabled: true, appid: APPID, templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ALL, environment: 'test' };
  const bjAt = (h, m) => Date.parse('2026-10-11T16:00:00Z') + (h * 60 + (m || 0)) * MIN;   // 北京 2026-10-12 h:m
  const P20 = G.P20, P16 = G.P16;
  const orders = extra => [
    Object.assign(G.IN('L1', '2026-08-15', P20, 40, 900), { orgUnit: '建投物贸用户' }),     // 老批次：库龄 58 天，毛利 10 元/吨被利息吃掉 → G16
    G.IN('L2', '2026-10-05', P20, 60, 1000),                                            // 新批次贵 → 整规格加权成本高过挂牌 910 → G15
    Object.assign(G.OUT('O1', '2026-09-01', P20, 5, 4500), { orgUnit: '建投物贸用户' })   // 9-01 后 Φ20 没再出货 → G17
  ].concat(extra || []);
  const plansOf = () => [
    { _id: 'PQ', schemeCode: 'FA-PQ', status: 'pending', salesOpenid: 'oT-S2', orgUnit: '建投物贸用户', createTime: new Date('2026-10-10T01:00:00Z'), rows: [{ spec: P16, weight: 50, quotePrice: 940 }] },   // 无 Φ16 库存 → G20 缺口 50 吨
    { _id: 'PS1', schemeCode: 'FA-PS1', status: 'pending', salesOpenid: 'oT-S1', createTime: new Date('2026-10-10T02:00:00Z'), rows: [{ spec: P20, weight: 30, quotePrice: 900 }] }   // 现挂牌 910，差 10 → G18
  ];
  const seed = (o) => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    S.users.push(Object.assign({}, S.users.find(u => u._id === 'U-B3'), { _id: 'U-B5', _openid: 'oT-B5', name: '合成B5', orgUnit: '物流分公司' }));
    // 夹具 B3／S2 默认是集采分公司（寄存单位，问452 起不收自营提醒，走不到单位池／业务经理分支）；本演练管单位池与按本人过滤，改用非寄存、非公司领导的现行单位名
    S.users.find(u => u._id === 'U-B3').orgUnit = '建投物贸用户'; S.users.find(u => u._id === 'U-S2').orgUnit = '贸易分公司';
    S.orders = (o && o.orders) || orders(); S.prices = [G.PR(20, 910), G.PR(16, 940)]; S.plans = (o && o.plans) || plansOf();
    const N = M('notify.js');
    S.ai_trade_config = S.ai_trade_config.concat(ALL.map(u => ({ _id: N.prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true })));
    S.aiconfig[0].remind = { off: { g30: true } };   // 问774：本演练管 G15～G20／G10～G14 的挑选与隔离，G30 四档另在 d6130 验；这里关掉它免得顶掉原挑选（不改任何断言）
    F.setClock(bjAt(9, 0));
  };
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const rows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
  const keysOf = (u, list) => (list || rows()).filter(o => o.userId === u).map(o => o.remindKey).sort();
  const tickOpts = x => Object.assign({ owner: 'w1', appid: APPID, send, detailPage: 'pages/lab/detail', force: true, kinds: ['remind'] }, x || {});
  const kindOf = r => r.data.kinds.find(k => k.kind === 'remind');
  const planAt = (D, scan) => (scan || loadScan()).plan(Object.assign({ orders: S.orders, plans: S.plans, prices: S.prices, users: S.users.filter(u => u.status === 'active'), remindRaw: { off: { g30: true } } }, D || {}), bjAt(9, 0));   // 问774：同 seed，关 G30

  // 1 定时一跑就入队（默认 kinds 含 remind；走真入口 aiTradeTick 定时触发）
  seed(); F.as(undefined, 'wx_trigger');
  let r = await F.call({ Message: '', Time: '2026-10-12T01:00:00Z', TriggerName: 'aiTradeTick', Type: 'timer', tcbContext: {}, userInfo: {} });
  const k1 = r.ok && r.data && r.data.kinds && r.data.kinds.find(k => k.kind === 'remind');
  ok(k1 && k1.state === 'done' && k1.queued > 0 && rows().length === k1.queued, '1 定时 aiTradeTick 一跑，remind kind 完成并入队 ' + (k1 && k1.queued) + ' 条（outbox ' + rows().length + '）');
  ok(rows().every(o => o.kind === 'notify' && o.taskId === null && o.state === 'pending'), '1 入队的是待发的站外提醒（不挂任务、与任务通知同通道；状态 ' + [...new Set(rows().map(o => o.state + (o.reason ? ':' + o.reason : '')))].join(',') + '）');
  ok(S.ai_trade_runs.some(d => d._id === 'RUN_remind' && d.lastCompletedAt && d.lease === null), '1 RUN_remind 有自己的租约记录、跑完放租约');
  // 1b 30 分钟内定时再跑不重复算（NOT_DUE）；强制也不重复入队（同人同提醒同天一条）
  const n1 = rows().length;
  r = await M('tick.js').run(tickOpts({ force: false }));
  ok(kindOf(r).state === 'skipped' && kindOf(r).reason === 'NOT_DUE' && rows().length === n1, '1b 30 分钟内不重复算（' + kindOf(r).reason + '）');
  r = await M('tick.js').run(tickOpts());
  ok(kindOf(r).state === 'done' && rows().length === n1, '1b 强制再跑同一天：行数不变（' + rows().length + '）');

  // 2 岗位：谁收什么
  const keys = u => keysOf(u);
  ok(keys('U-B0').length === 3 && keys('U-B0').every(k => /^G1[5679]\||^G20\||^api\|/.test(k)) && keys('U-B0').some(k => /^api\|/.test(k)), '2 公司领导：G15/G16/G17/G19/G20 与订单侧 G10～G14 按金额同台排，封顶 3 条，金额大的 G10 排进前 3（' + keys('U-B0').join(' ; ') + '）');
  ok(keys('U-A1').length === 3, '2 运维同公司级（' + keys('U-A1').length + ' 条）');
  ok(keys('U-P1').length === 1 && /^G20\|/.test(keys('U-P1')[0]), '2 采购岗：只有 G20（缺口），没有毛利类（' + keys('U-P1').join(' ; ') + '）');
  ok(k1.state === 'done' && keys('U-B3').length === 0, '2 建投物贸用户领导（09-23 单位隔离：入库单归公司领导，单位领导没有入库单池）：不收 G16、0 条、这一轮不报错（k1.state＝' + k1.state + '，实得 ' + keys('U-B3').join(' ; ') + '）');
  ok(keys('U-B5').length === 0, '2 物流分公司领导：本单位没有在库货，什么也不收（公司池不外泄）');
  ok(keys('U-S1').length === 1 && /^G18\|.*\|PS1$/.test(keys('U-S1')[0]) && keys('U-S2').length === 0, '2 业务经理：只收自己待审计划的 G18（S1 ' + keys('U-S1').join(',') + '；S2 的计划不涉 G18：' + keys('U-S2').length + ' 条）');
  ok(keys('U-K1').length === 0 && !rows().some(o => /^U-G|^U-W/.test(o.userId)), '2 库管、客户、闻喜库不收');
  ok(keys('U-B4').length === 3, '2 贸易分公司领导按公司领导算（同公司级，封顶 3 条）');

  // 3 每人每天 ≤3：公司领导候选 4 条以上，只入 3 条；晚些再加一条新候选、再跑一次，仍是 3
  const cands = planAt().filter(x => x.userId === 'U-B0');
  ok(cands.length === 3, '3 计划函数自己就截到 3 条（plan 给出 ' + cands.length + '）');
  const full = loadScan('.slice(0, MAX_PER_DAY)', '.slice(0, 99)');
  const candsFull = planAt(null, full).filter(x => x.userId === 'U-B0');
  ok(candsFull.length >= 4, '3 反证准备：不截的话公司领导候选有 ' + candsFull.length + ' 条（本数据 ≥4）');
  S.plans.push({ _id: 'PQ2', schemeCode: 'FA-PQ2', status: 'pending', salesOpenid: 'oT-S2', createTime: new Date('2026-10-10T03:00:00Z'), rows: [{ spec: 'Φ25×12000', weight: 80, quotePrice: 940 }] });
  S.prices.push(G.PR(25, 920));
  F.setClock(bjAt(10, 0));
  r = await M('tick.js').run(tickOpts());
  ok(keysOf('U-B0').length === 3 && keysOf('U-B4').length === 3, '3 当天后来出现新候选、再跑一次：每人仍 ≤3（B0 ' + keysOf('U-B0').length + '）');
  // 3b 反证：生产者不看今天已入几条 → 超 3
  seed(); const orig = S.ai_trade_outbox;
  const mkDeps = (x) => ({ cfg: S.ai_trade_config.find(d => d._id === 'CONFIG'), appid: APPID, now: bjAt(9, 0), users: async () => S.users.filter(u => u.status === 'active') });
  const revFull = loadScan([['.slice(0, MAX_PER_DAY)', '.slice(0, 99)'], ['if (Object.keys(h).length + per[it.userId] >= MAX_PER_DAY) return;', '']]).produce;
  await revFull(mkDeps()); F.setClock(bjAt(10, 0)); S.plans.push({ _id: 'PQ3', schemeCode: 'FA-PQ3', status: 'pending', salesOpenid: 'oT-S2', createTime: new Date('2026-10-10T03:00:00Z'), rows: [{ spec: 'Φ25×12000', weight: 80, quotePrice: 940 }] });
  S.prices.push(G.PR(25, 920)); await revFull(mkDeps());
  ok(keysOf('U-B0').length > 3, '3b 反证：去掉每人 3 条的截断与补足，公司领导被入队 ' + keysOf('U-B0').length + ' 条 → 红');

  // 4 22～7 不推：夜里一跑，入队但不发；发送 kind 跑完 0 条实发；白天才发
  seed(); sent.length = 0; F.setClock(bjAt(23, 0));
  await M('tick.js').run(tickOpts({ kinds: ['remind', 'send'] }));
  ok(rows().length > 0 && sent.length === 0 && rows().every(o => o.state === 'pending' && o.nextAt >= bjAt(24 + 7)), '4 23:00 一跑：入队 ' + rows().length + ' 条，实发 0，全排到次日 07:00 之后');
  seed(); sent.length = 0; F.setClock(bjAt(21, 59));
  await M('tick.js').run(tickOpts({ kinds: ['remind'] })); F.setClock(bjAt(22, 30));
  await M('tick.js').run(tickOpts({ kinds: ['send'] }));
  ok(rows().length > 0 && sent.length === 0 && rows().every(o => o.state === 'pending' && o.reason === 'QUIET_HOURS'), '4 白天入队、22:30 才轮到发：发送前再避让，实发 0，原因 QUIET_HOURS');
  seed(); sent.length = 0; F.setClock(bjAt(23, 0));
  await M('tick.js').run(tickOpts({ kinds: ['remind'] })); sent.length = 0;
  F.setClock(bjAt(24 + 7, 5));
  await M('tick.js').run(tickOpts({ kinds: ['send'] }));
  ok(sent.length > 0 && sent.length <= ALL.length * 3, '4 次日 07:05 才发（实发 ' + sent.length + '）');
  const perUser = {}; sent.forEach(m => { perUser[m.touser] = (perUser[m.touser] || 0) + 1; });
  ok(Object.keys(perUser).every(k => perUser[k] <= 3), '4 实发每人 ≤3');
  // 4b 反证：发送前不避让 22～7（改坏 notify.js 的免打扰）→ 夜里有实发
  {
    const np = path.join(F.FN_DIR, 'notify.js'), src = fs.readFileSync(np, 'utf8'), bad = "if (inQuietWith(cfg, rp, now)) return end('pending'";
    if (src.indexOf(bad) < 0) throw new Error('反证没改到 notify');
    fs.writeFileSync(np, src.replace(bad, "if (false) return end('pending'"));
    try {
      seed(); sent.length = 0; F.setClock(bjAt(21, 59));
      await M('tick.js').run(tickOpts({ kinds: ['remind'] })); F.setClock(bjAt(22, 30));
      await M('tick.js').run(tickOpts({ kinds: ['send'] }));
      ok(sent.length > 0, '4b 反证：免打扰判断去掉后夜里实发 ' + sent.length + ' 条 → 红');
    } finally { fs.writeFileSync(np, src); }
  }

  // 5 岗位隔离反证
  seed();
  {
    const base = planAt();
    const rv1 = loadScan('R.liveSpecs(R.unitOrders(cut, unit), prices, asOf)', 'R.liveSpecs(cut, prices, asOf)');
    const a = planAt(null, rv1).filter(x => x.userId === 'U-B5').length;
    ok(base.filter(x => x.userId === 'U-B5').length === 0 && a > 0, '5 反证：分公司领导用公司池 → 物流分公司领导无故收到 ' + a + ' 条 → 红');
    const rv2 = loadScan("else if (role === 'purchase') list = purchase.items;", "else if (role === 'purchase') list = boss.items;");
    ok(planAt(null, rv2).filter(x => x.userId === 'U-P1').some(x => x.id === 'G15') && !base.filter(x => x.userId === 'U-P1').some(x => x.id === 'G15'), '5 反证：采购岗拿公司领导那份 → 看到毛利类 G15 → 红');
    const rv3 = loadScan("|| !ownSales(u, p)) return;", ") return;");
    ok(planAt(null, rv3).filter(x => x.userId === 'U-S2').some(x => x.id === 'G18') && !base.filter(x => x.userId === 'U-S2').some(x => x.id === 'G18'), '5 反证：业务经理不按本人过滤计划 → S2 收到别人的 G18 → 红');
  }
  // 5b 单位隔离反证：把另一单位的批次混进去，本单位结果不变；他自己的单位看到自己的
  {
    const X = Object.assign(G.IN('X1', '2026-08-10', P20, 10, 905), { orgUnit: '物流分公司' });
    const b0 = planAt().filter(x => x.userId === 'U-B3').map(x => x.key), b1 = planAt({ orders: orders([X]) }).filter(x => x.userId === 'U-B3').map(x => x.key);
    ok(JSON.stringify(b0) === JSON.stringify(b1) && b0.length === 0, '5b 另一单位（物流）入库批次混进来：建投物贸用户领导的结果仍是空、一字不变（' + b0.join(';') + '）');
    ok(planAt({ orders: orders([X]) }).filter(x => x.userId === 'U-B5').length === 0, '5b 物流分公司领导同样 0 条：入库单归公司领导，不归任何分公司');
    const rvF = loadScan('R.liveSpecs(R.unitOrders(cut, unit), prices, asOf)', "R.liveSpecs((cut || []).filter(o => o && String(o.orgUnit || '公司领导') === unit), prices, asOf)");
    const cF = planAt(null, rvF).filter(x => x.userId === 'U-B3').length;
    ok(cF > 0, '5b 反证（撤 F）：单位池把入库单算进去 → 建投物贸用户领导收到 ' + cF + ' 条 G16 → 「0 条」的断言变红');
    const rv = loadScan('R.liveSpecs(R.unitOrders(cut, unit), prices, asOf)', 'R.liveSpecs(cut, prices, asOf)');
    const c1 = planAt({ orders: orders([X]) }, rv).filter(x => x.userId === 'U-B3').map(x => x.key);
    ok(JSON.stringify(c1) !== JSON.stringify(b0), '5b 反证：用公司池 → 混入后建投物贸用户单位领导的结果变了 → 红');
  }
  // 5c 无效对象不推：停用、换岗、手机号没核验
  seed(); S.users.find(u => u._id === 'U-B0').status = 'retired'; S.users.find(u => u._id === 'U-P1').phoneVerified = false;
  await M('tick.js').run(tickOpts());
  ok(keysOf('U-B0').length === 0 && keysOf('U-P1').length === 0 && keysOf('U-A1').length > 0, '5c 已离职、登录门槛没过的人不入队；其他人照常');
  const rvv = loadScan("!recipients.valid(u, role, 'remind', true)", 'false');
  ok(planAt({ users: S.users }, rvv).some(x => x.userId === 'U-B0'), '5c 反证：不核收件人有效 → 离职的人也入队 → 红');

  // 6 门槛读 aiconfig/CONFIG.remind；读不完整如实报码、不入队
  seed(); S.aiconfig[0].remind = { holdAgeDays: 90 };
  await M('tick.js').run(tickOpts());
  ok(!rows().some(o => /^G16\|/.test(o.remindKey)) && rows().length > 0, '6 holdAgeDays 配成 90：库龄 58 天的批次不再触发 G16，其余照常');
  const rvc = loadScan([['d.remindRaw', 'undefined'], ['cfg && cfg.off && cfg.off.g30 === true', 'true']]);   // 问774：反证里读不到配置，G30 的关闭开关也一并钉死，免得它顶掉 G16（断言不变）
  ok(planAt({ remindRaw: { holdAgeDays: 90 } }, rvc).some(x => /^G16\|/.test(x.key)), '6 反证：不读配置 → 门槛调了不生效 → 红');
  seed(); S.__throwOn = { orders: '读超时' };
  r = await M('tick.js').run(tickOpts()); S.__throwOn = null;
  ok(kindOf(r).state === 'failed' && /^SOURCE_ORDERS_/.test(kindOf(r).reason) && rows().length === 0 && (S.ai_trade_runs.find(d => d._id === 'RUN_remind').errorCodes || []).length === 1, '6 订单读不完整：remind 记 ' + kindOf(r).reason + '、不入队、不当没有');

  // 7 规则共享不复制：生产者里没有规则实现；镜像与正本一致，改一个字 --check 红
  const scanSrc = fs.readFileSync(path.join(F.FN_DIR, 'remind_scan.js'), 'utf8');
  ok(!/function g1[5-9]|function g20|HOLD_RATE|0\.45/.test(scanSrc) && /require\('\.\/runtime\/remind_stock\.js'\)/.test(scanSrc), '7 remind_scan.js 里没有任何一条规则／费率的拷贝，只 require 镜像');
  const chk = () => cp.spawnSync('python3', [path.join(ROOT, 'tools', 'build_aitrade_runtime.py'), '--check'], { cwd: ROOT, encoding: 'utf8' });
  const mp = path.join(F.FN_DIR, 'runtime', 'remind_stock.js'), keep = fs.readFileSync(mp);
  const c0 = chk();
  fs.writeFileSync(mp, Buffer.concat([keep, Buffer.from('\n// 手改\n')]));
  const c1 = chk(); fs.writeFileSync(mp, keep);
  // 2026-10-17 审核：b7fd08dc 镜像加一份（20→21）
  // 问584-④：9a51ac512（问543-3）镜像加 planscope.js 一份（21→22），钉死份数并钉清单里确有 planscope
  ok(/'cloudfunctions\/api\/planscope\.js', 'planscope\.js'/.test(fs.readFileSync(path.join(ROOT, 'tools', 'build_aitrade_runtime.py'), 'utf8')), '7 镜像清单含 planscope.js（问543-3）');
  ok(c0.status === 0 && /运行副本 22 份/.test(c0.stdout) && c1.status !== 0 && /remind_stock/.test(c1.stdout + c1.stderr), '7 镜像 --check 绿（' + c0.stdout.trim() + '）；手改镜像一个字 --check 红');
  const ai = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/remind_stock.js'), 'utf8');
  ok(fs.readFileSync(mp, 'utf8').split('\n').slice(1).join('\n') === ai.replace(/^/, ''), '7 镜像正文与 ai/remind_stock.js 逐字相同（问 AI 与推送同一份规则）');
  done('d1998b');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
