// d2180 · 2026-10-16 导出表修正 X01～X17（代码戊，分支 m1016-exp）
// 方式：真本 cloudfunctions/export/index.js 走完整 main（桩库造数），读生成的 xlsx 断言；
// 每条自带反证——用 load({replace/drop}) 把那一处还原成修前原文，对应断言必须变红（不动仓库）。
// X18（结算单抬头「山西建投物资贸易有限公司」）是故意的，本演练不碰。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require(path.join(__dirname, 'node_modules/xlsx-js-style'));
const AdmZipRaw = require(path.join(__dirname, 'node_modules/adm-zip'));   // lab 里是 zlib 替身：只有 getEntries/getData
const AdmZip = function (buf) { const es = new AdmZipRaw(buf).getEntries(); this.readAsText = (n) => { const e = es.find(x => x.entryName === n); return e ? e.getData().toString('utf8') : ''; }; };
const L = require('./load.js');
const { load, stub, S, as } = L;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
const api = load('cloudfunctions/api/index.js');
stub.callFunction = async (o) => ({ result: o && o.name === 'api' ? await api.main(o.data) : {} });
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const T = (d) => new Date(d + 'T02:00:00Z');
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const LONG = 'Φ25×12000 HRB400E 抗震 带肋钢筋 超长规格名测试 超长规格名测试 超长规格名';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
  S.users = [U('马超', 'boss', { orgUnit: '公司领导' }), U('分领导', 'boss', { orgUnit: '集采分公司' }), U('运维', 'admin'),
    U('库管', 'keeper'), U('物采', 'purchase'), U('杨晓锋', 'sales', { orgUnit: '公司领导' }), U('分业务', 'sales', { orgUnit: '集采分公司' }),
    U('客户', 'guest', { company: '山西立昂', companyName: '山西立昂', companyKey: 'lian' }), U('闻喜', 'wenxi')];
  S.prices = [{ _id: 'p1', date: '2026-09-07', spread: 103, createTime: '2026-09-07T01:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }, { diameter: 25, category: '螺纹钢', mill: 3300 }, { diameter: 8, category: '盘螺', mill: 3400 }] }];
  S.orders = [
    { _id: 'in1', code: 'RK-01', mode: 'in', date: '2026-09-07', party: '山西建龙', truck: '晋M001', voided: false, photos: ['p'], createTime: T('2026-09-07'), noticeNo: 'DH-202609-001', operator: '库管', settleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: 30.1234, pieces: 12, settled: true, costPrice: 3000, costAmount: 90370.2 }] },
    { _id: 'in2', code: 'RK-02', mode: 'in', date: '2026-09-12', party: '山西建龙', truck: '晋M002', voided: false, photos: [], createTime: T('2026-09-12'), noticeNo: 'DH-202609-001', operator: '库管',
      items: [{ spec: 'Φ14×9000', weight: 20, pieces: 8 }, { spec: LONG, weight: 15.5, pieces: 6 }, { spec: 'Φ8盘螺', weight: 12.3456, pieces: 5 }] },
    { _id: 'in3', code: 'RK-03', mode: 'in', date: '2026-08-20', party: '山西建龙', truck: '晋M003', voided: false, photos: ['p'], createTime: T('2026-08-20'), operator: '库管', items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2 }] },
    { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', customerName: '山西立昂', projectName: '立昂二期', truck: '晋LC4355', driver: '王泽', voided: false, channel: 'external', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', operator: '杨晓锋',
      createTime: T('2026-09-13'), saleSettleStatus: 'settled', saleSettleNo: 'XS-001', totalWeight: 10, payStatus: 'paid', totalSale: 32500,
      items: [{ spec: 'Φ14×9000', weight: 10, pieces: 4, salePrice: 3250, saleAmount: 32500 }] },
    { _id: 'out2', code: 'SJTH-202609-002', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', truck: '晋LC4356', voided: false, createTime: T('2026-09-13'), saleSettleStatus: 'none', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导',
      items: [{ spec: LONG, weight: 2, pieces: 1, salePrice: 3250, saleAmount: 6500 }, { spec: 'Φ8盘螺', weight: 1.2, pieces: 3, salePrice: 3400, saleAmount: 4080 }] },
    { _id: 'cor1', code: 'SJTH-202609-002-订正', correctsCode: 'SJTH-202609-001', mode: 'out', date: '2026-09-14', party: '山西立昂', truck: '晋LC4355', voided: false, createTime: T('2026-09-14'), salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', saleSettleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: -2.5, pieces: -1, salePrice: 3250, saleAmount: -8125 }] },
    { _id: 'dir1', code: 'ZF-01', mode: 'direct', date: '2026-09-10', party: '中铁十二局', truck: '晋M003', voided: false, createTime: T('2026-09-10'), channel: 'internal', saleSettleStatus: 'settled', salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导',
      items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500 }] },
    { _id: 'bo1', code: 'SJTH-202609-020', mode: 'out', wxStatus: 'done', date: '2026-09-15', party: '电商客户', truck: '晋E1', voided: false, createTime: T('2026-09-15'), salesOpenid: 'o-分业务', salesManager: '分业务', orgUnit: '集采分公司', saleSettleStatus: 'settled',
      items: [{ spec: 'Φ14×9000', weight: 3, pieces: 1, salePrice: 3400, saleAmount: 10200 }] },
    { _id: 'void1', code: 'SJTH-X', mode: 'out', date: '2026-09-13', voided: true, createTime: T('2026-09-13'), items: [{ spec: 'Φ14×9000', weight: 99, salePrice: 1, saleAmount: 99 }] }
  ];
  S.orders.push({ _id: 'out3', code: 'SJTH-202609-030', mode: 'out', wxStatus: 'done', date: '2026-09-14', party: '山西立昂', truck: '晋LC9', voided: false, createTime: T('2026-09-14'), salesOpenid: 'o-杨晓锋', salesManager: '杨晓锋', orgUnit: '公司领导', saleSettleStatus: 'settled', saleSettleDate: '2026-09-20',
    items: [{ spec: 'Φ99×9000', weight: 2, pieces: 1, salePrice: 3000, saleAmount: 6000 }] });
  S.exportLogs = []; S.oplogs = []; S.exports = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ date: '2026-09-01', amount: 1000000 }] }];
}
const R = { start: '2026-09-01', end: '2026-09-15' };
const ROLE = { boss: 'o-马超', bboss: 'o-分领导', keeper: 'o-库管', sales: 'o-杨晓锋', purchase: 'o-物采' };
const MIN = /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/;

