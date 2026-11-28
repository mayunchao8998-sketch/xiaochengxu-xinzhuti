// d1912 · 2026-10-16 G05 排行与「只认封存快照」（ai/weekrisk.fromSnapshot、ai/data.sealedWeekBoss、动作 qLossRisk）
// 样本见 g56_fixture.js：Φ20 浮亏 −7850 元（125 吨 910 现价 vs 成本 121600）、Φ16 浮亏 −100 元，Φ25 不亏不上榜。
//   1 排行：Φ20 第 1、Φ16 第 2；Φ25 不在榜；浮亏元数 −7850／−100；每行带 G03 卖还是压（现在卖／压 30 天／压 60 天）
//     Φ20 取 40 吨（最老一层）@910：成本 900，现在卖 +400；利息 40×0.45×30＝540 → −140；60 天 1080 → −680
//     Φ16 10 吨@940：成本 950，−100；利息 135 → −235；270 → −370
//   2 asOfText 写「数据截至 …」；rangeLabel 为「挂牌价统计，不是成交预测」；标签不写成交预测
//   3 只认封存：库里同时有一份更新的、未封存（preview_not_sealed）的快照，不能选它；读不到任何快照 → 暂不可算，rows 为空
//   4 旧快照没有 risk → 暂不可算（不回落实时）；快照读失败 → 暂不可算
//   5 事后业务数据变了（再来一批入库）不改输出：读的是封存值
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = (snaps, extra) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  S.weekly_report_snap = snaps; S.orders = F.orders(); S.plans = F.plans();
  if (extra) extra();
};
const pn = t => (t.cases || []).map(c => c.pnl).join('/');
async function suite(WK, DATA, tag) {
  const doc = F.sealed();
  const r = WK.fromSnapshot(doc);
  ok(r.status === 'ok' && r.rows.map(x => x.spec).join() === 'Φ20×12000,Φ16×9000' && r.rows.map(x => x.rank).join() === '1,2', tag + '1 排行：Φ20 第 1、Φ16 第 2，Φ25 不上榜（实得 ' + r.rows.map(x => x.spec + '#' + x.rank) + '）');
  ok(r.rows[0].floatYuan === -7850 && r.rows[1].floatYuan === -100, tag + '1b 浮亏 −7850／−100 元（实得 ' + r.rows.map(x => x.floatYuan) + '）');
  ok(pn(r.rows[0].test) === '400/-140/-680' && pn(r.rows[1].test) === '-100/-235/-370', tag + '1c 每行卖还是压：Φ20 400／−140／−680，Φ16 −100／−235／−370（实得 ' + pn(r.rows[0].test) + ' ； ' + pn(r.rows[1].test) + '）');
  ok(/^数据截至 /.test(r.asOfText) && r.rows[0].test.rangeLabel === '挂牌价统计，不是成交预测' && !/成交预测(?!$)/.test(r.asOfText), tag + '2 带「数据截至」和「挂牌价统计，不是成交预测」（实得 ' + r.asOfText + '）');
  // 3 只认封存
  const preview = Object.assign({}, F.sealed(), { _id: 'role:boss|2026-10-12|2026-10-18|1', snapshotStatus: 'preview_not_sealed', period: { kind: 'lastWeek', current: ['2026-10-12', '2026-10-18'], compare: ['2026-10-05', '2026-10-11'] } });
  seed([doc, preview]);
  const pick = await DATA.sealedWeekBoss();
  ok(pick && pick.snapshotStatus === 'sealed' && pick.period.current[0] === '2026-10-05', tag + '3 库里有更新的未封存快照，不选它，选封存的（实得 ' + (pick && pick.snapshotStatus + '/' + pick.period.current[0]) + '）');
  seed([]);
  const none = WK.fromSnapshot(await DATA.sealedWeekBoss());
  ok(none.status === 'unavailable' && none.rows.length === 0 && none.items.length === 0, tag + '3b 没有任何快照：暂不可算，不出行不出条目');
  const old = F.sealed({ mut: d => { delete d.risk; return d; } });
  const o = WK.fromSnapshot(old);
  ok(o.status === 'unavailable' && o.reason === 'NO_RISK_IN_SNAPSHOT' && o.rows.length === 0, tag + '4 旧快照没有 risk：暂不可算（' + o.reason + '），不回落实时数据');
  const bf = F.sealed({ mut: d => { d.risk = { ver: 'g05-1', status: 'unavailable', reasons: ['BACKFILL'] }; return d; } });
  ok(WK.fromSnapshot(bf).status === 'unavailable' && WK.fromSnapshot(bf).reason === 'BACKFILL', tag + '4b 补封快照：暂不可算（BACKFILL）');
  const wv = WK.fromSnapshot(F.sealed({ mut: d => { d.risk.ver = 'g05-0'; return d; } }));
  ok(wv.status === 'unavailable' && wv.reason === 'NO_RISK_IN_SNAPSHOT' && wv.rows.length === 0, tag + '4d 版本不符的 risk：暂不可算，不硬算');
  S.__throwOn = { weekly_report_snap: 'boom' };
  const dn = await DATA.sealedWeekBoss(); S.__throwOn = null;
  ok(dn === null && WK.fromSnapshot(dn).status === 'unavailable', tag + '4c 快照读失败：暂不可算');
  // 5 事后数据变了不影响
  const r2 = WK.fromSnapshot(JSON.parse(JSON.stringify(doc)));
  F.orders().push(F.IN('Z', '2026-10-13', F.P20, 500, 800));
  ok(JSON.stringify(r2) === JSON.stringify(r), tag + '5 同一份封存快照输出逐字相同（事后业务数据不参与）');
}
(async () => {
  console.log('\n【d1912】G05 排行与只认封存快照');
  const WK = load('cloudfunctions/ai/weekrisk.js'), DATA = load('cloudfunctions/ai/data.js');
  await suite(WK, DATA, '');
  // 动作入口
  const ai = load('cloudfunctions/ai/index.js');
  seed([F.sealed()]); as('o-b');
  const a = await ai.main({ action: 'qLossRisk' });
  ok(a.ok && a.data.status === 'ok' && a.data.rows.length === 2 && /^数据截至/.test(a.data.asOfText) && a.data.items.map(x => x.code).join() === 'lossOrders,lossRisk,priceDrop,interest,conflict', '6 动作 qLossRisk 公司领导：2 行、五类条目（实得 ' + (a.ok ? a.data.items.map(x => x.code) : a.msg) + '）');
  seed([]); as('o-b');
  const b = await ai.main({ action: 'qLossRisk' });
  ok(b.ok && b.data.status === 'unavailable' && b.data.rows.length === 0, '6b 没有封存快照：动作返回暂不可算');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, file, from, to) => {
    let a2, d2; try { a2 = file === 'weekrisk' ? load('cloudfunctions/ai/weekrisk.js', { replace: [{ from, to }] }) : WK; d2 = file === 'data' ? load('cloudfunctions/ai/data.js', { replace: [{ from, to }] }) : DATA; } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(a2, d2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('排序反了', 'weekrisk', 'rows.sort((a, b) => a.floatFen - b.floatFen', 'rows.sort((a, b) => b.floatFen - a.floatFen');
  await rev('不写数据截至', 'weekrisk', "asOfText: '数据截至 '", "asOfText: '截至 '");
  await rev('未封存也选', 'data', "x.snapshotStatus === 'sealed' && x.period", 'x.period');
  await rev('旧快照也算', 'weekrisk', "if (!r || r.ver !== RISK_VER) return { ok: false, reason: 'NO_RISK_IN_SNAPSHOT' };", 'if (!r) return { ok: false, reason: "NO_RISK_IN_SNAPSHOT" };');
  await rev('读失败当没有且往下', 'data', "try { rows = await all('weekly_report_snap', { scopeKey: scopeKey || 'role:boss' }); } catch (e) { return null; }", "try { rows = await all('weekly_report_snap', { scopeKey: scopeKey || 'role:boss' }); } catch (e) { rows = [{ snapshotStatus: 'sealed', period: { kind: 'lastWeek', current: ['2026-10-05', '2026-10-11'] } }]; }");
  console.log(bad ? ('\n❌ d1912 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1912 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
