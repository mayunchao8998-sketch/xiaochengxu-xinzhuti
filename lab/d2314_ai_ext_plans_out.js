// d2314 · 2026-10-17 外部单位寄存 · AI 自营事实不含外部货主的计划（cloudfunctions/ai/data.js scopedPlans）
// 外部货主＝stockOwner 非空、不是公司名、不在 ORG_UNITS 与 ORG_EVER（与 api 外部判定一致）。
// 反证：撤掉 scopedPlans 里的外部过滤，对应断言必须变红（锚点找不到算失败）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S, load } = require('./load');
const OU = require('../cloudfunctions/ai/orgunits.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 2026-10-31 单位取在用且自营的两个（物资贸易总部已是寄存专用、电商分公司已取消）；曾用名取 ORG_EVER 里已取消的第一个
const LIVE = OU.ORG_UNITS.filter(u => OU.ORG_CANCELLED.indexOf(u) < 0 && !OU.isConsignUnit(u) && u !== OU.TOP_UNIT);
// 2026-11-21 问1169：问1085 后物资贸易总部＝本部（寄存账），LIVE 里已没有它；host-own／本部领导／本部库管必须落在本部单位上，不能再借 LIVE[0]（那是贸易分公司）
const HQ = OU.ORG_UNITS.filter(u => OU.ORG_CANCELLED.indexOf(u) < 0 && OU.isConsignUnit(u) && u !== '集采分公司')[0];
const H = LIVE[0], T = LIVE[1], X1 = '外部甲货栈', EVER = (OU.ORG_EVER || []).filter(u => OU.ORG_CANCELLED.indexOf(u) >= 0)[0];

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.plans = [
    { _id: 'self-h', status: 'pending', orgUnit: H, salesOpenid: 'o-s1' },
    { _id: 'self-t', status: 'pending', orgUnit: T, salesOpenid: 'o-s2' },
    { _id: 'co', status: 'pending', stockOwner: OU.INTERNAL_COMPANY, orgUnit: H, salesOpenid: 'o-s1' },
    { _id: 'unit-consign', status: 'pending', stockOwner: T, orgUnit: H, salesOpenid: 'o-s1' },
    { _id: 'host-own', status: 'pending', stockOwner: HQ, orgUnit: HQ, salesOpenid: 'o-s1' },   // 2026-10-31 问200：物资贸易总部本部账（货主＝本部）
    { _id: 'ext-h', status: 'pending', stockOwner: X1, stockHost: H, orgUnit: H, salesOpenid: 'o-s1' },
    { _id: 'ext-nohost', status: 'pending', stockOwner: X1, orgUnit: H, salesOpenid: 'o-s1' }
  ];
  if (EVER) S.plans.push({ _id: 'ever', status: 'pending', stockOwner: EVER, orgUnit: H, salesOpenid: 'o-s1' });
}
const ids = a => a.map(x => x._id).sort().join(',');
async function runAll(data) {
  const res = [], k = (c, m) => res.push({ c: !!c, m });
  seed();
  const admin = { role: 'admin', _openid: 'o-a' }, boss = { role: 'boss', orgUnit: '公司领导', _openid: 'o-b' }, bossH = { role: 'boss', orgUnit: HQ, _openid: 'o-bh' };
  const sales = { role: 'sales', _openid: 'o-s1', name: '甲' }, keeper = { role: 'keeper', _openid: 'o-k', orgUnit: HQ };
  const mustHave = ['self-h', 'co', 'unit-consign'];
  const noExt = s => s.indexOf('ext-h') < 0 && s.indexOf('ext-nohost') < 0;
  let s = ids(await data.scopedPlans(admin)); k(noExt(s) && s.indexOf('host-own') < 0 && s.indexOf('self-h') >= 0 && s.indexOf('self-t') >= 0 && mustHave.every(x => s.indexOf(x) >= 0), '1 运维：外部货主计划不进（' + s + '）');
  s = ids(await data.scopedPlans(boss)); k(noExt(s) && s.indexOf('host-own') < 0 && s.indexOf('self-t') >= 0, '2 公司领导：不进（' + s + '）');
  s = ids(await data.scopedPlans(bossH)); k(noExt(s) && s === 'host-own', '3 本部单位领导（问200 起只看本部账）：外部不进、自营和他单位也不进，只剩货主＝本部的计划（' + s + '）');
  s = ids(await data.scopedPlans(sales)); k(noExt(s) && s.indexOf('self-h') >= 0 && s.indexOf('co') >= 0, '4 业务经理（自己名下）：不进（' + s + '）');
  s = ids(await data.scopedPlans(keeper)); k(noExt(s) && s === 'host-own', '5 本部库管：外部不进，只剩本部账（' + s + '）');
  s = ids(await data.scopedPlans(admin, true)); k(noExt(s), '6 strict 读同样不进（' + s + '）');
  s = ids(await data.scopedPlans(admin)); k(s.indexOf('unit-consign') >= 0 && s.indexOf('co') >= 0, '7 内部单位寄存、公司名货主照常进（不误伤）（' + s + '）');
  if (EVER) { s = ids(await data.scopedPlans(admin)); k(s.indexOf('ever') >= 0, '8 曾用名（ORG_EVER）货主算内部，照常进'); }
  return res;
}
(async () => {
  console.log('\n【d2314】AI 自营事实不含外部货主计划');
  const data = load('cloudfunctions/ai/data.js');
  const base = await runAll(data); base.forEach(x => ok(x.c, x.m));
  // 反证
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/data.js'), 'utf8');
  const a1 = "rows = rows.filter(p => extHostOf(p) === null && ((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner)));";
  if (src.indexOf(a1) < 0) { console.log('  ❌ 反证：锚点没找到'); bad++; }
  else {
    const red = (await runAll(load('cloudfunctions/ai/data.js', { replace: [{ from: a1, to: '' }] }))).filter(x => !x.c).length;
    ok(red >= 4, '反证 撤掉外部过滤：' + red + ' 条变红（应 ≥4）');
  }
  console.log('\n' + (bad ? '❌ d2314 有 ' + bad + ' 处不对' : '✅ d2314 全部通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