async function gen(exFn, who, ev) {
  seed(); as(ROLE[who]);
  const r = await exFn.main(ev);
  if (!r || !r.ok) return { r };
  const buf = files[String(r.fileID).replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer', cellStyles: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return { r, buf, wb, ws, aoa: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) };
}
// xlsx-js-style 读回来不带样式，样式直接从 xlsx 包的 styles.xml / sheet1.xml 里取
function styleOf(buf, addr) {
  const z = new AdmZip(buf);
  const sh = z.readAsText('xl/worksheets/sheet1.xml'), st = z.readAsText('xl/styles.xml');
  const m = sh.match(new RegExp('<c r="' + addr + '"([^>]*)>'));
  if (!m) return null;
  const sid = Number((m[1].match(/\bs="(\d+)"/) || [])[1] || 0);
  const xfs = (st.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || '';
  const xf = (xfs.match(/<xf\b[\s\S]*?(?:<\/xf>|\/>)/g) || [])[sid] || '';
  const fonts = ((st.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/) || [])[1] || '').match(/<font>[\s\S]*?<\/font>|<font\/>/g) || [];
  const fid = Number((xf.match(/fontId="(\d+)"/) || [])[1] || 0);
  return { bold: /<b\/?>/.test(fonts[fid] || ''), right: /horizontal="right"/.test(xf), wrap: /wrapText="1"|wrapText="true"/.test(xf), fill: Number((xf.match(/fillId="(\d+)"/) || [])[1] || 0) > 1 };
}
const txt = (aoa) => aoa.map(r => r.join('|')).join('\n');
const col = (aoa, name) => { for (const r of aoa) { const i = r.indexOf(name); if (i >= 0) return i; } return -1; };

// ---- 每条检查：返回 true=对。反证时同一检查必须返回 false ----
const CHECKS = {
  async X01(ex) {   // 流水合计件数 = 件数列各行之和（盘螺行格子空、合计不再多加）
    const g = await gen(ex, 'boss', Object.assign({ type: 'flow' }, R));
    const c = col(g.aoa, '件数'); const rows = g.aoa.filter(r => /^\d+$/.test(String(r[0])));
    const tots = g.aoa.filter(r => /^合计（/.test(String(r[0])));   // 问869-13：合计按类型分行，各类件数合计相加＝件数列各行之和
    const sum = rows.reduce((s, r) => s + (Number(r[c]) || 0), 0), tsum = tots.reduce((s, r) => s + (Number(r[c]) || 0), 0);
    return { v: tots.length > 0 && tsum === sum && sum === 34, d: '合计件数=' + tsum + ' 各行之和=' + sum };
  },
  async X02(ex) {   // 盘螺件数格各表一致留空：流水、入库单、提货申请单批量、到货通知单
    const fl = await gen(ex, 'keeper', Object.assign({ type: 'flow' }, R));
    const c = col(fl.aoa, '件数'); const coil = fl.aoa.filter(r => String(r[col(fl.aoa, '规格')]).indexOf('盘螺') >= 0);
    const inb = await gen(ex, 'keeper', Object.assign({ type: 'inbill' }, R));
    const pk = await gen(ex, 'keeper', Object.assign({ type: 'pickup' }, R));
    const ar = await gen(ex, 'keeper', { type: 'arrival', noticeNo: 'DH-202609-001' });
    const rowOf = (aoa) => aoa.filter(r => r.join('|').indexOf('盘螺') >= 0);
    const emptyAt = (aoa, hdr) => { let i = col(aoa, hdr); if (i < 0) for (const r of aoa) { const j = r.findIndex(x => /件\/盘/.test(String(x))); if (j >= 0) { i = j; break; } }
      if (i < 0) return false;   // 找不到件数列不能当空，免得空转通过
       return rowOf(aoa).every(r => r[i] === '' || r[i] === undefined); };
    const vs = [coil.length > 0 && coil.every(r => r[c] === ''), rowOf(inb.aoa).length > 0 && emptyAt(inb.aoa, '件数'), rowOf(pk.aoa).length > 0 && emptyAt(pk.aoa, '件数'), rowOf(ar.aoa).length > 0 && emptyAt(ar.aoa, '件数')];
    return { v: vs.every(Boolean), d: '流水/入库单/提货/到货＝' + vs.join('/') };
  },
  X03() { const t = require('./load.js'); return null; },
  async X05(ex) {   // 销售结算单日期：有自己的结算日用它，没有用开单日，不是导出日
    const a = await gen(ex, 'sales', { type: 'salebill', orderId: 'out3' });   // saleSettleDate 2026-09-20
    const b = await gen(ex, 'sales', { type: 'salebill', orderId: 'out1' });    // 无，开单日 2026-09-13
    if (!a.aoa) return { v: false, d: '拒绝：' + (a.r && a.r.msg) };
    const ta = txt(a.aoa), tb = txt(b.aoa);
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const va = /2026[-/]09[-/]20/.test(ta), vb = /2026[-/]09[-/]13/.test(tb) && tb.indexOf(today.replace(/-/g, '/')) < 0 && tb.indexOf(today) < 0;
    return { v: va && vb, d: '有结算日单含0920=' + va + '；无结算日单含开单日0913且不含今天=' + vb };
  },
  async X06(ex) {   // 订正单拒出提货申请单；订正单不占序号；批量提货不含订正单
    const g = await gen(ex, 'keeper', { type: 'outbill', orderId: 'cor1' });
    const rej = g.r && g.r.ok === false && /订正/.test(g.r.msg || '');
    const pk = await gen(ex, 'keeper', Object.assign({ type: 'pickup' }, R));
    const noCor = txt(pk.aoa).indexOf('-订正') < 0 && txt(pk.aoa).indexOf('SJTH-202609-001') >= 0 ? true : txt(pk.aoa).indexOf('-订正') < 0;
    return { v: rej && noCor, d: '订正单被拒=' + rej + '(' + (g.r && g.r.msg) + ') 批量提货不含订正=' + noCor };
  },
  async X04(ex) {   // 出库单(jtoutbill)没价的行印待核，大写旁注含待核；不再是 0
    const g = await gen(ex, 'sales', { type: 'finrecon', orderId: 'out1' });
    const t = txt(g.aoa);
    // 问1166 旧：const cells = /\|待核\|待核\|待核\|待核\|13%\|待核\|/.test(t), note = /含 1 行待核/.test(t);
    // 问1166：没价的行改印「—」，大写旁注改「含 1 行无价，未计入」；整张表不得含 待核／磅差／‰
    const cells = /\|—\|—\|—\|—\|13%\|—\|/.test(t), note = /含 1 行无价，未计入/.test(t), clean = !/待核|磅差|‰/.test(t);
    return { v: g.r.ok && cells && note && clean, d: '单价/金额/税额格印—=' + cells + ' 大写旁注=' + note + ' 不含待核磅差‰=' + clean };
  },
  async X08(ex) {   // 收发存出库没单价的行印待核，旁注说明
    const g = await gen(ex, 'boss', Object.assign({ type: 'sfc' }, R));
    const t = txt(g.aoa);
    // 2026-11-14 问1081-26：撤修后「|待核|待核|」会被问820 的入库/期末待核格（缺成本批）碰巧凑出，光看串不够。改钉出库列本身：
    //   手算：夹具 in3（08-20，Φ14×9000，5 吨，无成本价、当日无指导价）先进先出先被 09-13 出库扣完 → 该批行出库数量＝5（in3 重量）、出库单价格(第 15 列)与出库金额格(第 16 列)都得印「待核」，不得是 0／空
    const rowO = (g.aoa || []).filter(r => r[4] === '2026-08-20' && r[2] === 'Φ14×9000')[0] || [];
    const outCols = rowO[13] === 5 && rowO[14] === '待核' && rowO[15] === '待核';
    // 问1166 旧：return { v: /待核：有 \d+ 行出库取不到单价/.test(t) && /\|待核\|待核\|/.test(t) && outCols, ... }（旧 outCols：rowO[14] === '待核' && rowO[15] === '待核'）
    // 问1166：出库单价、金额格印「—」，旁注改「注：有 N 行出库取不到单价…印「—」」；整张表不得含 待核／磅差／‰
    const outColsNew = rowO[13] === 5 && rowO[14] === '—' && rowO[15] === '—', noteNew = /注：有 \d+ 行出库取不到单价/.test(t), cleanNew = !/待核|磅差|‰/.test(t);
    return { v: noteNew && /\|—\|—\|/.test(t) && outColsNew && cleanNew, d: '旁注=' + noteNew + ' 单价金额格—=' + /\|—\|—\|/.test(t) + ' 不含待核磅差‰=' + cleanNew + ' 08-20 批出库列(5/单价/金额)=' + JSON.stringify([rowO[13], rowO[14], rowO[15]]) };
  },
  async X17(ex) {   // 装订清单：订正单单列，吨数标含订正
    const g = await gen(ex, 'keeper', { type: 'binder', ym: '2026-09', book: 'out' });
    const t = txt(g.aoa);
    return { v: /订正 1 张/.test(t) && t.indexOf('净吨数（含订正）') >= 0, d: '订正1张=' + /订正 1 张/.test(t) + ' 净吨数标=' + (t.indexOf('净吨数（含订正）') >= 0) };
  },
  async X09(ex) {   // 流水：表头加粗+底色；吨三位、金额两位千分位；数字右对齐；列宽有上限；长文本换行
    const g = await gen(ex, 'boss', Object.assign({ type: 'flow' }, R));
    const ws = g.ws; const hr = 3;
    const A = (r, c) => XLSX.utils.encode_cell({ r, c });
    const h = styleOf(g.buf, A(hr, 0));
    const tc = col(g.aoa, '理论重量(吨)'), mc = col(g.aoa, '采购金额(元)'), sc = col(g.aoa, '规格');
    const ton = ws[A(hr + 1, tc)], money = ws[A(hr + 1, mc)];
    const right = styleOf(g.buf, A(hr + 1, tc));
    const wrap = styleOf(g.buf, A(hr + 4, sc));
    const wch = (ws['!cols'] || []).map(c => c && c.wch);
    return { v: !!(h && h.bold && h.fill) && ton && ton.z === '#,##0.000' && money && money.z === '#,##0.00' && right && right.right && wch.length > 0 && Math.max.apply(null, wch) <= 40 && wrap && wrap.wrap, d: '表头粗/底色=' + (h && h.bold) + '/' + (h && h.fill) + ' 吨z=' + (ton && ton.z) + ' 金额z=' + (money && money.z) + ' 数字右对齐=' + (right && right.right) + ' 最宽=' + Math.max.apply(null, wch) + ' 长文本换行=' + (wrap && wrap.wrap) };
  },
  async X10(ex) {   // 厂边库表：标题行＋合计行（有合计口径的表）
    const g = await gen(ex, 'boss', { type: 'listx', kind: 'inventory' });
    const last = g.aoa[g.aoa.length - 1];
    return { v: /^厂边库/.test(String(g.aoa[0][0])) && last[0] === '合计', d: '标题=' + g.aoa[0][0] + ' 末行首格=' + last[0] };
  },
  async X11(ex) {   // 空数据写暂无数据
    let any = false, det = [];
    for (const k of ['settle_todo', 'settle_done', 'inv_todo', 'inv_done', 'inventory', 'unit_bal', 'unit_flow', 'mill', 'profit', 'climit', 'prices']) {
      const g = await gen(ex, 'boss', { type: 'listx', kind: k });
      if (g.r && g.r.ok && /暂无数据/.test(txt(g.aoa))) { any = true; det.push(k); }
    }
    return { v: any, d: '写了暂无数据的表：' + det.join(',') };
  },
  async X12(ex) {   // 导出时间到分钟：流水、台账、厂边库、收发存
    const out = [];
    for (const [w, ev] of [['boss', Object.assign({ type: 'flow' }, R)], ['boss', Object.assign({ type: 'ledger' }, R)], ['boss', { type: 'listx', kind: 'inventory' }], ['boss', Object.assign({ type: 'sfc' }, R)]]) {
      const g = await gen(ex, w, ev); out.push(MIN.test(txt(g.aoa.slice(0, 3))) || (ev.type === 'sfc' && MIN.test(txt(g.aoa))));
    }
    return { v: out.every(Boolean), d: '流水/台账/厂边库/收发存＝' + out.join('/') };
  },
  async X13(ex) {   // 出库单模板：两行表头文字重复，但整列纵向合并，看不到重复
    const g = await gen(ex, 'sales', { type: 'jtoutbill', orderId: 'out1' });
    const m = g.ws['!merges'] || [];
    const covered = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17].every(c => m.some(x => x.s.r === 3 && x.e.r === 4 && x.s.c === c && x.e.c === c));
    return { v: covered, d: '第4～5行纵向合并覆盖重复列=' + covered };
  }
};
const REVERT = {   // 修前原文（仅用于反证）
  X01: [{ from: "if (!isCoilRow(it)) bm.p += Number(it.pieces || 0);", to: "bm.p += Number(it.pieces || 0);" }],
  X02: [{ from: "pieces: isCoilRow(it) ? '' : (Number(it.pieces || 0) || ''),", to: "pieces: (Number(it.pieces || 0) || '')," }, { from: "(isCoilRow(it) ? '' : Number(it.pieces || 0)), n3(it.weight)", to: "Number(it.pieces || 0), n3(it.weight)" }],
  X05: [{ from: "const settleDate = saleSettleOf(order);", to: "const settleDate = stamp();" }],
  X06: [{ from: "if (type === 'outbill' && String(order.correctsCode || '').trim()) {", to: "if (false) {" }],
  X04: [{ from: "if (r.pend === true) {", to: "if (false) {" }],
  // 问1166 旧锚点：put(r, 14, outPend ? '待核' : m(x.outP), cell); put(r, 15, outPend ? '待核' : m(x.outAmt), cell);
  X08: [{ from: "put(r, 14, outPend ? '—' : m(x.outP), cell); put(r, 15, outPend ? '—' : m(x.outAmt), cell);", to: "put(r, 14, m(x.outP), cell); put(r, 15, m(x.outAmt), cell);" }],
  X17: [{ from: "if (nCor) put(last, 5, '净吨数（含订正）', S(11, true));", to: "" }],
  X09: [{ from: "function decorate(ws, opt) {", to: "function decorate(ws, opt) { return ws; }\nfunction decorate_off(ws, opt) {" }],
  X10: [{ from: "if (tot.some(function (x) { return x !== ''; })) { tot[0] = '合计'; aoa.push(tot); }", to: "" }],
  X11: [{ from: "aoa.push(['暂无数据']);", to: "" }],
  X12: [{ from: "function exportTime() { return full(new Date()); }", to: "function exportTime() { return stamp(); }" }],
  X13: [{ from: "[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17].forEach(function (c) { merges.push(M(3, c, 4, c)); });", to: "" }]
};
const F = 'cloudfunctions/export/index.js';
const loadEx = (rev) => load(F, { drop: [L.FORMAL_OFF], replace: rev || [] });

