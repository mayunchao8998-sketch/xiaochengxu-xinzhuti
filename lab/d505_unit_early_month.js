// d505 · 分公司领导窗口在月初头 7 天的口径（2026-10-03；d174/d266/d266b 红的根因反证）
// 187 补二 A：分公司/科室领导「本周」窗口过 unitSpan——起日前一天、止日须是能取的时点（ucPointOk），月初头几天本周跨月，退成上月整月，
// 答案不含今天的单（防挨天两份相减倒推单日）；日报那句写实际起止，不叫「本周」。月中本周窗口完整，叫「本周」。
// 做法：同一份造数在子进程里按不同固定时刻各跑一遍（FIXED_NOW），看贸易分公司领导的日报 unitNote。
const path = require('path'), cp = require('child_process');
if (process.argv[2] === '--child') {
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths();
  process.env.FIXED_NOW = process.argv[3];
  require('./clock_fixed');
  const { load, S, as } = require('./load');
  const ai = load('cloudfunctions/ai/index.js');
  const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  (async () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [{ _id: 'u-bE', _openid: 'o-bE', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
    ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'plans', 'prices', 'oplogs', 'requests', 'counters'].forEach(c => { S[c] = []; });
    S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false }];
    S.aidaily = [{ _id: today(), day: today(), status: 'done', aiOk: true, bands: [], advices: [], fund: {}, oldest: {}, market: '行情' }];
    const t = today();
    const OUT = (id, date, unit, w, price) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date, party: '甲客户', salesOpenid: 'o-s', orgUnit: unit,
      items: [{ spec: 'Φ12×9000', weight: w, pieces: 5, salePrice: price, saleAmount: Math.round(w * price * 100) / 100 }], totalWeight: w, totalSale: Math.round(w * price * 100) / 100 });
    S.orders = [OUT('t1', t, '贸易分公司', 12.345, 3637)];
    S.plans = [{ _id: 'pl1', status: 'pending', orgUnit: '贸易分公司', salesOpenid: 'o-s', items: [] }];
    as('o-bE');
    const r = await ai.main({ action: 'qDaily' });
    console.log('RESULT ' + JSON.stringify({ today: t, ok: r.ok, note: (r.data || {}).unitNote || '' }));
  })().catch(e => { console.log('RESULT ' + JSON.stringify({ err: String(e) })); });
} else {
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const run = iso => {
    const o = cp.spawnSync(process.execPath, [__filename, '--child', iso], { encoding: 'utf8' });
    const m = /RESULT (.*)/.exec(o.stdout || '');
    return m ? JSON.parse(m[1]) : { err: (o.stderr || o.stdout || '').slice(0, 300) };
  };
  console.log('\n【d505】分公司领导日报·月初头 7 天口径');
  const mid = run('2026-09-23T02:00:00Z');     // 周三，月中
  ok(mid.ok && /^贸易分公司本周销售 12\.345 吨/.test(mid.note), '月中（09-23 周三）：「贸易分公司本周销售 12.345 吨…」叫本周，含今天的单（现在：' + (mid.note || mid.err) + '）');
  ok(/待审批计划 1 张/.test(mid.note || ''), '月中：待审批计划 1 张');
  for (const [iso, nm] of [['2026-10-01T02:00:00Z', '10-01 周四'], ['2026-10-03T02:00:00Z', '10-03 周六']]) {
    const e = run(iso);
    ok(e.ok && /^贸易分公司2026-09-01 至 2026-09-30销售 0\.000 吨/.test(e.note), '月初头 7 天（' + nm + '）：窗口退成上月整月，写实际起止、不叫「本周」，且不含今天的单——防单日倒推（现在：' + (e.note || e.err) + '）');
    ok(/待审批计划 1 张/.test(e.note || ''), nm + '：待审批计划照给 1 张');
  }
  // 10-04用户定：月初头7天一律停上月末，10-07也不能放出本月逐日窗口。
  const w2 = run('2026-10-07T02:00:00Z');
  ok(w2.ok && /^贸易分公司2026-09-01 至 2026-09-30销售 0\.000 吨/.test(w2.note), '10-07仍停上月末，不暴露本月当天交易（现在：' + (w2.note || w2.err) + '）');
  const later = run('2026-10-14T02:00:00Z');   // 周三；上周日 10-11 离月初 11 天，本周完整
  ok(later.ok && /^贸易分公司本周销售 12\.345 吨/.test(later.note), '10-14 周三：本周窗口完整，叫本周、含今天的单（现在：' + (later.note || later.err) + '）');
  console.log(bad ? '\n❌ d505 有 ' + bad + ' 处不对' : '\n✅ d505 全部通过');
  process.exit(bad ? 1 : 0);
}
