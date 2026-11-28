// d2036 · 2026-10-16 审核补漏：导出的流水表（sheetFlow）与库存台账（sheetLedger）经营金额只算自营，寄存货（stockOwner 非空）不进采购额、销售额、台账结存。
// 样本（同 d1797 匿名样本）：寄存入库 10 吨×1000（10000）＋自营入库 10 吨×3000（30000）＋自营出库 5 吨销售 17500。
//   正确：流水 采购金额合计 30000、销售金额合计 17500、吨合计 15（不含寄存）；台账 本期入库 10、期末结存 5、本期采购金额 30000。
// 覆盖两份：dailyExportMail/exportCore.js（邮件那份；index.js 实际调 buildFlowSheet，main 的 ledger 分支定时任务走不到，仍一并守住）与 export/index.js（小程序导出入口）。
// 流水明细决定：寄存行整体不进这两张自营表（寄存数量账另有单位寄存货数量表），不是「保留但标货主」——是否改成保留标货主，等审核裁。
// 反证：load replace 去掉过滤，对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const SPEC = 'Φ20×12000', U = '华东分公司', Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4);
const D1 = Y + '-03-01', D2 = Y + '-03-02', D3 = Y + '-03-05';
const mk = (id, mode, date, x) => Object.assign({ _id: id, code: id, mode, date, voided: false, party: '甲方', createTime: new Date(), orgUnit: U, photos: [], payStatus: 'unpaid' }, x);
const ORD = () => JSON.parse(JSON.stringify([
  mk('CI', 'in', D1, { stockOwner: U, totalWeight: 10, items: [{ spec: SPEC, weight: 10, pieces: 0, settled: true, costPrice: 1000, costAmount: 10000 }] }),
  mk('OI', 'in', D2, { totalWeight: 10, items: [{ spec: SPEC, weight: 10, pieces: 0, settled: true, costPrice: 3000, costAmount: 30000 }] }),
  mk('OO', 'out', D3, { totalWeight: 5, channel: 'external', totalSale: 17500, items: [{ spec: SPEC, weight: 5, pieces: 0, settled: true, saleAmount: 17500, salePrice: 3500 }] })]));
const OWNQ = "_.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }])";
const FLOW_F = "orders = orders.filter(MB.owned);   // 问1203：账本显式＝自营('')";   // 问1203：dailyExportMail/exportCore.js 的自营过滤改走 MB.owned，反证锚点跟到现行原文（只换原文，断言不动）
const FLOW_F_IDX = "orders = orders.filter(function (o) { return csOwner ? !!o && o.stockOwner === csOwner : !(o && o.stockOwner); });";   // 2026-11-01 两审：export/index.js 的过滤带集采本单位参数，反证改删这一行（只换原文，断言不动）
const seed = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  S.orders = ORD(); S.prices = []; S.plans = []; S.diff_cases = []; S.exports = []; S.oplogs = []; S.counters = []; S.millstock = []; };
async function grid(mod, type) {
  seed(); as('o-b');
  const r = await mod.main({ type, start: Y + '-03-01', end: D3 });
  if (!r || !r.ok) return { err: (r && r.msg) || '失败' };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' });
  return { g: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) };
}
const flowNums = g => { const h = g.find(r => r[0] === '序号') || [], ts = g.filter(r => /^合计（/.test(String(r[0]))).concat(g.filter(r => r[0] === '合计'));   // 邮件镜像（exportCore）合计仍是单行   // 问869-13：合计按类型分行，三类各自合计相加＝全部
  const sum = c => ts.reduce((a, r) => a + (Number(r[h.indexOf(c)]) || 0), 0);
  return { codes: g.filter(r => typeof r[0] === 'number').map(r => r[1]), w: sum('理论重量(吨)'), cost: sum('采购金额(元)'), sale: sum('销售金额(元)') }; };