(async () => {
  const good = loadEx();
  console.log('== 修后：全部检查必须为真 ==');
  for (const k of Object.keys(CHECKS)) {
    if (!REVERT[k] && k !== 'X03') continue;
    if (k === 'X03') continue;
    const r = await CHECKS[k](good);
    ok(r.v, k + ' 修后　' + r.d);
  }
  // X03 大写金额：直接调 cnMoney
  const T = good._t;
  ok(T.cnMoney(-8125) === '负捌仟壹佰贰拾伍元整', 'X03 修后　cnMoney(-8125)=' + T.cnMoney(-8125));
  ok(T.cnMoney(8125) === '捌仟壹佰贰拾伍元整' && T.cnMoney(0) === '零元整', 'X03 修后　正数、零不受影响：' + T.cnMoney(8125) + '／' + T.cnMoney(0));
  // X03 端到端：订正单销售结算单大写
  const sb = await gen(good, 'sales', { type: 'salebill', orderId: 'cor1' });
  ok(txt(sb.aoa).indexOf('负') >= 0 && /负.*元整/.test(txt(sb.aoa)), 'X03 修后　订正单销售结算单大写含「负」');
  // X09 冻结：记号 + 真实 sheet XML 注入
  const ws0 = XLSX.utils.aoa_to_sheet([['t'], ['s'], [''], ['序号', '吨数'], [1, 2]]);
  T.decorate(ws0, { hr: 3 });
  ok(ws0['!freezeRows'] === 4, 'X09 修后　decorate 打冻结记号 !freezeRows=' + ws0['!freezeRows']);
  const wbz = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbz, ws0, 'S');
  const zip = new AdmZip(XLSX.write(wbz, { type: 'buffer', bookType: 'xlsx', cellStyles: true }));
  const xml = zip.readAsText('xl/worksheets/sheet1.xml');
  const xml2 = T.injectFreeze(xml, 4);
  ok(/<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"\/>/.test(xml2) && xml.indexOf('<pane') < 0, 'X09 修后　injectFreeze 在真实 sheet1.xml 里写出 pane（原来没有）');
  // X14 前端导出图
  const sc = require(path.join(L.ROOT, 'miniprogram/utils/stockcard.js'));
  const meas = (t) => String(t).length * 10;
  ok(sc.titleOf(['闻喜承岳库']) === '闻喜承岳库 · 现货清单' && sc.titleOf(['A库', 'B库']) === '现货清单 · 2 个库合并' && sc.titleOf([]) === '现货清单', 'X14 修后　titleOf 按实际库名/合并数写：' + sc.titleOf(['A库']) + '／' + sc.titleOf(['A库', 'B库']) + '／' + sc.titleOf([]));
  const ft = sc.fitText(meas, 'Φ25×12000 HRB400E 抗震 带肋钢筋 超长规格名测试', 120);
  ok(meas(ft) <= 120 && /…$/.test(ft) && sc.fitText(meas, 'Φ14×9米', 120) === 'Φ14×9米', 'X14 修后　过长规格名截断加「…」，短的原样：' + ft);

  console.log('== 反证：还原那一处，对应检查必须变红 ==');
  for (const k of Object.keys(REVERT)) {
    const bad0 = await CHECKS[k](loadEx(REVERT[k]));
    ok(bad0.v === false, k + ' 还原后变红　' + bad0.d);
  }
  // X03 反证
  const noNeg = load(F, { drop: [L.FORMAL_OFF], replace: [{ from: "if ((require('./cents.js').toCents(v) || 0) < 0) return '负' + cnMoney(-Number(v));", to: "" }] });
  ok(noNeg._t.cnMoney(-8125) !== '负捌仟壹佰贰拾伍元整', 'X03 还原后变红　cnMoney(-8125)=' + noNeg._t.cnMoney(-8125));
  // X09 冻结反证：injectFreeze 改成原样返回
  const noFz = load(F, { drop: [L.FORMAL_OFF], replace: [{ from: "function injectFreeze(xml, rows) {", to: "function injectFreeze(xml, rows) { return xml; }\nfunction injectFreeze_off(xml, rows) {" }] });
  ok(noFz._t.injectFreeze(xml, 4).indexOf('<pane') < 0, 'X09 冻结还原后变红　没有 pane');
  // X14 反证：titleOf 写死
  const fs = require('fs');
  const scSrc = fs.readFileSync(path.join(L.ROOT, 'miniprogram/utils/stockcard.js'), 'utf8').replace("if (names.length === 1) return names[0] + ' · 现货清单';", "return '闻喜承岳库 · 现货清单';");
  const scFile = path.join(L.ROOT, 'miniprogram/utils/stockcard.js'); const Mod = require('module'); const m2 = new Mod(scFile); m2.filename = scFile; m2.paths = Mod._nodeModulePaths(path.dirname(scFile)); m2._compile(scSrc, scFile);
  ok(m2.exports.titleOf(['A库']) === '闻喜承岳库 · 现货清单', 'X14 还原后变红　titleOf(["A库"])=' + m2.exports.titleOf(['A库']));
  console.log(bad ? '\n❌ 有 ' + bad + ' 项不对' : '\n全绿');
  process.exit(bad ? 1 : 0);
})();
