// d1500～d1504 共用：业务经理看入库采购价（用户 10-10「进价指入库采购价」；口径 10-05：业务经理可看进价，库管不看）
//   造 1 吨入库采购价 3122（入库 RK-G1，已结算）；业务经理甲名下出库 TH-G1 售价 3456；业务经理乙名下出库 TH-G2 售价 4567
//   撤修：D150x_REVERT=1 时把本次修复在内存里换回原文再跑（盘上不动），必须红。UNDO 表在本文件。
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const REVERT = process.env.D1500_REVERT === '1';
const UNDO = require('./d1500_undo');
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
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  t: { _id: 't', _openid: 'o-t', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  e: { _id: 'e', _openid: 'o-e', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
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
    { _id: 'o1', code: 'TH-G1', mode: 'out', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 3456, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 3456, saleAmount: 3456, truck: '晋A77660' }], wenxiBills: [], logs: [] },
    { _id: 'o2', code: 'TH-G2', mode: 'out', voided: false, date: sh(-1), party: '客户乙', customerName: '客户乙', truck: '晋B11220', salesOpenid: 'o-t', salesManager: '业务乙', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 4567, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4567, saleAmount: 4567, truck: '晋B11220' }], wenxiBills: [], logs: [] }];
  S.prices = [{ _id: 'pr1', date: sh(-10), spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['plans', 'requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports', 'recon_exceptions'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); }
async function sheet(who, ev) {
  as(U[who]._openid);
  let r; try { r = await exFn.main(ev); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; }
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', txt: '' };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer' });
  return { txt: JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })) };
}
const has = (r, n) => !!r && JSON.stringify(r.data === undefined ? r : r.data).indexOf(String(n)) >= 0;
const done = (name) => { console.log(bad ? (name + ' ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : (name + ' ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : ''))); process.exit(bad ? 1 : 0); };
module.exports = { U, SPEC, seed, raw, sheet, has, ok, done, sh, today, S, as, api, exFn, bad: () => bad };
