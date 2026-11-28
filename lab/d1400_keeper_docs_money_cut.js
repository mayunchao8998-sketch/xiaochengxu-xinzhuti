// d1400 · 2026-10-10 M2 路：库管作业文书服务端裁钱（提货申请单、销售单据、建投出库单、财务出库单、结算对账表、入库单、到货通知单、收发存、装订清单、dayin、warehouseRecon）
//   造 1 吨进价 3122（入库 RK-M2，已结算）、售价 3456（出库 TH-M2，已开销售结算 XS-M2）的单
//   e1 库管导任何文书：要么表里没有 3122／3456（含税前后推出来的数也不出），要么服务端拒；拒的有哪几份列出
//   e2 反证：公司领导导收发存／销售结算单／财务出库单／结算对账表仍有钱；业务经理本人名下销售结算单仍有 3456
//   e3 库管导提货申请单、到货通知单、入库单、装订清单、收发存仍有车号、件数、吨数（作业要用）
//   e4 dayin 读法（qOrders 日期＋qPrices）、warehouseRecon 输出对库管无钱；dayin 页对库管关门（maySee 不含 keeper），列表页销售单入口库管不出
// 撤修再红：D1400_REVERT=1 时把本次修复在内存里换回原文再跑（盘上不动），必须红
// 用法：node lab/d1400_keeper_docs_money_cut.js
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D1400_REVERT === '1';
// 撤修表：[文件尾, 修后原文, 修前原文]
const UNDO = [
  ['cloudfunctions/export/index.js', "salebill: ['sales', 'boss', 'admin'],", "salebill: ['sales', 'keeper', 'boss', 'admin'],"],
  ['cloudfunctions/export/index.js', "salebilldata: ['sales', 'boss', 'admin'],", "salebilldata: ['sales', 'keeper', 'boss', 'admin'],"],
  ['cloudfunctions/export/index.js', "jtoutbill: ['sales', 'boss', 'admin'],", "jtoutbill: ['sales', 'keeper', 'boss', 'admin'],"],
  ['cloudfunctions/export/index.js', "finrecon: ['sales', 'boss', 'admin'],", "finrecon: ['sales', 'keeper', 'boss', 'admin'],"],
  ['cloudfunctions/export/index.js', "if (type === 'settle' && _role === 'keeper') return", "if (false) return"],
  ['cloudfunctions/export/index.js', "ws = sheetSfc(calc, start, end, NOMONEY);", "ws = sheetSfc(calc, start, end);"]
];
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
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
process.env.TCB_ENV = process.env.TCB_ENV || 'labenv';   // warehouseRecon 只认本环境 ship/ 目录下的文件
const L = require('./load');
const { load, stub, S, as } = L;
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true }
};
const SPEC = 'Φ16×9000';
const NUMS = ['3122', '3456'];
const KEYS = ['"costPrice"', '"costAmount"', '"salePrice"', '"saleAmount"', '"totalSale"', '"saleQuoteTotal"', '"saleDiffAmount"', '"quotePrice"'];
function seed() {
  const T0 = new Date(Date.now() - 3600000), T1 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    { _id: 'i1', code: 'RK-M2', mode: 'in', voided: false, date: sh(-3), party: '建龙供应商甲', truck: '晋M88990', createTime: T0, totalWeight: 1, totalPieces: 7,
      settleStatus: 'settled', items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 3122, costAmount: 3122 }] },
    { _id: 'o1', code: 'TH-M2', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', saleSettleStatus: 'settled', saleSettleNo: 'XS-M2', saleSettleDate: sh(-1),
      totalSale: 3456, saleQuoteTotal: 3456, saleDiffAmount: 0, items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 3456, saleAmount: 3456, truck: '晋A77660' }], wenxiBills: [], logs: [] }];
  S.plans = [{ _id: 'pl1', code: 'JH-M2', status: 'approved', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导', customerName: '客户甲', date: sh(-2), truckNo: '晋A77660',
    rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 3456 }], trucks: [{ truckNo: '晋A77660', rows: [{ spec: SPEC, pieces: 7, weight: 1, quotePrice: 3456 }] }], orderIds: ['o1'], createTime: T0 }];
  S.prices = [{ _id: 'pr1', date: sh(-10), spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports', 'recon_exceptions'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function raw(who, a, d) { as(U[who]._openid); return api.main(Object.assign({ action: a }, d || {})); }
const leak = s => NUMS.filter(n => s.indexOf(n) >= 0).concat(KEYS.filter(k => s.indexOf(k) >= 0));
async function sheet(who, ev) {
  as(U[who]._openid);
  let r; try { r = await exFn.main(ev); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; }
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', aoa: [], txt: '' };
  if (r.data) return { aoa: [], txt: JSON.stringify(r.data) };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer' });
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  return { aoa: aoa, txt: JSON.stringify(aoa) };
}
const SETTLE_DATA = { result: [{ status: 'ok', code: 'RK-M2', ourQty: 1, diff: 0, itemIndex: 0, row: { truck: '晋M88990', date: sh(-3), spec: SPEC, grade: 'HRB400E', qty: 1, price: 3456, amountTax: 3456, tax: 397.6, project: 'P' } }] };
const DOCS = [
  ['出入库流水表', { type: 'flow', start: sh(-30), end: today }],
  ['库存台账', { type: 'ledger', start: sh(-30), end: today }],
  ['收发存报表', { type: 'sfc', start: sh(-30), end: today }],
  ['装订清单·出库', { type: 'binder', ym: sh(-1).slice(0, 7), book: 'out' }],
  ['入库单', { type: 'inbill', start: sh(-30), end: today }],
  ['到货通知单', { type: 'arrival', start: sh(-30), end: today }],
  ['提货申请单·批量', { type: 'pickup', start: sh(-30), end: today }],
  ['提货申请单·逐单', { type: 'outbill', orderId: 'o1' }],
  ['销售结算单 Excel', { type: 'salebill', orderId: 'o1' }],
  ['销售结算单 PDF 数据', { type: 'salebilldata', orderId: 'o1' }],
  ['建投出库单', { type: 'jtoutbill', orderId: 'o1' }],
  ['财务出库单（入库价）', { type: 'finrecon', orderId: 'o1' }],
  ['结算对账表', { type: 'settle', data: SETTLE_DATA }]
];

async function main() {
  seed();
  const m = sh(-1).slice(0, 7);
  console.log('e1 库管导各文书');
  const denied = [];
  const kres = {};
  for (const [nm, ev] of DOCS) {
    seed();
    const k = await sheet('k', ev); kres[nm] = k;
    if (k.err) { denied.push(nm + '（' + k.err + '）'); continue; }
    ok('e1', k.txt.length > 2 && !NUMS.some(n => k.txt.indexOf(n) >= 0) && !/\b3058|3058\.4|397\.6|\b397\b/.test(k.txt), '库管导' + nm + '：表里无 3122／3456 及税前推算数');
  }
  console.log('  库管被服务端拒的文书：' + denied.join('、'));
  const MUSTDENY = ['销售结算单 Excel', '销售结算单 PDF 数据', '建投出库单', '财务出库单（入库价）', '结算对账表'];
  ok('e1', MUSTDENY.every(n => kres[n] && kres[n].err), '库管被拒的是：' + MUSTDENY.join('、') + '（其余必须是出表无钱）');
  const MUSTOPEN = ['出入库流水表', '库存台账', '收发存报表', '装订清单·出库', '入库单', '到货通知单', '提货申请单·批量', '提货申请单·逐单'];
  ok('e1', MUSTOPEN.every(n => kres[n] && !kres[n].err), '库管作业文书仍能导：' + MUSTOPEN.join('、') + (MUSTOPEN.filter(n => kres[n] && kres[n].err).length ? ' 被拒：' + MUSTOPEN.filter(n => kres[n] && kres[n].err).join('、') : ''));
  // e3 作业字段
  console.log('e3 作业字段还在');
  {
    const sf = (kres['收发存报表'] || {}).txt || '';
    ok('e3', /Φ16|16/.test(sf) && /\b1\b|1\.0|"1"|\b1,/.test(sf) || sf.indexOf('螺纹') >= 0, '库管收发存仍有规格、吨数（' + sf.slice(0, 0) + '行数 ' + ((kres['收发存报表'] || {}).aoa || []).length + '）');
    const pk = (kres['提货申请单·逐单'] || {}).txt || '';
    ok('e3', pk.indexOf('晋A77660') >= 0 && pk.indexOf('7') >= 0, '库管提货申请单仍有车号、件数');
    const ib = (kres['入库单'] || {}).txt || '';
    ok('e3', ib.indexOf('晋M88990') >= 0, '库管入库单仍有车号');
    const bd = (kres['装订清单·出库'] || {}).txt || '';
    ok('e3', bd.indexOf('TH-M2') >= 0 && bd.indexOf('晋A77660') >= 0 && bd.indexOf('客户甲') >= 0, '库管装订清单仍有单号、车号、客户名');
  }
  // 收发存列头不动、钱格为空
  {
    const a = (kres['收发存报表'] || {}).aoa || [];
    const hd = a[3] || [];
    ok('e1', hd.indexOf('库存金额') >= 0 && hd.indexOf('出库金额') >= 0, '收发存表头照样表不动（钱格留空，不改表头）');
    const dataRows = a.slice(4).filter(r => String(r[0]) && String(r[0]) !== '合计' && !/^注/.test(String(r[0])));
    ok('e1', dataRows.length > 0 && dataRows.every(r => [6, 7, 10, 11, 14, 15, 18, 19].every(c => r[c] === '' || r[c] === undefined)), '收发存数据行单价／金额格全空（' + dataRows.length + ' 行）');
  }
  // e2 反证
  console.log('e2 反证：领导、业务经理照旧');
  for (const [nm, who, want] of [['收发存报表', 'b', '3122'], ['销售结算单 Excel', 'b', '3456'], ['财务出库单（入库价）', 'b', '3122'], ['建投出库单', 'b', '3456'], ['结算对账表', 'b', '3456'], ['销售结算单 PDF 数据', 'b', '3456'], ['销售结算单 Excel', 's', '3456'], ['建投出库单', 's', '3456']]) {
    const ev = DOCS.find(d => d[0] === nm)[1];
    seed();
    const r = await sheet(who, ev);
    ok('e2', !r.err && r.txt.indexOf(want) >= 0, (who === 'b' ? '公司领导' : '业务经理本人') + '导' + nm + ' 仍有 ' + want + (r.err ? '（' + r.err + '）' : ''));
  }
  // e4 dayin 读法与 warehouseRecon
  console.log('e4 dayin 读法、warehouseRecon');
  {
    seed();
    const o = await raw('k', 'qOrders', { modeIn: ['in', 'direct'], dateFrom: sh(-3), dateTo: sh(-3) });
    const p = await raw('k', 'qPrices', {});
    const s1 = JSON.stringify((o && o.data) || null) + JSON.stringify((p && p.data) || null);
    ok('e4', o && o.ok && !leak(s1).length && s1.indexOf('3911') < 0 && s1.indexOf('3901') < 0, '库管 dayin 读法（qOrders 当日入库＋qPrices）无钱、无挂牌价');
    const b = await raw('b', 'qOrders', { modeIn: ['in', 'direct'], dateFrom: sh(-3), dateTo: sh(-3) });
    ok('e4', b && b.ok && JSON.stringify(b.data).indexOf('3122') >= 0, '公司领导 dayin 读法仍有进价 3122（反证）');
    const dsrc = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/dayin/index.js'), 'utf8');
    const mm = /function maySee[^\n]*/.exec(dsrc);
    ok('e4', !!mm && mm[0].indexOf("'keeper'") < 0 && mm[0].indexOf("'purchase'") >= 0, 'dayin 页 maySee 不含 keeper（库管打开显示这一页你看不到）');
    const lw = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/list/index.wxml'), 'utf8');
    // 2026-10-25 红基线：致红 5a563cdb 问106-7-01（导出钮挪进半屏，开关换成 sCanSaleDoc，只给 sales／admin）。改钉新开关，并加判 JS 里该开关只含 sales／admin、不含库管，老开关 canSaleDoc 仍排除库管。
    const lj = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/list/index.js'), 'utf8');
    const sm = /sCanSaleDoc: _r[^\n]*/.exec(lj), cm = /\n\s*canSaleDoc: _r[^\n]*/.exec(lj);
    ok('e4', /wx:if="\{\{sCanSaleDoc\}\}"[^>]*exportSaleBill/.test(lw) && !/noMoney[^"]*"[^>]*exportSaleBill/.test(lw) && !!sm && sm[0].indexOf("'keeper'") < 0 && sm[0].indexOf("'sales'") >= 0 && !!cm && /_r !== 'keeper'/.test(cm[0]), '列表页「导出销售单」按 sCanSaleDoc 出（只给 sales／admin），库管不给');
    // warehouseRecon：台账表里带一列「单价」3456，系统单带 3122／3456，输出整份不得含
    const settle = load('cloudfunctions/settle/index.js');
    const XL = XLSX;
    const wsO = XL.utils.aoa_to_sheet([['山晋'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '单价', '备注'], [1, sh(-1), '晋A77660', '螺纹钢', '16*9', 7, 1, 3456, ''], [2, sh(-2), '晋Z00000', '螺纹钢', '16*9', 7, 1, 3122, '']]);
    const wsI = XL.utils.aoa_to_sheet([['山晋'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '单价', '备注'], [1, sh(-3), '晋M88990', '螺纹钢', '16*9', 7, 1, 3122, '']]);
    const wb = XL.utils.book_new(); XL.utils.book_append_sheet(wb, wsO, '出库明细'); XL.utils.book_append_sheet(wb, wsI, '入库明细');
    const buf = XL.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const d0 = stub.downloadFile;
    stub.downloadFile = async function () { return { fileContent: buf }; };
    seed(); as('o-k');
    let rr; try { rr = await settle.main({ action: 'warehouseRecon', fileID: 'cloud://labenv.lab/ship/recon.xlsx' }); } catch (e) { rr = { ok: false, msg: '抛错：' + e.message }; }
    stub.downloadFile = d0;
    const rs = JSON.stringify(rr);
    ok('e4', rr && rr.ok === true && rs.indexOf('晋Z00000') >= 0 && !leak(rs).length, 'warehouseRecon 对库管：对出差异（台账有、系统没有 晋Z00000）且整份输出无 3122／3456' + (rr && !rr.ok ? '（' + rr.msg + '）' : ''));
  }
  console.log(bad ? ('d1400 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d1400 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
