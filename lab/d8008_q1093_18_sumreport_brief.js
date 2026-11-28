// -*- coding: utf-8 -*-
// d8008 · 问1093-18 汇报版 · ai.sumReport／fnSumReport 补结构化字段 data.汇报：单位、期间、口径、总体句、数格（销售吨／毛利万元／在库吨＋较上期）、分段要点数组、需要定的事
//   断言：①字段齐，数全取自子工具（销售吨、毛利万元与单独问经营工具的 data 同数；在库吨同库存工具），不造数；
//         ②期间＝所问起止，口径非空，单位集采领导＝集采分公司、公司领导＝山晋国贸；
//         ③分段要点按节一一对应，每节至少一条；下一步空时「需要定的事」空数组；
//         ④业务经理同样有（销售有数；没有进货类数），本账串不外漏。
//   反证：m1 数格不取子工具而写死 → ①红；m2 去掉分段要点 → ③红；m3 单位不分账（一律山晋国贸）→ ②红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8008_q1093_18_sumreport_brief.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const FN = require(path.join(R, 'cloudfunctions/ai/finnum.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导', TODAY = '2026-10-30';
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.prices = [{ _id: 'p1', date: '2026-10-02', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3200 }, { diameter: 32, category: '螺纹钢', mill: 3500 }] }];
  S.plans = [];
  S.orders = [
    { _id: 'j-in0', code: 'JC-IN0', mode: 'in', date: '2026-09-20', stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ16×9000', weight: 40, settled: true, costPrice: 3090, costAmount: 40 * 3090 }] },
    { _id: 'j-in', code: 'JC-IN', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] },
    { _id: 'j-out', code: 'JC-OUT', mode: 'out', date: '2026-10-10', voided: false, wxStatus: 'done', salesOpenid: 'o-saleswx', stockOwner: JC, orgUnit: JC, party: '甲', logs: [], items: [{ spec: 'Φ16×9000', weight: 20, price: 3500 }] },
    { _id: 'b-in', code: 'BB-IN', mode: 'in', date: '2026-10-02', stockOwner: BU, orgUnit: BU, items: [{ spec: 'Φ32×9000', weight: 555, settled: true, costPrice: 3111, costAmount: 555 * 3111 }] }
  ];
};
const me = (role, u) => ({ _openid: 'o-' + role + u, role, status: 'active', orgUnit: u, name: 't' });
const envOf = w => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(w), asOf: () => '' });
const PER = { start: '2026-10-01', end: '2026-10-30' };
const rep = w => asst.answer(w, 'fnSumReport', PER, TODAY, envOf(w)).catch(e => ({ text: 'ERR ' + e.message, table: [] }));
const sub = (w, i, a) => asst.answer(w, i, a || {}, TODAY, envOf(w));
const SRC = path.join(R, 'cloudfunctions/ai/finnum.js');
(async () => {
  seed();
  const jb = me('boss', JC);
  const r = await rep(jb), h = r.data && r.data.汇报;
  ok(!!h && typeof h === 'object', '1 data.汇报 有（实得「' + String(r.text).slice(0, 30) + '」）');
  if (h) {
    const bz = await sub(jb, 'bizSummary', Object.assign({ period: 'custom' }, PER)), sk = await sub(jb, 'fnStockValue', {});
    const cell = k => (h.数格 || []).filter(x => x.标签 === k)[0];
    ok(cell('销售（吨）') && Number(cell('销售（吨）').值) === Number(bz.data.saleW.toFixed(3)) && Number(bz.data.saleW) > 0, '1a 销售吨＝经营工具 data.saleW（' + (cell('销售（吨）') || {}).值 + '）');
    const gOk = bz.data.gross !== null && bz.data.gross !== undefined, tOk = sk.data && sk.data.tons !== undefined && sk.data.tons !== null;
    ok(gOk ? cell('毛利（万元）') && Number(cell('毛利（万元）').值) === Number((bz.data.gross / 10000).toFixed(3)) : !cell('毛利（万元）'), '1b 毛利万元＝经营工具 data.gross／万；工具没给就不出格，不补数（' + (gOk ? (cell('毛利（万元）') || {}).值 : '工具无毛利，格缺') + '）');
    ok(tOk ? cell('在库（吨）') && Number(cell('在库（吨）').值) === Number(Number(sk.data.tons).toFixed(3)) : !cell('在库（吨）'), '1c 在库吨＝库存工具 data.tons；工具没给就不出格（' + (tOk ? (cell('在库（吨）') || {}).值 : '工具无在库吨，格缺') + '）');
    ok(h.期间 && h.期间.起 === PER.start && h.期间.止 === PER.end, '2a 期间＝所问起止');
    ok(typeof h.口径 === 'string' && h.口径.length > 0, '2b 口径非空（' + h.口径 + '）');
    ok(h.单位 === JC, '2c 集采领导单位＝集采分公司（实得「' + h.单位 + '」）');
    const secs = (r.data.节 || []).map(x => x.节), pts = h.分段要点 || [];
    ok(pts.length === secs.length && pts.every((x, i) => x.节 === secs[i] && Array.isArray(x.要点) && x.要点.length > 0), '3a 分段要点与节一一对应、每节有要点');
    ok(Array.isArray(h.需要定的事) && h.需要定的事.length === (r.data.下一步 || []).length, '3b 需要定的事与下一步条数一致（' + h.需要定的事.length + '）');
    ok(typeof h.总体 === 'string' && h.总体.length > 0, '3c 总体句非空');
  }
  const js = me('sales', JC), rs = await rep(js);
  ok(rs.data && rs.data.汇报 && rs.data.汇报.单位 === JC && !/BB-IN|555|3,?111|Φ32/.test(JSON.stringify(rs.data.汇报)), '4 集采业务经理有汇报字段、无本部串');
  { const cS0 = k => ((rs.data.汇报.数格) || []).filter(x => x.标签 === k)[0], cS = cS0('在库（吨）');
    // 问1093-18-09：在库较上期＝现在在库 − 上期末（09-30）在库。手算：09-20 入 40 吨→上期末 40.000；10-02 入 50、10-10 出 20→现在 70.000；差 +30.000
    console.log('DBG', JSON.stringify(h.数格));
    ok(cS && cS.值 === '70.000' && cS.较上期 && cS.较上期.差 === 30 && cS.较上期.率 === 75, '1d 业务经理 在库较上期：差 +30.000、率 75（实得 ' + JSON.stringify((cS || {}).较上期) + '）');
  }
  const tb = me('boss', TOP), rt = await rep(tb);
  console.log('DBG2', JSON.stringify(rs.data.汇报.数格), JSON.stringify(rt.data.汇报.数格));
  ok(rt.data && rt.data.汇报 && rt.data.汇报.单位 === '山晋国贸', '2d 公司领导单位＝山晋国贸（实得「' + (rt.data && rt.data.汇报 && rt.data.汇报.单位) + '」）');
  { const bz = await sub(tb, 'bizSummary', Object.assign({ period: 'custom' }, PER)), sk = await sub(tb, 'fnStockValue', {}), c = k => ((rt.data.汇报.数格) || []).filter(x => x.标签 === k)[0];
    const g = bz.data && bz.data.gross, t = sk.data && sk.data.tons;
    ok((g === null || g === undefined) ? !c('毛利（万元）') : (c('毛利（万元）') && Number(c('毛利（万元）').值) === Number((g / 10000).toFixed(3))), '5a 公司领导：毛利格与工具一致（' + (c('毛利（万元）') ? c('毛利（万元）').值 : '格缺') + '）');
    ok((t === null || t === undefined) ? !c('在库（吨）') : (c('在库（吨）') && Number(c('在库（吨）').值) === Number(Number(t).toFixed(3))), '5b 公司领导：在库格与工具一致（' + (c('在库（吨）') ? c('在库（吨）').值 : '格缺') + '）'); }
  const s0 = fs.readFileSync(SRC, 'utf8');
  const mut = (a, b) => { const t = s0.replace(a, b); return t !== s0 ? t : null; };
  const m1 = mut("值: bd.saleW.toFixed(3)", "值: '1.000'");
  const m2b = mut(": sent(x.text)).slice(0, 4) })),", ": sent(x.text)).slice(0, 0) })),");
  const m3 = mut("isConsignUnit(String(me.orgUnit || '')) ? String(me.orgUnit) : '山晋国贸'", "false ? 1 : '山晋国贸'");
  const m4 = mut("较上期: pd ? { 差: pd.差, 率: pd.率 } : null });", "较上期: null });");
  ok(m1 && m2b && m3 && m4, '反证三处改动都能落到源码上');
  const probe = async (t, fn) => { fs.writeFileSync(SRC, t); delete require.cache[SRC]; try { return await fn(); } finally { fs.writeFileSync(SRC, s0); delete require.cache[SRC]; } };
  if (m1) ok(await probe(m1, async () => (await rep(jb)).data.汇报.数格[0].值 === '1.000'), '反证 m1：数格写死 → ①红');
  if (m2b) ok(await probe(m2b, async () => (await rep(jb)).data.汇报.分段要点.some(x => !x.要点.length)), '反证 m2：去掉分段要点 → ③红');
  if (m3) ok(await probe(m3, async () => (await rep(jb)).data.汇报.单位 !== JC), '反证 m3：单位不分账 → ②红');
  if (m4) ok(await probe(m4, async () => { const c = (await rep(js)).data.汇报.数格.filter(x => x.标签 === '在库（吨）')[0]; return !c || !c.较上期; }), '反证 m4：在库较上期不给 → 1d 红');
  ok(fs.readFileSync(SRC, 'utf8') === s0, '源码已还原');
  console.log(bad ? '❌ 失败 ' + bad : '✅ d8008 全部通过（含反证）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
