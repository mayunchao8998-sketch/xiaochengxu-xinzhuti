'use strict';
// -*- coding: utf-8 -*-
// d7422（问1192-04）：周报封存按三本账各封一份（自营 role:boss／集采分公司 unit:／物资贸易总部 unit:），不再依赖「单位领导在册」；
//   读口 readBookSnapshot 按账本名取、不认的账本名返回 null、不回落。仅本地桩。MUT：D7422_MUT=1 撤回「两本寄存账必封」，应红。
const fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D7422_MUT === '1';
let WRp = path.join(ROOT, 'cloudfunctions/api/weeklyseal.js'), tmpDir = null;
if (MUT) {   // 撤修：把两本寄存账必封改回只封单位领导所在单位
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7422-'));
  const src = path.join(ROOT, 'cloudfunctions/api');
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(tmpDir, f)); });
  const p = path.join(tmpDir, 'weeklyseal.js'), t = fs.readFileSync(p, 'utf8'), from = '[...new Set(units.concat(OU.CONSIGN_UNITS))].sort()';
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 weeklyseal.js');
  fs.writeFileSync(p, t.split(from).join('units'));
  WRp = p;
}
const WS = require(WRp), WR = require(path.join(MUT ? tmpDir : path.join(ROOT, 'cloudfunctions/api'), 'weeklyreport.js'));
let n = 0, bad = 0;
function ok(c, m) { n++; if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const SPEC = 'Φ16×9000', TODAY = '2026-09-30', JC = '集采分公司', BB = '物资贸易总部', SELF = '贸易分公司';
const add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
const inO = (id, unit, owner, w, c) => ({ _id: id, code: id.toUpperCase(), mode: 'in', date: '2026-07-01', orgUnit: unit, stockOwner: owner, items: [{ spec: SPEC, weight: w, costAmount: c, costPrice: c / w, settled: true }] });
const outO = (id, unit, owner, w) => ({ _id: id, code: id.toUpperCase(), mode: 'out', wbConfirmed: true, date: '2026-09-23', orgUnit: unit, stockOwner: owner, items: [{ spec: SPEC, weight: w, saleAmount: w * 4000 }] });
const src = rows => ({ rows, complete: true, stable: true });
// 自营：出 3 吨；集采：出 5 吨；本部：出 7 吨（三本账出库吨互不相同，能辨出各读到谁的）
const SELFROWS = [inO('s-in', SELF, '', 100, 300000), outO('s-out', SELF, '', 3)];
const CONSIGN = [inO('j-in', JC, JC, 100, 300000), outO('j-out', JC, JC, 5), inO('b-in', BB, BB, 100, 300000), outO('b-out', BB, BB, 7)];
const SOURCES = users => ({ orders: Object.assign(src(SELFROWS), { consignRows: CONSIGN }), prices: src([]), plans: src([]), millstock: src([{ _id: 'CONFIG', fundLimit: 2000000 }]), users: src(users) });
function fakeDb(store) {
  return { collection: () => ({
    add: async ({ data }) => { if (store.some(x => x._id === data._id)) { const e = new Error('dup'); e.errCode = -502001; throw e; } store.push(data); },
    doc: id => ({ get: async () => ({ data: store.find(x => x._id === id) }) }) }) };
}
const reader = store => async (scope, week) => store.filter(x => x.scopeKey === scope && x.period.current[0] === week[0] && x.period.current[1] === week[1] && x.snapshotStatus === 'sealed').sort((a, b) => b.revision - a.revision)[0] || null;
const run = (store, users) => WS.sealLastFullWeek(fakeDb(store), { today: TODAY, asOfMs: Date.parse('2026-09-30T02:15:00+08:00'), approvalHours: 24, budgetMs: 0, loadSources: async () => SOURCES(users), readSnapshot: reader(store) });
const WEEK = WR.periods({ kind: 'lastWeek' }, TODAY).current;

(async () => {
  console.log('\n【d7422】周报封存三本账各一份（问1192-04）');
  console.log('\n── 一 没有任何单位领导在册，三本账也各封一份 ──');
  const store = [], r = await run(store, [{ _id: 'b1', _openid: 'ob1', role: 'boss', orgUnit: '公司领导', status: 'active' }]);
  const scopes = store.filter(x => x.period.current[0] === WEEK[0]).map(x => x.scopeKey).sort();
  ok(r.ready === true && r.sealed === 3, '上周封 3 份（实得 ' + r.sealed + '，阻塞 ' + JSON.stringify(r.blocked) + '）');
  ok(scopes.join() === ['role:boss', 'unit:' + BB, 'unit:' + JC].sort().join(), 'scopeKey 恰为 自营 role:boss、集采、本部（实得 ' + scopes.join() + '）');
  const rd = book => WR.readBookSnapshot(reader(store), book, WEEK);
  const self = await rd('自营'), jc = await rd(JC), bb = await rd(BB), sj = await rd('山晋');
  console.log('  取到 ' + [self, jc, bb].map(x => x && x.summary && x.summary.quantityMilli).join('／'));
  ok(self && self.summary.quantityMilli === 3000, '自营快照出库 3 吨＝3000 毫吨');
  ok(jc && jc.summary.quantityMilli === 5000, '集采快照出库 5 吨＝5000 毫吨，不含自营、本部');
  ok(bb && bb.summary.quantityMilli === 7000, '本部快照出库 7 吨＝7000 毫吨，不含自营、集采');
  // 问1297-13：三本账封存快照都带风险事实（含已出库未开票）和 rtrend，别家数＝0
  [[self, 3000, '自营'], [jc, 5000, '集采'], [bb, 7000, '本部']].forEach(([x, m, nm]) => {
    ok(x && x.risk && x.risk.ver && x.risk.unbilled && x.risk.unbilled.milli === m && x.risk.unbilled.count === 1, nm + '快照 risk.unbilled 只含本账：1 笔 ' + m + ' 毫吨（别家＝0，实得 ' + JSON.stringify(x && x.risk && x.risk.unbilled) + '）');
    ok(x && x.rtrend && x.rtrend.ver, nm + '快照带 rtrend');
  });
  { const wsrc = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/weeklyreport.js'), 'utf8');   // 反证：恢复「单位口径一律不带」则上面红
    ok(!/risk: q\.inScope \? undefined/.test(wsrc) && !/rtrend: q\.inScope \? undefined/.test(wsrc), '源码不再对集采、本部口径吞掉 risk／rtrend'); }
  ok(sj && sj.scopeKey === 'role:boss', '「山晋」是自营别名，取 role:boss');
  ok(self.snapshotStatus === 'sealed' && self.period.current.join() === WEEK.join() && self.revision === 1 && typeof self.calculationVersion === 'string', '快照字段：snapshotStatus=sealed、period.current、revision、calculationVersion 齐');
  console.log('\n── 二 读口只认账本名，不回落 ──');
  ok((await rd('贸易分公司')) === null && (await rd('')) === null && (await rd(undefined)) === null && (await rd('集采')) === null, '不认的账本名（贸易分公司／空／undefined／集采）一律 null，不回落自营');
  ok((await WR.readBookSnapshot(reader(store), JC, ['2000-01-03', '2000-01-09'])) === null, '没封的周返回 null');
  ok((await WR.readBookSnapshot(null, JC, WEEK)) === null && (await WR.readBookSnapshot(reader(store), JC, null)) === null, '读函数缺失、周缺失返回 null');
  console.log('\n── 三 再跑一次幂等 ──');
  const r2 = await run(store, [{ _id: 'b1', _openid: 'ob1', role: 'boss', orgUnit: '公司领导', status: 'active' }]);
  ok(r2.existed === 3 && r2.sealed === 0, '再跑：3 份已存在、不重封（实得 existed ' + r2.existed + ' sealed ' + r2.sealed + '）');
  console.log('\n共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
