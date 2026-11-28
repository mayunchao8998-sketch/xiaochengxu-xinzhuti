// d3651 问094-6-13（用户定 A）：单位领导的经营报告三页签都有——上周读本单位封存快照，本周、本月按本单位实时现算；自选不给。
//   隔离：A 单位的本周／本月不含他单位数据、伪造 kind=custom 被拒且不读来源、去掉单位过滤的反证必红。
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const WR = 'cloudfunctions/api/weeklyreport.js';
let n = 0;
const ok = (c, m) => { n++; assert(c, m); console.log('PASS', m); };
const log = console.log; console.log = () => {};
const base = require('./d600_weeklyreport_math.js'); console.log = log;
// 问1081-26：夹具换现行三家（问1025／1011／736／1085：集采分公司、物资贸易总部＝本部、贸易分公司，三家各自一本账）。
//   集采、本部是寄存账单位：货记在本单位名下（stockOwner），单位领导按本账取数（bookSources）；公司级、自营周报只数无 stockOwner 的单，不含这两本账。
//   贸易分公司是公司领导级（FULL_UNITS，看全公司），不当单位隔离样本，只当对照。已撤单位（电商、华东）只做反例：不得被当有效单位放行。
const CS = '集采分公司', HQ = '物资贸易总部', TR = '贸易分公司', RETIRED = ['电商分公司', '华东分公司', '天津分公司'];
const mkSources = (withBooks = true) => {
  const s = JSON.parse(JSON.stringify(base.input.sources));
  s.orders.rows.forEach(o => { if (o.orgUnit === '电商分公司') o.orgUnit = TR; });   // d600 底稿的自营单还写着已撤的电商分公司，归贸易分公司（自营）
  s.orders.consignRows = [];
  if (withBooks) {
    const bk = (_id, code, u, weight, saleAmount, ou) => ({ _id, code, mode: 'out', wxStatus: 'done', date: '2026-10-02', orgUnit: ou || u, stockOwner: u, items: [{ spec: 'Φ16×9000', weight, saleAmount }] });
    const bin = (_id, code, u) => ({ _id, code, mode: 'in', wxStatus: 'done', date: '2026-09-01', orgUnit: u, stockOwner: u, items: [{ spec: 'Φ16×9000', weight: 25, settled: true, costPrice: 3000, costAmount: 75000 }] });
    s.orders.consignRows.push(bin('ic', 'IN-C', CS), bin('ih', 'IN-H', HQ));   // 各自本账先有入库，出库才有库存可扣
    s.orders.consignRows.push(bk('oe', 'OUT-E', CS, 3, 10000), bk('oh', 'OUT-H', HQ, 7, 77777),
      bk('ox', 'OUT-X', CS, 5, 55555, HQ));   // 货属集采账、单子是本部人录的：进集采本账，但 orgUnit≠集采，本单位出库不数它（去掉 orgUnit 过滤的反证靠它变红）
  }
  return s;
};
const E = { role: 'boss', status: 'active', orgUnit: CS }, H = { role: 'boss', status: 'active', orgUnit: HQ }, T = { role: 'boss', status: 'active', orgUnit: TR }, ADM = { role: 'admin', status: 'active', orgUnit: '公司领导' };
const mkDeps = (calls) => ({ today: '2026-10-03', asOfMs: Date.parse('2026-10-03T08:00:00Z'), readSnapshot: async () => null, loadSources: async () => { if (calls) calls.n++; return mkSources(); } });

