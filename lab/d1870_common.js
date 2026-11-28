// d1870～d1879 共用（2026-10-15 E03 流水客户规格收窄、E04 列表导出）。仿 d1500_common：造数、取表、撤修（D1870_REVERT=1）
//   造 1 吨入库采购价 3122（入库 RK-G1，已结算）；业务经理甲名下出库 TH-G1 售价 3456；业务经理乙名下出库 TH-G2 售价 4567
//   撤修：D150x_REVERT=1 时把本次修复在内存里换回原文再跑（盘上不动），必须红。UNDO 表在本文件。
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const REVERT = process.env.D1870_REVERT === '1';
const UNDO = require('./d1870_undo');
if (REVERT) {
  const hit = f => { const fp = String(f).replace(/\\/g, '/'); return UNDO.filter(u => fp.endsWith(u[0])); };
  const swap = (t, us) => { for (const u of us) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0] + ' ' + u[1].slice(0, 60)); process.exit(3); } t = t.split(u[1]).join(u[2]); } return t; };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments), us = typeof f === 'string' ? hit(f) : [];
    if (!us.length) return s;
    const t = swap(String(s), us);
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    const us = hit(filename);
    if (!us.length) return js(mod, filename);
    mod._compile(swap(orig.call(fs, filename, 'utf8'), us), filename);
  };
}
const XLSX = require('xlsx-js-style');
const L = require('./load');
const { load, stub, S, as } = L;
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  t: { _id: 't', _openid: 'o-t', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  e: { _id: 'e', _openid: 'o-e', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  g: { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, companyName: '客户甲公司', companyKey: 'kehujia' },
  w: { _id: 'w', _openid: 'o-w', name: '闻喜甲', role: 'wenxi', status: 'active', phoneVerified: true }
};
const SPEC = 'Φ16×9000';
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
function seed() {
  const T0 = new Date(Date.now() - 3600000), T1 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    { _id: 'i1', code: 'RK-G1', mode: 'in', voided: false, date: sh(-3), party: '建龙供应商甲', truck: '晋M88990', createTime: T0, totalWeight: 1, totalPieces: 7,
      settleStatus: 'settled', items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 3122, costAmount: 3122 }] },
    { _id: 'o1', code: 'TH-G1', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 3456, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 3456, saleAmount: 3456, truck: '晋A77660' }], wenxiBills: [], logs: [] },
    { _id: 'o2', code: 'TH-G2', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户乙', customerName: '客户乙', truck: '晋B11220', salesOpenid: 'o-t', salesManager: '业务乙', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 4567, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4567, saleAmount: 4567, truck: '晋B11220' }], wenxiBills: [], logs: [] }];
  S.prices = [{ _id: 'pr1', date: sh(-10), spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['plans', 'requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports', 'recon_exceptions'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
  // E04 追加：业务经理甲再有一张客户丙的出库单（两个规格、未开票）；甲的客户甲单已开票；寄存余额／流水；钢厂库存
  S.orders.push({ _id: 'o3', code: 'TH-G3', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户丙', customerName: '客户丙', truck: '晋C33330', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
    createTime: T1, totalWeight: 3, totalPieces: 12, exported: true, payStatus: 'paid', totalSale: 9900, items: [{ spec: 'Φ25×9000', weight: 2, pieces: 8, salePrice: 3300, saleAmount: 6600, truck: '晋C33330' }, { spec: SPEC, weight: 1, pieces: 4, salePrice: 3300, saleAmount: 3300, truck: '晋C33330' }], wenxiBills: [], logs: [] });
  S.orders.push({ _id: 'i2', code: 'RK-G2', mode: 'in', voided: false, date: sh(-3), party: '建龙供应商甲', truck: '晋M88991', createTime: T0, totalWeight: 20, totalPieces: 100,
    settleStatus: 'settled', items: [{ spec: SPEC, weight: 10, pieces: 50, settled: true, costPrice: 3100, costAmount: 31000 }, { spec: 'Φ25×9000', weight: 10, pieces: 50, settled: true, costPrice: 3200, costAmount: 32000 }] });
  Object.assign(S.orders.find(o => o._id === 'o1'), { saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP-0001', saleInvoiceDate: sh(-1), saleInvoiceTotal: 3900.5 });
  S.millstock.push({ _id: 'LATEST', asOf: sh(-1), rows: [{ cat: '螺纹', name: 'HRB400E Φ16', stock: 120 }, { cat: '盘螺', name: 'Φ8盘', e4: 5, e5: 6, ty: 7 }], byName: '物采甲' });
  const bal = (id, unit, spec, pcs, w) => ({ _id: id, unit, spec, specKey: spec, bookPieces: pcs, book: w, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, heldBy: [] });
  S.unit_stock_bal = [bal('usb_a', '贸易分公司', 'Φ16×9000', 7, 1.5), bal('usb_b', '集采分公司', 'Φ20×9000', 9, 2.5)];
  S.unit_stock_ledger = [
    { _id: 'usl_a', kind: 'in', unit: '贸易分公司', specKey: 'Φ16×9000', spec: 'Φ16×9000', direction: 'in', pieces: 7, weight: 1.5, code: 'JC-A1', truck: '晋E11111', byName: '库管甲', at: new Date(), reason: '' },
    { _id: 'usl_b', kind: 'in', unit: '集采分公司', specKey: 'Φ20×9000', spec: 'Φ20×9000', direction: 'in', pieces: 9, weight: 2.5, code: 'JC-B1', truck: '晋E22222', byName: '库管甲', at: new Date(), reason: '' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
stub.callFunction = async (o) => ({ result: o && o.name === 'api' ? await api.main(o.data) : {} });   // 桩：云函数调云函数，OPENID 沿用当前账号（线上同样沿用，见交回的未验项）
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); }
async function sheet(who, ev) {
  as(U[who]._openid);
  let r; try { r = await exFn.main(ev); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; }
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', txt: '' };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  return { txt: JSON.stringify(rows), rows, name: r.fileName };
}
const has = (r, n) => !!r && JSON.stringify(r.data === undefined ? r : r.data).indexOf(String(n)) >= 0;
const done = (name) => { console.log(bad ? (name + ' ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : (name + ' ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : ''))); process.exit(bad ? 1 : 0); };
module.exports = { U, SPEC, seed, raw, sheet, has, ok, done, sh, today, S, as, api, exFn, bad: () => bad };