const ledNums = g => { const h = g.find(r => r[0] === '序号') || [], t = g.find(r => r[0] === '合计') || [], r1 = g.find(r => r[1] === SPEC) || [];
  const f = (r, n) => { let i = h.indexOf(n); if (i < 0) i = h.indexOf(n.replace('（吨）', '').replace('（元）', '(元)')); return r[i]; }; return { inW: f(r1, '本期入库（吨）'), end: f(r1, '期末结存（吨）'), amt: f(r1, '本期采购金额（元）'), tInW: f(t, '本期入库（吨）'), tAmt: f(t, '本期采购金额（元）') }; };
const J = x => JSON.stringify(x);
(async () => {
  console.log('\n【d2036】导出自营口径：寄存货不进流水与台账经营金额');
  const REL = ['cloudfunctions/dailyExportMail/exportCore.js', 'cloudfunctions/export/index.js'];
  const opt = rel => rel.endsWith('index.js') ? { drop: [L.FORMAL_OFF].filter(Boolean) } : {};
  let red = 0;
  for (const rel of REL) {
    const tag = rel.replace('cloudfunctions/', '').replace('/index.js', '').replace('/exportCore.js', '/exportCore');
    const mod = load(rel, opt(rel));
    const f = await grid(mod, 'flow'); const l = await grid(mod, 'ledger');
    if (f.err || l.err) { ok(false, tag + ' 出表失败：' + (f.err || l.err)); continue; }
    const fn = flowNums(f.g), ln = ledNums(l.g);
    ok(J(fn.codes) === J(['OI', 'OO']), tag + ' 流水明细只有自营两单（' + J(fn.codes) + '）');
    ok(Number(fn.cost) === 30000 && Number(fn.sale) === 17500 && Number(fn.w) === 15, tag + ' 流水合计：采购金额 ' + fn.cost + '（不含寄存 10000）、销售金额 ' + fn.sale + '、吨 ' + fn.w);
    ok(Number(ln.inW) === 10 && Number(ln.end) === 5 && Number(ln.amt) === 30000 && Number(ln.tAmt) === 30000, tag + ' 台账：本期入库 ' + ln.inW + '、期末结存 ' + ln.end + '、本期采购金额 ' + ln.amt + '（合计 ' + ln.tAmt + '）');
    if (rel.endsWith('exportCore.js')) {   // 邮件实际调用的入口 buildFlowSheet（index.js 只调这个）
      seed(); const ws = await mod.buildFlowSheet(Y + '-03-01', D3, '定时任务'), fb = flowNums(XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }));
      ok(J(fb.codes) === J(['OI', 'OO']) && Number(fb.cost) === 30000, tag + ' buildFlowSheet（邮件入口）：明细 ' + J(fb.codes) + '、采购金额 ' + fb.cost);
    }
    // 反证：流水过滤
    const flowRep = rel.endsWith('index.js') ? { from: "  " + FLOW_F_IDX, to: '' } : { from: FLOW_F, to: '' };
    const m1 = load(rel, Object.assign(opt(rel), { replace: [flowRep] }));
    const f1 = flowNums((await grid(m1, 'flow')).g);
    const r1 = Number(f1.cost) === 40000 && f1.codes.length === 3;
    ok(r1, tag + ' 反证 流水：去掉过滤，采购金额 ' + f1.cost + '（含寄存 10000）、明细 ' + f1.codes.length + ' 行 → 流水断言会红'); if (r1) red++;
    // 反证：台账过滤（五处 OWNQ 全换成放行）
    const m2 = load(rel, Object.assign(opt(rel), { replace: [{ from: rel.endsWith('exportCore.js') ? 'MB.ownerWhere(_)' : OWNQ, to: "{ voided: _.neq(true) }" }] }));
    const l2 = ledNums((await grid(m2, 'ledger')).g);
    const r2 = Number(l2.inW) === 20 && Number(l2.amt) === 40000 && Number(l2.end) === 15;
    ok(r2, tag + ' 反证 台账：去掉过滤，本期入库 ' + l2.inW + '、期末结存 ' + l2.end + '、采购金额 ' + l2.amt + ' → 台账断言会红'); if (r2) red++;
  }
  ok(red === 4, '反证共 ' + red + ' 条判定会变红（应为 4：两份各流水、台账一条）');
  console.log(bad ? '\n❌ d2036 有 ' + bad + ' 处不对' : '\n✅ d2036 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
