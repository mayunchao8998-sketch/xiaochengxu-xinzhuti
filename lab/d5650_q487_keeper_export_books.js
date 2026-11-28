// -*- coding: utf-8 -*-
// d5650 · 问487：唯一库管（自营或没填单位的 keeper）导库存台账、出入库流水、收发存，开选单位同运维（问454）；依据问452／486「库管只有一个，看三家」
//   两单位库管（集采、本部）路径不放宽：只出本单位，传 unit 也不认。
//   问1004-83（审核裁定，11-13）：依据问1018 库管矩阵——贸易分公司库管默认看不见集采账（只出自营＋本部，选「集采分公司」被拒）；o-kg 是运维明发了「提」授权的贸易库管，按授权三家都出；单位为空的共用库管 o-k0 照旧三家。
//   改前（HEAD，-68 已加闸、本演练未跟）：o-kb 期望三家、实得自营＋本部，六条红（ledger／flow／sfc 各「不传单位三家」「选集采」两条）；这是演练期望陈旧，本次按问1018 改严，不是放宽。
//   反证（各自必须变红）：② 库管开选单位撤掉；③ 库管一律放开（两单位库管也认 unit）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5650_q487_keeper_export_books.js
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
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'), U('k0', 'keeper', ''), Object.assign(U('kg', 'keeper', '贸易分公司'), { unitStockSubmitUnits: [J] }),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J)];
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
const NEW_ADMIN = "let ADMIN_BOOKS = (_role === 'admin' || (_role === 'boss' && BOOKCAN && !CSU && PAGED_IN.indexOf(type) >= 0) || (_role === 'keeper' && !CSU && ['sfc', 'ledger', 'flow'].concat(PAGED_IN).indexOf(type) >= 0) || (TRADE2 && _role !== 'keeper' && _role !== 'sales' && ['flow'].concat(PAGED_IN).indexOf(type) >= 0)) ? adminBooksOf(event.unit) : null;";
async function phase(title, rep, from2, to2) {
  console.log('\n══ ' + title + ' ══');
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, rep ? { replace: [{ from: NEW_ADMIN, to: rep }] } : {}, from2 ? { replace: [{ from: from2, to: to2 }] } : {}));
  let bad = 0, n = 0, keepBad = 0, twoBad = 0;
  const ok = (c, m, side) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { bad++; if (side === 'k') keepBad++; else twoBad++; } };
  const run = async (oid, type, unit) => { seed(); as(oid); const ev = { type, start: Y + '-01-01', end: Y + '-01-31' }; if (unit !== undefined) ev.unit = unit; return mod.main(ev); };
  const seenOf = r => book(r).map(s => whose(type0, s.txt)).reduce((a, b) => a.concat(b), []);
  let type0 = '';
  // ① 唯一库管（自营、没填单位）：台账、流水、收发存三家都给，选单位只出那家
  for (const type of ['ledger', 'flow', 'sfc']) {
    type0 = type;
    for (const [oid, nm, vis] of [['o-kb', '自营库管（无集采授权）', [SELF, H]], ['o-kg', '有集采授权的自营库管', ALL], ['o-k0', '没填单位的库管', ALL]]) {   // 问1004-83：依据问1018 库管矩阵
      const r = await run(oid, type);
      if (!r || !r.ok) { ok(false, type + ' ' + nm + ' 出表失败：' + ((r && r.msg) || ''), 'k'); }
      else { const per = book(r).map(s => whose(type, s.txt)); ok(ALL.every(ow => per.some(p => p.indexOf(ow) >= 0) === (vis.indexOf(ow) >= 0)) && per.every(p => p.length <= 1), type + ' ' + nm + ' 不传单位：只出「' + vis.map(NM).join('、') + '」、一页一家（各页：' + per.map(p => p.map(NM).join('') || '空').join('｜') + '）', 'k'); }
      for (const [u, ow] of [[J, J], [H, H], ['山晋自营', SELF]]) {
        const r2 = await run(oid, type, u);
        if (vis.indexOf(ow) < 0) { ok(!r2 || !r2.ok || book(r2).every(sh => whose(type, sh.txt).length === 0), type + ' ' + nm + ' 选「' + u + '」被拒、一个集采的数也不给（' + ((r2 && r2.msg) || (r2 && r2.ok ? '出了表' : '')) + '）', 'k'); continue; }
        if (!r2 || !r2.ok) { ok(false, type + ' ' + nm + ' 选「' + u + '」出表失败', 'k'); continue; }
        const seen = seenOf(r2);
        ok(seen.length === 1 && seen[0] === ow && book(r2)[0].txt.indexOf(head(type, ow)) >= 0, type + ' ' + nm + ' 选「' + u + '」只出「' + NM(ow) + '」、抬头照它（实见：' + (seen.map(NM).join('、') || '无') + '）', 'k');
      }
    }
    // ② 两单位库管：照旧只出本单位，传别家 unit 也不认
    for (const [oid, ow] of [['o-kh', H], ['o-kj', J]]) {
      for (const u of [undefined, ow === J ? H : J, '山晋自营']) {
        const r = await run(oid, type, u);
        // 问1184-03 口径：两单位库管点别家账，现行是直接拒（没有权限导出这本账，一个数不给），比「忽略 unit 只出本单位」更严；不点名（u 空）仍须出本单位
        if (u && r && !r.ok && r.msg === '没有权限导出这本账') { ok(true, type + ' ' + oid + '（传 unit=' + u + '）被拒、一个别家的数不给', 't'); continue; }
        if (!r || !r.ok) { ok(false, type + ' ' + oid + ' 出表失败', 't'); continue; }
        const bk = book(r), seen = seenOf(r);
        ok(bk.length === 1 && seen.length === 1 && seen[0] === ow, type + ' ' + oid + (u ? '（传 unit=' + u + '）' : '') + ' 只出本单位「' + NM(ow) + '」（实见：' + (seen.map(NM).join('、') || '无') + '，' + bk.length + ' 页）', 't');
      }
    }
  }
  console.log('  小计：' + n + ' 条，唯一库管侧不过 ' + keepBad + '，两单位库管侧不过 ' + twoBad);
  return { bad, keepBad, twoBad };
}
(async () => {
  console.log('\n【d5650】问487（依据问452／486「库管只有一个，看三家」）：唯一库管导台账、流水、收发存三家并可选单位；两单位库管不放宽');
  const a = await phase('① 修后');
  const b = await phase('② 反证：撤掉库管开选单位（只放运维）', "let ADMIN_BOOKS = _role === 'admin' ? adminBooksOf(event.unit) : null;");
  const c = await phase('③ 反证：库管一律放开（两单位库管也认 unit）', "let ADMIN_BOOKS = (_role === 'admin' || (_role === 'keeper' && ['sfc', 'ledger', 'flow'].indexOf(type) >= 0)) ? adminBooksOf(event.unit) : null;");
  const d = await phase('④ 反证：撤掉贸易库管的集采账闸（问1004-68／83）', null, "|| _role === 'keeper' && require('./orgunits.js').canonUnit(_u.data[0].orgUnit) === '贸易分公司' &&", "|| false &&");
  let bad = 0; const fin = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
  console.log('\n══ 总判 ══');
  fin(a.bad === 0, '修后全过（不过 ' + a.bad + '）');
  fin(b.keepBad > 0, '撤掉库管开选单位 唯一库管侧必须变红（' + b.keepBad + ' 条红）');
  fin(c.twoBad > 0, '库管一律放开 两单位库管侧必须变红（' + c.twoBad + ' 条红）');
  fin(d.keepBad > 0, '撤掉贸易库管集采账闸 o-kb 的「不看集采」必须变红（' + d.keepBad + ' 条红）');
  console.log('\n结果：' + (bad ? '❌ d5650 ' + bad + ' 项不过' : '✅ d5650 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
