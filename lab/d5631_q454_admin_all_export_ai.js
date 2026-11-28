// d5631 · 问454（用户原话「运维需要要看到全部的」）：运维导台账、流水、收发存、入库单、到货通知单三家都给
//   选单位沿用问163 的 event.unit：集采分公司、物资贸易总部＝只出该单位；「山晋自营」＝只出自营；不传＝三家合并，一家一页、各页抬头照本页单位
//   （混合时不把一家账写成另一家抬头：台账、流水、收发存抬头写本页单位；入库单抬头、到货通知单「客户名称」写本页货主）。
//   反面：业务经理、物采、库管、两单位领导照问452 只出本人单位的账，传 unit 也不认（不松）。
//   问1081-26 改（夹具过期，代码无错）：①反证的替换原文随问487／1004-10／1025 改写过，已改认 `let ADMIN_BOOKS = (_role === 'admin' ||` 这一句开头；
//   ②山晋物采导入库单、到货通知单问1025 起＝自营＋本部两页（不给集采；传 unit=集采 回「没有权限导出这本账」），原「只出自营」改为这个精确口径；
//   ③加带钱与反例（问736 业务经理、问449 集采 noMoney=false）：运维、物采、两单位领导导台账带本页金额，库管不带钱；客户（guest）、闻喜库（wenxi）一律拒。
//   反证（两边撤修都必须变红）：
//     ② 撤掉问454（ADMIN_BOOKS 恒空）→ 运维三家不全，必须变红；
//     ③ 撤掉「只放运维」（人人按 unit 出三家）→ 普通角色见别家，必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5631_q454_admin_all_export_ai.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const H = '物资贸易总部', J = '集采分公司', SELF = '', ALL = [SELF, J, H];
const ORGT = '山晋国际贸易（海南）有限公司';
const NM = x => x || '自营';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15';
const INW = { [SELF]: 11.111, [J]: 22.222, [H]: 33.333 }, OUTW = { [SELF]: 1.001, [J]: 2.002, [H]: 3.003 };
const TK = { [SELF]: 'TKS', [J]: 'TKJ', [H]: 'TKH' }, SALES = { [SELF]: 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'),
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J),
    U('gu', 'guest', ''), U('wx', 'wenxi', '')];
  S.orders = [];
  ALL.forEach((ow, i) => {
    const sp = ['Φ12×9000', 'Φ25×9000', 'Φ28×9000'][i];
    const base = { date: D, voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司', truck: TK[ow] };
    if (ow) base.stockOwner = ow;
    S.orders.push(Object.assign({ _id: 'IN' + i, code: 'IN' + i, mode: 'in', party: '供' + i, arrivalExported: false, totalWeight: INW[ow], items: [{ spec: sp, weight: INW[ow], pieces: 0, settled: true, unitPrice: 3111, costPrice: 3111, costAmount: Number((INW[ow] * 3111).toFixed(2)) }] }, base));
    S.orders.push(Object.assign({ _id: 'OUT' + i, code: 'OUT' + i, mode: 'out', wxStatus: 'done', party: '客' + i, salesOpenid: SALES[ow], _openid: SALES[ow], totalWeight: OUTW[ow], items: [{ spec: sp, weight: OUTW[ow], pieces: 0, price: 3555, unitPrice: 3555 }] }, base));
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = []; S.binder_marks = [];
}
// 读整本：[{ name, txt }]
const book = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(n => ({ name: n, txt: JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' })) })); };
// 这页里是谁的货：台账、收发存按入库吨数认，流水、入库单、到货通知单按车号认
const BYW = { ledger: true, sfc: true };
const whose = (type, t) => ALL.filter(x => BYW[type] ? t.indexOf(String(INW[x])) >= 0 : t.indexOf('"' + TK[x] + '"') >= 0);
// 这页抬头应写什么
const head = (type, ow) => ({ ledger: (ow || ORGT) + '　闻喜库　库存台账', flow: (ow || ORGT) + '　闻喜库　出入库流水表', sfc: (ow || ORGT) + '收发存报表',
  inbill: (ow || '山晋国际') + ' · 闻喜库入库明细', arrival: '"' + (ow || ORGT) + '"' })[type];
const TYPES = ['ledger', 'flow', 'sfc', 'inbill', 'arrival'];
const NEW_ADMIN = "let ADMIN_BOOKS = (_role === 'admin' ||";   // 问1081-26：只认开头一句（问487／1004-10／1025 之后后半句屡改）
async function phase(title, rep) {
  console.log('\n══ ' + title + ' ══');
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, rep ? { replace: [{ from: NEW_ADMIN, to: rep }] } : {}));
  let bad = 0, n = 0, adminBad = 0, normBad = 0;
  const ok = (c, m, side) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { bad++; if (side === 'a') adminBad++; else normBad++; } };
  const run = async (oid, type, unit) => { seed(); as(oid); const ev = { type, start: Y + '-01-01', end: Y + '-01-31' }; if (unit !== undefined) ev.unit = unit; return mod.main(ev); };
  // ① 运维：不传＝三家各一页；选某家＝只那一家
  for (const type of TYPES) {
    const r = await run('o-a', type);
    if (!r || !r.ok) { ok(false, type + ' 运维合并出表失败：' + ((r && r.msg) || ''), 'a'); continue; }
    const bk = book(r);
    const per = bk.map(s => whose(type, s.txt));
    ok(ALL.every(ow => per.some(p => p.indexOf(ow) >= 0)), type + ' 运维不传单位：三家都在（各页：' + per.map(p => p.map(NM).join('') || '空').join('｜') + '）', 'a');
    ok(per.every(p => p.length <= 1), type + ' 运维合并：一页只有一家，不混', 'a');
    bk.forEach((s, i) => { const ow = per[i][0]; if (per[i].length !== 1) return;
      ok(s.txt.indexOf(head(type, ow)) >= 0 && ALL.filter(x => x !== ow).every(x => s.txt.indexOf(head(type, x)) < 0), type + ' 运维「' + s.name + '」页抬头照本页单位「' + NM(ow) + '」，不写别家', 'a'); });
    for (const [u, ow] of [[J, J], [H, H], ['山晋自营', SELF]]) {
      const r2 = await run('o-a', type, u);
      if (!r2 || !r2.ok) { ok(false, type + ' 运维选「' + u + '」出表失败：' + ((r2 && r2.msg) || ''), 'a'); continue; }
      const seen = book(r2).map(s => whose(type, s.txt)).reduce((a, b) => a.concat(b), []);
      ok(seen.length === 1 && seen[0] === ow && book(r2)[0].txt.indexOf(head(type, ow)) >= 0, type + ' 运维选「' + u + '」只出「' + NM(ow) + '」、抬头照它（实见：' + (seen.map(NM).join('、') || '无') + '）', 'a');
    }
  }
  // ② 普通角色：照问452 只出本人单位；传别家 unit 也不认（不松）
  const NORM = { ledger: [['o-sb', SELF], ['o-pb', SELF], ['o-sh', H], ['o-ph', H], ['o-kh', H], ['o-sj', J], ['o-pj', J], ['o-kj', J]],
    flow: [['o-sb', SELF], ['o-sh', H], ['o-ph', H], ['o-kh', H], ['o-bh', H], ['o-sj', J], ['o-pj', J], ['o-kj', J], ['o-bj', J]],
    sfc: [['o-kh', H], ['o-kj', J]],
    inbill: [['o-ph', H], ['o-kh', H], ['o-pj', J], ['o-kj', J]],
    arrival: [['o-ph', H], ['o-kh', H], ['o-pj', J], ['o-kj', J]] };
  for (const type of TYPES) {
    for (const [oid, ow] of NORM[type]) {
      for (const u of [undefined, ow === J ? H : J]) {
        const r = await run(oid, type, u);
        // 问1184-03 口径：传别家 unit 现行直接拒（没有权限导出这本账、不出文件），比「不认 unit 只出本单位」更严
        if (u && r && r.ok === false && r.msg === '没有权限导出这本账' && !r.fileID) { ok(true, type + ' ' + oid + '（传 unit=' + u + '）被拒、一个别家的数不给', 'n'); continue; }
        if (!r || !r.ok) { ok(false, type + ' ' + oid + ' 出表失败：' + ((r && r.msg) || ''), 'n'); continue; }
        const bk = book(r), seen = bk.map(s => whose(type, s.txt)).reduce((a, b) => a.concat(b), []);
        ok(bk.length === 1 && seen.length === 1 && seen[0] === ow, type + ' ' + oid + (u ? '（传 unit=' + u + '）' : '') + ' 只出本单位「' + NM(ow) + '」（实见：' + (seen.map(NM).join('、') || '无') + '，' + bk.length + ' 页）', 'n');
      }
    }
    // 两单位领导：入库单、到货通知单问753 起同台账放开、只出本单位（原「照旧拒」作废，改严为锁本单位）；台账、收发存 11-03 问498 项3 放开导本单位——传 unit 也只许出本单位（不听 unit、不出别家）
    if (type !== 'flow') for (const [oid, ow] of [['o-bh', '物资贸易总部'], ['o-bj', '集采分公司']]) {
      const r = await run(oid, type, '山晋自营');
      if (r && r.ok === false && r.msg === '没有权限导出这本账' && !r.fileID) { ok(true, type + ' ' + oid + ' 两单位领导传 unit=山晋自营 被拒、一个别家的数不给（问1184-03 口径：直接拒，比只出本单位更严）', 'n'); continue; }
      if (type === 'ledger' || type === 'sfc') { const seen = r && r.ok ? book(r).map(s => whose(type, s.txt)).reduce((a, b) => a.concat(b), []) : []; ok(r && r.ok === true && seen.length === 1 && seen[0] === ow, type + ' ' + oid + ' 两单位领导传 unit 也只出本单位「' + ow + '」（实见：' + (seen.map(NM).join('、') || '无') + '）', 'n'); }
      else { const seen = r && r.ok ? book(r).map(s => whose(type, s.txt)).reduce((a, b) => a.concat(b), []) : []; ok(r && r.ok === true && seen.length === 1 && seen[0] === ow, type + ' ' + oid + ' 两单位领导（问753 起放开入库单、到货通知单）传 unit 也只出本单位「' + ow + '」（实见：' + (seen.map(NM).join('、') || '无') + '）', 'n'); }
    }
  }
  // ②b 山晋物采（贸易全岗，问1025）：入库单、到货通知单＝自营＋本部两页、一本一页不合页，不给集采；传 unit=集采 或 unit=自营／本部均按问1025 过滤
  for (const type of ['inbill', 'arrival']) {
    const r = await run('o-pb', type);
    if (!r || !r.ok) { ok(false, type + ' o-pb 出表失败：' + ((r && r.msg) || ''), 'n'); }
    else { const per = book(r).map(s => whose(type, s.txt));
      ok(per.length === 2 && per.every(p => p.length === 1) && [SELF, H].every(ow => per.some(p => p[0] === ow)) && per.every(p => p[0] !== J), type + ' o-pb（山晋物采）不传单位：自营、本部各一页、不混、无集采（实见：' + per.map(p => p.map(NM).join('') || '空').join('｜') + '）', 'n'); }
    const r2 = await run('o-pb', type, J);
    ok(r2 && r2.ok === false && r2.msg === '没有权限导出这本账' && !r2.fileID, type + ' o-pb（传 unit=集采分公司）拒：没有权限导出这本账', 'n');
    const r3 = await run('o-pb', type, H);
    if (!r3 || !r3.ok) ok(false, type + ' o-pb（传 unit=本部）出表失败：' + ((r3 && r3.msg) || ''), 'n');
    else { const seen = book(r3).map(s => whose(type, s.txt)).reduce((a, b) => a.concat(b), []); ok(seen.length === 1 && seen[0] === H, type + ' o-pb（传 unit=本部）只出本部（实见：' + (seen.map(NM).join('、') || '无') + '）', 'n'); }
  }
  // ③ 带钱（问736／449）与反例：台账里本页入库金额（吨数×3111）在不在；库管不带钱；客户、闻喜库拒
  const amtOf = ow => String(Number((INW[ow] * 3111).toFixed(2)));
  { const r = await run('o-a', 'ledger');
    ok(r && r.ok && book(r).every(s => { const w = whose('ledger', s.txt); return w.length === 1 && s.txt.indexOf(amtOf(w[0])) >= 0 && ALL.filter(x => x !== w[0]).every(x => s.txt.indexOf(amtOf(x)) < 0); }), '运维台账三页各带本页金额、不见别家金额', 'a');
    for (const [oid, ow, nm] of [['o-sb', SELF, '山晋业务经理'], ['o-sh', H, '本部业务经理'], ['o-ph', H, '本部物采'], ['o-sj', J, '集采业务经理'], ['o-pj', J, '集采物采'], ['o-bh', H, '本部领导'], ['o-bj', J, '集采领导']]) {
      // 问1184-03 口径：传别家 unit 现行直接拒（不出文件），改成「拒 + 不传 unit 的本单位表带本单位金额、不见别家金额」，两条都要成立
      const rF = await run(oid, 'ledger', ow === J ? H : J), refused = !!(rF && rF.ok === false && rF.msg === '没有权限导出这本账' && !rF.fileID);
      const r1 = refused ? await run(oid, 'ledger') : rF, t = r1 && r1.ok ? book(r1).map(s => s.txt).join('') : '';
      ok((refused || (rF && rF.ok)) && r1 && r1.ok && t.indexOf(amtOf(ow)) >= 0 && ALL.filter(x => x !== ow).every(x => t.indexOf(amtOf(x)) < 0), nm + ' 台账带本单位金额 ' + amtOf(ow) + '、不见别家金额（传别家 unit 也一样）', 'n');
    }
    for (const [oid, nm] of [['o-kh', '本部库管'], ['o-kj', '集采库管']]) {
      const r1 = await run(oid, 'ledger'), t = r1 && r1.ok ? book(r1).map(s => s.txt).join('') : '';
      ok(r1 && r1.ok && ALL.every(x => t.indexOf(amtOf(x)) < 0), nm + ' 台账三家金额一个都不出现（K-5）', 'n');
    }
    for (const [oid, nm, msg] of [['o-gu', '客户', '客户账号无权导出台账'], ['o-wx', '闻喜库', '闻喜库账号无权导出']]) for (const type of TYPES) {
      const r1 = await run(oid, type);
      ok(r1 && r1.ok === false && r1.msg === msg && !r1.fileID, nm + ' 导 ' + type + ' 拒（' + msg + '）', 'n');
    } }
  console.log('  小计：' + n + ' 条，运维侧不过 ' + adminBad + '，普通角色侧不过 ' + normBad);
  return { bad, adminBad, normBad };
}
(async () => {
  console.log('\n【d5631】问454：运维导出三家全给；普通角色照问452 隔离');
  const a = await phase('① 修后');
  const b = await phase('② 反证：撤掉问454（运维也只出自营）', "let ADMIN_BOOKS = null && (_role === 'admin' ||");
  const c = await phase('③ 反证：撤掉「只放运维」（人人认 unit、默认三家）', "let ADMIN_BOOKS = true || (_role === 'admin' ||");
  let bad = 0; const fin = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
  console.log('\n══ 总判 ══');
  fin(a.bad === 0, '修后全过（不过 ' + a.bad + '）');
  fin(b.adminBad > 0, '撤掉问454 运维侧必须变红（' + b.adminBad + ' 条红）');
  fin(c.normBad > 0, '撤掉只放运维 普通角色侧必须变红（' + c.normBad + ' 条红）');
  console.log('\n结果：' + (bad ? '❌ d5631 ' + bad + ' 项不过' : '✅ d5631 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
