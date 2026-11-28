// -*- coding: utf-8 -*-
// d7270 · 问1004-68 导出按账：贸易分公司库管不给集采账，运维明发授权的放行，空单位共用库管三家照旧
//   反证：D7270_MUT=1 撤掉 export 的贸易库管排除 → 必须变红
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
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'), U('k0', 'keeper', ''),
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

const NEWG = "ADMIN_BOOKS = ADMIN_BOOKS.filter(function (bk) { return bk !== '集采分公司'; });";
const MUT = Number(process.env.D7270_MUT || 0);
let n = 0, bad = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d7270】问1004-68 导出：贸易分公司库管不给集采账（运维明发提／读授权的放行；空单位共用库管照旧三家）' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, MUT === 1 ? { replace: [{ from: NEWG, to: '' }] } : {}));
  const run = async (oid, type, unit, patch) => { seed(); if (patch) patch(S.users.find(u => u._openid === oid)); as(oid); const ev = { type, start: Y + '-01-01', end: Y + '-01-31' }; if (unit !== undefined) ev.unit = unit; return mod.main(ev); };
  let t0 = '';
  const seen = r => book(r).map(s => whose(t0, s.txt)).reduce((a, b) => a.concat(b), []);
  for (const type of TYPES) {
    t0 = type;
    let r = await run('o-kb', type);
    const sn = r && r.ok ? seen(r) : null;
    ok(sn && sn.indexOf(J) < 0 && sn.indexOf(SELF) >= 0, type + '：贸易库管不传单位——没有集采、有自营（实见：' + (sn ? sn.map(NM).join('、') : (r && r.msg)) + '）');
    if (['ledger', 'flow', 'sfc'].indexOf(type) >= 0) {
      r = await run('o-kb', type, J);
      ok(!(r && r.ok), type + '：贸易库管选「集采分公司」被拒（' + ((r && r.msg) || '竟出了表') + '）');
      r = await run('o-kb', type, H);
      ok(r && r.ok && seen(r).join() === H, type + '：贸易库管选「物资贸易总部」照出本部');
    }
    r = await run('o-kb', type, undefined, u => { u.unitStockReadUnits = [J]; });
    ok(r && r.ok && seen(r).indexOf(J) >= 0, type + '：运维给了集采「读」授权的贸易库管，集采账放行');
    r = await run('o-k0', type);
    const s0 = r && r.ok ? seen(r) : [];
    ok(ALL.every(x => s0.indexOf(x) >= 0), type + '：单位为空的共用库管仍看三家');
  }
  console.log('\n结果：' + (bad ? '❌ d7270 未通过：' + bad + ' 项失败，' + (n - bad) + ' 项通过' : '✅ d7270 全部通过：' + n + ' 项'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
