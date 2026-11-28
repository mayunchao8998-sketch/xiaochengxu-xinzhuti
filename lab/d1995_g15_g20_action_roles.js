// d1995 · G15～G20 动作 qRemind 的岗位与隔离：公司领导／运维全给；采购岗只有 G19、G20（无毛利）；业务经理只有 G18；
//   分公司／科室领导只给 G16 库龄档（d1997 另测）；库管、客户、闻喜库、没登录一律拒；不占模型额度；封存快照读不到时 G15/G16 不出、不编。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const seed = snap => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '电商分公司' }), U('s', 'sales'), U('k', 'keeper'), U('p', 'purchase'), U('g', 'guest', { company: '甲公司' }), U('w', 'wenxi')];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = snap ? [F.sealed()] : []; S.orders = snap ? F.orders() : F.orders().concat([{ _id: 'BAD', code: 'BAD', mode: 'out', wbConfirmed: true, date: '2026-10-09', voided: false, items: [{ spec: '', weight: 1, saleAmount: 1 }] }]); S.plans = F.plans(); S.prices = F.prices();
};
async function suite(ai) {
  seed(true);
  for (const o of ['o-k', 'o-g', 'o-w', 'o-nobody']) { as(o); const r = await ai.main({ action: 'qRemind' }); ok(!r.ok && !/Φ|7850|items|账面成本层/.test(JSON.stringify(r)), '1 ' + o + ' 被拒且返回无规格／数字（' + (r.msg || r.err || '') + '）'); }
  as('o-b'); const b = await ai.main({ action: 'qRemind' });
  const ids = b.ok ? b.data.items.map(x => x.id) : [];
  ok(b.ok && ids.indexOf('G15') >= 0 && ids.indexOf('G16') >= 0 && Array.isArray(b.data.slow) && b.data.slow.length === 0, '2 公司领导：G15、G16 有，G17 滞销给出数组（演练订单里只有 Φ25 出过货且才 7 天，故 0 个）（实得 ' + ids + ' / slow ' + (b.ok && b.data.slow && b.data.slow.length) + '）');
  as('o-a'); ok((await ai.main({ action: 'qRemind' })).ok, '3 运维可读');
  as('o-p'); const p = await ai.main({ action: 'qRemind' });
  ok(p.ok && p.data.items.every(x => x.id === 'G19' || x.id === 'G20') && !/Φ20×12000.*7,850|totalFen|missFen/.test(JSON.stringify(p)), '4 采购岗只有 G19／G20，没有 G15／G16 的成本金额（实得 ' + (p.ok && p.data.items.map(x => x.id)) + '）');
  as('o-s'); const s = await ai.main({ action: 'qRemind' });
  ok(s.ok && s.data.items.length === 0 && s.data.slow === undefined, '5 业务经理拿不到库存成本类提醒（实得 ' + (s.ok && s.data.items.length) + ' 条）');
  ok(ai._t.NO_QUOTA.indexOf('qRemind') >= 0, '6 qRemind 不占模型额度');
  ok(JSON.stringify(ai._t.ALLOW.qRemind) === '["boss","admin","purchase","sales"]', '7 岗位表（实得 ' + JSON.stringify(ai._t.ALLOW.qRemind) + '）');
  seed(false); as('o-b'); const e = await ai.main({ action: 'qRemind' });
  ok(e.ok && e.data.items.filter(x => x.id === 'G15' || x.id === 'G16').length === 0, '8 实时在库层算不出（FIFO 有坏单）且封存快照读不到：G15／G16 不出、不编（实得 ' + (e.ok && e.data.items.length) + ' 条）');
}
(async () => {
  console.log('\n【d1995】G15～G20 动作与岗位');
  await suite(load('cloudfunctions/ai/index.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let i2; try { i2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('库管也给', "qRemind:      ['boss', 'admin', 'purchase', 'sales'],", "qRemind:      ['boss', 'admin', 'purchase', 'sales', 'keeper', 'guest'],");
  await rev('占额度', "'qRisk', 'qRemind', 'qDaily'", "'qRisk', 'qDaily'");
  console.log(bad ? ('\n❌ d1995 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d1995 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
