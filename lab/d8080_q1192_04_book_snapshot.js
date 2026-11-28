// -*- coding: utf-8 -*-
// 问1192-04 d8080：出账稿（qLedgerDraft）按所选账取上周封存快照——自营＝role:boss、集采／本部＝unit:<单位>；没封、字段不合格、账本名不认都不回落自营。
// 资格：集采／本部账只给运维、领导且名单内的人；业务经理整账数不给（快照是整本账、不是他本人名下）。月度回顾（recap）读 ailogs、不是周快照，仍按问1192-03 拒。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const nodata = r => (r.ok === false && !r.data) || (r.ok === true && !!r.data && r.data.status === 'unavailable' && !r.data.cells);   // 问1293：并入 1231-01 后没封／不合格回「暂不可用」（ok 真、无数），原「ok 假、无数」同算拒；带数的回包一律红
const book = (o, unit, sale, mut) => { const d = JSON.parse(JSON.stringify(o)); d._id = 'unit:' + unit + '|2026-10-05|2026-10-11|1'; d.scopeKey = 'unit:' + unit; d.summary.saleFen = sale; if (mut) mut(d); return d; };
const seed = (extra) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  const o = F.orders(), self = F.sealed({ orders: o }, load('cloudfunctions/api/weeklyreport.js'));
  S.weekly_report_snap = [self, book(self, CS, 123456700)].concat(extra ? extra(self) : []); S.orders = o; S.plans = F.plans();
};
const call = async (ai, who, extra) => { as(who); return ai.main(Object.assign({ action: 'qLedgerDraft' }, extra || {})); };
const sale = r => r && r.data && r.data.cells && (r.data.cells.find(c => c.k === '收入') || {}).v;
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
(async () => {
  const ai = load('cloudfunctions/ai/index.js'); seed();
  let r = await call(ai, 'o-b', { book: CS }); ok(r.ok && sale(r) === '1,234,567' && r.data.book === CS, '1 领导点名集采：取集采账快照（收入 1,234,567，不是自营 8,500）：' + sale(r));
  r = await call(ai, 'o-a', { book: CS }); ok(r.ok && sale(r) === '1,234,567', '1b 运维点名集采：同');
  r = await call(ai, 'o-b', { book: HQ }); ok(nodata(r), '2 本部账没封：拒、无数，不回落自营');
  r = await call(ai, 'o-b', { book: 'self' }); ok(r.ok && sale(r) === '8,500', '3 自营：仍取自营快照（8,500）');
  r = await call(ai, 'o-b'); ok(r.ok && sale(r) === '8,500', '3b 不带 book：自营');
  r = await call(ai, 'o-s', { book: CS }); ok(nodata(r), '4 集采账的业务经理（本单位人）点名集采：整账数不给');
  r = await call(ai, 'o-s', { book: HQ }); ok(nodata(r), '4b 业务经理点名本部：同');
  // 字段不合格（没封／ready 假／complete 假／scopeKey 对不上）→ 拒
  for (const [lab, mut] of [['未封存', d => { d.snapshotStatus = 'draft'; }], ['ready 假', d => { d.ready = false; }], ['complete 假', d => { d.complete = false; }], ['scopeKey 串账', d => { d.scopeKey = 'role:boss'; }]]) {
    seed(self => [book(self, HQ, 999900, mut)]); r = await call(ai, 'o-b', { book: HQ }); ok(nodata(r), '5 本部快照' + lab + '：拒');
  }
  // 周期对不上（只封了别的周）→ 拒
  seed(self => [book(self, HQ, 999900, d => { d.period.current = ['2026-09-28', '2026-10-04']; d._id += 'x'; })]); r = await call(ai, 'o-b', { book: HQ }); ok(nodata(r), '5b 本部只有别的周快照：拒');
  // 读口：账本名不认 → null
  const WR = load('cloudfunctions/ai/weeklyreport.js'), rs = async () => ({ scopeKey: 'x', snapshotStatus: 'sealed', ready: true, complete: true }), wk = ['2026-10-05', '2026-10-11'];
  ok([ '集采', '贸易分公司', '', undefined, '乱写' ].every(b => WR.bookScopeKey(b) === null) && WR.bookScopeKey('山晋') === 'role:boss' && WR.bookScopeKey(CS) === 'unit:' + CS, '6 bookScopeKey：不认的名字 null、山晋＝自营');
  ok((await WR.readBookSnapshot(rs, '集采', wk)) === null && (await WR.readBookSnapshot(rs, CS, wk)) === null, '6b readBookSnapshot：不认的账 null；scopeKey 对不上 null');
  // MUT
  const pin1 = 'data.sealedWeekBoss(undefined, bk.scopeKey)'   /* 问1293：并入 1231-01 后按账取快照走 weekDocOf */, pin2 = "['admin', 'boss'].indexOf(me.role) < 0", pin3 = "if (!okDoc) doc = null;";
  [pin1, pin2, pin3].forEach((p, i) => ok(src.indexOf(p) > 0, '7 源码钉 ' + (i + 1)));
  const mut = async (label, from, to, fn) => { const ai2 = load('cloudfunctions/ai/index.js', { replace: [{ from, to }] }); seed(); const red = await fn(ai2); ok(red, '反证红：' + label); };
  await mut('集采账改读自营快照→收入变 8,500', pin1, 'data.sealedWeekBoss(undefined)', async a => sale(await call(a, 'o-b', { book: CS })) !== '1,234,567');
  // 角色闸（admin／boss）在函数入口的动作权限之后又加一道：入口已把业务经理挡在外面（4／4b 即证），这一道是兜底、变异无法单独证红，只留源码钉
  await mut('撤没封即拒→本部账给出空稿', pin3, 'if (false) doc = null;', async a => (await call(a, 'o-b', { book: HQ })).ok === true);
  console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
})();
