// d3653 问094-6-24：亏损风险、台账草稿、提醒趋势三块 AI 也接受「所选期」的实时快照（本周／本月／自选），权限与额度规矩不变。
//   公司领导、运维可读实时快照；单位领导、业务经理等一律拒；NO_QUOTA 同等；实时快照只能是本进程现算的（前端传来的、库里读出的都不算）。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.weekly_report_snap = [F.sealed()]; S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices();
};
const ACTS = ['qLossRisk', 'qLedgerDraft', 'qRemindTrend'];
async function suite(ai, tag) {
  seed();
  for (const act of ACTS) {
    for (const o of ['o-b', 'o-a']) {
      for (const k of ['week', 'month']) {
        as(o); const r = await ai.main({ action: act, period: { kind: k } });
        const js = JSON.stringify(r && r.data || {});
        ok(r.ok && r.data.status === 'ok' && /实时/.test(js) && !/"asOfText":"[^"]*（封存）/.test(js), tag + act + ' ' + o + ' ' + k + '：读到实时快照（出处写「实时，未封存」）');
      }
    }
    as('o-b'); const m = await ai.main({ action: act, period: { kind: 'month' } });
    as('o-b'); const w = await ai.main({ action: act, period: { kind: 'week' } });
    const mj = JSON.stringify(m.data || {}), wj = JSON.stringify(w.data || {});
    ok(act === 'qRemindTrend' ? (mj !== wj && !/"period":\["2026-10-05"/.test(mj)) : /2026-10-01/.test(mj), tag + act + ' 本月：按所选期现算（期间起日 10-01，不是封存的上周 10-05；提醒趋势无期间字段，改核本月与本周回包不同）');
    as('o-b'); const lw = await ai.main({ action: act, period: { kind: 'lastWeek' } });
    ok(lw.ok && !/实时，未封存|"live":true/.test(JSON.stringify(lw.data || {})), tag + act + ' 上周：仍读封存快照，不现算');
    as('o-b'); const none = await ai.main({ action: act });
    ok(none.ok && !/实时，未封存|"live":true/.test(JSON.stringify(none.data || {})), tag + act + ' 不带 period：仍读封存快照');
    as('o-b'); const forged = await ai.main({ action: act, period: { kind: 'week' }, live: true, doc: { live: true, scopeKey: 'role:boss', ready: true, complete: true, snapshotStatus: 'preview_not_sealed' }, snap: { live: true } });
    ok(forged.ok && !/"rows":\[\{"spec":"伪造/.test(JSON.stringify(forged.data || {})), tag + act + ' 前端自带的「快照」不被采信（回包仍是本进程现算的）');
    as('o-b'); const wrongK = await ai.main({ action: act, period: { kind: 'x' } });
    ok(!(wrongK.ok && wrongK.data && wrongK.data.status === 'ok' && /实时/.test(JSON.stringify(wrongK.data))), tag + act + ' 乱写 kind：不出数');
    for (const o of ['o-bE', 'o-s', 'o-g', 'o-w', 'o-nobody']) {
      as(o); const r = await ai.main({ action: act, period: { kind: 'week' } });
      ok(!r.ok && !/Φ|rows|items|实时/.test(JSON.stringify(r.data || {})), tag + act + ' ' + o + ' 被拒且无数（' + (r.msg || r.err || '') + '）');
    }
    ok(ai._t.NO_QUOTA.indexOf(act) >= 0, tag + act + ' 仍不占模型额度');
    ok(JSON.stringify(ai._t.ALLOW[act]) === '["boss","admin"]', tag + act + ' 岗位表仍只有 boss／admin（实得 ' + JSON.stringify(ai._t.ALLOW[act]) + '）');
  }
}
(async () => {
  console.log('\n【d3653】问094-6-24 AI 三块接实时快照');
  const ai = load('cloudfunctions/ai/index.js');
  await suite(ai, '');
  // isLive 只认本进程造的：手写一个长得一模一样的对象不算
  const LD = require('../cloudfunctions/ai/weeklive.js');
  ok(LD.isLive({ live: true, snapshotStatus: 'preview_not_sealed', scopeKey: 'role:boss', ready: true, complete: true, period: { kind: 'week' }, sourceHash: 'a'.repeat(64) }) === false, 'isLive：手写的、长得像实时快照的对象不算');
  ok(LD.snapOk({ live: true, snapshotStatus: 'preview_not_sealed', scopeKey: 'role:boss', ready: true, complete: true, period: { kind: 'week' }, sourceHash: 'a'.repeat(64) }) === false, 'snapOk：手写的实时快照不放行');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (tag, from, to) => {
    let i2; try { i2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); } catch (e) { ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2, ''); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  await rev('三块都退回只读封存', "if (!LD.wantsLive(period)) return data.sealedWeekBoss(undefined, bk.scopeKey);", "return data.sealedWeekBoss();");
  await rev('分公司领导也给（亏损风险）', "qLossRisk: async (me, e) => {   // 2026-10-16 G05/G09：上周只认封存周报快照；2026-10-24 问094-6-24 起所选期为本周／本月／自选时认本进程现算的实时快照；读不到就暂不可算；贸易分公司／科室领导一律不给\n    { const bd = bookDeny(me, e); if (bd) return bd; }   // 问1231-01\n    if (me.role === 'boss' && data.unitScope(me)) return fail('没有权限，请联系运维开通');", "qLossRisk: async (me, e) => {\n    { const bd = bookDeny(me, e); if (bd) return bd; }   // 问1231-01");
  // weeklive：去掉 WeakSet 登记校验后，手写对象会被放行 → 必须红
  const tmp = path.join(__dirname, '..', 'cloudfunctions/ai/_d3653_weeklive.js');
  try {
    fs.writeFileSync(tmp, fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/weeklive.js'), 'utf8').replace('MADE.has(doc) && doc.live === true', 'doc.live === true'));
    const L2 = require(tmp);
    ok(L2.isLive({ live: true, snapshotStatus: 'preview_not_sealed', scopeKey: 'role:boss', ready: true, complete: true, period: { kind: 'week' }, sourceHash: 'a'.repeat(64) }) === true, '反证 去掉本进程登记校验：手写对象被放行（用来证明上面那条断言能红）');
  } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
  console.log(bad ? ('\n❌ d3653 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d3653 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
