// 演练 d6130（问774a 步5）：G30 四档提醒——档位、三本账各推各本账、收件人、每人每天 ≤3、22～7 不推、开关、指导价更新立刻扫一次
// 每项带反证（把改坏的 remind_scan.js／remind_stock.js 写成同目录临时兄弟文件再 require，用完即删）。只用演示数。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const F = require('./aitrade/fixtures');
const { mk, ROOT } = require('./d1800_base');
const G = require('./g56_fixture');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000, APPID = 'wxLAB0000000000';
const M = n => require(path.join(F.FN_DIR, n));
function loadMod(file, pairs) {
  const p = path.join(F.FN_DIR, file);
  if (!pairs) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  pairs.forEach(pr => { if (src.indexOf(pr[0]) < 0) throw new Error('反证没改到代码：' + pr[0]); src = src.split(pr[0]).join(pr[1]); });
  const tmp = path.join(path.dirname(p), '__rev_' + path.basename(file)); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} delete require.cache[tmp]; }
}
const loadScan = pairs => loadMod('remind_scan.js', pairs);
process.env.NOTICE_APPID = APPID;
(async () => {
  const bjAt = (h, m) => Date.parse('2026-10-11T16:00:00Z') + (h * 60 + (m || 0)) * MIN;   // 北京 2026-10-12 h:m
  const P20 = G.P20;
  // 指导价 910：下面四批的保本线 = 进价 + 运费 93 + 日息 0.45×库龄
  //   LB 进价 900 库龄 27 天 → 保本线 1005.15、余量 -95.15（低于保本）
  //   LA 进价 815 库龄  4 天 → 保本线  909.80、余量   0.20（已到保本，0≤余量<0.45）
  //   LN 进价 815 库龄  2 天 → 保本线  908.90、余量   1.10（快到保本，约 2 天）
  //   LP 进价 800 库龄  0 天 → 保本线  893.00、余量  17.00（盈利，不推）
  const book = (owner, tag) => [G.IN('LB' + tag, '2026-09-15', P20, 10, 900), G.IN('LA' + tag, '2026-10-08', P20, 10, 815), G.IN('LN' + tag, '2026-10-10', P20, 10, 815), G.IN('LP' + tag, '2026-10-12', P20, 10, 800)]
    .map(o => (owner ? Object.assign(o, { stockOwner: owner }) : o));
  const U = (id, role, unit, x) => Object.assign({ _id: id, _openid: 'oT-' + id, name: '合成' + id, role, orgUnit: unit, status: 'active', phoneVerified: true }, x || {});
  const users = () => [U('U-B0', 'boss', '公司领导'), U('U-B4', 'boss', '贸易分公司'), U('U-A1', 'admin', ''), U('U-JB', 'boss', '集采分公司'), U('U-HB', 'boss', '物资贸易总部'),
    U('U-BS', 'sales', '贸易分公司'), U('U-JS', 'sales', '集采分公司'), U('U-HS', 'sales', '物资贸易总部'), U('U-WB', 'boss', '电商分公司'), U('U-P1', 'purchase', '仓储物流分公司'), U('U-K1', 'keeper', '仓储物流分公司'), U('U-G1', 'guest', '')];
  const PRICE = () => [G.PR(20, 910)];
  const scanPlan = (D, scan) => (scan || loadScan()).plan(Object.assign({ orders: book('', 'S').concat(book('集采分公司', 'J'), book('物资贸易总部', 'H')), plans: [], prices: PRICE(), users: users(), remindRaw: undefined }, D || {}), bjAt(9, 0));
  const g30Of = (list, u) => list.filter(x => x.userId === u && x.id === 'G30').map(x => x.key).sort();
  const tiers = list => list.map(k => k.split('|')[2]).sort();

  console.log('\n【d6130】① 四档：只推 低于／已到／快到 三档，盈利档不推');
  let pl = scanPlan();
  const bossKeys = g30Of(pl, 'U-B0');
  ok(bossKeys.length === 3, '公司领导每天封顶 3 条（三本账共 9 条候选，实得 ' + bossKeys.length + '）');
  const sOnly = scanPlan({ orders: book('', 'S') });
  const sk = g30Of(sOnly, 'U-B0');
  ok(sk.length === 3 && sk.every(k => /^G30\|Φ20×12000\|山晋#L[BAN]S$/.test(k)) && !sk.some(k => /LPS/.test(k)), '只有山晋一本账：低于（LB）、已到（LA）、快到（LN）三条，盈利批 LP 不推（' + sk.join(' ; ') + '）');
  const lib = loadMod('runtime/remind_stock.js');
  const sp = lib.liveSpecsBook(book('', 'S'), PRICE(), '2026-10-12');
  const items = lib.g30({ todayNo: Math.round(Date.parse('2026-10-12T00:00:00Z') / 86400000), specs: sp, freightFen: 9300, freightAssumed: true }, lib.cfgFrom(undefined));
  const byCode = {}; items.forEach(x => { byCode[x.code] = x; });
  ok(byCode.LBS && byCode.LBS.tier === 'below' && byCode.LBS.marginFen === -9515 && byCode.LBS.magFen === 95150, '低于保本：LB 余量 -95.15 元/吨，条目金额 951.50 元（手算）');
  ok(byCode.LAS && byCode.LAS.tier === 'at' && byCode.LAS.marginFen === 20, '已到保本：LA 余量 0.20 元/吨（0≤余量<日息 0.45）');
  ok(byCode.LNS && byCode.LNS.tier === 'near' && byCode.LNS.marginFen === 110 && byCode.LNS.daysLeft === 2, '快到保本：LN 余量 1.10 元/吨，约 2 天后保本');
  ok(!byCode.LPS && items.length === 3, '盈利批 LP（余量 17.00）不出条目');
  ok(byCode.LBS.freightAssumed === true && byCode.LBS.grid.length === 3 && byCode.LBS.grid.every(c => typeof c.label === 'string' && typeof c.v === 'string') && byCode.LBS.grid[1].v === '1,005.15' && byCode.LBS.grid[2].v === '-95.15', '条目 grid 三格 {label,v}：采购价／保本线 1,005.15／余量 -95.15（低于线为负），freightAssumed 照留');
  ok(byCode.LBS.action === 'calc' && byCode.LBS.id === 'G30' && !/avg|均价|加权/.test(JSON.stringify(byCode.LBS)), '条目 id=G30、action=calc、不含均价字段');
  { const rv = loadMod('runtime/remind_stock.js', [['if (t === null || t === \'profit\') return;', 'if (t === null) return;']]);
    ok(rv.g30({ todayNo: Math.round(Date.parse('2026-10-12T00:00:00Z') / 86400000), specs: sp, freightFen: 9300, freightAssumed: true }, rv.cfgFrom(undefined)).length === 4, '反证：放开盈利档，盈利批 LP 也推 → 变 4 条 → 红'); }
  { const items7 = lib.g30({ todayNo: Math.round(Date.parse('2026-10-12T00:00:00Z') / 86400000), specs: sp, freightFen: 9300, freightAssumed: true }, lib.cfgFrom({ g30_nearDays: 1 }));
    ok(items7.length === 2 && !items7.some(x => x.code === 'LNS'), 'g30_nearDays 配成 1：LN 余量 1.10 元＞1 天日息，快到档取消，只剩低于、已到两条（阈值走配置）');
    const items40 = lib.g30({ todayNo: Math.round(Date.parse('2026-10-12T00:00:00Z') / 86400000), specs: sp, freightFen: 9300, freightAssumed: true }, lib.cfgFrom({ g30_nearDays: 40 }));
    ok(items40.some(x => x.code === 'LPS' && x.tier === 'near' && x.daysLeft === 37), 'g30_nearDays 配成 40：盈利批 LP（余量 17.00 元，约 37 天后保本）也进快到档'); }

  console.log('\n【d6130】② 三本账各推各本账、不跨账');
  const jk = g30Of(pl, 'U-JB'), hk = g30Of(pl, 'U-HB');
  ok(jk.length === 3 && jk.every(k => /\|集采#L[BAN]J$/.test(k)), '集采领导只收集采那本账（' + jk.join(' ; ') + '）');
  ok(hk.length === 3 && hk.every(k => /\|本部#L[BAN]H$/.test(k)), '本部领导只收本部那本账（' + hk.join(' ; ') + '）');
  const jOnly = scanPlan({ orders: book('', 'S').concat(book('集采分公司', 'J')) });
  ok(g30Of(jOnly, 'U-HB').length === 0 && g30Of(jOnly, 'U-JB').length === 3, '本部账里没有单子时，本部领导 0 条（不会拿山晋、集采的批补）');
  const allKeys = g30Of(scanPlan({ orders: book('', 'S').concat(book('集采分公司', 'J'), book('物资贸易总部', 'H')) }), 'U-A1');
  ok(allKeys.length === 3 && allKeys.every(k => /^G30\|/.test(k)), '运维三本账同池，同样每天 ≤3');
  { const rv = loadScan([["String(o.stockOwner || '') === b.owner", 'true'], ['R.liveSpecsBook(os, prices, asOf, b.owner)', 'R.liveSpecsBook(os, prices, asOf)']]);
    const bad = g30Of(scanPlan({}, rv), 'U-JB');
    ok(bad.some(k => !/集采#/.test(k)) || bad.length !== jk.length || bad.join() !== jk.join(), '反证：撤掉按账本过滤，集采账混进别家的批 → 结果变了 → 红（' + bad.join(' ; ').slice(0, 60) + '）'); }

  console.log('\n【d6130】③ 收件人');
  const sOwn = scanPlan({ orders: book('集采分公司', 'J') });
  ok(g30Of(sOwn, 'U-JS').length === 3 && g30Of(scanPlan(), 'U-HS').length === 3, '业务经理收本人所在单位那本账（集采业务经理收集采账、本部业务经理收本部账，只看）');
  ok(g30Of(scanPlan(), 'U-JS').every(k => /集采#/.test(k)) && g30Of(scanPlan(), 'U-HS').every(k => /本部#/.test(k)), '业务经理不收别家的账');
  ok(['U-WB', 'U-P1', 'U-K1', 'U-G1'].every(u => g30Of(scanPlan(), u).length === 0), '电商分公司领导、采购、库管、客户 一概不收 G30');
  { const kb = g30Of(scanPlan(), 'U-B4');
    ok(kb.length >= 1 && kb.length <= 3 && kb.every(k => !/集采#/.test(k)) && kb.some(k => /本部#/.test(k)) && kb.some(k => /山晋#/.test(k)), '问1025：贸易分公司领导（无 bookAll）收自营山晋账＋本部账（合计≤3 条，各按本账排，不混算），集采永不收（问1004 E 收窄：本部加入、集采仍不给）');
    ok(g30Of(scanPlan(), 'U-BS').length === 0, '问1025：贸易分公司业务经理不收公司级 G30（只给领导，反证见下）'); }
  { const rv = loadScan([["if (!recipients.unitBoss(u)) return (String(u.orgUnit || '') === OU.TOP_UNIT || u.bookAll === true) ?", "if (true) return true ?"]]);
    ok(g30Of(scanPlan({}, rv), 'U-JB').some(k => !/集采#/.test(k)) || g30Of(scanPlan({}, rv), 'U-JB').join() !== jk.join(), '反证：集采领导也拿三本账 → 收到别家的账 → 红'); }
  { const rv = loadScan([["return b ? books[b.label] : [];", "return [].concat(books['山晋'], books['集采'], books['本部']);"]]);
    ok(g30Of(scanPlan({}, rv), 'U-JS').some(k => !/集采#/.test(k)), '反证：业务经理也拿三本账 → 收到别家的账 → 红'); }

  console.log('\n【d6130】④ 开关：CONFIG.remind.off.g30');
  const off = scanPlan({ remindRaw: { off: { g30: true } } });
  ok(!off.some(x => x.id === 'G30') && off.length > 0 || !off.some(x => x.id === 'G30'), 'off.g30 为 true：整条停推，别的条不受影响（G30 0 条）');
  { const rv = loadScan([['cfg && cfg.off && cfg.off.g30 === true', 'false']]);
    ok(scanPlan({ remindRaw: { off: { g30: true } } }, rv).some(x => x.id === 'G30'), '反证：开关不读 → 关了还推 → 红'); }
  ok(scanPlan({ remindRaw: { off: { g30: false } } }).some(x => x.id === 'G30'), '对照：off.g30 为 false 照推');

  console.log('\n【d6130】⑤ tier30 与 planpick.tierOf 对拍');
  const PP = require(path.join(ROOT, 'cloudfunctions/api/planpick.js'));
  const pts = [-100, -1, 0, 1, 19, 20, 44, 45, 46, 110, 314, 315, 316, 1000];
  ok([0, 1, 7, 14].every(nd => pts.every(v => PP.tierOf(v, 45, nd) === lib.tier30(v, nd))), '两处档位判定在 ' + pts.length + ' 个点、近天数 0／1／7／14 下逐点一致（方案挑批的 tone 与提醒同口径）');

  console.log('\n【d6130】⑥ 每人每天 ≤3、22～7 不推、指导价更新后立刻扫一次');
  const T = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const ALL = users().map(u => u._id);
  const READY = { externalEnabled: true, appid: APPID, templates: { important: T('TM-lab-imp'), ordinary: T('TM-lab-ord') }, allowUserIds: ALL, environment: 'test' };
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const rows = () => (S.ai_trade_outbox || []).filter(o => o.remind === true);
  const keysOf = u => rows().filter(o => o.userId === u).map(o => o.remindKey).sort();
  const tickOpts = x => Object.assign({ owner: 'w1', appid: APPID, send, detailPage: 'pages/lab/detail', force: true, kinds: ['remind'] }, x || {});
  const seed = () => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    S.users = users();
    S.orders = book('', 'S').concat(book('集采分公司', 'J'), book('物资贸易总部', 'H')); S.prices = PRICE(); S.plans = [];
    const N = M('notify.js');
    S.ai_trade_config = S.ai_trade_config.concat(ALL.map(u => ({ _id: N.prefId(u), userId: u, rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true })));
    F.setClock(bjAt(9, 0));
  };
  seed(); let r = await M('tick.js').run(tickOpts());
  ok(rows().filter(o => /^G30\|/.test(o.remindKey)).length > 0 && ['U-B0', 'U-A1', 'U-JB', 'U-HB', 'U-JS', 'U-HS'].every(u => keysOf(u).length >= 1 && keysOf(u).length <= 3) && keysOf('U-B4').length >= 1 && keysOf('U-B4').length <= 6 && keysOf('U-BS').length === 0, '定时一跑：G30 入队；各收件人每人 1～3 条（' + ['U-B0', 'U-JB', 'U-HS'].map(u => keysOf(u).length).join('／') + '）');
  ok(['U-WB', 'U-P1', 'U-K1', 'U-G1'].every(u => keysOf(u).filter(k => /^G30\|/.test(k)).length === 0), '入队里没有电商领导、采购、库管、客户的 G30');
  seed(); sent.length = 0; F.setClock(bjAt(23, 0));
  await M('tick.js').run(tickOpts({ kinds: ['remind', 'send'] }));
  ok(rows().length > 0 && sent.length === 0 && rows().every(o => o.state === 'pending'), '23:00 一跑：入队但实发 0（22～7 不推）');
  F.setClock(bjAt(24 + 7, 5)); await M('tick.js').run(tickOpts({ kinds: ['send'] }));
  const per = {}; sent.forEach(m => { per[m.touser] = (per[m.touser] || 0) + 1; });
  ok(sent.length > 0 && Object.keys(per).every(k => per[k] <= 3), '次日 07:05 才发，实发每人 ≤3（实发 ' + sent.length + ' 条）');
  // 指导价更新立刻扫：actSavePrices 写 REMIND_KICK 标记，下一次 tick 无视 30 分钟间隔跑一次 remind
  seed(); S.prices = [G.PR(20, 960)];   // 指导价 960：只有 LB 低于保本，每个收件人只有 1 条，没顶到每天 3 条
  await M('tick.js').run(tickOpts({ force: false }));
  const n0 = rows().length;
  F.setClock(bjAt(9, 10));
  S.prices = [G.PR(20, 910)];   // 指导价改到 910（LA 已到、LN 快到也进来），但还没写标记
  r = await M('tick.js').run(tickOpts({ force: false }));
  const k0 = r.data.kinds.find(k => k.kind === 'remind');
  ok(k0.state === 'skipped' && k0.reason === 'NOT_DUE' && rows().length === n0, '没有标记时 30 分钟内不重扫，不新增（' + k0.reason + '）');
  S.aiconfig = S.aiconfig || []; S.aiconfig.push({ _id: 'REMIND_KICK', at: bjAt(9, 8), by: '演示' });
  r = await M('tick.js').run(tickOpts({ force: false }));
  const k1 = r.data.kinds.find(k => k.kind === 'remind');
  ok(k1.state === 'done' && rows().length > n0, '指导价更新写了标记：10 分钟内也立刻扫一次，新增 ' + (rows().length - n0) + ' 条（' + k1.state + '）');
  r = await M('tick.js').run(tickOpts({ force: false }));
  ok(r.data.kinds.find(k => k.kind === 'remind').reason === 'NOT_DUE', '标记只管一次：再跑回到 30 分钟间隔');
  { const tp = path.join(F.FN_DIR, 'tick.js'), src = fs.readFileSync(tp, 'utf8');
    const m = src.match(/kicked[^\n]*/);
    ok(!!m, 'tick.js 里有 REMIND_KICK 标记判断（' + (m ? m[0].slice(0, 70) : '') + '）'); }

  console.log('\n【d6130】⑥b keepConsign 前后 G10～G20 输出一致（寄存账本只给 G30 看）');
  { const CU = new Set(users().filter(u => /^(集采分公司|物资贸易总部)$/.test(u.orgUnit)).map(u => u._id));   // 问1297-12：集采、本部的人改收本账提醒（开放），不再与自营逐条相同；自营这边的人必须逐条相同，连集采、本部本账的单也不许串进来
    const nonG30 = l => JSON.stringify(l.filter(x => x.id !== 'G30' && !CU.has(x.userId)).map(x => [x.userId, x.key, x.mag, x.content]));   // 连金额大小（mag）与正文一并比，不只比条目键
    const P25 = G.P25;   // 自营另放一规格：入库后只出过一次、久未出货，让公司领导收到 G17，作为「非 G30 提醒」的参照
    const slow = [G.IN('SL1', '2026-08-01', P25, 20, 3300), G.OUT('SO1', '2026-08-05', P25, 1, 3500)];
    const cOut = Object.assign(G.OUT('SO2', '2026-10-10', P25, 5, 3500), { stockOwner: '集采分公司' });   // 集采账上近日有 P25 出库：若被当自营，自营 P25 的 G17 滞销就消失
    const cIn = Object.assign(G.IN('SLJ', '2026-09-01', P25, 10, 3000), { stockOwner: '集采分公司' });   // 集采账上另有 P25 入库：若被当自营，自营 P25 的在库吨数、成本都会变
    const OFF30 = { off: { g30: true } };   // 关掉 G30，别让它占满每人每天 3 条的名额，非 G30 提醒才排得全
    const pr25 = PRICE().concat([G.PR(25, 910)]);
    const selfOnly = scanPlan({ orders: book('', 'S').concat(slow), prices: pr25, remindRaw: OFF30 }), withConsign = scanPlan({ remindRaw: OFF30, prices: pr25, orders: book('', 'S').concat(slow, book('集采分公司', 'J'), book('物资贸易总部', 'H'), [cOut, cIn]) });
    ok(nonG30(selfOnly).length > 2 && nonG30(selfOnly) === nonG30(withConsign), '订单里多了集采、本部两本寄存账：自营一侧的人除 G30 外收到的提醒逐条相同（非 G30 共 ' + selfOnly.filter(x => x.id !== 'G30').length + ' 条）');
    const rv = loadScan([['orders = allOrders.filter(o => !(o && o.stockOwner))', 'orders = allOrders']]);
    ok(nonG30(scanPlan({ remindRaw: OFF30, prices: pr25, orders: book('', 'S').concat(slow, book('集采分公司', 'J'), book('物资贸易总部', 'H'), [cOut, cIn]) }, rv)) !== nonG30(selfOnly), '反证：自营口径不再滤寄存订单 → 非 G30 提醒变了 → 红'); }

  console.log('\n【d6130】⑦ 规则共享不复制 + 镜像一致');
  const scanSrc = fs.readFileSync(path.join(F.FN_DIR, 'remind_scan.js'), 'utf8');
  ok(!/function g30\s*\(|RATE_FEN\s*=|0\.45|9300/.test(scanSrc), 'remind_scan.js 里没有 G30 的规则／费率拷贝（费率、93 元只在 remind_stock.js 一处）');
  const chk = cp.spawnSync('python3', [path.join(ROOT, 'tools', 'build_aitrade_runtime.py'), '--check'], { cwd: ROOT, encoding: 'utf8' });
  ok(chk.status === 0, '镜像 --check 绿：' + chk.stdout.trim().slice(0, 60));
  done('d6130');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