async function suite(W, tag) {
  const out = [];
  const q = (m, c) => out.push([m, !!c]);
  const none = { today: '2026-10-03', asOfMs: Date.parse('2026-10-03T08:00:00Z'), readSnapshot: async () => null, loadSources: async () => mkSources(false) };
  for (const k of ['week', 'month']) {
    const r = {};
    for (const [nm, a] of [['adm', ADM], ['T', T], ['E', E], ['H', H]]) r[nm] = await W.serve(a, { period: { kind: k } }, mkDeps());
    const base0 = await W.serve(ADM, { period: { kind: k } }, none);   // 同一份底稿、没有两本寄存账的公司级
    q(k + '：单位领导拿到实时现算（ready、未封存预览态）', r.E.ready === true && r.E.snapshotStatus === 'preview_not_sealed' && r.H.ready === true && r.H.snapshotStatus === 'preview_not_sealed');
    const qE = r.E.summary.quantityMilli, qH = r.H.summary.quantityMilli, qA = r.adm.summary.quantityMilli;
    q(k + '：集采本账出库 3.000 吨、本部本账出库 7.000 吨（各算各的，实得 ' + qE + '／' + qH + '）', qE === 3000 && qH === 7000);
    q(k + '：集采一份里不含本部那 7.000 吨、也不含货属集采账但本部人录的 5 吨', qE !== qH && qE !== 8000 && qE !== 10000 && qE !== 15000);
    q(k + '：公司级（运维）不含集采、本部两本账（与没有这两本账的同底稿结果一致，实得 ' + qA + '）', qA === base0.summary.quantityMilli && (k === 'month' || qA > 0) && qA !== qA + qE + qH);
    q(k + '：贸易分公司领导看全公司，数与运维一致且不含两本寄存账', r.T.summary.quantityMilli === qA);
    q(k + '：单位领导回包不带他单位的名字', JSON.stringify(r.E).indexOf(HQ) < 0 && JSON.stringify(r.H).indexOf(CS) < 0);
  }
  const mE = await W.serve(E, { period: { kind: 'month' } }, mkDeps());
  q('本月集采 3.000 吨（只有 10-02 那一单）', mE.summary.quantityMilli === 3000);
  const c = { n: 0 };
  const forged = await W.serve(E, { period: { kind: 'custom', start: '2026-10-01', end: '2026-10-02' } }, mkDeps(c));
  q('伪造 kind=custom：被拒 NO_PERMISSION', forged && forged.ready !== true && forged.code === 'NO_PERMISSION');
  q('伪造 kind=custom：来源一次也没读', c.n === 0);
  const bogus = await W.serve(E, { period: { kind: 'x' } }, mkDeps(c));
  q('乱写 kind：同样被拒', bogus && bogus.code === 'NO_PERMISSION' && c.n === 0);
  const noPeriod = await W.serve(E, {}, Object.assign(mkDeps(c), { readSnapshot: async () => null }));
  q('不带 period 的老调用仍等同上周（读封存，没封存就写 WEEK_NOT_SEALED，不偷偷现算）', noPeriod && noPeriod.code === 'WEEK_NOT_SEALED' && c.n === 0);
  // 已撤单位反例（问1085）：账号还挂着已撤单位的领导，不得被当有效单位放行——任何周期都拒，且来源一次不读
  for (const u of RETIRED) {
    for (const k of ['week', 'month', 'lastWeek']) {
      const cc = { n: 0 };
      const rr = await W.serve({ role: 'boss', status: 'active', orgUnit: u }, { period: { kind: k } }, mkDeps(cc));
      q('已撤单位 ' + u + ' 的领导取 ' + k + '：必拒 NO_PERMISSION、不出数、来源没读', rr && rr.ready !== true && rr.code === 'NO_PERMISSION' && !rr.summary && cc.n === 0);
    }
  }
  // 问1081-34 白名单（问1085）：不在注册列表的名字一律拒（拼错、将来未登记），不回任何数
  for (const u of ['不存在分公司', '电商分公司 ', 'undefined']) {
    const cc = { n: 0 };
    const rr = await W.serve({ role: 'boss', status: 'active', orgUnit: u }, { period: { kind: 'week' } }, mkDeps(cc));
    q('未注册单位名「' + u + '」的领导取本周：必拒 NO_PERMISSION、不出数、来源没读', rr && rr.ready !== true && rr.code === 'NO_PERMISSION' && !rr.summary && cc.n === 0);
  }
  // 海南山晋是贸易分公司的别名：照贸易放行，数与贸易一致
  for (const k of ['week', 'month']) {
    const c1 = { n: 0 }, c2 = { n: 0 };
    const hn = await W.serve({ role: 'boss', status: 'active', orgUnit: '海南山晋' }, { period: { kind: k } }, mkDeps(c1));
    const tr = await W.serve(T, { period: { kind: k } }, mkDeps(c2));
    q('别名海南山晋领导取 ' + k + '：放行且与贸易分公司同一份数', hn && hn.ready === true && tr && tr.ready === true && JSON.stringify(hn.summary) === JSON.stringify(tr.summary));
  }
  return out;
}

(async () => {
  const W = require('../' + WR);
  const res = await suite(W, '');
  res.forEach(([m, c]) => ok(c, m));
  // 反证：去掉单位过滤必须红；放行自选必须红
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const tmps = [];
  process.on('exit', () => tmps.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
  const mutant = (from, to) => {
    const s = rd(WR); assert(s.includes(from), '反证锚点没找到：' + from);
    const tmp = path.join(ROOT, path.dirname(WR), '_d3651_' + path.basename(WR)); fs.writeFileSync(tmp, s.split(from).join(to)); tmps.push(tmp);
    delete require.cache[tmp]; return require(tmp);
  };
  const red = async (from, to, m) => {
    let bad;
    try { bad = (await suite(mutant(from, to), '')).filter(([, c]) => !c); } catch (e) { bad = [['抛错 ' + e.message, false]]; }   // 改坏后直接抛错也算红
    ok(bad.length > 0, '反证红：' + m + '（红了 ' + bad.length + ' 条，首条：' + (bad[0] ? bad[0][0].slice(0, 40) : '') + '）');
  };
  await red('inScope: o => o.orgUnit === unit,', 'inScope: o => true,', '去掉单位过滤后别单位数据串进来');
  await red("if (pk !== 'lastWeek' && pk !== 'week' && pk !== 'month') return fail('NO_PERMISSION');", '', '放行自选／乱写 kind');
  await red("!OU.REG_UNITS.includes(OU.canonUnit(a.orgUnit))", "!OU.ORG_UNITS.includes(a.orgUnit)", '闸退回 ORG_UNITS（只增不删）后已撤、未注册单位被放行');
  console.log('d3651 通过 ' + n + ' 条（含反证）');
})().catch(e => { console.error(e); process.exit(1); });
