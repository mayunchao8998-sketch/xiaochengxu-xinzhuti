// d5602 · 问452 漏洞 1（流水半）：导出「出入库流水表」按导出人单位出账
//   原来 csOwner 只给了集采（CSNM），本部四岗导出的是山晋自营流水（带采购单价、金额）。现在集采、本部四岗都只出本单位寄存单；山晋各岗只出自营；抬头写对应单位。运维照问454 三家全给（一家一页、抬头各照本页单位；选单位只出那家）。
//   集采、本部都带钱（问1184-03 起按单位去钱已删）；库管按角色不带钱（K-5）。
//   样本三家各一入一出，车牌 TKS（自营）／TKJ（集采）／TKH（本部），出库单归各家业务经理名下。
//   反证：--bug 把 sheetFlow 的单位参数改回「只给集采」→ 本部四岗必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5602_q452_flow_by_unit.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const BUG = process.argv.indexOf('--bug') >= 0;
const H = '物资贸易总部', J = '集采分公司', SELF = '';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15';
const TK = { [SELF]: 'TKS', [J]: 'TKJ', [H]: 'TKH' }, SALES = { [SELF]: 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'),
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J)];
  S.orders = [];
  [SELF, J, H].forEach((ow, i) => {
    const base = { date: D, voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司', truck: TK[ow] };
    if (ow) base.stockOwner = ow;
    S.orders.push(Object.assign({ _id: 'FIN' + i, code: 'FIN' + i, mode: 'in', party: '供' + i, totalWeight: 10, items: [{ spec: 'Φ20×9000', weight: 10, pieces: 0, settled: true, unitPrice: 3111, costPrice: 3111, costAmount: 31110 }] }, base));
    S.orders.push(Object.assign({ _id: 'FOUT' + i, code: 'FOUT' + i, mode: 'out', wxStatus: 'done', party: '客' + i, salesOpenid: SALES[ow], _openid: SALES[ow], totalWeight: 4, items: [{ spec: 'Φ20×9000', weight: 4, pieces: 0, price: 3555, unitPrice: 3555 }] }, base));
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = [];
}
// 问454：读整本所有页（运维三家一家一页；其他人多出一页也照样查出来，只更严）
const sheetsOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(nm => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '' }))); };
const sheetTxt = r => sheetsOf(r).join('\n');
(async () => {
  console.log('\n【d5602】问452 漏洞1：出入库流水按导出人单位出账' + (BUG ? '（--bug 撤修）' : ''));
  const NEW = "{ cust: event.cust, spec: event.spec }, false, CSU, PKC);";   // 问452：原来只给集采，本部漏成自营（锚点取现行 sheetFlow 调用句；load replace 找不到原文会直接抛错）
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, BUG ? { replace: [{ from: NEW, to: "{ cust: event.cust, spec: event.spec }, false, CSNM ? String(_u.data[0].orgUnit) : '', PKC);" }] } : {}));
  const ORGT = '山晋国际贸易（海南）有限公司';
  // [openid, 说明, 单位, 抬头]
  // 问1025（b8ac85948）贸易两账：贸易分公司物采、领导天然另见本部账（bookKeysOf：自营＋本部），一家一页不合计；集采仍必须不见。第 5 项＝除本单位外应见的账
  const CASES = [['o-sb', '山晋业务经理', SELF, ORGT], ['o-pb', '山晋物采', SELF, ORGT, [H]], ['o-bm', '贸易分公司领导', SELF, ORGT, [H]],
    ['o-sh', '本部业务经理', H, H], ['o-ph', '本部物采', H, H], ['o-kh', '本部库管', H, H], ['o-bh', '本部领导', H, H],
    ['o-sj', '集采业务经理', J, J], ['o-pj', '集采物采', J, J], ['o-kj', '集采库管', J, J], ['o-bj', '集采领导', J, J]];
  for (const c of CASES) {
    seed(); as(c[0]);
    const r = await mod.main({ type: 'flow', start: Y + '-01-01', end: Y + '-01-31' });
    if (!r || !r.ok) { ok(false, c[1] + ' 出表失败：' + ((r && r.msg) || '')); continue; }
    const t = sheetTxt(r);
    ok(t.indexOf(TK[c[2]]) >= 0, c[1] + ' 流水里有本单位的单');
    const extra = c[4] || [];   // 本岗天然多见的账（贸易两账的本部）
    const others = [SELF, J, H].filter(x => x !== c[2] && extra.indexOf(x) < 0 && t.indexOf(TK[x]) >= 0);
    ok(!others.length, c[1] + ' 流水里不混别家单' + (others.length ? '（混了：' + others.map(x => x || '自营').join('、') + '）' : ''));
    if (extra.length) {   // 贸易两账：本部账必须真见到（防期望悄悄放松成「谁都能见」），且一家一页、各页只一家的单、集采不见
      ok(extra.every(x => t.indexOf(TK[x]) >= 0), c[1] + ' 另见本部账的单（贸易两账天然读权）');
      const pg = sheetsOf(r), per = pg.map(x => [SELF, J, H].filter(y => x.indexOf(TK[y]) >= 0));
      ok(pg.length === 1 + extra.length && per.every(p => p.length === 1), c[1] + ' 一家一页不合计（各页：' + per.map(p => p.map(x => x || '自营').join('') || '空').join('｜') + '）');
      ok(t.indexOf(TK[J]) < 0, c[1] + ' 集采的单一律不见');
    }
    ok(t.indexOf(c[3] + '　闻喜库　出入库流水表') >= 0, c[1] + ' 抬头写「' + c[3] + '」');
    if (c[2] === J) { const kp = c[0] === 'o-kj'; ok(/采购单价|采购金额|销售金额/.test(t) !== kp, c[1] + (kp ? ' 库管不带钱列（K-5，按角色不按单位）' : ' 集采带钱列（问1184-03：按单位去钱已删，与本部同）')); }
    if (c[0] === 'o-ph') ok(/31110/.test(t), c[1] + ' 本部照现状带采购金额');
  }
  // 问454（用户「运维需要要看到全部的」）：运维不传单位＝三家一家一页、各页抬头照本页单位；选集采、本部、「山晋自营」＝只出那一家（原判据：运维只出自营、抬头山晋）
  { const ORGQ = '山晋国际贸易（海南）有限公司', who = (t, x) => t.indexOf(TK[x]) >= 0, hd = x => (x || ORGQ) + '　闻喜库　出入库流水表';
    seed(); as('o-a');
    const r = await mod.main({ type: 'flow', start: Y + '-01-01', end: Y + '-01-31' });
    const pg = r && r.ok ? sheetsOf(r) : [], per = pg.map(t => [SELF, J, H].filter(x => who(t, x)));
    ok(pg.length === 3 && per.every(p => p.length === 1) && [SELF, J, H].every(x => per.some(p => p[0] === x)), '运维不传单位：三家各一页、不混（各页：' + (per.map(p => p.map(x => x || '自营').join('') || '空').join('｜') || ((r && r.msg) || '')) + '）');
    pg.forEach((t, i) => { const ow = per[i][0]; if (per[i].length === 1) ok(t.indexOf(hd(ow)) >= 0 && [SELF, J, H].filter(x => x !== ow).every(x => t.indexOf(hd(x)) < 0), '运维第 ' + (i + 1) + ' 页抬头照本页单位「' + (ow || '自营') + '」'); });
    for (const [u, ow] of [[J, J], [H, H], ['山晋自营', SELF]]) {
      seed(); as('o-a');
      const r2 = await mod.main({ type: 'flow', start: Y + '-01-01', end: Y + '-01-31', unit: u });
      const pg2 = r2 && r2.ok ? sheetsOf(r2) : [], seen = [SELF, J, H].filter(x => pg2.some(t => who(t, x)));
      ok(pg2.length === 1 && seen.join() === ow && pg2[0].indexOf(hd(ow)) >= 0, '运维选「' + u + '」只出「' + (ow || '自营') + '」、抬头照它（实见：' + (seen.map(x => x || '自营').join('、') || ((r2 && r2.msg) || '无')) + '）');
    }
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
