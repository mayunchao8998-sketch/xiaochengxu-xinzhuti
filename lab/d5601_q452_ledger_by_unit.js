// d5601 · 问452 漏洞 1（用户：集采、山晋、本部自营各自的库存各自的账，以人员为基础隔离）：导出「库存台账」按导出人单位出账
//   本部的业务经理、物采、库管导本部寄存账，集采导集采寄存账，山晋（贸易分公司）导自营账；抬头写对应单位；不混别家货。
//   钱列照现行口径（问736 业务经理全部金额放开、问449 集采放开资金 noMoney=false、问1025 贸易全岗另得本部账）：业务经理、物采、集采／本部领导带钱列；只有库管不带钱（K-5）。
//   （问1081-26 改：原写「集采四岗去钱列、本部业务经理不带钱」，已被问449／问736 推翻，改为带钱的精确断言：钱列头在、本单位入库金额 吨数×3111 恰在表里、别家金额不出现。）
//   运维照问454 三家全给（不传单位一家一页、选单位只出那家，抬头各照本页单位）；集采、本部领导问498 项3 起导本单位台账（账本钉死本单位、带钱）；贸易分公司领导（单位范围＝贸易分公司）台账照旧拒。
//   反例（只更严）：客户（guest）、闻喜库（wenxi）一律拒；业务经理传别家 unit 也只出本单位，不越单位；库管不带钱。
//   样本三家各一入一出，吨数各不相同（自营 11.111／1.001，集采 22.222／2.002，本部 33.333／3.003），表里按吨数认是谁的货。
//   反证：--bug 把 sheetLedger 的单位参数撤掉（回到写死只取自营）→ 必须有断言变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5601_q452_ledger_by_unit.js [--bug]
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
const INW = { [SELF]: 11.111, [J]: 22.222, [H]: 33.333 }, OUTW = { [SELF]: 1.001, [J]: 2.002, [H]: 3.003 };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
const MONEYHEAD = /本期采购金额|在库均价|在库成本/;
const amtOf = ow => String(Number((INW[ow] * 3111).toFixed(2)));   // 本单位入库金额（吨数×3111），表里按它认「钱真的在」
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'), Object.assign(U('bt', 'boss', '公司领导'), { name: '人bm' }),
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J),
    U('gu', 'guest', ''), U('wx', 'wenxi', '')];
  S.orders = [];
  [SELF, J, H].forEach((ow, i) => {
    const sp = ['Φ12×9000', 'Φ25×9000', 'Φ28×9000'][i];
    const base = { date: D, voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司' };
    if (ow) base.stockOwner = ow;
    S.orders.push(Object.assign({ _id: 'IN' + i, code: 'IN' + i, mode: 'in', party: '供' + i, totalWeight: INW[ow], items: [{ spec: sp, weight: INW[ow], pieces: 0, settled: true, unitPrice: 3111, costPrice: 3111, costAmount: Number((INW[ow] * 3111).toFixed(2)) }] }, base));
    S.orders.push(Object.assign({ _id: 'OUT' + i, code: 'OUT' + i, mode: 'out', wxStatus: 'done', party: '客' + i, totalWeight: OUTW[ow], items: [{ spec: sp, weight: OUTW[ow], pieces: 0, price: 3555, unitPrice: 3555 }] }, base));
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = [];
}
// 问454：读整本所有页（运维三家一家一页；其他人多出一页也照样查出来，只更严）
const sheetsOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(nm => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '' }))); };
const sheetTxt = r => sheetsOf(r).join('\n');
const has = (t, ow) => t.indexOf(String(INW[ow])) >= 0;
(async () => {
  console.log('\n【d5601】问452 漏洞1：库存台账按导出人单位出账' + (BUG ? '（--bug 撤修）' : ''));
  const NEW = 'ws = await sheetLedger(start, end, operator, NOMONEY || branchSales, showDates, CSU);';
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, BUG ? { replace: [{ from: NEW, to: 'ws = await sheetLedger(start, end, operator, NOMONEY || branchSales, showDates);' }] } : {}));
  // [openid, 说明, 应得账（单位）, 抬头, 应带钱]
  const CASES = [
    ['o-sb', '山晋业务经理', SELF, '山晋国际贸易（海南）有限公司', true],
    ['o-pb', '山晋物采', SELF, '山晋国际贸易（海南）有限公司', true],
    // 问487：山晋库管（唯一库管）改为看、导三家，转 d5650 钉
    ['o-sh', '本部业务经理', H, H, true],
    ['o-ph', '本部物采', H, H, true],
    ['o-kh', '本部库管', H, H, false],
    ['o-sj', '集采业务经理', J, J, true],
    ['o-pj', '集采物采', J, J, true],
    ['o-kj', '集采库管', J, J, false]];
  for (const c of CASES) {
    seed(); as(c[0]);
    const r = await mod.main({ type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' });
    if (!r || !r.ok) { ok(false, c[1] + ' 出表失败：' + ((r && r.msg) || '')); continue; }
    const t = sheetTxt(r);
    ok(has(t, c[2]), c[1] + ' 台账里有本单位的货');
    const others = [SELF, J, H].filter(x => x !== c[2] && has(t, x));
    ok(!others.length, c[1] + ' 台账里不混别家货' + (others.length ? '（混了：' + others.map(x => x || '自营').join('、') + '）' : ''));
    ok(t.indexOf(c[3] + '　闻喜库　库存台账') >= 0, c[1] + ' 抬头写「' + c[3] + '」');
    const money = /本期采购金额/.test(t) && t.indexOf(amtOf(c[2])) >= 0;
    ok(money === c[4], c[1] + (c[4] ? ' 带采购金额（钱列头在、本单位金额 ' + amtOf(c[2]) + ' 在表里）' : ' 不带钱'));
    ok(c[4] ? (MONEYHEAD.test(t) && [SELF, J, H].filter(x => x !== c[2]).every(x => t.indexOf(amtOf(x)) < 0) && t.indexOf(amtOf(c[2])) >= 0) : [SELF, J, H].every(x => t.indexOf(amtOf(x)) < 0), c[1] + (c[4] ? ' 钱列齐全且不出现别家金额' : ' 三家金额一个都不出现（库管 K-5，列头留空）'));
    // 越单位：传别家 unit 也只出本单位的账（非运维不认 unit）
    const rx = await mod.main({ type: 'ledger', start: Y + '-01-01', end: Y + '-01-31', unit: c[2] === J ? H : J });
    const tx = rx && rx.ok ? sheetTxt(rx) : '';
    // 问1226-12（审核裁 11-21，同问1233-02）：传别家 unit 一律拒，不再悄悄出本单位账
    ok(rx && !rx.ok && !tx, c[1] + ' 传别家 unit 必须拒、不出任何账');
  }
  // 集采、本部领导（问498 项3 放开）：只出本单位账、带钱，传别家 unit 也不越单位
  for (const c of [['o-bh', '本部领导', H], ['o-bj', '集采领导', J]]) {
    for (const u of [undefined, c[2] === J ? H : J, '山晋自营']) {
      seed(); as(c[0]);
      const ev = { type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' }; if (u !== undefined) ev.unit = u;
      const r = await mod.main(ev);
      if (u !== undefined) { ok(!!r && !r.ok, c[1] + '（传 unit=' + u + '）必须拒（问1226-12，不静默改成本单位账）'); continue; }   // 点了别家账：拒
      if (!r || !r.ok) { ok(false, c[1] + (u ? '（传 unit=' + u + '）' : '') + ' 出表失败：' + ((r && r.msg) || '')); continue; }
      const t = sheetTxt(r);
      ok(sheetsOf(r).length === 1 && has(t, c[2]) && [SELF, J, H].filter(x => x !== c[2]).every(x => !has(t, x) && t.indexOf(amtOf(x)) < 0) && /本期采购金额/.test(t) && t.indexOf(amtOf(c[2])) >= 0, c[1] + (u ? '（传 unit=' + u + '）' : '') + ' 只出本单位账、带钱（金额 ' + amtOf(c[2]) + '）、不见别家');
    }
  }
  // 问1081-35（10-03 用户原话「贸易分公司的领导，公司领导，可以看到全部成本内容」，选项「全部同公司领导」）：贸易分公司领导导台账与公司领导逐单元格一致（三家全给、可选单位）
  for (const u of [undefined, J, H, '山晋自营']) {
    const ev = { type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' }; if (u !== undefined) ev.unit = u;
    seed(); as('o-bt'); const rt = await mod.main(Object.assign({}, ev));
    seed(); as('o-bm'); const rm = await mod.main(Object.assign({}, ev));
    if (u === J) { ok(!!rm && !rm.ok, '贸易分公司领导台账（传 unit=集采分公司）必须拒（问1226-12／1233-02：贸易分公司四岗只自营＋本部，集采不在其内）'); continue; }
    const pt = rt && rt.ok ? sheetsOf(rt) : null, pm = rm && rm.ok ? sheetsOf(rm) : null;
    ok(!!pt && !!pm && pt.length >= 1 && JSON.stringify(pt) === JSON.stringify(pm), '贸易分公司领导台账' + (u ? '（传 unit=' + u + '）' : '（不传单位）') + ' 与公司领导逐单元格一致（' + (pm ? pm.length + ' 页' : ((rm && rm.msg) || '无')) + '）');
    if (u === undefined || u === '山晋自营') { const ow = SELF, tx = pm ? pm.join('\n') : '';   // 公司领导（非运维）导台账、收发存本就只出自营一页、不随 unit 变，故只对自营断言，别家 unit 靠逐单元格一致
      ok(!!pm && has(tx, ow) && /本期采购金额|在库均价|在库成本|金额/.test(tx) && tx.indexOf(amtOf(ow)) >= 0 && [J, H].every(x => !has(tx, x) && tx.indexOf(amtOf(x)) < 0), '贸易分公司领导台账' + (u ? '（传 unit=' + u + '）' : '（不传单位）') + ' 带本单位入库金额 ' + amtOf(ow) + '（与公司领导同权）'); }
  }
  // 反例：客户、闻喜库一律拒、不出任何数（问1081-35 起贸易分公司领导不再是反例）
  for (const [oid, nm, msg] of [['o-gu', '客户', '客户账号无权导出台账'], ['o-wx', '闻喜库', '闻喜库账号无权导出']]) {
    seed(); as(oid);
    const r = await mod.main({ type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' });
    ok(r && r.ok === false && r.msg === msg && !r.fileID, nm + ' 台账照旧拒（' + msg + '），不给文件');
  }
  // 问454（用户「运维需要要看到全部的」）：运维不传单位＝三家一家一页、各页抬头照本页单位；选集采、本部、「山晋自营」＝只出那一家（原判据：运维只出自营、抬头山晋）
  { const ORGQ = '山晋国际贸易（海南）有限公司', who = (t, x) => has(t, x), hd = x => (x || ORGQ) + '　闻喜库　库存台账';
    seed(); as('o-a');
    const r = await mod.main({ type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' });
    const pg = r && r.ok ? sheetsOf(r) : [], per = pg.map(t => [SELF, J, H].filter(x => who(t, x)));
    ok(pg.length === 3 && per.every(p => p.length === 1) && [SELF, J, H].every(x => per.some(p => p[0] === x)), '运维不传单位：三家各一页、不混（各页：' + (per.map(p => p.map(x => x || '自营').join('') || '空').join('｜') || ((r && r.msg) || '')) + '）');
    pg.forEach((t, i) => { const ow = per[i][0]; if (per[i].length === 1) ok(/本期采购金额/.test(t) && t.indexOf(amtOf(ow)) >= 0 && [SELF, J, H].filter(x => x !== ow).every(x => t.indexOf(amtOf(x)) < 0), '运维第 ' + (i + 1) + ' 页带钱（本页金额 ' + amtOf(ow) + '）、不见别家金额');
       if (per[i].length === 1) ok(t.indexOf(hd(ow)) >= 0 && [SELF, J, H].filter(x => x !== ow).every(x => t.indexOf(hd(x)) < 0), '运维第 ' + (i + 1) + ' 页抬头照本页单位「' + (ow || '自营') + '」'); });
    for (const [u, ow] of [[J, J], [H, H], ['山晋自营', SELF]]) {
      seed(); as('o-a');
      const r2 = await mod.main({ type: 'ledger', start: Y + '-01-01', end: Y + '-01-31', unit: u });
      const pg2 = r2 && r2.ok ? sheetsOf(r2) : [], seen = [SELF, J, H].filter(x => pg2.some(t => who(t, x)));
      ok(pg2.length === 1 && seen.join() === ow && pg2[0].indexOf(hd(ow)) >= 0, '运维选「' + u + '」只出「' + (ow || '自营') + '」、抬头照它（实见：' + (seen.map(x => x || '自营').join('、') || ((r2 && r2.msg) || '无')) + '）');
    }
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
