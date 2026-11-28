// -*- coding: utf-8 -*-
// d6211 · 问810：已封存的周报／月报页顶「截至」不该写封存时刻（次日 02:15），要写期末日 24:00（已封存）；实时页照旧写取数时刻、不出现「已封存」。
//   根因：页顶 stamps.asOf 直接取 asOfBJ；封存快照的 asOfBJ 是定时任务（每天 02:15）生成快照的时刻，不是数据截止点。
//   修法：pages/report/index.js asOfStamp；ai 侧 weekrisk／ledgerdraft 的封存 asOfText 同口径（改 cloudfunctions/ai，需部署）。
//   反证：D6211_MUT 内存替换，逐条撤掉后本演练必须变红。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6211_q810_sealed_asof_stamp.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D6211_MUT ? JSON.parse(process.env.D6211_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync, doit = (f, t) => { MUT.list.forEach(u => { if (f.endsWith(u.file)) { if (t.indexOf(u.from) < 0) { console.log('反证锚点没找到：' + u.file); process.exit(3); } t = t.split(u.from).join(u.to); } }); return t; };
  fs.readFileSync = function (f) { const s = orig.apply(fs, arguments); const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : ''; if (!fp || !MUT.list.some(u => fp.endsWith(u.file))) return s; const t = doit(fp, String(s)); return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t); };
  const M = require('module'), js = M._extensions['.js'];
  M._extensions['.js'] = function (mod, filename) { const fp = filename.replace(/\\/g, '/'); if (!MUT.list.some(u => fp.endsWith(u.file))) return js(mod, filename); mod._compile(doit(fp, orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load } = require('./load');
const { mkPage } = require('./mpload');
const F = require('./g56_fixture');
const W = require('../cloudfunctions/api/weeklyreport');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
const BOSS = { _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' };
const source = rows => ({ complete: true, stable: true, rows });
const docs = [
  { _id: 'i1', code: 'IN-A', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 25, settled: true, costPrice: 3000, costAmount: 75000 }] },
  { _id: 'o1', code: 'OUT-A', mode: 'out', date: '2026-10-28', orgUnit: '电商分公司', salesOpenid: 'FAKE_openid_a', payStatus: 'unpaid', items: [{ spec: 'Φ16×9000', weight: 10, saleAmount: 33000 }] }
];
const input = { sources: { orders: source(docs), prices: source([]), plans: source([]),
  users: source([{ _id: 'manager-a', _openid: 'FAKE_openid_a', role: 'sales', status: 'active', name: 'FAKE_经理甲' }]),
  millstock: source([{ _id: 'CONFIG', fundBatches: [{ amount: 200000 }] }]) }, today: '2026-11-02', asOfMs: Date.parse('2026-11-01T18:15:00Z'),
  period: { kind: 'custom', start: '2026-10-26', end: '2026-11-01' }, comparePeriod: ['2026-10-19', '2026-10-25'] };
const BASE = W.build(input);
const mk = (status, kind, cur, asOf) => { const r = JSON.parse(JSON.stringify(BASE)); r.snapshotStatus = status; r.asOfBJ = asOf; r.period = Object.assign({}, r.period, { kind: kind, current: cur }); return r; };
async function open(reply) {
  wx._store = { user_role: BOSS.role };
  wx.getDeviceInfo = () => ({ benchmarkLevel: 50 });
  const P = mkPage('pages/report/index.js', { me: BOSS, fetchMe: async () => BOSS, call: a => a === 'qWeeklyReport' ? Promise.resolve(JSON.parse(JSON.stringify(reply))) : Promise.resolve(a === 'qTrace' ? { people: [], pending: [] } : null) });
  P.onLoad({}); await settle(); return P;
}
async function main() {
  // 1～3 页顶不再写「截至…」（问976）：封存页、月报、实时页一律没有 asOf 字段
  for (const [st, kd, cur, t] of [['sealed', 'lastWeek', ['2026-10-26', '2026-11-01'], '2026-11-02 02:15'], ['sealed', 'month', ['2026-10-01', '2026-10-31'], '2026-11-01 02:15'], ['preview_not_sealed', 'week', ['2026-11-02', '2026-11-08'], '2026-11-04 10:30'], ['preview_not_sealed', 'month', ['2026-11-01', '2026-11-30'], '2026-11-04 10:30']]) {
    const P = await open(mk(st, kd, cur, t));
    ok('A.' + st + kd, P.data.v.stamps.asOf === undefined, '页顶无截至印记（' + st + '／' + kd + '）');
  }
  // 4 ai 侧封存口径
  const WK = load('cloudfunctions/ai/weekrisk.js'), LD = load('cloudfunctions/ai/ledgerdraft.js');
  const doc = F.sealed(); const end = doc.period.current[1];
  const r = WK.fromSnapshot(doc);
  ok('D1.风险排行', r.asOfText === '数据截至 ' + end + ' 24:00（已封存）' && !/02:15/.test(r.asOfText) && (typeof doc.asOfBJ !== 'string' || r.asOfText.indexOf(doc.asOfBJ) < 0), 'ai 风险排行封存口径＝期末日 24:00（实得 ' + r.asOfText + '）');
  const d = LD.draft(doc, null, {});
  ok('D2.出账稿', d.asOfText === '数据截至 ' + end + ' 24:00（已封存）' && !/实时/.test(d.asOfText), 'ai 出账稿封存口径同上（实得 ' + d.asOfText + '）');
  // 5 源码层：api／ai 两份 weeklyreport.js 保持逐字相同
  const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ok('E1.副本相同', rd('cloudfunctions/api/weeklyreport.js') === rd('cloudfunctions/ai/weeklyreport.js'), 'api 与 ai 的 weeklyreport.js 逐字相同（本次未动）');
}
const R_ = 'miniprogram/pages/report/index.js', AI_ = 'cloudfunctions/ai/';
const MUTS = [
  ['页顶截至字段加回', R_, "      cmpOdd: !!(period", "      asOf: 'x', cmpOdd: !!(period"],
  ['风险排行回老写法', AI_ + 'weekrisk.js', "(LD.isLive(doc) ? (typeof doc.asOfBJ === 'string' ? doc.asOfBJ : r.cutoff) : doc.period.current[1] + ' 24:00')", "(typeof doc.asOfBJ === 'string' ? doc.asOfBJ : r.cutoff)"],
  ['出账稿回老写法', AI_ + 'ledgerdraft.js', "(cur.live ? (typeof curDoc.asOfBJ === 'string' ? curDoc.asOfBJ : cur.period[1]) : cur.period[1] + ' 24:00')", "(typeof curDoc.asOfBJ === 'string' ? curDoc.asOfBJ : cur.period[1])"]
];
main().then(async () => {
  if (MUT) process.exit(bad ? 1 : 0);
  if (bad) { console.log('❌ d6211 有 ' + bad + ' 条红'); process.exit(1); }
  let red = 0;
  for (const [name, file, from, to] of MUTS) {
    const r = cp.spawnSync(process.execPath, [__filename], { timeout: 150000, env: Object.assign({}, process.env, { D6211_MUT: JSON.stringify({ list: [{ file, from, to }] }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    console.log('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  }
  console.log(red === MUTS.length ? '✅ d6211 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d6211 反证只红了 ' + red + '/' + MUTS.length);
  process.exit(red === MUTS.length ? 0 : 1);
}).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
