// d2227 · 2026-10-16 D 组 导出 X1～X10
//   X1 流水出库行结算状态看 saleSettleStatus  X2 表头「渠道」  X3 分公司业务经理流水采购单价／金额留空，领导照旧
//   X4 收发存、提货申请单吨数 0.000，金额 #,##0.00  X5 对账表只放物采／运维／总公司领导，服务端整理重算
//   X6 本单位对账表头改名、日报邮件去「应收未回款」  X7 日报台账均价两位  X8 AI exportTable 数值入格＋标题行＋导出时间
//   X9 日期 YYYY-MM-DD、四类单据导出时间、装订清单去说明  X10 销售单金额同分算法
// 撤修反证：D2227_REVERT=1 把本次修复在内存里换回原文再跑（盘上不动），必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2227_REVERT === '1';
const E = 'cloudfunctions/export/index.js';
const UNDO = [
  ['cloudfunctions/export/exportfmt.js', "if (o.mode === 'out') return o.saleSettleStatus === 'settled' ? '已结算' : '未结算';", "if (o.mode === 'out') return it.settled === true ? '已结算' : '未结算';"],   // 2026-11-17 问1127：X1 判定已搬进 exportfmt.flowSettleText，锚点跟过去（撤回＝回到看进货侧行 settled）
  [E, "'序号', '单据编号', '类型', '渠道'", "'序号', '单据编号', '类型', '结算方式'"],
  [E, "(isBuy && !noMoney && !noBuy) ? (!conflict && (Number(cPriceShow) > 0 || settledOk) ? n2(cPriceShow) : '待核') : '', (isBuy && !noMoney && !noBuy)", "(isBuy && !noMoney) ? (!conflict && (Number(cPriceShow) > 0 || settledOk) ? n2(cPriceShow) : '待核') : '', (isBuy && !noMoney)"],
  [E, "ce.z = [5, 9, 13, 17].indexOf(cc) >= 0 ? '0.000'", "ce.z = [99].indexOf(cc) >= 0 ? '0.000'"],
  [E, "if (type === 'settle' && !(_role === 'purchase'", "if (false && type === 'settle' && !(_role === 'purchase'"],
  [E, "  data = cleanSettle(data);\n", ""],
  [E, "'本单金额(元)', '已到账(元)', '待到账(元)'", "'应收(元)', '已收(元)', '未收(元)'"],
  [E, "  return String(ymd || '');   // 2026-10-16 X9", "  const p = String(ymd || '').split('-'); return p.length !== 3 ? String(ymd || '') : Number(p[0]) + '年' + Number(p[1]) + '月' + Number(p[2]) + '日';   // X9"],
  [E, "  return addStamp(ws);\n}\n// 逐单导", "  return ws;\n}\n// 逐单导"],
  [E, "put(1, 0, '导出时间：' + exportTime(),", "put(1, 0, '序号即装订顺序，按出库日期从早到晚排；标「缺」的行补齐凭证后重新导出一次。　导出时间：' + exportTime(),"],
  ['cloudfunctions/dailyExportMail/exportCore.js', "priced && unit > 0 ? n2(unit)", "priced && unit > 0 ? n3(unit)"],
  ['cloudfunctions/ai/index.js', "const numOf", "const numOfX"]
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
const L = require('./load');
const { load, stub, S, as } = L;
const ROOTP = path.join(__dirname, '..');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = {
  b: { _id: 'b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  ub: { _id: 'ub', _openid: 'o-ub', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },   // 2026-11-17 问1127：原电商分公司已于问1085（11-14）取消，其领导落空单位哨兵、被问954 正确挡在 unitrecon 外；改用现行内部寄存单位集采分公司，配一张货主为集采的已填数出库单（o3），判据不动
  k: { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
  s: { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  e: { _id: 'e', _openid: 'o-e', name: '业务丙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  p: { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
  a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
};
const SPEC = 'Φ16×9000';
function seed() {
  const T0 = new Date(Date.now() - 3600000), T1 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    { _id: 'i1', code: 'RK-D1', mode: 'in', voided: false, date: sh(-3), party: '建龙供应商甲', truck: '晋M88990', createTime: T0, totalWeight: 1, totalPieces: 7,
      settleStatus: 'settled', items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 3122, costAmount: 3122 }] },
    // 分公司业务丙名下直发单（采购价 2888、销售 3999）
    { _id: 'd1', code: 'ZF-D1', mode: 'direct', voided: false, date: sh(-2), party: '客户戊', customerName: '客户戊', truck: '晋D55550', salesOpenid: 'o-e', salesManager: '业务丙', orgUnit: '电商分公司',
      createTime: T0, totalWeight: 1, totalPieces: 7, exported: true, items: [{ spec: SPEC, weight: 1, pieces: 7, settled: true, costPrice: 2888, costAmount: 2888, salePrice: 3999, saleAmount: 3999, truck: '晋D55550' }], wenxiBills: [], logs: [] },
    // 出库单：已销售结算（进货侧行 settled 未置），与未结算两张
    { _id: 'o1', code: 'TH-D1', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户甲', customerName: '客户甲', truck: '晋A77660', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', saleSettleStatus: 'settled', saleSettleNo: 'XS-D1', totalSale: 3456,
      items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 3456, saleAmount: 3456, truck: '晋A77660' }], wenxiBills: [], logs: [] },
    { _id: 'o2', code: 'TH-D2', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户乙', customerName: '客户乙', truck: '晋B11220', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '公司领导',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 4567,
      items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 4567, saleAmount: 4567, truck: '晋B11220' }], wenxiBills: [], logs: [] }];
  S.orders.push({ _id: 'o3', code: 'TH-D3', mode: 'out', wxStatus: 'done', voided: false, date: sh(-1), party: '客户丙', customerName: '客户丙', truck: '晋C33440', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '集采分公司', stockOwner: '集采分公司',
      createTime: T1, totalWeight: 1, totalPieces: 7, exported: true, payStatus: 'paid', totalSale: 3300,
      items: [{ spec: SPEC, weight: 1, pieces: 7, salePrice: 3300, saleAmount: 3300, truck: '晋C33440' }], wenxiBills: [], logs: [] });
  S.prices = [{ _id: 'pr1', date: sh(-10), spread: 10, items: [{ diameter: 16, category: '螺纹钢', mill: 3911, price: 3901 }], createTime: T0 }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['plans', 'requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'customer_stock_jobs', 'notices', 'uc_week_snap', 'weekly_reports', 'recon_exceptions'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const exFn = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
async function sheet(who, ev) {
  as(U[who]._openid);
  let r; try { r = await exFn.main(ev); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; }
  if (!r || !r.ok) return { err: (r && r.msg) || '失败', aoa: [], txt: '' };
  if (r.data) return { aoa: [], txt: JSON.stringify(r.data), data: r.data };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  if (!buf) return { err: '无文件 ' + JSON.stringify(r).slice(0, 200), aoa: [], txt: '' };
  const wb = XLSX.read(buf, { type: 'buffer', cellNF: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  return { aoa, ws, txt: JSON.stringify(aoa) };
}
const rd = (p) => fs.readFileSync(path.join(ROOTP, p), 'utf8');
(async () => {
  seed();
  const range = { start: sh(-30), end: today };
  // X1 X2 流水
  console.log('X1／X2 流水');
  const f = await sheet('b', Object.assign({ type: 'flow' }, range));
  const hd = (f.aoa.find(r => r.indexOf('单据编号') >= 0)) || [];
  const col = n => hd.indexOf(n);
  const row = code => f.aoa.find(r => r[col('单据编号')] === code) || [];
  ok('X1', row('TH-D1')[col('结算状态')] === '已结算', '已销售结算的出库单印「已结算」（' + row('TH-D1')[col('结算状态')] + '）');
  ok('X1', row('TH-D2')[col('结算状态')] === '未结算', '未销售结算的出库单印「未结算」（' + row('TH-D2')[col('结算状态')] + '）');
  ok('X1', row('RK-D1')[col('结算状态')] === '已结算', '入库行仍按行 settled（反证）');
  ok('X2', col('渠道') >= 0 && col('结算方式') < 0, '流水表头「渠道」，不再叫「结算方式」');
  // X3
  console.log('X3 分公司业务经理流水给进价（问736）');
  const fe = await sheet('e', Object.assign({ type: 'flow' }, range));
  ok('X3', !fe.err && fe.txt.indexOf('ZF-D1') >= 0, '分公司业务经理能导到自己名下直发单');
  const fer = fe.aoa.find(r => r[1] === 'ZF-D1') || [];
  ok('X3', Number(fer[15]) === 2888 && fe.txt.indexOf('2888') >= 0, '分公司业务经理流水里采购单价照出 2888（问736：所有金额对业务经理全部开放）（' + fer[15] + '／' + fer[16] + '）');
  ok('X3', fe.txt.indexOf('3999') >= 0, '分公司业务经理流水仍有自己的售价 3999（反证）');
  ok('X3', f.txt.indexOf('2888') >= 0 && f.txt.indexOf('3122') >= 0, '公司领导流水仍有进价 2888／3122（反证）');
  // X4
  console.log('X4 吨数三位、金额两位');
  const sf = await sheet('b', Object.assign({ type: 'sfc' }, range));
  const zs = []; Object.keys(sf.ws).forEach(a => { if (a[0] !== '!' && sf.ws[a].t === 'n' && sf.ws[a].z) zs.push(sf.ws[a].z); });
  ok('X4', zs.indexOf('0.000') >= 0, '收发存吨数格有 0.000 格式');
  ok('X4', zs.indexOf('#,##0.00') >= 0, '收发存金额格有 #,##0.00 格式');
  const pk = await sheet('b', Object.assign({ type: 'pickup' }, range));
  const arX = await sheet('b', Object.assign({ type: 'arrival' }, range));
  const pz = []; Object.keys(arX.ws).forEach(a => { if (a[0] !== '!' && arX.ws[a].t === 'n' && XLSX.utils.decode_cell(a).c === 6) pz.push(arX.ws[a].z); });
  ok('X4', pz.length > 0 && pz.every(z => z === '0.000'), '到货通知单重量格 0.000（' + pz.join(',') + '）');
  // X5
  console.log('X5 对账表');
  const SD = { result: [
    { status: 'ok', code: 'RK-D1', ourQty: 1, diff: 0, itemIndex: 0, row: { truck: '晋M88990', date: sh(-3), spec: SPEC, grade: 'HRB400E', qty: 1, priceTax: 3456, amountTax: 3456, tax: 397.6, project: 'P' } },
    { status: 'diff', code: 'RK-D1', ourQty: 1, diff: 999, itemIndex: 0, row: { truck: '晋M88990', date: sh(-3), spec: SPEC, grade: 'HRB400E', qty: 1.5, priceTax: 3456, amountTax: 5184, tax: 596, project: 'P' } },
    { status: 'zzz未知', code: 'EVIL', ourQty: 1, diff: 0, itemIndex: 0, row: { truck: 'X', qty: 1 } }] };
  for (const [w, want] of [['b', true], ['p', true], ['a', true], ['s', false], ['k', false], ['ub', false], ['e', false]]) {
    const r = await sheet(w, { type: 'settle', data: SD });
    ok('X5', want ? !r.err : !!r.err, U[w].name + '（' + U[w].role + (U[w].orgUnit ? '·' + U[w].orgUnit : '') + '）导对账表' + (want ? '放行' : '被拒') + (r.err ? '（' + r.err + '）' : ''));
  }
  {
    const r = await sheet('p', { type: 'settle', data: SD });
    ok('X5', r.txt.indexOf('999') < 0, '前端传的差异 999 不进表（服务端自己重算）');
    ok('X5', r.txt.indexOf('EVIL') < 0, '未知状态的行丢弃');
    ok('X5', r.txt.indexOf('0.5') >= 0, '差异按 1.5-1=0.5 重算');
  }
  // X6 X7
  console.log('X6／X7');
  seed();
  const ur = await sheet('ub', { type: 'unitrecon', start: sh(-30), end: today });
  const ujs = ur.txt;
  ok('X6', !ur.err && ujs.indexOf('本单金额(元)') >= 0 && ujs.indexOf('已到账(元)') >= 0 && ujs.indexOf('待到账(元)') >= 0 && ujs.indexOf('应收(元)') < 0, '本单位对账表头：本单金额／已到账／待到账' + (ur.err ? '（' + ur.err + '）' : ''));
  const rp = rd('cloudfunctions/dailyExportMail/report.js');
  ok('X6', rp.indexOf('应收未回款') < 0, '日报邮件 report.js 不再出「应收未回款」');
  const ec = rd('cloudfunctions/dailyExportMail/exportCore.js');
  // 问448：台账不再有均价，改看批次进价两位、日报台账源码里没有「在库均价」
  ok('X7', /priced && unit > 0 \? n2\(unit\)/.test(ec) && ec.indexOf("'在库均价(元/吨)'") < 0 && ec.indexOf('该批进价（元/吨）') > 0, '日报台账该批进价用两位、表头不再有在库均价（源码）');
  // X8
  console.log('X8 AI 导表');
  {
    const K = require('./d1900_common');
    const ai = K.mkAi();
    K.seed(); K.as(K.U.b._openid);
    const q = await ai.main({ action: 'assistant', quick: 'stock' });
    const d = q.data || {};
    const ex = await ai.main({ action: 'exportTable', table: d.table, tsig: d.tsig, title: d.ttl });
    const buf = ex.ok && ex.data.file ? K.store[String(ex.data.file.fileID).replace('cloud://lab/', '')] : null;
    const wb = buf ? XLSX.read(buf, { type: 'buffer', cellNF: true }) : null;
    const ws = wb && wb.Sheets[wb.SheetNames[0]];
    const rows = ws ? XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) : [];
    ok('X8', rows.length > 2 && /库存/.test(String(rows[0][0])) && /导出时间/.test(JSON.stringify(rows.slice(0, 2))), '第一行标题、带导出时间（' + JSON.stringify(rows[0]) + '）');
    const cols = d.table && d.table[0] ? Object.keys(d.table[0]) : [];
    const numCols = cols.filter(c => d.table.some(r => typeof r[c] === 'number' || (typeof r[c] === 'string' && /^-?\d+(\.\d+)?$/.test(r[c]))));
    let nn = 0, tot = 0;
    if (ws) Object.keys(ws).forEach(a => { if (a[0] !== '!') { const c = XLSX.utils.decode_cell(a); if (c.r >= 3) { tot++; if (ws[a].t === 'n') nn++; } } });
    ok('X8', numCols.length > 0 && nn > 0, '数值列以数字存格（数字格 ' + nn + ' / 数据格 ' + tot + '）');
  }
  stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };   // d1900_common 换过桩，换回来
  // X9
  console.log('X9 日期与导出时间');
  seed();
  const ib = await sheet('k', Object.assign({ type: 'inbill' }, range));
  const stamped = r => /导出时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(r.txt);
  ok('X9', stamped(ib), '入库单有导出时间');
  const ar = await sheet('k', Object.assign({ type: 'arrival' }, range));
  ok('X9', stamped(ar) && !/\d年\d+月\d+日/.test(ar.txt) && ar.txt.indexOf(sh(-30)) >= 0, '到货通知单有导出时间，日期 YYYY-MM-DD');
  ok('X9', stamped(pk) && !/\d年\d+月\d+日/.test(pk.txt), '提货申请单有导出时间，无年月日');
  const ob = await sheet('b', { type: 'outbill', orderId: 'o1' });
  ok('X9', !ob.err && stamped(ob), '出库单（逐单）有导出时间');
  const bd = await sheet('b', { type: 'binder', ym: sh(-1).slice(0, 7), book: 'out' });
  ok('X9', !bd.err && bd.txt.indexOf('序号即装订顺序') < 0 && bd.txt.indexOf('导出时间') >= 0, '装订清单去掉说明句，仍有导出时间');
  // X10
  console.log('X10 销售单金额');
  const CT = require(path.join(ROOTP, 'cloudfunctions/export/cents.js'));
  const sb = await sheet('s', { type: 'salebill', orderId: 'o1' });
  ok('X10', !sb.err && sb.txt.indexOf(String(CT.yuanOf(CT.lineCents(1, 3456)))) >= 0, '销售结算单金额等于分算法结果 3456');
  const ex = rd(E);
  ok('X10', /saleLine\(w, p\)/.test(ex) && ex.indexOf('n2(w * p)') < 0 && ex.indexOf('n2(r.w * r.p)') < 0, '销售单三处不再用浮点相乘（源码）');
  console.log(bad ? 'd2227 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '') : 'd2227 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : ''));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('抛错 ' + e.stack); process.exit(2); });
